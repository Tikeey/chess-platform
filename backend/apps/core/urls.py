from django.urls import path

from . import notifications, views

urlpatterns = [
    path("notifications/", notifications.notifications),
    path("notifications/read/", notifications.mark_read),
    path("notifications/<int:pk>/read/", notifications.mark_read),
    path("health/", views.health, name="health"),
    path("csrf/", views.csrf, name="csrf"),
]
