"""Onboarding (CLAUDE.md 6.1): a short questionnaire plus 3 test puzzles.

The result sets the user's initial rating (start minus a penalty per failed puzzle)
and starting level, and the questionnaire answers drive course recommendations.
"""
from django.conf import settings
from django.db import models


class Experience(models.TextChoices):
    NEW = "new", "Just learning how the pieces move"
    RULES = "rules", "I know the rules"
    REGULAR = "regular", "I play regularly"
    CLUB = "club", "I play in a club or tournaments"


class Goal(models.TextChoices):
    BASICS = "basics", "Learn the basics"
    TACTICS = "tactics", "Get better at tactics"
    ENDGAME = "endgame", "Learn endgames"
    TOURNAMENTS = "tournaments", "Prepare for tournaments"


class Level(models.TextChoices):
    BEGINNER = "beginner", "Beginner"
    INTERMEDIATE = "intermediate", "Intermediate"
    ADVANCED = "advanced", "Advanced"


class OnboardingTest(models.Model):
    """One user's placement test. A user has at most one (it cannot be retaken)."""

    class Status(models.TextChoices):
        IN_PROGRESS = "in_progress", "In progress"
        COMPLETED = "completed", "Completed"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="onboarding_test"
    )
    experience = models.CharField(max_length=16, choices=Experience.choices)
    goals = models.JSONField(default=list)  # Goal values, at least one
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.IN_PROGRESS)
    mistakes = models.PositiveSmallIntegerField(null=True, blank=True)
    initial_rating = models.IntegerField(null=True, blank=True)
    level = models.CharField(max_length=16, choices=Level.choices, blank=True)
    tasks = models.ManyToManyField("puzzles.Task", through="OnboardingTask", related_name="+")
    started_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    def __str__(self):
        return f"{self.user} ({self.status})"


class OnboardingTask(models.Model):
    """A test puzzle; `attempt` is the user's first attempt at it, the one that counts."""

    test = models.ForeignKey(OnboardingTest, on_delete=models.CASCADE, related_name="test_tasks")
    task = models.ForeignKey("puzzles.Task", on_delete=models.PROTECT, related_name="placement_tasks")
    position = models.PositiveSmallIntegerField()
    attempt = models.OneToOneField(
        "puzzles.Attempt", on_delete=models.SET_NULL, null=True, blank=True, related_name="onboarding_task"
    )

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["test", "position"], name="unique_onboarding_position")
        ]
