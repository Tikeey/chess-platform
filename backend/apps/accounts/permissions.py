"""Role-based permissions. Every endpoint enforces them on the backend."""
from rest_framework.permissions import BasePermission

from .models import User


class IsPlatformAdmin(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(user and user.is_authenticated and user.role == User.Role.ADMIN)


class IsTeacherOrAdmin(BasePermission):
    def has_permission(self, request, view):
        user = request.user
        return bool(
            user
            and user.is_authenticated
            and user.role in (User.Role.TEACHER, User.Role.ADMIN)
        )
