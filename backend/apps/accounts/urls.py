from django.urls import path

from . import views

urlpatterns = [
    path("auth/register/", views.RegisterView.as_view(), name="register"),
    path("auth/login/", views.LoginView.as_view(), name="login"),
    path("auth/logout/", views.LogoutView.as_view(), name="logout"),
    path("auth/me/", views.MeView.as_view(), name="me"),
    path("auth/password/", views.PasswordChangeView.as_view(), name="password-change"),
    path("plan/", views.PlanView.as_view(), name="plan"),
    path("plan/upgrade/", views.PlanChangeView.as_view(tier="premium"), name="plan-upgrade"),
    path("plan/cancel/", views.PlanChangeView.as_view(tier="free"), name="plan-cancel"),
    path("teacher-requests/mine/", views.MyTeacherRequestView.as_view(), name="my-teacher-request"),
    path(
        "admin/teacher-requests/",
        views.AdminTeacherRequestListView.as_view(),
        name="admin-teacher-requests",
    ),
    path(
        "admin/teacher-requests/<int:pk>/approve/",
        views.AdminTeacherRequestDecisionView.as_view(approve=True),
        name="admin-teacher-request-approve",
    ),
    path(
        "admin/teacher-requests/<int:pk>/reject/",
        views.AdminTeacherRequestDecisionView.as_view(approve=False),
        name="admin-teacher-request-reject",
    ),
]
