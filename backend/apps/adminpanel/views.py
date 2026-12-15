from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.permissions import IsPlatformAdmin
from apps.classes.models import Classroom, Lesson, Membership
from apps.puzzles.models import Task

from . import services
from .serializers import (
    AdminClassSerializer,
    AdminLessonSerializer,
    AdminTaskSerializer,
    AdminTaskWriteSerializer,
    AdminUserSerializer,
    AdminUserWriteSerializer,
)


class AdminPagination(PageNumberPagination):
    page_size = 20


class AdminView(APIView):
    permission_classes = [IsPlatformAdmin]

    def choice(self, name, choices):
        value = self.request.query_params.get(name, "")
        if value and value not in choices:
            raise ValidationError({name: ["invalid_choice"]})
        return value

    def paginated(self, queryset, serializer_class):
        paginator = AdminPagination()
        page = paginator.paginate_queryset(queryset, self.request, view=self)
        return paginator.get_paginated_response(serializer_class(page, many=True).data)


class StatsView(AdminView):
    def get(self, request):
        return Response(services.stats())


def users_queryset():
    return User.objects.annotate(
        owned_classes_count=Count("owned_classes", distinct=True),
        attempts_count=Count("attempts", distinct=True),
    ).order_by("username")


class UserListView(AdminView):
    """GET ?q=&role=&page= · POST: create a user with any role."""

    def get(self, request):
        queryset = services.search_filter(users_queryset(), request.query_params.get("q"), "username", "email")
        role = self.choice("role", User.Role.values)
        if role:
            queryset = queryset.filter(role=role)
        return self.paginated(queryset, AdminUserSerializer)

    def post(self, request):
        serializer = AdminUserWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = services.create_user(request.user, **serializer.validated_data)
        return Response(
            AdminUserSerializer(users_queryset().get(pk=user.pk)).data, status=status.HTTP_201_CREATED
        )


class UserDetailView(AdminView):
    def get(self, request, pk):
        return Response(AdminUserSerializer(get_object_or_404(users_queryset(), pk=pk)).data)

    def patch(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        serializer = AdminUserWriteSerializer(user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        services.update_user(request.user, user, **serializer.validated_data)
        return Response(AdminUserSerializer(users_queryset().get(pk=pk)).data)

    def delete(self, request, pk):
        services.delete_user(request.user, get_object_or_404(User, pk=pk))
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClassListView(AdminView):
    """Every class, private ones included. Create, edit and delete use /api/classes/."""

    def get(self, request):
        queryset = Classroom.objects.select_related("owner").annotate(
            members_count=Count(
                "memberships", filter=Q(memberships__status=Membership.Status.APPROVED), distinct=True
            ),
            pending_count=Count(
                "memberships", filter=Q(memberships__status=Membership.Status.PENDING), distinct=True
            ),
            lessons_count=Count("lessons", distinct=True),
        )
        queryset = services.search_filter(
            queryset, request.query_params.get("q"), "title", "description", "owner__username"
        )
        kind = self.choice("type", Classroom.Type.values)
        if kind:
            queryset = queryset.filter(type=kind)
        return self.paginated(queryset.order_by("title", "id"), AdminClassSerializer)


class LessonListView(AdminView):
    """Every lesson. Create, edit and delete use /api/classes/<id>/lessons/ and /api/lessons/."""

    def get(self, request):
        queryset = Lesson.objects.select_related("classroom").annotate(
            tasks_count=Count("lesson_tasks", distinct=True)
        )
        queryset = services.search_filter(
            queryset, request.query_params.get("q"), "title", "classroom__title"
        )
        classroom = request.query_params.get("class", "")
        if classroom.isdigit():
            queryset = queryset.filter(classroom_id=int(classroom))
        return self.paginated(
            queryset.order_by("classroom__title", "level_no", "position", "id"), AdminLessonSerializer
        )


def tasks_queryset():
    return Task.objects.select_related("created_by").annotate(
        attempts_count=Count("attempts", distinct=True),
        used_count=Count("lesson_tasks", distinct=True) + Count("assignment_tasks", distinct=True),
    )


class TaskListView(AdminView):
    """GET ?q=&source=&page=. Create uses POST /api/puzzles/."""

    def get(self, request):
        queryset = services.search_filter(
            tasks_queryset(), request.query_params.get("q"), "title", "themes", "source_id"
        )
        source = self.choice("source", Task.Source.values)
        if source:
            queryset = queryset.filter(source=source)
        return self.paginated(queryset.order_by("difficulty", "id"), AdminTaskSerializer)


class TaskDetailView(AdminView):
    def get(self, request, pk):
        return Response(AdminTaskSerializer(get_object_or_404(tasks_queryset(), pk=pk)).data)

    def patch(self, request, pk):
        task = get_object_or_404(Task, pk=pk)
        serializer = AdminTaskWriteSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        services.update_task(task, **serializer.validated_data)
        return Response(AdminTaskSerializer(tasks_queryset().get(pk=pk)).data)

    def delete(self, request, pk):
        services.delete_task(get_object_or_404(Task, pk=pk))
        return Response(status=status.HTTP_204_NO_CONTENT)
