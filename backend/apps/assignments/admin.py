from django.contrib import admin

from .models import Assignment, AssignmentTask


class AssignmentTaskInline(admin.TabularInline):
    model = AssignmentTask
    raw_id_fields = ["task"]
    extra = 0


@admin.register(Assignment)
class AssignmentAdmin(admin.ModelAdmin):
    list_display = ["title", "classroom", "due_at", "created_by"]
    raw_id_fields = ["classroom", "created_by"]
    inlines = [AssignmentTaskInline]
