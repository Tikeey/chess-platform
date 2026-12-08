from django.conf import settings
from django.db import models
from django.db.models import Q


class Task(models.Model):
    """A chess puzzle (CLAUDE.md 6.3).

    `position_fen` is the position the student solves from (the student is to move).
    `solution_moves` is a space-separated UCI sequence: student move, opponent reply,
    student move, ... always ending with a student move. It never goes to the client.
    """

    class Source(models.TextChoices):
        LICHESS = "lichess", "Lichess"
        TEACHER = "teacher", "Teacher"

    title = models.CharField(max_length=200)
    difficulty = models.PositiveIntegerField(help_text="Puzzle rating on the Elo scale")
    position_fen = models.CharField(max_length=100)
    solution_moves = models.CharField(max_length=400)
    themes = models.CharField(max_length=400, blank=True, help_text="Space-separated theme names")
    source = models.CharField(max_length=16, choices=Source.choices)
    source_id = models.CharField(max_length=32, blank=True)
    source_url = models.URLField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_tasks",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["difficulty", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["source", "source_id"],
                condition=~Q(source_id=""),
                name="unique_task_source_id",
            )
        ]

    def __str__(self):
        return self.title

    @property
    def solution(self):
        return self.solution_moves.split()

    @property
    def theme_list(self):
        return self.themes.split()


class Attempt(models.Model):
    """One try at a task. Only the user's first attempt at a task is rated (6.3)."""

    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "In progress"
        SOLVED = "solved", "Solved"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="attempts"
    )
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="attempts")
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_PROGRESS)
    # Number of solution moves already played (student moves and opponent replies).
    ply = models.PositiveSmallIntegerField(default=0)
    is_rated = models.BooleanField()
    # The class the puzzle was opened from (a lesson or an assignment the student is a
    # member of). Copied to the rating event, so class leaderboards can show class points.
    classroom = models.ForeignKey(
        "classes.Classroom",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="attempts",
    )
    rating_delta = models.IntegerField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "task"],
                condition=Q(is_rated=True),
                name="one_rated_attempt_per_task",
            ),
            models.UniqueConstraint(
                fields=["user", "task"],
                condition=Q(status="in_progress"),
                name="one_open_attempt_per_task",
            ),
        ]

    def __str__(self):
        return f"{self.user} / {self.task} ({self.status})"
