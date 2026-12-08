from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.classes.models import Classroom, Membership
from apps.classes.tests import client_for, make_user
from apps.puzzles.models import Attempt, Task

from .models import Assignment

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"


def make_task(n):
    return Task.objects.create(
        title=f"Puzzle {n}", difficulty=1000 + n, position_fen=FEN,
        solution_moves="a1a8", source="teacher",
    )


def attempt(user, task, status, finished_at=None, rated=False):
    return Attempt.objects.create(
        user=user, task=task, status=status, is_rated=rated, finished_at=finished_at
    )


class AssignmentTestCase(TestCase):
    def setUp(self):
        self.admin = make_user("admin", "admin")
        self.teacher = make_user("teacher", "teacher")
        self.student = make_user("student")
        self.second = make_user("second")
        self.outsider = make_user("outsider")
        self.private = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )
        self.public = Classroom.objects.create(title="Open", type="public", owner=self.admin)
        for user in (self.student, self.second):
            Membership.objects.create(classroom=self.private, user=user, status="approved")
        Membership.objects.create(classroom=self.private, user=self.outsider, status="pending")
        self.tasks = [make_task(n) for n in range(3)]
        self.due = timezone.now() + timedelta(days=3)

    def create(self, user=None, classroom=None, **extra):
        payload = {
            "title": "Week 1",
            "due_at": self.due.isoformat(),
            "task_ids": [task.id for task in self.tasks],
            **extra,
        }
        classroom = classroom or self.private
        return client_for(user or self.teacher).post(
            f"/api/classes/{classroom.id}/assignments/", payload, format="json"
        )


class CreateTests(AssignmentTestCase):
    def test_teacher_creates_assignment(self):
        response = self.create()
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual([t["id"] for t in data["tasks"]], [t.id for t in self.tasks])
        self.assertEqual(data["class_progress"], {"students": 2, "done": 0})
        self.assertNotIn("solution_moves", data["tasks"][0])

    def test_only_private_classes(self):
        response = self.create(user=self.admin, classroom=self.public)
        self.assertEqual((response.status_code, response.json()), (409, {"code": "assignments_private_only"}))

    def test_students_cannot_create(self):
        self.assertEqual(self.create(user=self.student).status_code, 403)
        self.assertEqual(self.create(user=self.outsider).status_code, 404)

    def test_validation(self):
        past = (timezone.now() - timedelta(hours=1)).isoformat()
        response = self.create(due_at=past, task_ids=[])
        self.assertEqual(
            response.json()["fields"],
            {"due_at": ["due_in_past"], "task_ids": ["assignment_needs_tasks"]},
        )
        response = self.create(task_ids=[999999])
        self.assertEqual(response.json()["fields"], {"task_ids": ["unknown_task"]})
        many = [t.id for t in self.tasks] + [make_task(n).id for n in range(10, 28)]  # 21
        response = self.create(task_ids=many)
        self.assertEqual(response.json()["fields"], {"task_ids": ["too_many_tasks"]})

    def test_edit_keeps_past_due_date_but_rejects_a_new_past_one(self):
        assignment_id = self.create().json()["id"]
        Assignment.objects.filter(pk=assignment_id).update(due_at=timezone.now() - timedelta(days=1))
        url = f"/api/assignments/{assignment_id}/"
        client = client_for(self.teacher)
        old_due = client.get(url).json()["due_at"]
        response = client.patch(url, {"title": "Renamed", "due_at": old_due}, format="json")
        self.assertEqual(response.status_code, 200)
        past = (timezone.now() - timedelta(hours=2)).isoformat()
        response = client.patch(url, {"due_at": past}, format="json")
        self.assertEqual(response.json()["fields"], {"due_at": ["due_in_past"]})


class VisibilityTests(AssignmentTestCase):
    def test_pending_member_and_outsider_see_nothing(self):
        assignment_id = self.create().json()["id"]
        for user in (self.outsider, make_user("stranger")):
            client = client_for(user)
            self.assertEqual(client.get(f"/api/assignments/{assignment_id}/").status_code, 404)
            self.assertEqual(client.get("/api/assignments/").json(), [])

    def test_results_only_for_managers(self):
        assignment_id = self.create().json()["id"]
        url = f"/api/assignments/{assignment_id}/results/"
        self.assertEqual(client_for(self.student).get(url).status_code, 403)
        self.assertEqual(client_for(self.admin).get(url).status_code, 200)

    def test_my_assignments_lists_member_and_owner_classes(self):
        self.create()
        mine = client_for(self.student).get("/api/assignments/").json()
        self.assertEqual(len(mine), 1)
        self.assertEqual(mine[0]["my_progress"], {"solved": 0, "total": 3, "done": False, "late": False})
        self.assertEqual(len(client_for(self.teacher).get("/api/assignments/").json()), 1)


class ResultTests(AssignmentTestCase):
    def test_cells_and_progress(self):
        assignment_id = self.create().json()["id"]
        a, b, c = self.tasks
        now = timezone.now()
        # Solved before the assignment existed: counts (decided 2026-12-08), first try.
        attempt(self.student, a, "solved", now - timedelta(days=10), rated=True)
        # Failed first, solved on a retry after the due date: late, not first try.
        attempt(self.student, b, "failed", now, rated=True)
        attempt(self.student, b, "solved", self.due + timedelta(hours=1))
        # Failed, then an open retry.
        attempt(self.student, c, "failed", now, rated=True)
        attempt(self.student, c, "in_progress")

        rows = client_for(self.teacher).get(f"/api/assignments/{assignment_id}/results/").json()["students"]
        self.assertEqual([row["user"]["username"] for row in rows], ["second", "student"])
        cells = rows[1]["cells"]
        self.assertEqual(
            [(x["status"], x["first_try"], x["late"]) for x in cells],
            [("solved", True, False), ("solved", False, True), ("in_progress", False, False)],
        )
        self.assertEqual(rows[1]["progress"], {"solved": 2, "total": 3, "done": False, "late": True})
        self.assertEqual(rows[0]["cells"][0]["status"], "not_started")

        detail = client_for(self.student).get(f"/api/assignments/{assignment_id}/").json()
        self.assertEqual([t["result"]["status"] for t in detail["tasks"]], ["solved", "solved", "in_progress"])

    def test_class_progress_counts_finished_students(self):
        assignment_id = self.create().json()["id"]
        for task in self.tasks:
            attempt(self.second, task, "solved", timezone.now(), rated=True)
        data = client_for(self.teacher).get(f"/api/assignments/{assignment_id}/").json()
        self.assertEqual(data["class_progress"], {"students": 2, "done": 1})
