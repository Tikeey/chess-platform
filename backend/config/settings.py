"""Django settings for the chess learning platform.

All environment-specific values come from environment variables.
The defaults are for local development only.
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def env_bool(name, default=False):
    return os.environ.get(name, str(default)).lower() in ("1", "true", "yes")


def env_list(name, default=""):
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


SECRET_KEY = os.environ.get("DJANGO_SECRET_KEY", "dev-only-insecure-key-change-me")
DEBUG = env_bool("DJANGO_DEBUG", True)
ALLOWED_HOSTS = env_list("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,backend")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "apps.accounts",
    "apps.core",
    "apps.rating",
    "apps.puzzles",
    "apps.classes",
    "apps.assignments",
    "apps.onboarding",
    "apps.search",
    "apps.adminpanel",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": os.environ.get("POSTGRES_DB", "chess"),
        "USER": os.environ.get("POSTGRES_USER", "chess"),
        "PASSWORD": os.environ.get("POSTGRES_PASSWORD", "chess"),
        "HOST": os.environ.get("POSTGRES_HOST", "localhost"),
        "PORT": os.environ.get("POSTGRES_PORT", "5432"),
    }
}

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

# The API returns error codes; the frontend translates them (section 6.8).
LANGUAGE_CODE = "en"
TIME_ZONE = "Asia/Almaty"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Session auth (decision 2026-12-06). The frontend is served through the
# Vite proxy on the same origin, so cookies work without CORS.
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_TRUSTED_ORIGINS = env_list(
    "DJANGO_CSRF_TRUSTED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
)

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "EXCEPTION_HANDLER": "apps.core.exceptions.api_exception_handler",
}

# --- Domain constants (CLAUDE.md section 6). Tune here, not in the code. ---
RATING_START = 1500  # every new user starts here (6.1)
RATING_K = 32  # Elo K-factor for rated puzzle attempts (6.4)
PUZZLE_NEXT_POOL = 10  # "next puzzle" picks at random among this many closest by rating
ACTIVE_MEMBER_DAYS = 14  # an "active member" has a rated attempt within this many days (6.4)
JOIN_RETRY_HOURS = 24  # a declined student may ask to join the class again after this many hours (6.2)
JOIN_REJECTED_DAYS = 7  # a declined request stays in the student's "My classes" for this many days
# Onboarding (6.1): 3 test puzzles, one from each rating band; each failed one costs
# ONBOARDING_PENALTY points from RATING_START. Levels: see apps/rating/levels.py.
ONBOARDING_BANDS = [(900, 1100), (1300, 1500), (1700, 1900)]
ONBOARDING_PENALTY = 200
LEVEL_INTERMEDIATE_FROM = 1200
LEVEL_ADVANCED_FROM = 1400
LEVEL_MIN_RATED = 10  # without the placement test, the level is unknown before this many rated puzzles

# Search (CLAUDE.md 7): shortest useful query, longest accepted, results per type.
SEARCH_MIN_QUERY = 2
SEARCH_MAX_QUERY = 100
SEARCH_LIMIT = 20

# Paid part stub (6.9): the price shown on the plans page; nothing is charged.
PREMIUM_PRICE = 4990
PREMIUM_CURRENCY = "KZT"
