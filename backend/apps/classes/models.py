"""Classes, memberships and lessons (CLAUDE.md 6.2).

The model is called Classroom because `class` is a Python keyword;
in the docs and the ER diagram it is the "Class" entity.
"""
import secrets

from django.conf import settings
from django.db import models
from django.db.models import Q
from django.db.models.functions import Lower

JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I
JOIN_CODE_LENGTH = 8


def new_join_code():
    return "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(JOIN_CODE_LENGTH))


class Classroom(models.Model):
    class Type(models.TextChoices):
        PUBLIC = "public", "Public course"
        PRIVATE = "private", "Private class"

    class Level(models.TextChoices):
        BEGINNER = "beginner", "Beginner"
        INTERMEDIATE = "intermediate", "Intermediate"
        ADVANCED = "advanced", "Advanced"

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, max_length=2000)
    type = models.CharField(max_length=16, choices=Type.choices)
    # Recommended level of a public course (6.1); optional for private classes.
    level = models.CharField(max_length=16, choices=Level.choices, blank=True)
    # Private classes only: students join by this code or by the /join/<code> link.
    join_code = models.CharField(max_length=16, unique=True, null=True, blank=True)
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="owned_classes"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["title", "id"]
        constraints = [
            models.UniqueConstraint("owner", Lower("title"), name="unique_class_title_per_owner"),
            # A private class always has a join code, a public course never has one.
            models.CheckConstraint(
                condition=Q(type="private", join_code__isnull=False)
                | Q(type="public", join_code__isnull=True),
                name="join_code_only_for_private",
            ),
        ]

    def __str__(self):
        return self.title

    @property
    def is_public(self):
        return self.type == self.Type.PUBLIC


class Membership(models.Model):
    """A student in a class. Public courses approve at once; private ones wait for the owner."""

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"

    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name="memberships")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="memberships"
    )
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.PENDING)
    created_at = models.DateTimeField(auto_now_add=True)
    decided_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(fields=["classroom", "user"], name="one_membership_per_class")
        ]

    def __str__(self):
        return f"{self.user} in {self.classroom} ({self.status})"


class Lesson(models.Model):
    """A lesson (= lecture, OQ-14): Markdown content plus puzzles to solve after it."""

    classroom = models.ForeignKey(Classroom, on_delete=models.CASCADE, related_name="lessons")
    title = models.CharField(max_length=200)
    content = models.TextField(blank=True, max_length=20000)
    # Public courses group lessons into levels 1, 2, 3...; null in private classes.
    level_no = models.PositiveSmallIntegerField(null=True, blank=True)
    position = models.PositiveIntegerField(default=0)
    tasks = models.ManyToManyField(
        "puzzles.Task", through="LessonTask", related_name="lessons", blank=True
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["level_no", "position", "id"]
        constraints = [
            models.UniqueConstraint(
                "classroom", Lower("title"), name="unique_lesson_title_per_class"
            )
        ]

    def __str__(self):
        return self.title


class LessonRead(models.Model):
    """A student marked a lesson without puzzles as read. A lesson with puzzles needs no
    mark: it is done when every puzzle is solved."""

    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="reads")
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="lesson_reads"
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["lesson", "user"], name="one_read_per_lesson")
        ]


class LessonTask(models.Model):
    lesson = models.ForeignKey(Lesson, on_delete=models.CASCADE, related_name="lesson_tasks")
    task = models.ForeignKey("puzzles.Task", on_delete=models.CASCADE, related_name="lesson_tasks")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(fields=["lesson", "task"], name="unique_lesson_task")
        ]
