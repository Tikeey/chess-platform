"""Business rules for teacher requests (section 4: teachers only via admin approval)."""
from django.db import transaction
from django.utils import timezone

from apps.core.exceptions import Conflict

from .models import TeacherRequest, User


def submit_teacher_request(user, message=""):
    if user.role != User.Role.STUDENT:
        raise Conflict(code="already_teacher")
    with transaction.atomic():
        # Lock the user's row so two parallel submits cannot both pass the check.
        User.objects.select_for_update().get(pk=user.pk)
        if TeacherRequest.objects.filter(user=user, status=TeacherRequest.Status.PENDING).exists():
            raise Conflict(code="request_already_pending")
        return TeacherRequest.objects.create(user=user, message=message)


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

        applicant = teacher_request.user
        if approve and applicant.role == User.Role.STUDENT:
            applicant.role = User.Role.TEACHER
            applicant.save(update_fields=["role"])
    return teacher_request
