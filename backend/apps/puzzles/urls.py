from django.urls import path

from . import views

urlpatterns = [
    path("puzzles/", views.TaskListView.as_view(), name="puzzle-list"),
    path("puzzles/next/", views.NextTaskView.as_view(), name="puzzle-next"),
    path("puzzles/mine/", views.MyTaskListView.as_view(), name="my-puzzles"),
    path("puzzles/mine/<int:pk>/", views.MyTaskDetailView.as_view(), name="my-puzzle"),
    path("puzzles/<int:pk>/solution/", views.SolutionView.as_view(), name="puzzle-solution"),
    path("puzzles/<int:pk>/", views.TaskDetailView.as_view(), name="puzzle-detail"),
    path("puzzles/<int:pk>/attempts/", views.StartAttemptView.as_view(), name="puzzle-start"),
    path("attempts/<int:pk>/moves/", views.AttemptMoveView.as_view(), name="attempt-move"),
]
