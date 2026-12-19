from django.conf import settings
from django.db.models import Count
from rest_framework import status
from rest_framework.generics import ListCreateAPIView
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import IsTeacherOrAdmin

from . import leaderboard, services
from .models import Classroom, Membership
from .serializers import (
    ClassroomSerializer,
    ClassroomWriteSerializer,
    JoinPreviewSerializer,
    LessonDetailSerializer,
    LessonListSerializer,
    LessonWriteSerializer,
    MembershipSerializer,
    with_counts,
)


def classroom_data(request, classroom):
    classroom = with_counts(Classroom.objects.filter(pk=classroom.pk)).get()
    return ClassroomSerializer(classroom, context={"request": request}).data


class ClassroomListView(ListCreateAPIView):
    """GET `?scope=mine` (default): classes I own or belong to (incl. pending requests);
    `?scope=public`: all public courses. POST: teachers create private classes,
    admins create public or private ones (OQ-13)."""

    def get_permissions(self):
        return [IsTeacherOrAdmin()] if self.request.method == "POST" else super().get_permissions()

    def list(self, request, *args, **kwargs):
        user = request.user
        if request.query_params.get("scope") == "public":
            queryset = Classroom.objects.filter(type=Classroom.Type.PUBLIC)
        else:
            member_of = Membership.objects.filter(user=user).exclude(
                status=Membership.Status.REJECTED
            ).values("classroom_id")
            queryset = Classroom.objects.filter(owner=user) | Classroom.objects.filter(
                pk__in=member_of
            )
        classrooms = list(with_counts(queryset.distinct()))
        statuses = dict(
            Membership.objects.filter(user=user, classroom__in=classrooms).values_list(
                "classroom_id", "status"
            )
        )
        context = {"request": request, "statuses": statuses}
        return Response(ClassroomSerializer(classrooms, many=True, context=context).data)

    def create(self, request, *args, **kwargs):
        serializer = ClassroomWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        classroom = services.create_classroom(request.user, **serializer.validated_data)
        return Response(classroom_data(request, classroom), status=status.HTTP_201_CREATED)


class ClassroomDetailView(APIView):
    def get(self, request, pk):
        return Response(classroom_data(request, services.get_viewable(request.user, pk)))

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


class JoinPublicView(APIView):
    def post(self, request, pk):
        classroom = services.get_viewable(request.user, pk)
        services.join_public(request.user, classroom)
        return Response(classroom_data(request, classroom))


class LeaveView(APIView):
    def post(self, request, pk):
        classroom = services.get_viewable(request.user, pk)
        services.leave(request.user, classroom)
        return Response(status=status.HTTP_204_NO_CONTENT)


class JoinByCodeView(APIView):
    """GET: preview a private class by its code. POST: ask to join it."""

    def get(self, request, code):
        classroom = services.find_by_code(code)
        return Response(JoinPreviewSerializer(classroom, context={"request": request}).data)

    def post(self, request, code):
        classroom = services.find_by_code(code)
        services.request_join(request.user, classroom)
        return Response(JoinPreviewSerializer(classroom, context={"request": request}).data)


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
        lessons = list(classroom.lessons.annotate(tasks_count=Count("lesson_tasks")))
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
