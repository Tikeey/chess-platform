from django.urls import path

from . import views

urlpatterns = [
    path("onboarding/", views.OnboardingView.as_view(), name="onboarding"),
    path("onboarding/skip/", views.SkipView.as_view(), name="onboarding-skip"),
]
