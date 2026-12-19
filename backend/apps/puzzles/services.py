"""Puzzle business rules: attempts, move checking and rating (CLAUDE.md 6.3, 6.4)."""
import random

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import F, Func
from django.utils import timezone
from rest_framework.exceptions import NotFound, ValidationError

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
    get_user_model().objects.select_for_update().filter(pk=user.pk).first()
    open_attempt = Attempt.objects.filter(
        user=user, task=task, status=Attempt.Status.IN_PROGRESS
    ).first()
    is_rated = open_attempt.is_rated if open_attempt else not unrated and counts_for_rating(user, task)
    if is_rated:
        _check_no_running_test(user)
    if open_attempt:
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
def play_move(user, attempt_id, uci):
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


@transaction.atomic
def create_task(user, *, title, difficulty, position_fen, solution, themes):
    """Create a teacher puzzle after checking the FEN and every move on the server."""
    try:
        fen, moves = chess_logic.validate_puzzle(position_fen, solution)
    except chess_logic.PuzzleError as error:
        field = "position_fen" if error.code == "invalid_fen" else "solution"
        raise ValidationError({field: [error.code]}, code=error.code) from None
    solution_moves = " ".join(moves)
    if Task.objects.filter(
        created_by=user, position_fen=fen, solution_moves=solution_moves
    ).exists():
        raise ValidationError({"position_fen": ["puzzle_duplicate"]}, code="puzzle_duplicate")
    return Task.objects.create(
        title=title,
        difficulty=difficulty,
        position_fen=fen,
        solution_moves=solution_moves,
        themes=" ".join(themes),
        source=Task.Source.TEACHER,
        created_by=user,
    )
