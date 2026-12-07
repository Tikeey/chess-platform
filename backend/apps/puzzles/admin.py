from django.contrib import admin

from .models import Attempt, Task


@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ["title", "difficulty", "source", "themes", "created_by"]
    list_filter = ["source"]
    search_fields = ["title", "themes", "source_id"]


@admin.register(Attempt)
class AttemptAdmin(admin.ModelAdmin):
    list_display = ["user", "task", "status", "is_rated", "rating_delta", "created_at"]
    list_filter = ["status", "is_rated"]
    raw_id_fields = ["user", "task"]
