from django.conf import settings
from django.db import models


class Notification(models.Model):
    """One inbox item. Removing the source or the membership revokes access."""

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    membership = models.ForeignKey("classes.Membership", null=True, on_delete=models.CASCADE)
    assignment = models.ForeignKey("assignments.Assignment", null=True, on_delete=models.CASCADE)
    teacher_request = models.ForeignKey("accounts.TeacherRequest", null=True, on_delete=models.CASCADE)
    created_at = models.DateTimeField(auto_now_add=True)
    read = models.BooleanField(default=False)

    class Meta:
        ordering = ["read", "-id"]
        indexes = [models.Index(fields=["recipient", "read", "-id"])]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(membership__isnull=False, teacher_request__isnull=True)
                | models.Q(membership__isnull=True, assignment__isnull=True, teacher_request__isnull=False),
                name="notification_source",
            )
        ]
