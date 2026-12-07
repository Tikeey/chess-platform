from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class PlatformUserAdmin(UserAdmin):
    list_display = ("username", "email", "role", "language", "is_active")
    list_filter = ("role", "language", "is_active")
    fieldsets = UserAdmin.fieldsets + (
        ("Platform", {"fields": ("role", "language", "timezone", "avatar")}),
    )
