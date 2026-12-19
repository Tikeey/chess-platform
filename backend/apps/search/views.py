from rest_framework.response import Response
from rest_framework.views import APIView

from apps.classes.models import Classroom
from apps.classes.serializers import classrooms_data
from apps.puzzles.serializers import task_summaries

from . import services


def serialize_classes(request, items):
    ranked = [classroom.pk for classroom in items]
    rows = classrooms_data(request.user, Classroom.objects.filter(pk__in=ranked))
    return sorted(rows, key=lambda row: ranked.index(row["id"]))  # keep the ranking


def serialize_puzzles(request, items):
    # Real titles: somebody who searches for "fork" already knows the theme.
    return task_summaries(request.user, items, show_titles=True)


def serialize_teachers(request, items):
    """A teacher with all their classes; a private one opens as a card with a join button."""
    classes = {}
    for classroom in Classroom.objects.filter(owner__in=items).order_by("title", "id"):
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
