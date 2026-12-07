import re

import chess
from rest_framework import serializers

from . import services
from .models import Attempt, Task

THEME_RE = re.compile(r"^[A-Za-z0-9]{1,40}$")


def player_color(fen):
    return "white" if chess.Board(fen).turn == chess.WHITE else "black"


class TaskSummarySerializer(serializers.ModelSerializer):
    """Public task data. Never includes the solution."""

    themes = serializers.SerializerMethodField()
    my_result = serializers.SerializerMethodField()

    class Meta:
        model = Task
        fields = ["id", "title", "difficulty", "themes", "source", "my_result"]

    def get_themes(self, task):
        return task.theme_list

    def get_my_result(self, task):
        # Filled by the view from one query: {task_id: "solved" | "failed" | "in_progress"}.
        return self.context.get("results", {}).get(task.id)


class TaskDetailSerializer(TaskSummarySerializer):
    player_color = serializers.SerializerMethodField()
    source_url = serializers.SerializerMethodField()

    class Meta(TaskSummarySerializer.Meta):
        fields = TaskSummarySerializer.Meta.fields + ["player_color", "source_url"]

    def get_themes(self, task):
        # Themes such as "mateIn2" are hints, so show them only after a finished attempt.
        if self.get_my_result(task) in ("solved", "failed"):
            return task.theme_list
        return []

    def get_player_color(self, task):
        return player_color(task.position_fen)

    def get_source_url(self, task):
        return task.source_url or None


class AttemptSerializer(serializers.ModelSerializer):
    fen = serializers.SerializerMethodField()

    class Meta:
        model = Attempt
        fields = ["id", "task", "status", "is_rated", "rating_delta", "fen", "created_at"]

    def get_fen(self, attempt):
        return services.current_fen(attempt)


class MoveSerializer(serializers.Serializer):
    uci = serializers.CharField(max_length=5, min_length=4)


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
