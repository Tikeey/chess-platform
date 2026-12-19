"""The database is the source of truth: seeding never touches existing data,
and the database itself refuses duplicates."""
from datetime import timedelta
from io import StringIO
from unittest.mock import patch

from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import IntegrityError, transaction
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import TeacherRequest, User
from apps.assignments.models import Assignment
from apps.classes.models import Classroom, Lesson, Membership
from apps.classes.tests import make_user
from apps.core.exceptions import api_exception_handler
from apps.core.uniqueness import number_duplicate_titles
from apps.puzzles.models import Task
from apps.rating.models import RatingEvent


def seed(**options):
    call_command("seed_demo", stdout=StringIO(), stderr=StringIO(), **options)


class SeedTests(TestCase):
    def test_fills_an_empty_database(self):
        seed()
        self.assertEqual(User.objects.filter(role="admin").count(), 1)
        self.assertEqual(Classroom.objects.count(), 4)
        self.assertEqual(Assignment.objects.count(), 2)
        self.assertGreaterEqual(Task.objects.count(), 150)

    def test_second_run_changes_nothing(self):
        seed()
        # Everything the old seed used to bring back or overwrite.
        User.objects.filter(username="aigerim").update(username="aika", access_tier="free")
        Classroom.objects.filter(title="Chess club: group A").update(title="Renamed")
        Lesson.objects.get(title="The fork").delete()
        Membership.objects.filter(user__username="dmitry").delete()
        TeacherRequest.objects.update(status="rejected")
        password = User.objects.get(username="alex").password
        models = [User, Classroom, Lesson, Membership, TeacherRequest, Assignment, Task]
        before = [list(model.objects.order_by("pk").values()) for model in models]

        seed()

        self.assertEqual(before, [list(model.objects.order_by("pk").values()) for model in models])
        self.assertEqual(User.objects.get(username="alex").password, password)

    def test_one_real_user_is_enough_to_skip_seeding(self):
        make_user("real")
        seed()
        self.assertEqual(User.objects.count(), 1)


class DemoActivityTests(TestCase):
    def refresh(self):
        call_command("refresh_demo_activity", stdout=StringIO())

    def test_adds_activity_for_demo_students_only(self):
        seed()
        real = make_user("lena2")
        long_ago = timezone.now() - timedelta(days=30)
        RatingEvent.objects.update(created_at=long_ago)
        before = RatingEvent.objects.count()

        self.refresh()

        fresh = RatingEvent.objects.filter(created_at__gt=long_ago + timedelta(days=1))
        self.assertEqual(
            set(fresh.values_list("user__username", flat=True)),
            {"aigerim", "dmitry", "sofia", "arman", "lena"},
        )
        self.assertEqual(RatingEvent.objects.count(), before + fresh.count())
        self.assertFalse(RatingEvent.objects.filter(user=real).exists())
        for user in User.objects.filter(email__endswith="@demo.local"):
            total = sum(user.rating_events.values_list("delta", flat=True))
            self.assertEqual(user.rating, 1500 + total)  # the ledger still adds up

        count = RatingEvent.objects.count()
        self.refresh()  # already active: nothing more
        self.assertEqual(RatingEvent.objects.count(), count)


class SeedResetTests(TransactionTestCase):
    def test_reset_needs_the_database_name(self):
        make_user("real")
        with patch("builtins.input", return_value="yes"), self.assertRaises(CommandError):
            seed(reset=True)
        self.assertTrue(User.objects.filter(username="real").exists())

    def test_reset_starts_over(self):
        make_user("real")
        seed(reset=True, interactive=False)
        self.assertFalse(User.objects.filter(username="real").exists())
        self.assertTrue(User.objects.filter(username="admin").exists())


class UniquenessTests(TestCase):
    def setUp(self):
        self.teacher = make_user("coach", "teacher")
        self.client = APIClient()
        self.client.force_authenticate(self.teacher)
        self.club = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )

    def assertTaken(self, response):
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json()["fields"], {"title": ["title_taken"]})

    def test_class_title(self):
        data = {"title": "club", "type": "private"}
        self.assertTaken(self.client.post("/api/classes/", data, format="json"))
        other = self.client.post("/api/classes/", {**data, "title": "Other"}, format="json").json()
        url = f"/api/classes/{other['id']}/"
        self.assertTaken(self.client.patch(url, {"title": "Club"}, format="json"))
        self.assertEqual(
            self.client.patch(url, {"title": "OTHER"}, format="json").status_code, 200
        )
        # Another teacher may use the same name.
        self.client.force_authenticate(make_user("coach2", "teacher"))
        self.assertEqual(self.client.post("/api/classes/", data, format="json").status_code, 201)

    def test_lesson_title(self):
        url = f"/api/classes/{self.club.id}/lessons/"
        self.assertEqual(self.client.post(url, {"title": "Pins"}, format="json").status_code, 201)
        self.assertTaken(self.client.post(url, {"title": "pins"}, format="json"))

    def test_assignment_title(self):
        task = Task.objects.create(
            title="T", difficulty=900, source="teacher", solution_moves="a1a8",
            position_fen="6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1",
        )
        data = {"title": "HW", "due_at": timezone.now() + timedelta(days=1), "task_ids": [task.id]}
        url = f"/api/classes/{self.club.id}/assignments/"
        self.assertEqual(self.client.post(url, data, format="json").status_code, 201)
        self.assertTaken(self.client.post(url, data, format="json"))

    def test_database_refuses_duplicates(self):
        Lesson.objects.create(classroom=self.club, title="Pins")
        attempts = [
            lambda: User.objects.create_user("COACH", "x@example.com", "pw"),
            lambda: User.objects.create_user("x", self.teacher.email.upper(), "pw"),
            lambda: Classroom.objects.create(
                title="CLUB", type="private", owner=self.teacher, join_code="ZZZZ2345"
            ),
            lambda: Lesson.objects.create(classroom=self.club, title="pins"),
            lambda: Classroom.objects.create(title="No code", type="private", owner=self.teacher),
        ]
        for create in attempts:
            with self.assertRaises(IntegrityError), transaction.atomic():
                create()

    def test_race_becomes_a_conflict(self):
        try:
            with transaction.atomic():
                Membership.objects.create(classroom=self.club, user=self.teacher)
                Membership.objects.create(classroom=self.club, user=self.teacher)
        except IntegrityError as error:
            response = api_exception_handler(error, {})
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.data, {"code": "duplicate_record"})


class NumberDuplicatesTests(TransactionTestCase):
    def test_migration_renames_and_keeps_every_record(self):
        from django.db import connection

        teacher = make_user("coach", "teacher")
        club = Classroom.objects.create(
            title="Club", type="private", owner=teacher, join_code="ABCD2345"
        )
        constraint = next(
            c for c in Lesson._meta.constraints if c.name == "unique_lesson_title_per_class"
        )
        with connection.schema_editor() as editor:
            editor.remove_constraint(Lesson, constraint)
        try:
            for title in ["Pins", "pins", "Pins (2)", "Pins"]:
                Lesson.objects.create(classroom=club, title=title)
            number_duplicate_titles(Lesson, "classroom_id")
            titles = list(Lesson.objects.order_by("id").values_list("title", flat=True))
            self.assertEqual(titles, ["Pins", "pins (3)", "Pins (2)", "Pins (4)"])
        finally:
            with connection.schema_editor() as editor:
                editor.add_constraint(Lesson, constraint)
