from django.contrib import admin

from .models import OnboardingTask, OnboardingTest


class OnboardingTaskInline(admin.TabularInline):
    model = OnboardingTask
    raw_id_fields = ["task", "attempt"]
    extra = 0


@admin.register(OnboardingTest)
class OnboardingTestAdmin(admin.ModelAdmin):
    list_display = ["user", "status", "experience", "goals", "initial_rating", "level"]
    list_filter = ["status", "level"]
    raw_id_fields = ["user"]
    inlines = [OnboardingTaskInline]
