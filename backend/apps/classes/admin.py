from django.contrib import admin

from .models import Classroom, Lesson, LessonTask, Membership


class LessonTaskInline(admin.TabularInline):
    model = LessonTask
    raw_id_fields = ["task"]
    extra = 0


@admin.register(Classroom)
class ClassroomAdmin(admin.ModelAdmin):
    list_display = ["title", "type", "level", "owner", "join_code"]
    list_filter = ["type", "level"]
    search_fields = ["title", "description"]


@admin.register(Membership)
class MembershipAdmin(admin.ModelAdmin):
    list_display = ["user", "classroom", "status", "created_at"]
    list_filter = ["status"]
    raw_id_fields = ["user", "classroom"]


@admin.register(Lesson)
class LessonAdmin(admin.ModelAdmin):
    list_display = ["title", "classroom", "level_no", "position"]
    inlines = [LessonTaskInline]
