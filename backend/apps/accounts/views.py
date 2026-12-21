from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from rest_framework import status
from rest_framework.exceptions import AuthenticationFailed, ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from . import services
from .models import AccessTier, TeacherRequest, User
from .permissions import IsPlatformAdmin
from .serializers import (
    LoginSerializer,
    PasswordChangeSerializer,
    ProfileUpdateSerializer,
    RegisterSerializer,
    TeacherRequestSerializer,
    UserSerializer,
)


# DRF skips CSRF checks for anonymous requests; login and register must not.
@method_decorator(csrf_protect, name="dispatch")
class RegisterView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        login(request, user)
        return Response({"user": UserSerializer(user).data}, status=status.HTTP_201_CREATED)


@method_decorator(csrf_protect, name="dispatch")
class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifier = serializer.validated_data["login"].strip()

        # The email first: an old account may still have somebody's email as its username.
        account = (
            User.objects.filter(email__iexact=identifier).first()
            or User.objects.filter(username__iexact=identifier).first()
        )
        user = None
        if account is not None:
            user = authenticate(
                request,
                username=account.username,
                password=serializer.validated_data["password"],
            )
        if user is None:
            raise AuthenticationFailed(code="invalid_credentials")

        login(request, user)
        return Response({"user": UserSerializer(user).data})


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(APIView):
    """GET is public so the SPA can ask "who am I?" without an error."""

    def get_permissions(self):
        if self.request.method == "GET":
            return [AllowAny()]
        return [IsAuthenticated()]

    def get(self, request):
        user = request.user if request.user.is_authenticated else None
        return Response({"user": UserSerializer(user).data if user else None})

    def patch(self, request):
        # Cookies are shared across tabs. A stale tab may still show the previous user.
        expected = request.headers.get("X-Expected-User")
        if expected is not None and expected != str(request.user.pk):
            return Response({"code": "session_changed"}, status=status.HTTP_409_CONFLICT)
        serializer = ProfileUpdateSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"user": UserSerializer(request.user).data})


class PasswordChangeView(APIView):
    def post(self, request):
        serializer = PasswordChangeSerializer(data=request.data, context={"user": request.user})
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        # Django ends every other session of this user; keep the current one.
        update_session_auth_hash(request, request.user)
        return Response(status=status.HTTP_204_NO_CONTENT)


class MyTeacherRequestView(APIView):
    """The current user's latest teacher request, and submitting a new one."""

    def get(self, request):
        latest = TeacherRequest.objects.filter(user=request.user).first()
        return Response({"request": TeacherRequestSerializer(latest).data if latest else None})

    def post(self, request):
        serializer = TeacherRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        created = services.submit_teacher_request(
            request.user, serializer.validated_data.get("message", "")
        )
        return Response(
            {"request": TeacherRequestSerializer(created).data}, status=status.HTTP_201_CREATED
        )


class AdminTeacherRequestListView(ListAPIView):
    permission_classes = [IsPlatformAdmin]
    serializer_class = TeacherRequestSerializer

    def get_queryset(self):
        queryset = TeacherRequest.objects.select_related("user", "reviewed_by")
        wanted = self.request.query_params.get("status")
        if wanted:
            if wanted not in TeacherRequest.Status.values:
                raise ValidationError({"status": ["invalid_choice"]})
            queryset = queryset.filter(status=wanted)
        return queryset


class AdminTeacherRequestDecisionView(APIView):
    permission_classes = [IsPlatformAdmin]
    approve = True

    def post(self, request, pk):
        get_object_or_404(TeacherRequest, pk=pk)
        reviewed = services.review_teacher_request(pk, request.user, approve=self.approve)
        return Response({"request": TeacherRequestSerializer(reviewed).data})


def plan_data(user):
    return {
        "access_tier": user.access_tier,
        "premium_since": user.premium_since,
        "needs_premium_to_join": services.needs_premium(user),
        "price": settings.PREMIUM_PRICE,
        "currency": settings.PREMIUM_CURRENCY,
        "user": UserSerializer(user).data,
    }


class PlanView(APIView):
    """GET: the user's plan and the premium price (6.9 stub)."""

    def get(self, request):
        return Response(plan_data(request.user))


class PlanChangeView(APIView):
    """POST upgrade/ or cancel/: switch the plan without any payment (demo)."""

    tier = AccessTier.PREMIUM

    def post(self, request):
        services.set_access_tier(request.user, self.tier)
        return Response(plan_data(request.user))
