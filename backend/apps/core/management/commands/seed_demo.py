"""Fill an EMPTY database with demo data. Runs on every backend start (entrypoint.sh).

    docker compose exec backend python manage.py seed_demo
    docker compose exec backend python manage.py seed_demo --reset

The database is the source of truth, not this file: as soon as it has any user, the
command changes nothing. `--reset` deletes ALL data and starts over, after a confirmation.
These accounts are for the local demo only; never use them on a public server.
Puzzles come from the bundled Lichess fixture (see import_puzzles).
Classes and lessons come from apps/classes/seed.py, assignments from apps/assignments/seed.py. More data is added as features land.
"""
from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction
from django.utils import timezone

from apps.accounts.models import AccessTier, OnboardingStatus, TeacherRequest, User
from apps.assignments.seed import seed_assignments
from apps.classes.seed import seed_classes
from apps.classes.seed_rating import seed_rating_history

# Paid-part stub (6.9): the two students of the private class "Chess club: group A"
# are premium, so the demo can show both plans and an upgrade (e.g. on alex).
PREMIUM_USERS = {"aigerim", "dmitry"}

DEMO_USERS = [
    # username, email, role, language, password
    ("admin", "admin@demo.local", User.Role.ADMIN, "en", "demo-admin-2026"),
    ("teacher", "teacher@demo.local", User.Role.TEACHER, "ru", "demo-teacher-2026"),
    ("aigerim", "aigerim@demo.local", User.Role.STUDENT, "kk", "demo-student-2026"),
    ("dmitry", "dmitry@demo.local", User.Role.STUDENT, "ru", "demo-student-2026"),
    ("alex", "alex@demo.local", User.Role.STUDENT, "en", "demo-student-2026"),
    # More students, so class leaderboards and the class comparison have data.
    ("sofia", "sofia@demo.local", User.Role.STUDENT, "en", "demo-student-2026"),
    ("nurlan", "nurlan@demo.local", User.Role.STUDENT, "kk", "demo-student-2026"),
    ("arman", "arman@demo.local", User.Role.STUDENT, "kk", "demo-student-2026"),
    ("lena", "lena@demo.local", User.Role.STUDENT, "ru", "demo-student-2026"),
]

# One student with a pending teacher request, to demo the admin review flow.
PENDING_TEACHER_REQUEST = ("dmitry", "I coach the chess club at my school and want to run a class.")


class Command(BaseCommand):
    help = "Fill an empty database with demo data; an existing one is left alone."

    def add_arguments(self, parser):
        parser.add_argument(
            "--reset", action="store_true", help="delete ALL data first, real accounts included"
        )
        parser.add_argument(
            "--no-input", action="store_false", dest="interactive", help="reset without asking"
        )

    @transaction.atomic
    def handle(self, *args, reset, interactive, **options):
        if User.objects.exists():
            if not reset:
                self.stdout.write("The database already has data: nothing changed.")
                return
            self._reset(interactive)
        self._seed()

    def _reset(self, interactive):
        if interactive:
            name = connection.settings_dict["NAME"]
            self.stdout.write(
                f"This deletes ALL data in '{name}': {User.objects.count()} users with their "
                "classes, attempts and ratings. Save a copy first: "
                "docker compose exec db sh /scripts/backup.sh"
            )
            if input(f"Type the database name ({name}) to continue: ").strip() != name:
                raise CommandError("Cancelled, nothing changed.")
        call_command("flush", interactive=False, stdout=self.stdout)

    def _seed(self):
        for username, email, role, language, password in DEMO_USERS:
            user, created = User.objects.update_or_create(
                username=username,
                defaults={
                    "email": email,
                    "role": role,
                    "language": language,
                    # Django admin (internal fallback) is open to the platform admin only.
                    "is_staff": role == User.Role.ADMIN,
                    "is_superuser": role == User.Role.ADMIN,
                    # Demo accounts skip the placement test; register a new one to demo it.
                    "onboarding": OnboardingStatus.DONE,
                    "access_tier": AccessTier.PREMIUM if username in PREMIUM_USERS else AccessTier.FREE,
                    "premium_since": timezone.now() if username in PREMIUM_USERS else None,
                },
            )
            user.set_password(password)
            user.save()
            self.stdout.write(f"{'created' if created else 'updated'} {role}: {username}")

        username, message = PENDING_TEACHER_REQUEST
        applicant = User.objects.get(username=username)
        if not TeacherRequest.objects.filter(
            user=applicant, status=TeacherRequest.Status.PENDING
        ).exists():
            TeacherRequest.objects.create(user=applicant, message=message)
            self.stdout.write(f"created pending teacher request: {username}")

        call_command("import_puzzles", stdout=self.stdout, stderr=self.stderr)
        seed_classes(self.stdout)
        seed_assignments(self.stdout)
        seed_rating_history(self.stdout)

        self.stdout.write(self.style.SUCCESS("Demo data is ready."))
