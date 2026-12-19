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
    TaskManageSerializer,
    TaskUpdateSerializer,
    task_summaries,
)


def task_detail(user, task):
    """The puzzle page: the task, the user's open attempt (if any) and whether the next
    attempt would be rated."""
    results = services.results_for(user, [task.id])
    latest = Attempt.objects.filter(user=user, task=task).select_related("task").first()
    open_attempt = latest if latest and latest.status == Attempt.Status.IN_PROGRESS else None
    # Imported here: the onboarding app depends on puzzles.
    from apps.onboarding.services import can_start, open_test_task

    solution = services.solution_state(user, task)
    data = TaskDetailSerializer(task, context={"results": results}).data
    if solution != services.SOLUTION_AVAILABLE:
        data["source_url"] = None  # the Lichess game shows the solution
    return {
        **data,
        "attempt": AttemptSerializer(open_attempt).data if open_attempt else None,
        "last_finished": AttemptSerializer(latest).data if latest and not open_attempt else None,
        "is_rated": open_attempt.is_rated
        if open_attempt
        else services.counts_for_rating(user, task) and open_test_task(user, task) is None,
        "solution": solution,
        "placement_available": can_start(user),
    }


class TaskPagination(PageNumberPagination):
    page_size = 20


class TaskListView(ListCreateAPIView):
    """GET: list puzzles (`?q=&min_rating=&max_rating=&status=new|started|solved|failed`).
    POST: a teacher or admin creates a puzzle."""

    pagination_class = TaskPagination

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
        elif result == "started":
            # Left in the middle of the first attempt.
            own = Attempt.objects.filter(user=user)
            queryset = queryset.filter(
                pk__in=own.filter(status=Attempt.Status.IN_PROGRESS).values("task_id")
            ).exclude(pk__in=own.filter(finished_at__isnull=False).values("task_id"))
        elif result == "solved":
            queryset = queryset.filter(attempts__user=user, attempts__status="solved")
        elif result == "failed":
            # Tried and never solved.
            # Subqueries: exclude() with two attempts__ conditions would match different
            # attempts, so a puzzle solved by somebody else would disappear too.
            own = Attempt.objects.filter(user=user)
            queryset = queryset.filter(
                pk__in=own.filter(status=Attempt.Status.FAILED).values("task_id")
            ).exclude(pk__in=own.filter(status=Attempt.Status.SOLVED).values("task_id"))
        return queryset.distinct()

    def list(self, request, *args, **kwargs):
        page = self.paginate_queryset(self.get_queryset())
        rows = task_summaries(request.user, page)
        active = set(Attempt.objects.filter(
            user=request.user, task__in=page, status=Attempt.Status.IN_PROGRESS
        ).values_list("task_id", flat=True))
        for row in rows:
            row["can_resume"] = row["id"] in active
        return self.get_paginated_response(rows)

    def create(self, request, *args, **kwargs):
        serializer = TaskCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        task = services.create_task(request.user, **serializer.validated_data)
        return Response(task_detail(request.user, task), status=status.HTTP_201_CREATED)


class TaskDetailView(APIView):
    def get(self, request, pk):
        task = get_object_or_404(Task, pk=pk)
        return Response(task_detail(request.user, task))


class NextTaskView(APIView):
    """What to solve next. By default: a new puzzle near the user's rating. With
    `?lesson=` or `?assignment=` (and `?after=<puzzle id>`): the next unsolved puzzle of
    that set; `all_solved` tells whether the set is finished when there is none."""

    def _set(self, request):
        """Ids of the puzzles of the lesson or assignment in their order, or None."""
        # Imported here: classes and assignments depend on puzzles.
        from apps.assignments.services import get_assignment
        from apps.classes.services import get_lesson

        params = request.query_params
        if params.get("lesson", "").isdigit():
            links = get_lesson(request.user, int(params["lesson"])).lesson_tasks
        elif params.get("assignment", "").isdigit():
            links = get_assignment(request.user, int(params["assignment"])).assignment_tasks
        else:
            return None
        return list(links.values_list("task_id", flat=True))

    def get(self, request):
        task_ids = self._set(request)
        if task_ids is None:
            task, all_solved = services.pick_next_task(request.user), False
        else:
            after = request.query_params.get("after", "")
            task, all_solved = services.next_in_set(
                request.user, task_ids, int(after) if after.isdigit() else None
            )
        return Response(
            {
                "task": task_summaries(request.user, [task])[0] if task else None,
                "all_solved": all_solved,
            }
        )


class SolutionView(APIView):
    """The solution move by move, after a finished attempt (see services.solution_state)."""

    def get(self, request, pk):
        task = get_object_or_404(Task, pk=pk)
        return Response({"steps": services.get_solution(request.user, task)})


class MyTaskListView(APIView):
    """The puzzles the current teacher has created, with solutions and usage."""

    permission_classes = [IsTeacherOrAdmin]

    def get(self, request):
        paginator = TaskPagination()
        mine = services.managed_tasks().filter(created_by=request.user).order_by("-created_at", "-id")
        page = paginator.paginate_queryset(mine, request, view=self)
        return paginator.get_paginated_response(TaskManageSerializer(page, many=True).data)


class MyTaskDetailView(APIView):
    """Edit or delete an own puzzle; the rules are the same as in the admin panel."""

    permission_classes = [IsTeacherOrAdmin]

    def _task(self, pk):
        return get_object_or_404(services.managed_tasks(), pk=pk, created_by=self.request.user)

    def get(self, request, pk):
        return Response(TaskManageSerializer(self._task(pk)).data)

    def patch(self, request, pk):
        serializer = TaskUpdateSerializer(data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        services.update_task(self._task(pk), **serializer.validated_data)
        return Response(TaskManageSerializer(self._task(pk)).data)

    def delete(self, request, pk):
        services.delete_task(self._task(pk))
        return Response(status=status.HTTP_204_NO_CONTENT)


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
        return Response({**AttemptSerializer(attempt).data, "onboarding": attempt.user.onboarding})


class AttemptMoveView(APIView):
    def post(self, request, pk):
        serializer = MoveSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        attempt, correct, reply = services.play_move(
            request.user, pk, **serializer.validated_data
        )
        request.user.refresh_from_db(fields=["rating", "onboarding"])
        return Response(
            {
                "correct": correct,
                "reply": reply,
                "attempt": AttemptSerializer(attempt).data,
                "rating": request.user.rating,
                "level": request.user.level,
                "onboarding": request.user.onboarding,
            }
        )
