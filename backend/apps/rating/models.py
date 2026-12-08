from django.conf import settings
from django.db import models


class RatingEvent(models.Model):
    """Append-only ledger of rating changes, so a rating can be audited and recomputed.

    `classroom` is the optional class tag (6.4): the class the puzzle was solved in.
    """

    class Reason(models.TextChoices):
        PUZZLE = "puzzle", "Puzzle attempt"
        ONBOARDING = "onboarding", "Onboarding"
        ADJUSTMENT = "adjustment", "Admin adjustment"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="rating_events"
    )
    delta = models.IntegerField()
    rating_after = models.IntegerField()
    reason = models.CharField(max_length=16, choices=Reason.choices)
    attempt = models.OneToOneField(
        "puzzles.Attempt",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rating_event",
    )
    classroom = models.ForeignKey(
        "classes.Classroom",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="rating_events",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.user} {self.delta:+d} -> {self.rating_after} ({self.reason})"
