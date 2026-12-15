from django.urls import path

from . import views

urlpatterns = [
    path("admin/stats/", views.StatsView.as_view(), name="admin-stats"),
    path("admin/users/", views.UserListView.as_view(), name="admin-users"),
    path("admin/users/<int:pk>/", views.UserDetailView.as_view(), name="admin-user"),
    path("admin/classes/", views.ClassListView.as_view(), name="admin-classes"),
    path("admin/lessons/", views.LessonListView.as_view(), name="admin-lessons"),
    path("admin/puzzles/", views.TaskListView.as_view(), name="admin-puzzles"),
    path("admin/puzzles/<int:pk>/", views.TaskDetailView.as_view(), name="admin-puzzle"),
]
