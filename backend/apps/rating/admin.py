from django.contrib import admin

from .models import RatingEvent


@admin.register(RatingEvent)
class RatingEventAdmin(admin.ModelAdmin):
    list_display = ["user", "delta", "rating_after", "reason", "created_at"]
    list_filter = ["reason"]
    search_fields = ["user__username"]
    raw_id_fields = ["user", "attempt"]
