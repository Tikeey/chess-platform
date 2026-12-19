"""Assignments: puzzles a teacher gives a private class, with a due date (CLAUDE.md 6.2)."""
from django.conf import settings
from django.db import models
from django.db.models.functions import Lower


class Assignment(models.Model):
    classroom = models.ForeignKey(
        "classes.Classroom", on_delete=models.CASCADE, related_name="assignments"
    )
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True, max_length=2000)
    due_at = models.DateTimeField()
    tasks = models.ManyToManyField(
        "puzzles.Task", through="AssignmentTask", related_name="assignments"
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="created_assignments",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["due_at", "id"]
        constraints = [
            models.UniqueConstraint(
                "classroom", Lower("title"), name="unique_assignment_title_per_class"
            )
        ]

    def __str__(self):
        return self.title


class AssignmentTask(models.Model):
    assignment = models.ForeignKey(
        Assignment, on_delete=models.CASCADE, related_name="assignment_tasks"
    )
    task = models.ForeignKey(
        "puzzles.Task", on_delete=models.CASCADE, related_name="assignment_tasks"
    )
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["position", "id"]
        constraints = [
            models.UniqueConstraint(fields=["assignment", "task"], name="unique_assignment_task")
        ]
