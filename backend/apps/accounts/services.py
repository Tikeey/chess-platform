"""Business rules for teacher requests (section 4: teachers only via admin approval)."""
from django.db import transaction
from django.utils import timezone

from apps.core import notifications
from apps.core.exceptions import Conflict

from .models import AccessTier, TeacherRequest, User


def submit_teacher_request(user, message=""):
    if user.role != User.Role.STUDENT:
        raise Conflict(code="already_teacher")
    with transaction.atomic():
        # Lock the user's row so two parallel submits cannot both pass the check.
        User.objects.select_for_update().get(pk=user.pk)
        if TeacherRequest.objects.filter(user=user, status=TeacherRequest.Status.PENDING).exists():
            raise Conflict(code="request_already_pending")
        application = TeacherRequest.objects.create(user=user, message=message)
        notifications.teacher_changed(application)
        return application


def review_teacher_request(request_id, admin, approve):
    with transaction.atomic():
        teacher_request = (
            TeacherRequest.objects.select_for_update().select_related("user").get(pk=request_id)
        )
        if teacher_request.status != TeacherRequest.Status.PENDING:
            raise Conflict(code="request_already_reviewed")

        teacher_request.status = (
            TeacherRequest.Status.APPROVED if approve else TeacherRequest.Status.REJECTED
        )
        teacher_request.reviewed_by = admin
        teacher_request.reviewed_at = timezone.now()
        teacher_request.save(update_fields=["status", "reviewed_by", "reviewed_at"])

        notifications.teacher_changed(teacher_request)
        applicant = teacher_request.user
        if approve and applicant.role == User.Role.STUDENT:
            applicant.role = User.Role.TEACHER
            applicant.save(update_fields=["role"])
    return teacher_request


# --- paid part (6.9): a stub, no payment provider ----------------------------------


def needs_premium(user):
    """Students need premium to ask to join a private class; staff never do."""
    return user.role == User.Role.STUDENT and not user.is_premium


def set_access_tier(user, tier):
    """The demo "checkout": switch the plan at once. Cancelling keeps the classes the
    user has already joined; only new join requests need premium."""
    if user.access_tier == tier:
        raise Conflict(code="plan_unchanged")
    user.access_tier = tier
    user.premium_since = timezone.now() if tier == AccessTier.PREMIUM else None
    user.save(update_fields=["access_tier", "premium_since"])
    return user
