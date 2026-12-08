from django.urls import path

from . import views

urlpatterns = [
    path("assignments/", views.MyAssignmentsView.as_view(), name="my-assignments"),
    path("assignments/<int:pk>/", views.AssignmentDetailView.as_view(), name="assignment-detail"),
    path("assignments/<int:pk>/results/", views.AssignmentResultsView.as_view()),
    path("classes/<int:pk>/assignments/", views.ClassAssignmentsView.as_view()),
]
