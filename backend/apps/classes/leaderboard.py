"""Class leaderboards and the class-to-class comparison (CLAUDE.md 6.4).

- A class leaderboard ranks the approved members of one class by their global rating.
- Classes are compared by the average rating of their *active* members: approved
  members with a known level and at least one rated puzzle attempt in the last
  ACTIVE_MEMBER_DAYS days. Classes without active members come last, without an average.
- A member whose level is not known yet (no placement test, few rated puzzles) is listed
  last without a place: their rating is still the starting 1500, and skipping the test
  must not be better than taking it.
- Every class is listed, private ones too; what is inside a private class stays hidden
  from outsiders.
"""
from datetime import timedelta

from django.conf import settings
from django.db.models import Sum
from django.utils import timezone

from apps.accounts.models import OnboardingStatus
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
            "level_known": user.level is not None,
            "rank": None,
        }
        for user in sorted(members, key=lambda u: (-u.rating, u.username.lower()))
    ]
    ranked = [row for row in rows if row["level_known"]]
    unranked = [row for row in rows if not row["level_known"]]
    return add_ranks(ranked, key=lambda row: row["rating"]) + unranked


def class_stats(class_ids):
    """{class_id: {"members", "active", "average_rating"}}; the average is None without
    active members."""
    members = list(
        Membership.objects.filter(
            status=Membership.Status.APPROVED, classroom_id__in=class_ids
        ).values_list("classroom_id", "user_id", "user__rating", "user__onboarding")
    )
    active = active_user_ids({user_id for _, user_id, _, _ in members})
    counts = dict.fromkeys(class_ids, 0)
    ratings = {class_id: [] for class_id in class_ids}
    for class_id, user_id, rating, onboarding in members:
        counts[class_id] += 1
        if user_id in active and onboarding == OnboardingStatus.DONE:
            ratings[class_id].append(rating)
    return {
        class_id: {
            "members": counts[class_id],
            "active": len(values),
            "average_rating": round(sum(values) / len(values)) if values else None,
        }
        for class_id, values in ratings.items()
    }


def class_ranking(user):
    classes = list(Classroom.objects.select_related("owner"))
    stats = class_stats([classroom.id for classroom in classes])
    mine = set(
        Membership.objects.filter(user=user, status=Membership.Status.APPROVED).values_list(
            "classroom_id", flat=True
        )
    )

    rows = []
    for classroom in classes:
        rows.append(
            {
                "id": classroom.id,
                "title": classroom.title,
                "type": classroom.type,
                "owner": {"id": classroom.owner_id, "username": classroom.owner.username},
                "members_count": stats[classroom.id]["members"],
                "active_count": stats[classroom.id]["active"],
                "average_rating": stats[classroom.id]["average_rating"],
                "is_mine": classroom.id in mine or classroom.owner_id == user.pk,
                # Others see only the card of a private class, with a lock.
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
