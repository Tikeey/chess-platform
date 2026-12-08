from django.utils import timezone
from rest_framework import serializers

from apps.puzzles.models import Task

from .models import Assignment

MAX_ASSIGNMENT_TASKS = 20


class AssignmentWriteSerializer(serializers.ModelSerializer):
    task_ids = serializers.ListField(child=serializers.IntegerField(min_value=1), required=False)

    class Meta:
        model = Assignment
        fields = ["title", "description", "due_at", "task_ids"]
        extra_kwargs = {"description": {"required": False}}

    def validate_due_at(self, value):
        unchanged = self.instance is not None and self.instance.due_at == value
        if not unchanged and value <= timezone.now():
            raise serializers.ValidationError("due_in_past", code="due_in_past")
        return value

    def validate_task_ids(self, value):
        unique = list(dict.fromkeys(value))
        if not unique:
            raise serializers.ValidationError("assignment_needs_tasks", code="assignment_needs_tasks")
        if len(unique) > MAX_ASSIGNMENT_TASKS:
            raise serializers.ValidationError("too_many_tasks", code="too_many_tasks")
        tasks = Task.objects.in_bulk(unique)
        if len(tasks) != len(unique):
            raise serializers.ValidationError("unknown_task", code="unknown_task")
        return [tasks[pk] for pk in unique]

    def validate(self, attrs):
        if "task_ids" in attrs:
            attrs["tasks"] = attrs.pop("task_ids")
        elif self.instance is None:
            raise serializers.ValidationError(
                {"task_ids": ["assignment_needs_tasks"]}, code="assignment_needs_tasks"
            )
        return attrs
