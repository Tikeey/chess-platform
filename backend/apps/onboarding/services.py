"""Onboarding rules (CLAUDE.md 6.1, decided 2026-12-15).

- Offered right after registration; the user may skip it and take it later from the
  profile, but only once and only before their first rated puzzle attempt.
- 3 test puzzles, one at random from each ONBOARDING_BANDS band. Only the first attempt
  at each counts; a failed one is a mistake. Test attempts are never Elo-rated.
- When all three are finished: rating changes by -ONBOARDING_PENALTY per mistake (from
  RATING_START, so 900..1500), written to the ledger with reason "onboarding".
- While the test is running, rated puzzles are blocked, so the result is always 900..1500.
- Without the test the level is unknown (`User.level` is None). The first rated puzzle closes
  the test ("calibrating"); after LEVEL_MIN_RATED rated puzzles the rating decides the level.
- The three puzzles can be solved in any order; the result is written once, after the last.
- The questionnaire (experience, one or more goals) is stored and only drives course recommendations.
"""
import random

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import OnboardingStatus, User
from apps.classes.models import Classroom
from apps.core.exceptions import Conflict
from apps.puzzles.models import Attempt, Task
from apps.rating.levels import BEGINNER, level_for
from apps.rating.models import RatingEvent
from apps.rating.services import apply_change

from .models import Goal, OnboardingTask, OnboardingTest

RECOMMENDED_COURSES = 3
# Words in a course title or description that match a goal.
GOAL_KEYWORDS = {Goal.TACTICS: "tactic", Goal.ENDGAME: "endgame", Goal.BASICS: "beginner"}


def can_start(user):
    return (
        user.onboarding in (OnboardingStatus.PENDING, OnboardingStatus.SKIPPED)
        and not OnboardingTest.objects.filter(user=user).exists()
        and not Attempt.objects.filter(user=user, is_rated=True).exists()
    )


def test_is_running(user):
    return OnboardingTest.objects.filter(
        user=user, status=OnboardingTest.Status.IN_PROGRESS
    ).exists()


def _pick_tasks(user):
    tried = Attempt.objects.filter(user=user).values("task_id")
    pool = Task.objects.filter(source=Task.Source.LICHESS).exclude(pk__in=tried)
    picked = []
    for low, high in settings.ONBOARDING_BANDS:
        ids = list(
            pool.filter(difficulty__gte=low, difficulty__lte=high)
            .exclude(pk__in=[t.pk for t in picked])
            .values_list("pk", flat=True)
        )
        if not ids:
            raise Conflict(code="onboarding_no_puzzles")
        picked.append(Task.objects.get(pk=random.choice(ids)))
    return picked


@transaction.atomic
def start(user, experience, goals):
    user = User.objects.select_for_update().get(pk=user.pk)
    existing = OnboardingTest.objects.filter(user=user).first()
    if existing and existing.status == OnboardingTest.Status.IN_PROGRESS:
        return existing
    if not can_start(user):
        raise Conflict(code="onboarding_unavailable")
    test = OnboardingTest.objects.create(user=user, experience=experience, goals=goals)
    for position, task in enumerate(_pick_tasks(user)):
        OnboardingTask.objects.create(test=test, task=task, position=position)
    return test


@transaction.atomic
def skip(user):
    user = User.objects.select_for_update().get(pk=user.pk)
    if user.onboarding != OnboardingStatus.PENDING:
        raise Conflict(code="onboarding_unavailable")
    if OnboardingTest.objects.filter(user=user).exists():
        raise Conflict(code="onboarding_in_progress")
    user.onboarding = OnboardingStatus.SKIPPED
    user.save(update_fields=["onboarding"])


def rated_attempt_started(user):
    """The caller holds the user lock. Elo still waits for a finished attempt."""
    if user.onboarding in (OnboardingStatus.PENDING, OnboardingStatus.SKIPPED):
        user.onboarding = OnboardingStatus.CALIBRATING
        user.save(update_fields=["onboarding"])


def open_test_task(user, task):
    """The not-yet-attempted test puzzle for this task, if the user's test is running."""
    return (
        OnboardingTask.objects.select_related("test")
        .filter(
            test__user=user,
            test__status=OnboardingTest.Status.IN_PROGRESS,
            task=task,
            attempt__isnull=True,
        )
        .first()
    )


def link_attempt(test_task, attempt):
    test_task.attempt = attempt
    test_task.save(update_fields=["attempt"])


def attempt_finished(attempt):
    """Called when any attempt finishes; completes the test after its third puzzle."""
    if attempt.is_rated:
        _calibrate(attempt.user_id)
        return
    test_task = OnboardingTask.objects.filter(attempt=attempt).select_related("test").first()
    if test_task is None:
        return
    test = OnboardingTest.objects.select_for_update().get(pk=test_task.test_id)
    if test.status != OnboardingTest.Status.IN_PROGRESS:
        return
    statuses = [
        t.attempt.status if t.attempt else None
        for t in test.test_tasks.select_related("attempt")
    ]
    if None in statuses or Attempt.Status.IN_PROGRESS in statuses:
        return
    mistakes = statuses.count(Attempt.Status.FAILED)
    event = apply_change(
        test.user_id, -settings.ONBOARDING_PENALTY * mistakes, RatingEvent.Reason.ONBOARDING
    )
    test.status = OnboardingTest.Status.COMPLETED
    test.mistakes = mistakes
    test.initial_rating = event.rating_after
    test.level = level_for(event.rating_after)
    test.finished_at = timezone.now()
    test.save()
    User.objects.filter(pk=test.user_id).update(onboarding=OnboardingStatus.DONE)


def _calibrate(user_id):
    user = User.objects.get(pk=user_id)
    if user.onboarding == OnboardingStatus.DONE:
        return
    rated = RatingEvent.objects.filter(user=user, reason=RatingEvent.Reason.PUZZLE).count()
    user.onboarding = (
        OnboardingStatus.DONE
        if rated >= settings.LEVEL_MIN_RATED
        else OnboardingStatus.CALIBRATING
    )
    user.save(update_fields=["onboarding"])


def recommended_courses(level, goals=()):
    """Courses for beginners while the level is unknown. Public courses for this level first,
    then those matching more of the goals."""
    level = level or BEGINNER
    keywords = [GOAL_KEYWORDS[goal] for goal in goals if goal in GOAL_KEYWORDS]

    def order(course):
        text = f"{course.title} {course.description}".lower()
        matches = sum(keyword in text for keyword in keywords)
        return (course.level != level, -matches, course.title.lower())

    courses = sorted(Classroom.objects.filter(type=Classroom.Type.PUBLIC), key=order)
    return courses[:RECOMMENDED_COURSES]
