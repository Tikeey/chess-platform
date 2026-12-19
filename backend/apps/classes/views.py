from datetime import timedelta

from django.conf import settings
from django.db.models import Count, Q
from django.utils import timezone
from rest_framework import status
from rest_framework.generics import ListCreateAPIView
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsTeacherOrAdmin

from . import leaderboard, services
from .models import Classroom, Membership
from .serializers import (
    ClassroomWriteSerializer,
    LessonDetailSerializer,
    LessonListSerializer,
    LessonWriteSerializer,
    MembershipSerializer,
    classrooms_data,
)


def classroom_data(request, classroom):
    return classrooms_data(request.user, Classroom.objects.filter(pk=classroom.pk))[0]


class ClassroomListView(ListCreateAPIView):
    """GET `?scope=mine` (default): classes I own or belong to (incl. pending and recently
    declined requests); `?scope=public` or `private`: the catalog, every class of that
    type (only the card of a private class is open to everyone). POST: teachers create private classes,
    admins create public or private ones (OQ-13)."""

    def get_permissions(self):
        return [IsTeacherOrAdmin()] if self.request.method == "POST" else super().get_permissions()

    def list(self, request, *args, **kwargs):
        user = request.user
        scope = request.query_params.get("scope")
        if scope in Classroom.Type.values:
            queryset = Classroom.objects.filter(type=scope)
        else:
            # A declined request stays for a while, so the student learns the answer.
            since = timezone.now() - timedelta(days=settings.JOIN_REJECTED_DAYS)
            member_of = (
                Membership.objects.filter(user=user)
                .filter(~Q(status=Membership.Status.REJECTED) | Q(decided_at__gte=since))
                .values("classroom_id")
            )
            queryset = Classroom.objects.filter(Q(owner=user) | Q(pk__in=member_of))
        return Response(classrooms_data(user, queryset))

    def create(self, request, *args, **kwargs):
        serializer = ClassroomWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        classroom = services.create_classroom(request.user, **serializer.validated_data)
        return Response(classroom_data(request, classroom), status=status.HTTP_201_CREATED)


class ClassroomDetailView(APIView):
    """GET is the card of any class; `can_open` says whether the rest is available."""

    def get(self, request, pk):
        return Response(classroom_data(request, services.get_listed(pk)))

    def patch(self, request, pk):
        classroom = services.get_manageable(request.user, pk)
        serializer = ClassroomWriteSerializer(classroom, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        if serializer.validated_data.get("type", classroom.type) != classroom.type:
            # Switching public/private would change who can see it; create a new class instead.
            raise ValidationError({"type": ["type_cannot_change"]}, code="type_cannot_change")
        services.update_classroom(classroom, serializer.validated_data)
        return Response(classroom_data(request, classroom))

    def delete(self, request, pk):
        services.get_manageable(request.user, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class JoinView(APIView):
    """Join a public course at once, or ask to join a private class."""

    def post(self, request, pk):
        classroom = services.get_listed(pk)
        services.join(request.user, classroom)
        return Response(classroom_data(request, classroom))


class LeaveView(APIView):
    """Leave a class or withdraw a pending request."""

    def post(self, request, pk):
        classroom = services.get_listed(pk)
        services.leave(request.user, classroom)
        return Response(status=status.HTTP_204_NO_CONTENT)


class JoinByCodeView(APIView):
    """The teacher's invite. GET: the card of the class. POST: ask to join it."""

    def get(self, request, code):
        return Response(classroom_data(request, services.find_by_code(code)))

    def post(self, request, code):
        classroom = services.find_by_code(code)
        services.request_join(request.user, classroom)
        return Response(classroom_data(request, classroom))


class RegenerateCodeView(APIView):
    def post(self, request, pk):
        classroom = services.regenerate_code(services.get_manageable(request.user, pk))
        return Response(classroom_data(request, classroom))


class MemberListView(APIView):
    """The owner's view of members and join requests (`?status=pending|approved|rejected`)."""

    def get(self, request, pk):
        classroom = services.get_manageable(request.user, pk)
        memberships = classroom.memberships.select_related("user")
        wanted = request.query_params.get("status")
        if wanted in Membership.Status.values:
            memberships = memberships.filter(status=wanted)
        return Response(MembershipSerializer(memberships, many=True).data)


class MembershipDecisionView(APIView):
    approve = None

    def post(self, request, pk):
        membership = services.decide(request.user, pk, self.approve)
        return Response(MembershipSerializer(membership).data)


class MembershipDetailView(APIView):
    def delete(self, request, pk):
        services.get_membership_for_manager(request.user, pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ClassLeaderboardView(APIView):
    """Approved members of one class ranked by global rating, for anyone who can see the class."""

    def get(self, request, pk):
        classroom = services.get_viewable(request.user, pk)
        return Response(
            {
                "active_days": settings.ACTIVE_MEMBER_DAYS,
                "members": leaderboard.class_leaderboard(classroom),
            }
        )


class ClassRankingView(APIView):
    """All classes compared by the average rating of their active members."""

    def get(self, request):
        return Response(
            {
                "active_days": settings.ACTIVE_MEMBER_DAYS,
                "classes": leaderboard.class_ranking(request.user),
            }
        )


class LessonListView(APIView):
    def get(self, request, pk):
        classroom = services.get_viewable(request.user, pk)
        # Explicit order: Django drops Meta.ordering in queries with GROUP BY.
        lessons = list(
            classroom.lessons.annotate(tasks_count=Count("lesson_tasks")).order_by(
                "level_no", "position", "id"
            )
        )
        context = {"progress": services.lesson_progress(request.user, lessons)}
        return Response(LessonListSerializer(lessons, many=True, context=context).data)

    def post(self, request, pk):
        classroom = services.get_manageable(request.user, pk)
        serializer = LessonWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        lesson = services.save_lesson(classroom, dict(serializer.validated_data))
        data = LessonDetailSerializer(lesson, context={"request": request}).data
        return Response(data, status=status.HTTP_201_CREATED)


class LessonDetailView(APIView):
    def get(self, request, pk):
        lesson = services.get_lesson(request.user, pk)
        return Response(LessonDetailSerializer(lesson, context={"request": request}).data)

    def patch(self, request, pk):
        lesson = services.get_lesson(request.user, pk, manage=True)
        serializer = LessonWriteSerializer(lesson, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        lesson = services.save_lesson(lesson.classroom, dict(serializer.validated_data), lesson)
        return Response(LessonDetailSerializer(lesson, context={"request": request}).data)

    def delete(self, request, pk):
        services.get_lesson(request.user, pk, manage=True).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class LessonReadView(APIView):
    """Mark a lesson without puzzles as read."""

    def post(self, request, pk):
        lesson = services.get_lesson(request.user, pk)
        services.mark_read(request.user, lesson)
        return Response(LessonDetailSerializer(lesson, context={"request": request}).data)
