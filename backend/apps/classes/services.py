"""Class rules (CLAUDE.md 4, 6.2): who sees and manages a class, joining and approval."""
from datetime import timedelta

from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Max
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied

from apps.accounts.models import User
from apps.core import notifications
from apps.core.exceptions import Conflict
from apps.core.uniqueness import check_title_free
from apps.puzzles.models import Attempt

from .models import Classroom, Lesson, LessonRead, LessonTask, Membership, new_join_code


def is_admin(user):
    return user.role == User.Role.ADMIN


def can_manage(user, classroom):
    return classroom.owner_id == user.pk or is_admin(user)


def membership_status(user, classroom):
    if classroom.owner_id == user.pk:
        return "owner"
    membership = Membership.objects.filter(classroom=classroom, user=user).first()
    return membership.status if membership else None


def can_view(user, classroom):
    """May the user see what is inside: lessons, assignments and the leaderboard?

    Public courses are open to everyone; a private class only to its people. Its card
    (title, description, teacher, numbers) is visible to every logged-in user (6.2)."""
    if classroom.is_public or can_manage(user, classroom):
        return True
    return Membership.objects.filter(
        classroom=classroom, user=user, status=Membership.Status.APPROVED
    ).exists()


def get_listed(pk):
    """Any class, private ones too: enough for its card and for a join request."""
    classroom = Classroom.objects.select_related("owner").filter(pk=pk).first()
    if classroom is None:
        raise NotFound()
    return classroom


def get_viewable(user, pk):
    """The class, or 404 when it does not exist or the user may not see what is inside."""
    classroom = get_listed(pk)
    if not can_view(user, classroom):
        raise NotFound()
    return classroom


def get_manageable(user, pk):
    classroom = get_viewable(user, pk)
    if not can_manage(user, classroom):
        raise PermissionDenied()
    return classroom


def _save_with_new_code(classroom):
    # A code collision is practically impossible, but retry instead of failing.
    for _ in range(5):
        classroom.join_code = new_join_code()
        try:
            with transaction.atomic():
                classroom.save()
            return classroom
        except IntegrityError:
            # Not the code but the title, if the same form was sent twice at once.
            check_title_free(
                Classroom.objects.filter(owner=classroom.owner_id), classroom.title, classroom
            )
    raise Conflict(code="join_code_unavailable")


def create_classroom(user, **data):
    if data["type"] == Classroom.Type.PUBLIC and not is_admin(user):
        raise PermissionDenied(code="public_class_admin_only")
    check_title_free(Classroom.objects.filter(owner=user), data["title"])
    classroom = Classroom(owner=user, **data)
    if classroom.is_public:
        classroom.save()
        return classroom
    return _save_with_new_code(classroom)


def update_classroom(classroom, data):
    own = Classroom.objects.filter(owner=classroom.owner_id)
    check_title_free(own, data.get("title"), classroom)
    for name, value in data.items():
        setattr(classroom, name, value)
    classroom.save()
    return classroom


def regenerate_code(classroom):
    if classroom.is_public:
        raise Conflict(code="public_class_has_no_code")
    return _save_with_new_code(classroom)


def join(user, classroom):
    """A public course is joined at once, a private class gets a request (6.2)."""
    if classroom.is_public:
        _join_public(user, classroom)
    else:
        request_join(user, classroom)


def _join_public(user, classroom):
    if classroom.owner_id == user.pk:
        raise Conflict(code="already_owner")
    Membership.objects.update_or_create(
        classroom=classroom,
        user=user,
        defaults={"status": Membership.Status.APPROVED, "decided_at": timezone.now()},
    )


def find_by_code(code):
    classroom = Classroom.objects.select_related("owner").filter(
        join_code=code.strip().upper(), type=Classroom.Type.PRIVATE
    ).first()
    if classroom is None:
        raise NotFound(code="join_code_invalid")
    return classroom


def _check_premium(user):
    # 6.9 stub: private classes are the paid product, so a free student cannot ask to
    # join one. Members who cancel premium later keep their classes.
    from apps.accounts.services import needs_premium

    if needs_premium(user):
        raise PermissionDenied(code="premium_required")


@transaction.atomic
def request_join(user, classroom):
    """A join request to a private class; the owner accepts or rejects it.

    A rejected student may ask again after JOIN_RETRY_HOURS (no spam)."""
    if classroom.owner_id == user.pk:
        raise Conflict(code="already_owner")
    membership = (
        Membership.objects.select_for_update().filter(classroom=classroom, user=user).first()
    )
    if membership is None:
        _check_premium(user)
        membership = Membership.objects.create(classroom=classroom, user=user)
        notifications.membership_changed(membership)
        return membership
    if membership.status == Membership.Status.APPROVED:
        raise Conflict(code="already_member")
    if membership.status == Membership.Status.PENDING:
        raise Conflict(code="join_request_pending")
    if retry_at(membership):
        raise Conflict(code="join_retry_later")
    _check_premium(user)
    membership.status = Membership.Status.PENDING
    membership.decided_at = None
    membership.save()
    notifications.membership_changed(membership)
    return membership


