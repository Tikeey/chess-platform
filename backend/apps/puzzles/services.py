"""Puzzle business rules: attempts, move checking and rating (CLAUDE.md 6.3, 6.4)."""
import random

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models.deletion import ProtectedError
from django.db.models import Count, F, Func, Q
from django.utils import timezone
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from apps.core.exceptions import Conflict
from apps.rating import elo
from apps.rating.models import RatingEvent
from apps.rating.services import apply_change

from . import chess_logic
from .models import Attempt, Task


@transaction.atomic
def start_attempt(user, task, classroom=None, unrated=False):
    """Resume the open attempt at this task, or start a new one.

    Resuming (instead of restarting) means reloading the page cannot undo a mistake
    or reset a rated attempt. The client calls this with the first move, not when a
    puzzle is opened: looking at a puzzle is not an attempt.
    `classroom` tags a new attempt with the class it was opened from (6.4).
    `unrated` is for onboarding test puzzles, which never go through Elo (6.1).
    """
    # Serialize concurrent starts by the same user.
    user = get_user_model().objects.select_for_update().get(pk=user.pk)
    open_attempt = Attempt.objects.filter(
        user=user, task=task, status=Attempt.Status.IN_PROGRESS
    ).first()
    is_rated = open_attempt.is_rated if open_attempt else not unrated and counts_for_rating(user, task)
    if is_rated:
        _check_no_running_test(user)
        from apps.onboarding.services import rated_attempt_started

        rated_attempt_started(user)
    if open_attempt:
        open_attempt.user = user
        return open_attempt
    return Attempt.objects.create(user=user, task=task, is_rated=is_rated, classroom=classroom)


def counts_for_rating(user, task):
    """Only the first attempt at a Lichess puzzle is rated. A teacher sets the difficulty
    of their own puzzle by hand, so it would be an easy way to give out rating points."""
    return (
        task.source == Task.Source.LICHESS
        and not Attempt.objects.filter(user=user, task=task).exists()
    )


def _check_no_running_test(user):
    # The placement test sets the starting rating (6.1): nothing rated until it is finished.
    from apps.onboarding.services import test_is_running

    if test_is_running(user):
        raise Conflict(code="onboarding_in_progress")


def _finish(attempt, solved):
    attempt.status = Attempt.Status.SOLVED if solved else Attempt.Status.FAILED
    attempt.finished_at = timezone.now()
    if attempt.is_rated:
        user = get_user_model().objects.select_for_update().get(pk=attempt.user_id)
        delta = elo.rating_delta(user.rating, attempt.task.difficulty, solved, settings.RATING_K)
        attempt.rating_delta = delta
        attempt.save()
        apply_change(
            user.pk,
            delta,
            RatingEvent.Reason.PUZZLE,
            attempt=attempt,
            classroom_id=attempt.classroom_id,
        )
    else:
        attempt.save()
    # Imported here: the onboarding app depends on puzzles.
    from apps.onboarding.services import attempt_finished

    attempt_finished(attempt)


@transaction.atomic
def play_move(user, attempt_id, uci, expected_ply=None):
    """Check one student move. Returns (attempt, correct, reply_uci_or_None).

    The first wrong move fails the attempt. After a correct move the server plays
    the opponent's reply from the stored solution.
    """
    attempt = (
        Attempt.objects.select_for_update()
        .select_related("task")
        .filter(pk=attempt_id, user=user)
        .first()
    )
    if attempt is None:
        raise NotFound()
    if attempt.status != Attempt.Status.IN_PROGRESS:
        raise Conflict(code="attempt_finished")
    if expected_ply is not None and expected_ply != attempt.ply:
        raise Conflict(code="position_changed")
    if attempt.is_rated:
        _check_no_running_test(user)

    solution = attempt.task.solution
    board = chess_logic.board_at(attempt.task, attempt.ply)
    try:
        move, correct = chess_logic.check_move(board, solution[attempt.ply], uci)
    except chess_logic.PuzzleError as error:
        raise ValidationError({"uci": [error.code]}, code=error.code) from None

    if not correct:
        _finish(attempt, solved=False)
        return attempt, False, None

    board.push(move)
    attempt.ply += 1
    if board.is_checkmate() or attempt.ply >= len(solution):
        _finish(attempt, solved=True)
        return attempt, True, None

    reply = solution[attempt.ply]
    attempt.ply += 1
    attempt.save(update_fields=["ply"])
    return attempt, True, reply


RESULT_ORDER = {
    Attempt.Status.IN_PROGRESS: 0,
    Attempt.Status.FAILED: 1,
    Attempt.Status.SOLVED: 2,
}


def results_for(user, task_ids):
    """{task_id: the user's best result}: solved > failed > in_progress."""
    results = {}
    for task_id, result in Attempt.objects.filter(user=user, task_id__in=task_ids).values_list(
        "task_id", "status"
    ):
        if RESULT_ORDER[result] >= RESULT_ORDER.get(results.get(task_id), -1):
            results[task_id] = result
    return results


def current_fen(attempt):
    return chess_logic.board_at(attempt.task, attempt.ply).fen()


def pick_next_task(user):
    """A rated (Lichess) task the user has not tried yet, close to their rating
    (random among the closest)."""
    candidates = list(
        Task.objects.filter(source=Task.Source.LICHESS)
        .exclude(attempts__user=user)
        .annotate(distance=Func(F("difficulty") - user.rating, function="ABS"))
        .order_by("distance", "id")
        .values_list("pk", flat=True)[: settings.PUZZLE_NEXT_POOL]
    )
    if not candidates:
        return None
    return Task.objects.get(pk=random.choice(candidates))


