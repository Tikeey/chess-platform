"""Player levels from the rating (CLAUDE.md 6.1): beginner < 1200 <= intermediate < 1400 <= advanced."""
from django.conf import settings

BEGINNER, INTERMEDIATE, ADVANCED = "beginner", "intermediate", "advanced"


def level_for(rating):
    if rating >= settings.LEVEL_ADVANCED_FROM:
        return ADVANCED
    if rating >= settings.LEVEL_INTERMEDIATE_FROM:
        return INTERMEDIATE
    return BEGINNER
