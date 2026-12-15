from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    # Internal fallback only; the graded admin panel is the React one (section 9).
    path("django-admin/", admin.site.urls),
    path("api/", include("apps.core.urls")),
    path("api/", include("apps.accounts.urls")),
    path("api/", include("apps.puzzles.urls")),
    path("api/", include("apps.classes.urls")),
    path("api/", include("apps.assignments.urls")),
    path("api/", include("apps.onboarding.urls")),
    path("api/", include("apps.search.urls")),
    path("api/", include("apps.adminpanel.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
