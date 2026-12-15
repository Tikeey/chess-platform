from django.db.models import Count, Q
from rest_framework import serializers

from apps.accounts.models import User
from apps.puzzles.models import Task
from apps.puzzles.serializers import TaskSummarySerializer

from . import services
from .models import Classroom, Lesson, Membership

MAX_LESSON_TASKS = 20


class UserNameSerializer(serializers.ModelSerializer):
    """Only what other users may see: no email."""

    class Meta:
        model = User
        fields = ["id", "username"]


def with_counts(queryset):
    return queryset.select_related("owner").annotate(
        members_count=Count(
            "memberships", filter=Q(memberships__status=Membership.Status.APPROVED), distinct=True
        ),
        lessons_count=Count("lessons", distinct=True),
    )


class ClassroomSerializer(serializers.ModelSerializer):
    owner = UserNameSerializer(read_only=True)
    members_count = serializers.IntegerField(read_only=True, default=0)
    lessons_count = serializers.IntegerField(read_only=True, default=0)
    my_status = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    join_code = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = [
            "id", "title", "description", "type", "level", "owner", "join_code",
            "members_count", "lessons_count", "my_status", "can_manage", "created_at",
        ]

    def _user(self):
        return self.context["request"].user

    def get_my_status(self, classroom):
        statuses = self.context.get("statuses")
        if statuses is not None:
            return "owner" if classroom.owner_id == self._user().pk else statuses.get(classroom.id)
        return services.membership_status(self._user(), classroom)

    def get_can_manage(self, classroom):
        return services.can_manage(self._user(), classroom)

    def get_join_code(self, classroom):
        # Only the people who invite students see the code.
        return classroom.join_code if services.can_manage(self._user(), classroom) else None


class ClassroomWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Classroom
        fields = ["title", "description", "type", "level"]
        extra_kwargs = {"level": {"required": False}, "description": {"required": False}}


class JoinPreviewSerializer(serializers.ModelSerializer):
    """What a student sees before joining a private class by code."""

    owner = UserNameSerializer(read_only=True)
    my_status = serializers.SerializerMethodField()
    premium_required = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = ["id", "title", "description", "owner", "my_status", "premium_required"]

    def get_my_status(self, classroom):
        return services.membership_status(self.context["request"].user, classroom)

    def get_premium_required(self, classroom):
        from apps.accounts.services import needs_premium

        return needs_premium(self.context["request"].user)


class MembershipSerializer(serializers.ModelSerializer):
    user = UserNameSerializer(read_only=True)

    class Meta:
        model = Membership
        fields = ["id", "user", "status", "created_at", "decided_at"]


class LessonListSerializer(serializers.ModelSerializer):
    tasks_count = serializers.IntegerField(read_only=True)
    done = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = ["id", "title", "level_no", "position", "tasks_count", "done"]

    def get_done(self, lesson):
        # None when the lesson has no puzzles (nothing to complete).
        return self.context.get("progress", {}).get(lesson.id)


class LessonDetailSerializer(serializers.ModelSerializer):
    classroom = serializers.SerializerMethodField()
    tasks = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    previous_id = serializers.SerializerMethodField()
    next_id = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = [
            "id", "title", "content", "level_no", "position", "classroom", "tasks",
            "can_manage", "previous_id", "next_id",
        ]

    def _user(self):
        return self.context["request"].user

    def get_classroom(self, lesson):
        classroom = lesson.classroom
        return {"id": classroom.id, "title": classroom.title, "type": classroom.type}

    def get_tasks(self, lesson):
        tasks = [link.task for link in lesson.lesson_tasks.select_related("task")]
        solved = services.solved_task_ids(self._user(), [task.id for task in tasks])
        # A lesson only needs "solved or not"; the puzzle page shows the rest.
        results = {task_id: "solved" for task_id in solved}
        return TaskSummarySerializer(tasks, many=True, context={"results": results}).data

    def get_can_manage(self, lesson):
        return services.can_manage(self._user(), lesson.classroom)

    def _neighbours(self, lesson):
        if not hasattr(self, "_ids"):
            self._ids = list(lesson.classroom.lessons.values_list("id", flat=True))
        index = self._ids.index(lesson.id)
        previous = self._ids[index - 1] if index > 0 else None
        following = self._ids[index + 1] if index + 1 < len(self._ids) else None
        return previous, following

    def get_previous_id(self, lesson):
        return self._neighbours(lesson)[0]

    def get_next_id(self, lesson):
        return self._neighbours(lesson)[1]


class LessonWriteSerializer(serializers.ModelSerializer):
    task_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        max_length=MAX_LESSON_TASKS,
    )

    class Meta:
        model = Lesson
        fields = ["title", "content", "level_no", "position", "task_ids"]
        extra_kwargs = {
            "content": {"required": False},
            "level_no": {"required": False, "min_value": 1, "max_value": 20},
            "position": {"required": False},
        }

    def validate_task_ids(self, value):
        unique = list(dict.fromkeys(value))
        tasks = Task.objects.in_bulk(unique)
        if len(tasks) != len(unique):
            raise serializers.ValidationError("unknown_task", code="unknown_task")
        return [tasks[pk] for pk in unique]

    def validate(self, attrs):
        if "task_ids" in attrs:
            attrs["tasks"] = attrs.pop("task_ids")
        return attrs
