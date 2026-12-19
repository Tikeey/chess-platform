from django.urls import path

from . import views

urlpatterns = [
    path("classes/", views.ClassroomListView.as_view(), name="class-list"),
    path("classes/<int:pk>/", views.ClassroomDetailView.as_view(), name="class-detail"),
    path("classes/<int:pk>/join/", views.JoinView.as_view(), name="class-join"),
    path("classes/<int:pk>/leave/", views.LeaveView.as_view(), name="class-leave"),
    path("classes/<int:pk>/regenerate-code/", views.RegenerateCodeView.as_view()),
    path("classes/<int:pk>/members/", views.MemberListView.as_view(), name="class-members"),
    path("classes/ranking/", views.ClassRankingView.as_view(), name="class-ranking"),
    path("classes/<int:pk>/leaderboard/", views.ClassLeaderboardView.as_view()),
    path("classes/<int:pk>/lessons/", views.LessonListView.as_view(), name="class-lessons"),
    path("join/<str:code>/", views.JoinByCodeView.as_view(), name="join-by-code"),
    path("memberships/<int:pk>/", views.MembershipDetailView.as_view()),
    path("memberships/<int:pk>/approve/", views.MembershipDecisionView.as_view(approve=True)),
    path("memberships/<int:pk>/reject/", views.MembershipDecisionView.as_view(approve=False)),
    path("lessons/<int:pk>/", views.LessonDetailView.as_view(), name="lesson-detail"),
    path("lessons/<int:pk>/read/", views.LessonReadView.as_view(), name="lesson-read"),
]
