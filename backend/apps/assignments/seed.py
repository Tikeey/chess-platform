"""Demo assignments for seed_demo: one open, one past its due date with some results.

Runs after seed_classes. Due dates are relative to the time of seeding, so the demo
always has an upcoming and an overdue assignment. Idempotent: assignments are matched
by title, demo attempts are created only when the student has none for that puzzle.
"""
from datetime import timedelta

from django.utils import timezone

from apps.accounts.models import User
from apps.classes.models import Classroom
from apps.classes.seed import PRIVATE_CLASS, pick_tasks
from apps.puzzles.models import Attempt

from .models import Assignment
from .services import set_tasks

# title, description, days until due (negative = overdue), theme, min rating, max rating, count
ASSIGNMENTS = [
    (
        "Homework 1: forks",
        "Solve these fork puzzles before Friday's session. Take your time: "
        "only the first try changes your rating.",
        5, "fork", 900, 1400, 4,
    ),
    (
        "Homework 0: mate in one",
        "Warm-up from the first session.",
        -2, "mateIn1", 600, 1100, 3,
    ),
]

# Results for the overdue assignment: (username, puzzle index, status, days after due date)
DEMO_RESULTS = [
    ("aigerim", 0, Attempt.Status.SOLVED, -3),
    ("aigerim", 1, Attempt.Status.SOLVED, 1),  # solved after the due date: late
    ("dmitry", 0, Attempt.Status.FAILED, -1),
]


def seed_assignments(stdout):
    owner_name, title = PRIVATE_CLASS[0], PRIVATE_CLASS[1]
    teacher = User.objects.get(username=owner_name)
    group = Classroom.objects.get(title=title, owner=teacher)
    now = timezone.now()
    saved = {}
    for name, description, days, theme, low, high, count in ASSIGNMENTS:
        assignment, _ = Assignment.objects.update_or_create(
            classroom=group,
            title=name,
            defaults={
                "description": description,
                "due_at": now + timedelta(days=days),
                "created_by": teacher,
            },
        )
        tasks = pick_tasks(theme, low, high, count)
        set_tasks(assignment, tasks)
        saved[name] = (assignment, tasks)
        stdout.write(f"assignment: {name}")

    overdue, tasks = saved[ASSIGNMENTS[1][0]]
    for username, index, status, days in DEMO_RESULTS:
        user = User.objects.get(username=username)
        task = tasks[index]
        if Attempt.objects.filter(user=user, task=task).exists():
            continue
        when = overdue.due_at + timedelta(days=days)
        # Unrated, so the demo rating ledger stays consistent (no RatingEvent needed).
        attempt = Attempt.objects.create(
            user=user, task=task, status=status, is_rated=False, finished_at=when
        )
        Attempt.objects.filter(pk=attempt.pk).update(created_at=when - timedelta(minutes=3))
