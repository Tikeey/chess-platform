from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.generics import ListCreateAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsTeacherOrAdmin

from . import services
from .models import Attempt, Task
from .serializers import (
    AttemptSerializer,
    MoveSerializer,
    TaskCreateSerializer,
    TaskDetailSerializer,
    TaskSummarySerializer,
)

RESULT_ORDER = {"in_progress": 0, "failed": 1, "solved": 2}


def results_for(user, task_ids):
    """The user's best result per task: solved > failed > in_progress."""
    results = {}
    for task_id, result in Attempt.objects.filter(user=user, task_id__in=task_ids).values_list(
        "task_id", "status"
    ):
        if RESULT_ORDER[result] >= RESULT_ORDER.get(results.get(task_id), -1):
            results[task_id] = result
    return results


class TaskPagination(PageNumberPagination):
    page_size = 20


class TaskListView(ListCreateAPIView):
    """GET: list puzzles (`?q=&min_rating=&max_rating=&status=new|solved|failed`).
    POST: a teacher or admin creates a puzzle."""

    pagination_class = TaskPagination
    serializer_class = TaskSummarySerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsTeacherOrAdmin()]
        return [IsAuthenticated()]

    def get_queryset(self):
        params = self.request.query_params
        queryset = Task.objects.all()
        query = params.get("q", "").strip()
        if query:
            # Used by the lesson editor's puzzle picker: title, theme or Lichess id.
            queryset = queryset.filter(
                Q(title__icontains=query) | Q(themes__icontains=query) | Q(source_id__iexact=query)
            )
        for param, lookup in (("min_rating", "difficulty__gte"), ("max_rating", "difficulty__lte")):
            value = params.get(param, "")
            if value.isdigit():
                queryset = queryset.filter(**{lookup: int(value)})
        user = self.request.user
        result = params.get("status")
        if result == "new":
            queryset = queryset.exclude(attempts__user=user)
        elif result == "solved":
            queryset = queryset.filter(attempts__user=user, attempts__status="solved")
        elif result == "failed":
            # Tried and never solved.
            queryset = queryset.filter(attempts__user=user, attempts__status="failed").exclude(
                attempts__user=user, attempts__status="solved"
            )
        return queryset.distinct()

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        context = {"results": results_for(request.user, [task.id for task in page])}
        return self.get_paginated_response(TaskSummarySerializer(page, many=True, context=context).data)

    def create(self, request, *args, **kwargs):
        serializer = TaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        task = services.create_task(request.user, **serializer.validated_data)
        return Response(TaskDetailSerializer(task).data, status=status.HTTP_201_CREATED)


class TaskDetailView(APIView):
    def get(self, request, pk):
        task = get_object_or_404(Task, pk=pk)
        context = {"results": results_for(request.user, [task.id])}
        return Response(TaskDetailSerializer(task, context=context).data)


class NextTaskView(APIView):
    """A new puzzle near the user's rating, or {"task": null} when all are tried."""

    def get(self, request):
        task = services.pick_next_task(request.user)
        return Response({"task": TaskSummarySerializer(task).data if task else None})


class StartAttemptView(APIView):
    def post(self, request, pk):
        task = get_object_or_404(Task, pk=pk)
        # Imported here: the classes app already depends on puzzles.
        from apps.classes.services import context_class
        from apps.onboarding.services import link_attempt, open_test_task

        # A test puzzle of a running placement test is always a test attempt (6.1),
        # wherever it was opened from.
        test_task = open_test_task(request.user, task)
        if test_task:
            with transaction.atomic():
                attempt = services.start_attempt(request.user, task, unrated=True)
                link_attempt(test_task, attempt)
            return Response(AttemptSerializer(attempt).data)
        classroom = context_class(
            request.user, task, request.data.get("lesson"), request.data.get("assignment")
        )
        attempt = services.start_attempt(request.user, task, classroom)
        return Response(AttemptSerializer(attempt).data)


class AttemptMoveView(APIView):
    def post(self, request, pk):
        serializer = MoveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        attempt, correct, reply = services.play_move(
            request.user, pk, serializer.validated_data["uci"]
        )
        request.user.refresh_from_db(fields=["rating"])
        return Response(
            {
                "correct": correct,
                "reply": reply,
                "attempt": AttemptSerializer(attempt).data,
                "rating": request.user.rating,
            }
        )
