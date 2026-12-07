from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import TeacherRequest, User


@admin.register(TeacherRequest)
class TeacherRequestAdmin(admin.ModelAdmin):
    list_display = ("user", "status", "created_at", "reviewed_by", "reviewed_at")
    list_filter = ("status",)


@admin.register(User)
class PlatformUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "language", "is_active")
    list_filter = ("role", "language", "is_active")
    fieldsets = UserAdmin.fieldsets + (
        ("Platform", {"fields": ("role", "language", "timezone", "avatar")}),
    )
