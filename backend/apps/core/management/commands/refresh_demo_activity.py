"""Make the demo students active again before a presentation.

    docker compose exec backend python manage.py refresh_demo_activity

Students count as active for 14 days after a rated puzzle (CLAUDE.md 6.4), so a database
seeded weeks ago shows an empty class comparison. This only adds a few attempts for the
demo students; nothing is changed or deleted, and real accounts are never touched.
"""
from django.core.management.base import BaseCommand

from apps.classes.seed_rating import refresh_activity


class Command(BaseCommand):
    help = "Add recent rated attempts for the demo students who have none this week."

    def handle(self, *args, **options):
        refresh_activity(self.stdout)
