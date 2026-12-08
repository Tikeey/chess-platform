"""The only place where a user's rating changes."""
from django.contrib.auth import get_user_model
from django.db import transaction

from .models import RatingEvent


@transaction.atomic
def apply_change(user_id, delta, reason, attempt=None, classroom_id=None):
    """Add delta to the user's rating and record it in the ledger. Returns the event."""
    user = get_user_model().objects.select_for_update().get(pk=user_id)
    user.rating += delta
    user.save(update_fields=["rating"])
    return RatingEvent.objects.create(
        user=user,
        delta=delta,
        rating_after=user.rating,
        reason=reason,
        attempt=attempt,
        classroom_id=classroom_id,
    )
