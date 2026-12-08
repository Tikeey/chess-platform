"""Class leaderboards and the class-to-class comparison (CLAUDE.md 6.4).

- A class leaderboard ranks the approved members of one class by their global rating.
- Classes are compared by the average rating of their *active* members: approved
  members with at least one rated puzzle attempt in the last ACTIVE_MEMBER_DAYS days.
  Classes without active members come last, without an average.
- Every class is listed with its title and teacher, private ones too (decided
  2026-12-08); a private class's members and pages stay hidden from outsiders.
"""
from datetime import timedelta

from django.conf import settings
from django.db.models import Sum
from django.utils import timezone

from apps.rating.models import RatingEvent

from .models import Classroom, Membership
from .services import is_admin


def _since():
    return timezone.now() - timedelta(days=settings.ACTIVE_MEMBER_DAYS)


def active_user_ids(user_ids):
    return set(
        RatingEvent.objects.filter(
            user_id__in=user_ids, reason=RatingEvent.Reason.PUZZLE, created_at__gte=_since()
        ).values_list("user_id", flat=True)
    )


def add_ranks(rows, key):
    """Standard competition ranking (1, 2, 2, 4) by `key`; rows must already be sorted."""
    previous, rank = object(), 0
    for index, row in enumerate(rows, start=1):
        value = key(row)
        if value != previous:
            rank, previous = index, value
        row["rank"] = rank
    return rows


def class_leaderboard(classroom):
    members = [
        membership.user
        for membership in classroom.memberships.filter(
            status=Membership.Status.APPROVED
        ).select_related("user")
    ]
    ids = [user.id for user in members]
    active = active_user_ids(ids)
    # Points earned in this class recently: rating events tagged with the class.
    points = dict(
        RatingEvent.objects.filter(classroom=classroom, user_id__in=ids, created_at__gte=_since())
        .values_list("user_id")
        .annotate(total=Sum("delta"))
        .values_list("user_id", "total")
    )
    rows = [
        {
            "user": {"id": user.id, "username": user.username},
            "rating": user.rating,
            "active": user.id in active,
            "class_points": points.get(user.id, 0),
        }
        for user in sorted(members, key=lambda u: (-u.rating, u.username.lower()))
    ]
    return add_ranks(rows, key=lambda row: row["rating"])


def class_ranking(user):
    classes = list(Classroom.objects.select_related("owner"))
    members = list(
        Membership.objects.filter(status=Membership.Status.APPROVED).values_list(
            "classroom_id", "user_id", "user__rating"
        )
    )
    active = active_user_ids({user_id for _, user_id, _ in members})
    mine = {classroom_id for classroom_id, user_id, _ in members if user_id == user.pk}

    stats = {c.id: {"members": 0, "ratings": []} for c in classes}
    for classroom_id, user_id, rating in members:
        stats[classroom_id]["members"] += 1
        if user_id in active:
            stats[classroom_id]["ratings"].append(rating)

    rows = []
    for classroom in classes:
        ratings = stats[classroom.id]["ratings"]
        rows.append(
            {
                "id": classroom.id,
                "title": classroom.title,
                "type": classroom.type,
                "owner": {"id": classroom.owner_id, "username": classroom.owner.username},
                "members_count": stats[classroom.id]["members"],
                "active_count": len(ratings),
                "average_rating": round(sum(ratings) / len(ratings)) if ratings else None,
                "is_mine": classroom.id in mine or classroom.owner_id == user.pk,
                # The page of a private class opens only for its own people.
                "can_open": classroom.is_public
                or classroom.id in mine
                or classroom.owner_id == user.pk
                or is_admin(user),
                "rank": None,
            }
        )
    ranked = sorted(
        (row for row in rows if row["average_rating"] is not None),
        key=lambda row: (-row["average_rating"], row["title"].lower()),
    )
    unranked = sorted(
        (row for row in rows if row["average_rating"] is None), key=lambda row: row["title"].lower()
    )
    return add_ranks(ranked, key=lambda row: row["average_rating"]) + unranked