def next_in_set(user, task_ids, after):
    """The next puzzle of a lesson or an assignment after puzzle `after`: the first one
    still not solved, going round to the beginning. Returns (task or None, all_solved)."""
    solved = set(
        Attempt.objects.filter(
            user=user, task_id__in=task_ids, status=Attempt.Status.SOLVED
        ).values_list("task_id", flat=True)
    )
    start = task_ids.index(after) + 1 if after in task_ids else 0
    for task_id in task_ids[start:] + task_ids[:start]:
        if task_id not in solved and task_id != after:
            return Task.objects.get(pk=task_id), False
    return None, set(task_ids) <= solved


# --- the solution ---

SOLUTION_AVAILABLE = "available"
SOLUTION_IN_ASSIGNMENT = "in_assignment"


def solution_state(user, task):
    """May the user see the solution? After solving the puzzle: always. After a failed
    attempt: yes, unless it is homework that can still be handed in on time (then it would
    be enough to fail once and copy the answer). Otherwise None: try it first."""
    if task.created_by_id == user.pk:
        return SOLUTION_AVAILABLE
    statuses = set(Attempt.objects.filter(user=user, task=task).values_list("status", flat=True))
    if Attempt.Status.SOLVED in statuses:
        return SOLUTION_AVAILABLE
    if Attempt.Status.FAILED not in statuses:
        return None
    homework = task.assignments.filter(
        due_at__gt=timezone.now(),
        classroom__memberships__user=user,
        classroom__memberships__status="approved",
    )
    return SOLUTION_IN_ASSIGNMENT if homework.exists() else SOLUTION_AVAILABLE


def get_solution(user, task):
    if solution_state(user, task) != SOLUTION_AVAILABLE:
        raise PermissionDenied(code="solution_locked")
    return chess_logic.solution_steps(task)


# --- creating and editing puzzles ---


@transaction.atomic
def create_task(user, *, title, difficulty, position_fen, solution, themes):
    """Create a teacher puzzle after checking the FEN and every move on the server."""
    try:
        fen, moves = chess_logic.validate_puzzle(position_fen, solution)
    except chess_logic.PuzzleError as error:
        field = "position_fen" if error.code == "invalid_fen" else "solution"
        raise ValidationError({field: [error.code]}, code=error.code) from None
    solution_moves = " ".join(moves)
    _check_not_duplicate(user.pk, fen, solution_moves)
    return Task.objects.create(
        title=title,
        difficulty=difficulty,
        position_fen=fen,
        solution_moves=solution_moves,
        themes=" ".join(themes),
        source=Task.Source.TEACHER,
        created_by=user,
    )


def _check_not_duplicate(author_id, fen, solution_moves, task=None):
    if author_id is None:
        return
    same = Task.objects.filter(created_by=author_id, position_fen=fen, solution_moves=solution_moves)
    if task is not None:
        same = same.exclude(pk=task.pk)
    if same.exists():
        raise ValidationError({"position_fen": ["puzzle_duplicate"]}, code="puzzle_duplicate")


# The author trying their own puzzle does not count as usage (such attempts are unrated).
OTHERS = Q(attempts__created_at__isnull=False) & (
    Q(created_by__isnull=True) | ~Q(attempts__user=F("created_by"))
)


def managed_tasks():
    """Puzzles with usage counts, for the people who edit them."""
    return Task.objects.select_related("created_by").annotate(
        attempts_count=Count("attempts", filter=OTHERS, distinct=True),
        used_count=(
            Count("lesson_tasks", distinct=True)
            + Count("assignment_tasks", distinct=True)
            + Count("placement_tasks", distinct=True)
        ),
    )


def _others_attempts(task):
    return task.attempts.exclude(user=task.created_by_id)


@transaction.atomic
def update_task(task, *, position_fen=None, solution=None, themes=None, **data):
    if position_fen is not None or solution is not None:
        fen = position_fen if position_fen is not None else task.position_fen
        moves = solution if solution is not None else task.solution
        if fen != task.position_fen or moves != task.solution:
            if _others_attempts(task).exists():
                # Old attempts and their rating were earned on the old position.
                raise Conflict(code="puzzle_has_attempts")
            try:
                fen, moves = chess_logic.validate_puzzle(fen, moves)
            except chess_logic.PuzzleError as error:
                field = "position_fen" if error.code == "invalid_fen" else "solution"
                raise ValidationError({field: [error.code]}, code=error.code) from None
            _check_not_duplicate(task.created_by_id, fen, " ".join(moves), task)
            # Only the author's own tries are left; they belong to the old position.
            task.attempts.all().delete()
            task.position_fen = fen
            task.solution_moves = " ".join(moves)
    if themes is not None:
        task.themes = " ".join(themes)
    for field, value in data.items():
        setattr(task, field, value)
    task.save()
    return task


def delete_task(task):
    if _others_attempts(task).exists() or task.lesson_tasks.exists() or task.assignment_tasks.exists():
        # Attempts carry rating history; lessons and assignments would lose a puzzle.
        raise Conflict(code="puzzle_in_use")
    try:
        task.delete()
    except ProtectedError:
        # A placement test needs every selected puzzle, even before the first move.
        raise Conflict(code="puzzle_in_use") from None
