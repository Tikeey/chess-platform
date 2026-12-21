"""Admin panel rules (CLAUDE.md 8). Every endpoint here is admin-only (IsPlatformAdmin).

Classes and lessons are created, edited and deleted through their own endpoints, which
already let an admin manage any class; this app adds the admin-wide lists and user
management. Puzzles are edited with the same rules as in apps.puzzles.services.
"""
from django.db import transaction
from django.db.models import Count, Q
from django.utils import timezone

from apps.accounts.models import AccessTier, TeacherRequest, User
from apps.classes.models import Classroom, Lesson, Membership
from apps.core import notifications
from apps.core.exceptions import Conflict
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
    for application in TeacherRequest.objects.select_for_update().filter(
        user=user, status=TeacherRequest.Status.PENDING
    ):
        application.status = TeacherRequest.Status.APPROVED
        application.reviewed_by = admin
        application.reviewed_at = timezone.now()
        application.save(update_fields=["status", "reviewed_by", "reviewed_at"])
        notifications.teacher_changed(application)


def owns_classes(user):
    return Classroom.objects.filter(owner=user).exists()


def delete_user(admin, user):
    if user.pk == admin.pk:
        raise Conflict(code="admin_self_change")
    if owns_classes(user):
        # Deleting the owner would silently delete whole classes with other students' work.
        raise Conflict(code="user_owns_classes")
    user.delete()


def search_filter(queryset, query, *fields):
    query = (query or "").strip()
    if not query:
        return queryset
    condition = Q()
    for field in fields:
        condition |= Q(**{f"{field}__icontains": query})
    return queryset.filter(condition)
