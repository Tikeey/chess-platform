"""Global search (CLAUDE.md 7): one query, one result list per entity type.

Each entity type is a provider: a function (user, query) -> queryset of matches the
user may see. To add a type, write a provider and register it in PROVIDERS; the view
serializes each type with its own function.
"""
from django.conf import settings
from django.db.models import Case, IntegerField, Q, Value, When

from apps.accounts.models import User
from apps.classes.models import Classroom, Membership
from apps.classes.services import is_admin
from apps.puzzles.models import Task


def _prefix_first(queryset, field, query):
    """Matches that start with the query come first, then the rest; both by name."""
    return queryset.annotate(
        prefix=Case(
            When(**{f"{field}__istartswith": query}, then=Value(0)),
            default=Value(1),
            output_field=IntegerField(),
        )
    ).order_by("prefix", field, "id")


def visible_classes(user):
    """Public courses, plus private classes the user owns or is an approved member of.
    Admins see everything. Never pending or rejected classes (no leaks, 6.2)."""
    if is_admin(user):
        return Classroom.objects.all()
    member_of = Membership.objects.filter(
        user=user, status=Membership.Status.APPROVED
    ).values("classroom_id")
    return Classroom.objects.filter(
        Q(type=Classroom.Type.PUBLIC) | Q(owner=user) | Q(pk__in=member_of)
    )


def search_classes(user, query):
    matches = visible_classes(user).filter(
        Q(title__icontains=query) | Q(description__icontains=query)
    )
    return _prefix_first(matches, "title", query)


def search_puzzles(user, query):
    # "Puzzle #abc12" is what a student sees before solving, so accept it as an id too.
    puzzle_id = query.rsplit("#", 1)[-1]
    matches = Task.objects.filter(
        Q(title__icontains=query) | Q(themes__icontains=query) | Q(source_id__iexact=puzzle_id)
    )
    return _prefix_first(matches, "title", query)


def search_teachers(user, query):
    matches = User.objects.filter(role=User.Role.TEACHER, username__icontains=query)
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
