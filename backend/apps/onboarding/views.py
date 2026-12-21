from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.serializers import UserSerializer
from apps.puzzles.serializers import TaskSummarySerializer

from . import services
from .models import Experience, Goal, OnboardingTest


class StartSerializer(serializers.Serializer):
    experience = serializers.ChoiceField(choices=Experience.choices)
    goals = serializers.ListField(child=serializers.ChoiceField(choices=Goal.choices), allow_empty=False)

    def to_internal_value(self, data):
        # A page opened before the update still sends one `goal`.
        if isinstance(data, dict) and "goals" not in data and "goal" in data:
            data = {**data, "goals": [data["goal"]]}
        return super().to_internal_value(data)

    def validate_goals(self, goals):
        return list(dict.fromkeys(goals))  # without repeats, in the chosen order


def _courses(courses):
    return [
        {"id": c.id, "title": c.title, "description": c.description, "level": c.level}
        for c in courses
    ]


def state(request):
    user = request.user
    user.refresh_from_db()
    test = OnboardingTest.objects.filter(user=user).first()
    data = {
        "status": user.onboarding,
        "can_start": services.can_start(user),
        "test": None,
        "recommended": [],
        "user": UserSerializer(user).data,
    }
    if test:
        tasks = []
        for link in test.test_tasks.select_related("task", "attempt"):
            tasks.append(
                {
                    "id": link.task.id,
                    "title": TaskSummarySerializer(
                        link.task,
                        context={"results": {link.task_id: link.attempt.status if link.attempt else None}},
                    ).data["title"],
                    "difficulty": link.task.difficulty,
                    "result": link.attempt.status if link.attempt else None,
                }
            )
        data["test"] = {
            "status": test.status,
            "experience": test.experience,
            "goals": test.goals,
            "tasks": tasks,
            "mistakes": test.mistakes,
            "initial_rating": test.initial_rating,
            "level": test.level or None,
        }
    level = test.level if test and test.level else user.level
    if test is None or test.status == OnboardingTest.Status.COMPLETED:
        data["recommended"] = _courses(services.recommended_courses(level, test.goals if test else ()))
    return data


class OnboardingView(APIView):
    """GET: where the user is in onboarding. POST: answer the questionnaire and start the test."""

    def get(self, request):
        return Response(state(request))

    def post(self, request):
        serializer = StartSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        services.start(request.user, **serializer.validated_data)
        return Response(state(request))


class SkipView(APIView):
    def post(self, request):
        services.skip(request.user)
        return Response(state(request))
