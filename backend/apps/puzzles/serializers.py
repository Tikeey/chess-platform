import re

import chess
from rest_framework import serializers

from apps.accounts.models import User

from . import services
from .models import Attempt, Task

THEME_RE = re.compile(r"^[A-Za-z0-9]{1,40}$")


def player_color(fen):
    return "white" if chess.Board(fen).turn == chess.WHITE else "black"


class TaskSummarySerializer(serializers.ModelSerializer):
    """Public task data. Never includes the solution.

    Themes and the title of a Lichess puzzle ("Mate in 1 #abc12") are hints, so they stay
    hidden until the user has finished an attempt (6.3). Use `task_summaries` for lists.
    """

    title = serializers.SerializerMethodField()
    themes = serializers.SerializerMethodField()
    my_result = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "title", "difficulty", "themes", "source", "my_result"]

    def _finished(self, task):
        return self.get_my_result(task) in (Attempt.Status.SOLVED, Attempt.Status.FAILED)

    def get_title(self, task):
        hidden = task.source == Task.Source.LICHESS and not self._finished(task)
        if hidden and not self.context.get("show_titles"):
            return f"Puzzle #{task.source_id}"
        return task.title

    def get_themes(self, task):
        return task.theme_list if self._finished(task) or self.context.get("show_themes") else []

    def get_my_result(self, task):
        # Filled by the view from one query: {task_id: "solved" | "failed" | "in_progress"}.
        return self.context.get("results", {}).get(task.id)


def task_summaries(user, tasks, show_titles=False):
    """Tasks as `user` may see them in a list. Teachers pick puzzles, so they see everything."""
    staff = user.role != User.Role.STUDENT
    context = {
        "results": services.results_for(user, [task.id for task in tasks]),
        "show_titles": staff or show_titles,
        "show_themes": staff,
    }
    return TaskSummarySerializer(tasks, many=True, context=context).data


class TaskDetailSerializer(TaskSummarySerializer):
    """The puzzle page: hints stay hidden for everyone until an attempt is finished."""

    player_color = serializers.SerializerMethodField()
    source_url = serializers.SerializerMethodField()

    class Meta(TaskSummarySerializer.Meta):
        fields = TaskSummarySerializer.Meta.fields + [
            "player_color", "source_url", "position_fen",
        ]

    def get_player_color(self, task):
        return player_color(task.position_fen)

    def get_source_url(self, task):
        # The Lichess game shows the solution.
        return (task.source_url or None) if self._finished(task) else None


class AttemptSerializer(serializers.ModelSerializer):
    fen = serializers.SerializerMethodField()

    class Meta:
        model = Attempt
        fields = ["id", "task", "status", "is_rated", "rating_delta", "fen", "ply", "created_at"]

    def get_fen(self, attempt):
        return services.current_fen(attempt)


class MoveSerializer(serializers.Serializer):
    uci = serializers.CharField(max_length=5, min_length=4)
    expected_ply = serializers.IntegerField(min_value=0, required=False)


class TaskCreateSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    difficulty = serializers.IntegerField(min_value=400, max_value=3000)
    position_fen = serializers.CharField(max_length=100)
    solution = serializers.CharField(max_length=400)
    themes = serializers.CharField(max_length=400, required=False, allow_blank=True, default="")

    def validate_solution(self, value):
        return value.replace(",", " ").split()

    def validate_themes(self, value):
        themes = value.replace(",", " ").split()
        if not all(THEME_RE.match(theme) for theme in themes):
            raise serializers.ValidationError("invalid_theme", code="invalid_theme")
        return themes


class TaskManageSerializer(serializers.ModelSerializer):
    """For those who edit the puzzle (its author and admins): with the solution."""

    solution = serializers.SerializerMethodField()
    themes = serializers.SerializerMethodField()
    created_by = serializers.CharField(source="created_by.username", default=None, read_only=True)
    attempts_count = serializers.IntegerField(read_only=True, default=0)
    used_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Task
        fields = [
            "id", "title", "difficulty", "position_fen", "solution", "themes", "source",
            "source_id", "source_url", "created_by", "created_at", "attempts_count", "used_count",
        ]

    def get_solution(self, task):
        return task.solution_moves.split()

    def get_themes(self, task):
        return task.theme_list


class TaskUpdateSerializer(TaskCreateSerializer):
    """Same checks as TaskCreateSerializer; every field optional for PATCH."""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.required = False
