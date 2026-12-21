"""Global search (CLAUDE.md 7): one query, one result list per entity type.

Each entity type is a provider: a function (user, query) -> queryset of matches the
user may see. To add a type, write a provider and register it in PROVIDERS; the view
serializes each type with its own function.
"""
import re

from django.conf import settings
from django.db.models import Case, IntegerField, Q, Value, When

from apps.accounts.models import User
from apps.classes.models import Classroom
from apps.puzzles.models import Task

from .labels import LABELS

THEME_KEYS = {label.casefold(): key for key, labels in LABELS.items() for label in labels}
PUZZLE_ID = re.compile(r"(?:(?:(?:Puzzle|Задача|Есеп) )?#\s*)?([a-zA-Z0-9]{5})", re.IGNORECASE)


def _prefix_first(queryset, field, query):
    """Matches that start with the query come first, then the rest; both by name."""
    return queryset.annotate(
        prefix=Case(
            When(**{f"{field}__istartswith": query}, then=Value(0)),
            default=Value(1),
            output_field=IntegerField(),
        )
    ).order_by("prefix", field, "id")


def search_classes(user, query):
    # Private classes too: their card is public, what is inside is not (6.2).
    matches = Classroom.objects.filter(
        Q(title__icontains=query) | Q(description__icontains=query)
    )
    return _prefix_first(matches, "title", query)


def search_puzzles(user, query):
    # "Puzzle #abc12" is what a student sees before solving, so accept it as an id too.
    match = PUZZLE_ID.fullmatch(query)
    criteria = Q(title__icontains=query) | Q(themes__icontains=query)
    if match:
        criteria |= Q(source=Task.Source.LICHESS, source_id__iexact=match[1])
    theme = THEME_KEYS.get(query.casefold())
    if theme and theme.casefold() != query.casefold():
        criteria |= Q(themes__icontains=theme)
    matches = Task.objects.filter(criteria)
    return _prefix_first(matches, "title", query)


def search_teachers(user, query):
    matches = User.objects.filter(role=User.Role.TEACHER, is_active=True, username__icontains=query)
    return _prefix_first(matches, "username", query)


PROVIDERS = {
    "classes": search_classes,
    "puzzles": search_puzzles,
    "teachers": search_teachers,
}


def normalize(query):
    """Trim and collapse spaces; too short a query returns nothing (too many matches)."""
    query = " ".join((query or "").split())[: settings.SEARCH_MAX_QUERY]
    return query if len(query) >= settings.SEARCH_MIN_QUERY else ""


def search(user, query):
    """{type: (count, first SEARCH_LIMIT matches)} for every registered type."""
    query = normalize(query)
    results = {}
    for name, provider in PROVIDERS.items():
        if not query:
            results[name] = (0, [])
            continue
        matches = provider(user, query)
        results[name] = (matches.count(), list(matches[: settings.SEARCH_LIMIT]))
    return query, results