def retry_at(membership):
    """When a declined student may ask again, or None if they may do it now."""
    if membership.status != Membership.Status.REJECTED or membership.decided_at is None:
        return None
    allowed = membership.decided_at + timedelta(hours=settings.JOIN_RETRY_HOURS)
    return allowed if allowed > timezone.now() else None


def leave(user, classroom):
    """Leave a class or withdraw a pending request. A declined request stays, otherwise
    "withdraw and ask again" would get around the waiting time."""
    if classroom.owner_id == user.pk:
        raise Conflict(code="owner_cannot_leave")
    deleted, _ = (
        Membership.objects.filter(classroom=classroom, user=user)
        .exclude(status=Membership.Status.REJECTED)
        .delete()
    )
    if not deleted:
        raise Conflict(code="not_a_member")


def get_membership_for_manager(user, pk):
    membership = (
        Membership.objects.select_related("classroom", "user").filter(pk=pk).first()
    )
    if membership is None or not can_manage(user, membership.classroom):
        raise NotFound()
    return membership


@transaction.atomic
def decide(user, membership_id, approve):
    membership = get_membership_for_manager(user, membership_id)
    membership = Membership.objects.select_for_update().get(pk=membership.pk)
    # A declined student can still be accepted: the owner may have clicked the wrong button.
    allowed = {Membership.Status.PENDING} | ({Membership.Status.REJECTED} if approve else set())
    if membership.status not in allowed:
        raise Conflict(code="membership_not_pending")
    membership.status = Membership.Status.APPROVED if approve else Membership.Status.REJECTED
    membership.decided_at = timezone.now()
    membership.save()
    notifications.membership_changed(membership)
    return membership


# --- Lessons ---


def get_lesson(user, pk, manage=False):
    lesson = Lesson.objects.select_related("classroom").filter(pk=pk).first()
    if lesson is None or not can_view(user, lesson.classroom):
        raise NotFound()
    if manage and not can_manage(user, lesson.classroom):
        raise PermissionDenied()
    return lesson


def _set_tasks(lesson, tasks):
    LessonTask.objects.filter(lesson=lesson).delete()
    LessonTask.objects.bulk_create(
        LessonTask(lesson=lesson, task=task, position=index) for index, task in enumerate(tasks)
    )


@transaction.atomic
def save_lesson(classroom, data, lesson=None):
    tasks = data.pop("tasks", None)
    check_title_free(classroom.lessons, data.get("title"), lesson)
    if not classroom.is_public:
        data["level_no"] = None  # levels exist only in public courses
    if lesson is None:
        if data.get("position") is None:
            last = classroom.lessons.aggregate(last=Max("position"))["last"]
            data["position"] = 0 if last is None else last + 1
        lesson = Lesson.objects.create(classroom=classroom, **data)
    else:
        for name, value in data.items():
            setattr(lesson, name, value)
        lesson.save()
    if tasks is not None:
        _set_tasks(lesson, tasks)
    return lesson


def context_class(user, task, lesson_id=None, assignment_id=None):
    """The class a puzzle was opened from, for the class tag on rating events (6.4).

    Only a lesson or assignment that contains the puzzle counts, and only when the user
    is an approved member of its class; anything else (or a bad id) means no tag."""
    from apps.assignments.models import Assignment  # assignments depends on classes

    classroom = None
    if _is_id(lesson_id):
        lesson = Lesson.objects.filter(pk=lesson_id, lesson_tasks__task=task).first()
        classroom = lesson and lesson.classroom
    elif _is_id(assignment_id):
        assignment = Assignment.objects.filter(pk=assignment_id, assignment_tasks__task=task).first()
        classroom = assignment and assignment.classroom
    if classroom and membership_status(user, classroom) == Membership.Status.APPROVED:
        return classroom
    return None


def _is_id(value):
    return str(value or "").isdigit()


def solved_task_ids(user, task_ids):
    return set(
        Attempt.objects.filter(
            user=user, task_id__in=task_ids, status=Attempt.Status.SOLVED
        ).values_list("task_id", flat=True)
    )


def lesson_progress(user, lessons):
    """{lesson_id: done}. With puzzles: every puzzle solved once; without: marked as read."""
    links = LessonTask.objects.filter(lesson__in=lessons).values_list("lesson_id", "task_id")
    by_lesson = {}
    for lesson_id, task_id in links:
        by_lesson.setdefault(lesson_id, set()).add(task_id)
    solved = solved_task_ids(user, {task for tasks in by_lesson.values() for task in tasks})
    read = set(
        LessonRead.objects.filter(user=user, lesson__in=lessons).values_list("lesson_id", flat=True)
    )
    return {
        lesson.id: by_lesson[lesson.id] <= solved if lesson.id in by_lesson else lesson.id in read
        for lesson in lessons
    }


def mark_read(user, lesson):
    if lesson.lesson_tasks.exists():
        raise Conflict(code="lesson_has_puzzles")
    LessonRead.objects.get_or_create(lesson=lesson, user=user)
