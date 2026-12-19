from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.assignments.models import Assignment
from apps.puzzles.models import Attempt, Task
from apps.rating.models import RatingEvent
from apps.rating.services import apply_change

from .models import Classroom, Lesson, Membership
from .tests import client_for, make_user

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"  # a1a8 is mate


def make_task(n=0):
    return Task.objects.create(
        title=f"Mate {n}", difficulty=1500, position_fen=FEN, solution_moves="a1a8",
        source="lichess", source_id=f"t{n}",
    )


def rated_event(user, delta, days_ago=1, classroom=None, reason=RatingEvent.Reason.PUZZLE):
    event = apply_change(user.id, delta, reason, classroom_id=classroom and classroom.id)
    RatingEvent.objects.filter(pk=event.pk).update(created_at=timezone.now() - timedelta(days=days_ago))
    user.refresh_from_db()
    return event


class ClassTagTests(TestCase):
    def setUp(self):
        self.teacher = make_user("teacher", "teacher")
        self.student = make_user("student")
        self.outsider = make_user("outsider")
        self.club = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )
        Membership.objects.create(classroom=self.club, user=self.student, status="approved")
        self.task = make_task()
        self.lesson = Lesson.objects.create(classroom=self.club, title="L1")
        self.lesson.lesson_tasks.create(task=self.task)

    def solve(self, user, **context):
        client = client_for(user)
        attempt = client.post(f"/api/puzzles/{self.task.id}/attempts/", context, format="json").json()
        client.post(f"/api/attempts/{attempt['id']}/moves/", {"uci": "a1a8"}, format="json")
        return Attempt.objects.get(pk=attempt["id"])

    def test_lesson_context_tags_attempt_and_rating_event(self):
        attempt = self.solve(self.student, lesson=self.lesson.id)
        self.assertEqual(attempt.classroom, self.club)
        self.assertEqual(attempt.rating_event.classroom, self.club)

    def test_assignment_context(self):
        assignment = Assignment.objects.create(
            classroom=self.club, title="HW", due_at=timezone.now() + timedelta(days=1)
        )
        assignment.assignment_tasks.create(task=self.task)
        self.assertEqual(self.solve(self.student, assignment=assignment.id).classroom, self.club)

    def test_no_tag_without_valid_context(self):
        other_lesson = Lesson.objects.create(classroom=self.club, title="Empty")
        self.assertIsNone(self.solve(self.student, lesson=other_lesson.id).classroom)  # puzzle not in it
        self.assertIsNone(self.solve(self.outsider, lesson=self.lesson.id).classroom)  # not a member
        self.assertIsNone(self.solve(make_user("third"), lesson="abc").classroom)


class LeaderboardTests(TestCase):
    def setUp(self):
        self.admin = make_user("admin", "admin")
        self.teacher = make_user("teacher", "teacher")
        self.a, self.b, self.c, self.d = (make_user(n) for n in ("anna", "bob", "carl", "dana"))
        self.outsider = make_user("outsider")
        # Everybody has passed the placement test, so their level is known.
        User.objects.update(onboarding="done")
        self.club = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )
        self.course = Classroom.objects.create(title="Course", type="public", owner=self.admin)
        self.empty = Classroom.objects.create(title="Empty", type="public", owner=self.admin)
        for user in (self.a, self.b, self.c):
            Membership.objects.create(classroom=self.club, user=user, status="approved")
        Membership.objects.create(classroom=self.club, user=self.d, status="pending")
        Membership.objects.create(classroom=self.course, user=self.d, status="approved")

        rated_event(self.a, 100, classroom=self.club)   # 1600, active, 100 class points
        rated_event(self.b, 100)                         # 1600, active
        rated_event(self.c, -100, days_ago=30)          # 1400, inactive (too long ago)
        rated_event(self.d, 300)                         # 1800, active, only approved in Course

    def test_class_leaderboard(self):
        data = client_for(self.a).get(f"/api/classes/{self.club.id}/leaderboard/").json()
        rows = [(r["rank"], r["user"]["username"], r["rating"], r["active"], r["class_points"]) for r in data["members"]]
        self.assertEqual(
            rows,
            [(1, "anna", 1600, True, 100), (1, "bob", 1600, True, 0), (3, "carl", 1400, False, 0)],
        )
        self.assertEqual(data["active_days"], 14)

    def test_private_leaderboard_is_hidden_from_outsiders(self):
        response = client_for(self.outsider).get(f"/api/classes/{self.club.id}/leaderboard/")
        self.assertEqual(response.status_code, 404)

    def test_class_ranking(self):
        data = client_for(self.outsider).get("/api/classes/ranking/").json()["classes"]
        summary = [(r["rank"], r["title"], r["average_rating"], r["active_count"], r["members_count"]) for r in data]
        self.assertEqual(
            summary,
            [(1, "Course", 1800, 1, 1), (2, "Club", 1600, 2, 3), (None, "Empty", None, 0, 0)],
        )
        club = data[1]
        self.assertEqual((club["can_open"], club["is_mine"], club["owner"]["username"]), (False, False, "teacher"))
        self.assertNotIn("members", club)

    def test_member_without_a_level_has_no_place(self):
        # bob skipped the test: his 1600 says little, so it must not beat tested members.
        User.objects.filter(pk=self.b.pk).update(onboarding="calibrating")
        data = client_for(self.a).get(f"/api/classes/{self.club.id}/leaderboard/").json()
        rows = [(r["rank"], r["user"]["username"], r["level_known"]) for r in data["members"]]
        self.assertEqual(rows, [(1, "anna", True), (2, "carl", True), (None, "bob", False)])

        rated_event(self.a, -200)  # anna 1400; with bob the average would be 1500
        ranking = client_for(self.a).get("/api/classes/ranking/").json()["classes"]
        club = next(r for r in ranking if r["title"] == "Club")
        self.assertEqual((club["average_rating"], club["active_count"], club["members_count"]), (1400, 1, 3))
        card = client_for(self.outsider).get(f"/api/classes/{self.club.id}/").json()
        self.assertEqual(card["average_rating"], 1400)

    def test_ranking_marks_my_classes(self):
        data = client_for(self.a).get("/api/classes/ranking/").json()["classes"]
        club = next(r for r in data if r["title"] == "Club")
        self.assertEqual((club["can_open"], club["is_mine"]), (True, True))

    def test_onboarding_events_do_not_make_a_member_active(self):
        rated_event(self.c, 0, reason=RatingEvent.Reason.ONBOARDING)
        data = client_for(self.a).get(f"/api/classes/{self.club.id}/leaderboard/").json()
        self.assertFalse(next(r for r in data["members"] if r["user"]["username"] == "carl")["active"])
