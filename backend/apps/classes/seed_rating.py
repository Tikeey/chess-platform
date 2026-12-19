"""Demo rating history for seed_demo: rated puzzle attempts spread over the last weeks.

Gives the students different ratings, makes most of them "active" (6.4) and tags part
of the events with a class, so the leaderboards and the class comparison show real
numbers. Rating changes go through the normal Elo formula and apply_change.
Idempotent: a student who already has puzzle rating events is skipped.
"""
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import F, Func
from django.utils import timezone

from apps.accounts.models import User
from apps.puzzles.models import Attempt, Task
from apps.rating import elo
from apps.rating.models import RatingEvent
from apps.rating.services import apply_change

from .models import Classroom, Membership

TACTICS = "Tactics for beginners"
ENDGAME = "Endgame essentials"
CLUB_A = "Chess club: group A"
CLUB_B = "Chess club: group B"

# username -> [(class title or None, days ago, solved)]
HISTORY = {
    "aigerim": [(TACTICS, 12, True), (TACTICS, 9, True), (CLUB_A, 6, True), (None, 5, False),
                (CLUB_A, 3, True), (None, 2, True), (CLUB_A, 1, True)],
    "dmitry": [(TACTICS, 11, True), (None, 8, False), (CLUB_A, 4, False), (CLUB_A, 2, True)],
    "sofia": [(TACTICS, 10, True), (ENDGAME, 7, True), (ENDGAME, 3, False), (None, 1, True)],
    # Only old attempts: an inactive member (not counted in class averages).
    "nurlan": [(ENDGAME, 40, True), (None, 35, False), (ENDGAME, 25, True)],
    "arman": [(CLUB_B, 9, True), (CLUB_B, 6, True), (None, 4, True), (CLUB_B, 2, False), (CLUB_B, 1, True)],
    "lena": [(CLUB_B, 8, False), (CLUB_B, 5, False), (None, 3, True)],
}


def _untried_task_near(user):
    return (
        Task.objects.filter(source=Task.Source.LICHESS)
        .exclude(attempts__user=user)
        .annotate(distance=Func(F("difficulty") - user.rating, function="ABS"))
        .order_by("distance", "id")
        .first()
    )


def _play(user, classroom, when, solved):
    """One rated attempt in the past: the same Elo formula and ledger as a real one."""
    task = _untried_task_near(user)
    if task is None:
        return
    delta = elo.rating_delta(user.rating, task.difficulty, solved, settings.RATING_K)
    attempt = Attempt.objects.create(
        user=user,
        task=task,
        is_rated=True,
        classroom=classroom,
        status=Attempt.Status.SOLVED if solved else Attempt.Status.FAILED,
        ply=1,
        rating_delta=delta,
        finished_at=when,
    )
    event = apply_change(
        user.id, delta, RatingEvent.Reason.PUZZLE, attempt=attempt,
        classroom_id=classroom and classroom.id,
    )
    Attempt.objects.filter(pk=attempt.pk).update(created_at=when - timedelta(minutes=2))
    RatingEvent.objects.filter(pk=event.pk).update(created_at=when)
    user.refresh_from_db()


def _demo_classes():
    titles = [TACTICS, ENDGAME, CLUB_A, CLUB_B]
    return {c.title: c for c in Classroom.objects.filter(title__in=titles)}


def seed_rating_history(stdout):
    classes = _demo_classes()
    now = timezone.now()
    for username, history in HISTORY.items():
        user = User.objects.get(username=username)
        if RatingEvent.objects.filter(user=user, reason=RatingEvent.Reason.PUZZLE).exists():
            continue
        for title, days_ago, solved in history:
            _play(user, classes.get(title), now - timedelta(days=days_ago, hours=2), solved)
        stdout.write(f"rating history: {username} -> {user.rating}")


# username -> new attempts for refresh_demo_activity. nurlan stays the inactive example.
RECENT = {
    "aigerim": [(CLUB_A, 3, True), (None, 1, True)],
    "dmitry": [(CLUB_A, 3, True), (TACTICS, 1, False)],
    "sofia": [(ENDGAME, 2, True), (TACTICS, 1, True)],
    "arman": [(CLUB_B, 3, False), (CLUB_B, 1, True)],
    "lena": [(CLUB_B, 2, True), (CLUB_B, 1, False)],
}


@transaction.atomic
def refresh_activity(stdout):
    """Add a few recent attempts for demo students (@demo.local) without one in the last
    week, so they count as active again. Only adds rows; real accounts are never touched."""
    classes = _demo_classes()
    now = timezone.now()
    for username, history in RECENT.items():
        user = User.objects.filter(username=username, email=f"{username}@demo.local").first()
        if user is None:
            continue
        recent = RatingEvent.objects.filter(
            user=user, reason=RatingEvent.Reason.PUZZLE, created_at__gte=now - timedelta(days=7)
        )
        if recent.exists():
            stdout.write(f"already active: {username}")
            continue
        joined = set(
            Membership.objects.filter(
                user=user, status=Membership.Status.APPROVED
            ).values_list("classroom_id", flat=True)
        )
        for title, days_ago, solved in history:
            classroom = classes.get(title)
            if classroom and classroom.id not in joined:
                classroom = None  # the class tag is for members only (6.4)
            _play(user, classroom, now - timedelta(days=days_ago, hours=2), solved)
        stdout.write(f"new activity: {username} -> {user.rating}")
