"""Admin panel rules (CLAUDE.md 8). Every endpoint here is admin-only (IsPlatformAdmin).

Classes and lessons are created, edited and deleted through their own endpoints, which
already let an admin manage any class; this app adds the admin-wide lists, user
management and puzzle editing.
"""
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.accounts.models import AccessTier, TeacherRequest, User
from apps.assignments.models import AssignmentTask
from apps.classes.models import Classroom, Lesson, LessonTask, Membership
from apps.core.exceptions import Conflict
from apps.puzzles import chess_logic
from apps.puzzles.models import Attempt, Task


def stats():
    roles = dict(User.objects.values_list("role").annotate(n=Count("id")))
    types = dict(Classroom.objects.values_list("type").annotate(n=Count("id")))
    return {
        "users": {role: roles.get(role, 0) for role in User.Role.values},
        "classes": {kind: types.get(kind, 0) for kind in Classroom.Type.values},
        "lessons": Lesson.objects.count(),
        "puzzles": Task.objects.count(),
        "attempts": Attempt.objects.count(),
        "pending_teacher_requests": TeacherRequest.objects.filter(
            status=TeacherRequest.Status.PENDING
        ).count(),
        "pending_join_requests": Membership.objects.filter(
            status=Membership.Status.PENDING
        ).count(),
    }


# --- users ---------------------------------------------------------------------------


def _sync_role_flags(user):
    # The Django admin (internal fallback, section 9) follows the platform role.
    user.is_staff = user.is_superuser = user.role == User.Role.ADMIN


def create_user(admin, *, password, **data):
    user = User(**data)
    if user.access_tier == AccessTier.PREMIUM:
        user.premium_since = timezone.now()
    _sync_role_flags(user)
    user.set_password(password)
    with transaction.atomic():
        user.save()
        _after_role_change(admin, user)
    return user


def update_user(admin, user, *, password=None, **data):
    if user.pk == admin.pk and (
        data.get("role", user.role) != user.role or data.get("is_active", True) is False
    ):
        # An admin cannot lock themself out; another admin has to do it.
        raise Conflict(code="admin_self_change")
    new_role = data.get("role", user.role)
    if new_role == User.Role.STUDENT and user.role != User.Role.STUDENT and owns_classes(user):
        raise Conflict(code="user_owns_classes")
    role_changed = new_role != user.role
    tier = data.pop("access_tier", user.access_tier)
    if tier != user.access_tier:
        # The same demo switch as the plans page (6.9), so premium_since stays right.
        user.access_tier = tier
        user.premium_since = timezone.now() if tier == AccessTier.PREMIUM else None
    for field, value in data.items():
        setattr(user, field, value)
    _sync_role_flags(user)
    if password:
        user.set_password(password)
    with transaction.atomic():
        user.save()
        if role_changed:
            _after_role_change(admin, user)
    return user


def _after_role_change(admin, user):
    """A user made teacher by hand no longer needs their pending teacher request."""
    if user.role == User.Role.STUDENT:
        return
    TeacherRequest.objects.filter(user=user, status=TeacherRequest.Status.PENDING).update(
        status=TeacherRequest.Status.APPROVED, reviewed_by=admin, reviewed_at=timezone.now()
    )


def owns_classes(user):
    return Classroom.objects.filter(owner=user).exists()


def delete_user(admin, user):
    if user.pk == admin.pk:
        raise Conflict(code="admin_self_change")
    if owns_classes(user):
        # Deleting the owner would silently delete whole classes with other students' work.
        raise Conflict(code="user_owns_classes")
    user.delete()


# --- puzzles -------------------------------------------------------------------------


def puzzle_usage(task):
    return {
        "attempts": Attempt.objects.filter(task=task).count(),
        "lessons": LessonTask.objects.filter(task=task).count(),
        "assignments": AssignmentTask.objects.filter(task=task).count(),
    }


def update_task(task, *, position_fen=None, solution=None, themes=None, **data):
    if position_fen is not None or solution is not None:
        fen = position_fen if position_fen is not None else task.position_fen
        moves = solution if solution is not None else task.solution_moves.split()
        changed = fen != task.position_fen or moves != task.solution_moves.split()
        if changed:
            if Attempt.objects.filter(task=task).exists():
                # Old attempts and their rating were earned on the old position.
                raise Conflict(code="puzzle_has_attempts")
            try:
                fen, moves = chess_logic.validate_puzzle(fen, moves)
            except chess_logic.PuzzleError as error:
                field = "position_fen" if error.code == "invalid_fen" else "solution"
                raise ValidationError({field: [error.code]}, code=error.code) from None
            task.position_fen = fen
            task.solution_moves = " ".join(moves)
    if themes is not None:
        task.themes = " ".join(themes)
    for field, value in data.items():
        setattr(task, field, value)
    task.save()
    return task


def delete_task(task):
    if any(puzzle_usage(task).values()):
        # Attempts carry rating history; lessons and assignments would lose a puzzle.
        raise Conflict(code="puzzle_in_use")
    task.delete()


def search_filter(queryset, query, *fields):
    query = (query or "").strip()
    if not query:
        return queryset
    condition = Q()
    for field in fields:
        condition |= Q(**{f"{field}__icontains": query})
    return queryset.filter(condition)
