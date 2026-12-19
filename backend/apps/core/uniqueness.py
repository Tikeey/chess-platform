"""Unique titles: no two records with the same name in one place.

The database constraints (unique_*_title_per_*) are the guarantee; this check turns the
usual case into a readable form error.
"""
from rest_framework.exceptions import ValidationError


def check_title_free(queryset, title, instance=None):
    """`queryset` is everything the title must differ from, e.g. one class's lessons."""
    if title is None:
        return
    others = queryset.filter(title__iexact=title)
    if instance is not None:
        others = others.exclude(pk=instance.pk)
    if others.exists():
        raise ValidationError({"title": ["title_taken"]}, code="title_taken")


def number_duplicate_titles(model, scope):
    """For migrations: keep every record, rename repeats to "Title (2)", "Title (3)"..."""
    max_length = model._meta.get_field("title").max_length
    rows = list(model.objects.order_by("id"))
    taken = {(getattr(row, scope), row.title.lower()) for row in rows}
    seen = set()
    for row in rows:
        key = (getattr(row, scope), row.title.lower())
        if key not in seen:
            seen.add(key)
            continue
        number, base = 2, row.title
        while key in taken:
            suffix = f" ({number})"
            row.title = base[: max_length - len(suffix)] + suffix
            key = (getattr(row, scope), row.title.lower())
            number += 1
        taken.add(key)
        seen.add(key)
        row.save(update_fields=["title"])
