from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.contrib.auth.models import UserManager as DjangoUserManager
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

from apps.rating.levels import level_for


def default_rating():
    return settings.RATING_START


class UserManager(DjangoUserManager):
    def create_superuser(self, username, email=None, password=None, **extra_fields):
        # A Django superuser is also a platform admin.
        extra_fields.setdefault("role", User.Role.ADMIN)
        return super().create_superuser(username, email, password, **extra_fields)


class AccessTier(models.TextChoices):
    """Paid part is a stub (6.9): no real payment, just this flag and a demo upgrade."""

    FREE = "free", "Free"
    PREMIUM = "premium", "Premium"


class OnboardingStatus(models.TextChoices):
    PENDING = "pending", "Not taken yet"
    SKIPPED = "skipped", "Skipped (can be taken later)"
    # Started rated puzzles without the test: too late for it, too early for a level.
    CALIBRATING = "calibrating", "Level not determined yet"
    DONE = "done", "Done"


class User(AbstractUser):
    """Platform user. The role decides permissions (section 4 of CLAUDE.md)."""

    class Role(models.TextChoices):
        STUDENT = "student", "Student"
        TEACHER = "teacher", "Teacher"
        ADMIN = "admin", "Admin"

    class Language(models.TextChoices):
        RU = "ru", "Русский"
        KK = "kk", "Қазақша"
        EN = "en", "English"

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=16, choices=Role.choices, default=Role.STUDENT)
    language = models.CharField(max_length=2, choices=Language.choices, default=Language.RU)
    timezone = models.CharField(max_length=64, default="Asia/Almaty")
    avatar = models.ImageField(upload_to="avatars/", blank=True)
    # Current global rating (6.4). Changed only through apps.rating.services,
    # which also writes the RatingEvent ledger.
    rating = models.IntegerField(default=default_rating)
    # Placement test after registration (6.1). Users created before the feature are "done".
    onboarding = models.CharField(
        max_length=16, choices=OnboardingStatus.choices, default=OnboardingStatus.PENDING
    )

    # 6.9 stub: premium students may ask to join private classes.
    access_tier = models.CharField(max_length=16, choices=AccessTier.choices, default=AccessTier.FREE)
    premium_since = models.DateTimeField(null=True, blank=True)

    objects = UserManager()

    class Meta(AbstractUser.Meta):
        constraints = [
            models.UniqueConstraint(Lower("username"), name="unique_username_ci"),
            models.UniqueConstraint(Lower("email"), name="unique_email_ci"),
        ]

    @property
    def level(self):
        """None until the placement test or enough rated puzzles: everyone starts at 1500,
        which says nothing about a new user (6.1)."""
        return level_for(self.rating) if self.onboarding == OnboardingStatus.DONE else None

    @property
    def is_premium(self):
        return self.access_tier == AccessTier.PREMIUM

    @property
    def is_teacher(self):
        return self.role == self.Role.TEACHER

    @property
    def is_platform_admin(self):
        return self.role == self.Role.ADMIN


class TeacherRequest(models.Model):
    """A student's request to become a teacher, reviewed by an admin."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="teacher_requests"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    message = models.TextField(blank=True, max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_teacher_requests",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user"],
                condition=Q(status="pending"),
                name="one_pending_teacher_request_per_user",
            )
        ]

    def __str__(self):
        return f"{self.user} ({self.status})"
