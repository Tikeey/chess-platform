from rest_framework.response import Response
from rest_framework.views import APIView

from apps.classes.models import Classroom, Membership
from apps.classes.serializers import ClassroomSerializer, with_counts
from apps.puzzles.serializers import TaskSummarySerializer
from apps.puzzles.views import results_for

from . import services


def serialize_classes(request, items):
    ranked = [classroom.pk for classroom in items]
    classrooms = list(with_counts(Classroom.objects.filter(pk__in=ranked)))
    classrooms.sort(key=lambda classroom: ranked.index(classroom.pk))  # keep the ranking
    statuses = dict(
        Membership.objects.filter(user=request.user, classroom__in=classrooms).values_list(
            "classroom_id", "status"
        )
    )
    context = {"request": request, "statuses": statuses}
    return ClassroomSerializer(classrooms, many=True, context=context).data


def serialize_puzzles(request, items):
    context = {"results": results_for(request.user, [task.id for task in items])}
    return TaskSummarySerializer(items, many=True, context=context).data


def serialize_teachers(request, items):
    """A teacher with the classes of theirs the searching user may open."""
    visible = services.visible_classes(request.user).filter(owner__in=items)
    classes = {}
    for classroom in visible.order_by("title", "id"):
        classes.setdefault(classroom.owner_id, []).append(
            {"id": classroom.id, "title": classroom.title, "type": classroom.type}
        )
    return [
        {
            "id": teacher.id,
            "username": teacher.username,
            "rating": teacher.rating,
            "level": teacher.level,
            "classes": classes.get(teacher.id, []),
        }
        for teacher in items
    ]


SERIALIZERS = {
    "classes": serialize_classes,
    "puzzles": serialize_puzzles,
    "teachers": serialize_teachers,
}


class SearchView(APIView):
    """GET /api/search/?q= → {"query", "results": {type: {"count", "items"}}}."""

    def get(self, request):
        query, results = services.search(request.user, request.query_params.get("q", ""))
        return Response(
            {
                "query": query,
                "results": {
                    name: {"count": count, "items": SERIALIZERS[name](request, items)}
                    for name, (count, items) in results.items()
                },
            }
        )
