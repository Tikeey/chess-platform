from django.db.models import Count, Q
from rest_framework import serializers

from apps.accounts.models import User
from apps.puzzles.models import Task
from apps.puzzles.serializers import task_summaries

from . import leaderboard, services
from .models import Classroom, Lesson, Membership

MAX_LESSON_TASKS = 20


class UserNameSerializer(serializers.ModelSerializer):
    """Only what other users may see: no email."""

    class Meta:
        model = User
        fields = ["id", "username"]


class MemberUserSerializer(serializers.ModelSerializer):
    """A member as the class owner sees them: the level helps to decide on a request."""

    level = serializers.CharField(read_only=True)

    class Meta:
        model = User
        fields = ["id", "username", "rating", "level"]


def with_counts(queryset):
    return queryset.select_related("owner").annotate(
        members_count=Count(
            "memberships", filter=Q(memberships__status=Membership.Status.APPROVED), distinct=True
        ),
        pending_count=Count(
            "memberships", filter=Q(memberships__status=Membership.Status.PENDING), distinct=True
        ),
        lessons_count=Count("lessons", distinct=True),
    )


def classrooms_data(user, queryset):
    """The cards of several classes as `user` sees them, with a fixed number of queries."""
    from apps.accounts.services import needs_premium

    # Explicit order: Django drops Meta.ordering in queries with GROUP BY.
    classrooms = list(with_counts(queryset).order_by("title", "id"))
    context = {
        "user": user,
        "needs_premium": needs_premium(user),
        "memberships": {
            membership.classroom_id: membership
            for membership in Membership.objects.filter(user=user, classroom__in=classrooms)
        },
        "stats": leaderboard.class_stats([classroom.id for classroom in classrooms]),
    }
    return ClassroomSerializer(classrooms, many=True, context=context).data


class ClassroomSerializer(serializers.ModelSerializer):
    """The card of a class. Every logged-in user may see it, so nothing from inside a
    private class belongs here; build it with `classrooms_data`."""

    owner = UserNameSerializer(read_only=True)
    members_count = serializers.IntegerField(read_only=True, default=0)
    lessons_count = serializers.IntegerField(read_only=True, default=0)
    my_status = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    join_code = serializers.SerializerMethodField()
    can_open = serializers.SerializerMethodField()
    premium_required = serializers.SerializerMethodField()
    retry_at = serializers.SerializerMethodField()
    pending_count = serializers.SerializerMethodField()
    average_rating = serializers.SerializerMethodField()

    class Meta:
        model = Classroom
        fields = [
            "id", "title", "description", "type", "level", "owner", "join_code",
            "members_count", "lessons_count", "average_rating", "my_status", "can_open",
            "premium_required", "retry_at", "can_manage", "pending_count", "created_at",
        ]

    def get_my_status(self, classroom):
        if classroom.owner_id == self.context["user"].pk:
            return "owner"
        membership = self.context["memberships"].get(classroom.id)
        return membership.status if membership else None

    def get_can_manage(self, classroom):
        return services.can_manage(self.context["user"], classroom)

    def get_join_code(self, classroom):
        # Only the people who invite students see the code.
        return classroom.join_code if self.get_can_manage(classroom) else None

    def get_can_open(self, classroom):
        """False: only the card is visible (a private class the user is not a member of)."""
        return (
            classroom.is_public
            or self.get_can_manage(classroom)
            or self.get_my_status(classroom) == Membership.Status.APPROVED
        )

    def get_premium_required(self, classroom):
        """The user has to upgrade before asking to join this class (6.9)."""
        return (
            self.context["needs_premium"]
            and not self.get_can_open(classroom)
            and self.get_my_status(classroom) != Membership.Status.PENDING
        )

    def get_retry_at(self, classroom):
        membership = self.context["memberships"].get(classroom.id)
        return services.retry_at(membership) if membership else None

    def get_pending_count(self, classroom):
        return classroom.pending_count if self.get_can_manage(classroom) else None

    def get_average_rating(self, classroom):
        return self.context["stats"][classroom.id]["average_rating"]


class ClassroomWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Classroom
        fields = ["title", "description", "type", "level"]
        extra_kwargs = {"level": {"required": False}, "description": {"required": False}}


class MembershipSerializer(serializers.ModelSerializer):
    user = MemberUserSerializer(read_only=True)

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
        return self.context.get("progress", {}).get(lesson.id, False)


class LessonDetailSerializer(serializers.ModelSerializer):
    classroom = serializers.SerializerMethodField()
    tasks = serializers.SerializerMethodField()
    done = serializers.SerializerMethodField()
    can_manage = serializers.SerializerMethodField()
    previous_id = serializers.SerializerMethodField()
    next_id = serializers.SerializerMethodField()

    class Meta:
        model = Lesson
        fields = [
            "id", "title", "content", "level_no", "position", "classroom", "tasks",
            "done", "can_manage", "previous_id", "next_id",
        ]

    def _user(self):
        return self.context["request"].user

    def get_classroom(self, lesson):
        classroom = lesson.classroom
        return {"id": classroom.id, "title": classroom.title, "type": classroom.type}

    def get_tasks(self, lesson):
        tasks = [link.task for link in lesson.lesson_tasks.select_related("task")]
        return task_summaries(self._user(), tasks)

    def get_done(self, lesson):
        return services.lesson_progress(self._user(), [lesson])[lesson.id]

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
