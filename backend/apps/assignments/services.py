"""Assignment rules (decided 2026-12-08):

- Only private classes have assignments; the class owner (or an admin) manages them.
- A puzzle counts as done if the student solved it at any time, even before the
  assignment was given (rating is only for the first attempt anyway, 6.3).
- Work after the due date is still accepted and marked as late.
"""
from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied

from apps.classes import services as classes
from apps.classes.models import Classroom, Membership
from apps.core import notifications
from apps.core.exceptions import Conflict
from apps.core.uniqueness import check_title_free
from apps.puzzles.models import Attempt

from .models import Assignment, AssignmentTask

NOT_STARTED = "not_started"


def get_assignment(user, pk, manage=False):
    assignment = (
        Assignment.objects.select_related("classroom", "created_by").filter(pk=pk).first()
    )
    if assignment is None or not classes.can_view(user, assignment.classroom):
        raise NotFound()
    if manage and not classes.can_manage(user, assignment.classroom):
        raise PermissionDenied()
    return assignment


def visible_assignments(user):
    """Assignments in classes the user teaches or is an approved member of."""
    member_of = Membership.objects.filter(
        user=user, status=Membership.Status.APPROVED
    ).values("classroom_id")
    return Assignment.objects.filter(
        classroom__in=Classroom.objects.filter(owner=user) | Classroom.objects.filter(pk__in=member_of)
    ).select_related("classroom")


def set_tasks(assignment, tasks):
    AssignmentTask.objects.filter(assignment=assignment).delete()
    AssignmentTask.objects.bulk_create(
        AssignmentTask(assignment=assignment, task=task, position=index)
        for index, task in enumerate(tasks)
    )


@transaction.atomic
def save_assignment(user, classroom, data, assignment=None):
    if classroom.is_public:
        raise Conflict(code="assignments_private_only")
    tasks = data.pop("tasks", None)
    check_title_free(classroom.assignments, data.get("title"), assignment)
    if assignment is None:
        assignment = Assignment.objects.create(classroom=classroom, created_by=user, **data)
        notifications.assigned(assignment)
    else:
        for name, value in data.items():
            setattr(assignment, name, value)
        assignment.save()
    if tasks is not None:
        set_tasks(assignment, tasks)
    return assignment


def task_ids(assignment):
    return list(assignment.assignment_tasks.values_list("task_id", flat=True))


def results(user_ids, task_ids_, due_at):
    """{(user_id, task_id): cell} for every pair; cell has status, first_try, late, solved_at.

    status: solved | failed | in_progress | not_started. `first_try` is True when the
    first attempt was a success; `late` when the first success came after the due date."""
    cells = {
        (user_id, task_id): {"status": NOT_STARTED, "first_try": False, "late": False, "solved_at": None}
        for user_id in user_ids
        for task_id in task_ids_
    }
    attempts = Attempt.objects.filter(user_id__in=user_ids, task_id__in=task_ids_).order_by(
        "created_at", "id"
    )
    for attempt in attempts.values("user_id", "task_id", "status", "finished_at"):
        cell = cells[(attempt["user_id"], attempt["task_id"])]
        first = cell["status"] == NOT_STARTED
        if attempt["status"] == Attempt.Status.SOLVED:
            if cell["status"] != Attempt.Status.SOLVED:
                cell.update(
                    status=Attempt.Status.SOLVED,
                    first_try=first,
                    solved_at=attempt["finished_at"],
                    late=attempt["finished_at"] > due_at,
                )
        elif cell["status"] != Attempt.Status.SOLVED:
            # An open attempt wins over an older failure: the student is working on it.
            if attempt["status"] == Attempt.Status.IN_PROGRESS or cell["status"] == NOT_STARTED:
                cell["status"] = attempt["status"]
    return cells


def summary(cells, user_id, task_ids_):
    """How far one student is: solved count, done (all solved), late (some solved late)."""
    own = [cells[(user_id, task_id)] for task_id in task_ids_]
    solved = sum(cell["status"] == Attempt.Status.SOLVED for cell in own)
    return {
        "solved": solved,
        "total": len(own),
        "done": bool(own) and solved == len(own),
        "late": any(cell["late"] for cell in own),
    }


def students(classroom):
    return [
        membership.user
        for membership in classroom.memberships.filter(status=Membership.Status.APPROVED)
        .select_related("user")
        .order_by("user__username")
    ]


def is_overdue(assignment):
    return timezone.now() > assignment.due_at
