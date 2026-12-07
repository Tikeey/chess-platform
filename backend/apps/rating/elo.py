"""Elo formula for puzzle attempts (CLAUDE.md 6.4). Pure functions, no database."""


def expected_score(user_rating, task_rating):
    """Probability that the user solves a task of the given rating."""
    return 1 / (1 + 10 ** ((task_rating - user_rating) / 400))


def rating_delta(user_rating, task_rating, solved, k):
    """Rating change after a rated attempt, rounded to an integer.

    Solved: k * (1 - E). Failed: k * (0 - E). Task ratings never change.
    """
    score = 1 if solved else 0
    return round(k * (score - expected_score(user_rating, task_rating)))
