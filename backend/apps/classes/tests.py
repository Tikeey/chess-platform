from datetime import timedelta

from django.test import TestCase
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.puzzles.models import Attempt, Task

from .models import Classroom, Lesson, Membership

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"


def make_user(name, role="student", access_tier="premium"):
    # Premium by default, so class tests are not about the paid-part stub (6.9);
    # tests of that rule pass access_tier="free".
    return User.objects.create_user(
        name, f"{name}@example.com", "pw-12345678", role=role, access_tier=access_tier
    )


def client_for(user):
    client = APIClient()
    client.force_authenticate(user)
    return client


class ClassTestCase(TestCase):
    def setUp(self):
        self.admin = make_user("admin", "admin")
        self.teacher = make_user("teacher", "teacher")
        self.student = make_user("student")
        self.other = make_user("other")
        self.public = Classroom.objects.create(
            title="Tactics", type="public", level="beginner", owner=self.admin
        )
        self.private = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )


class CreateTests(ClassTestCase):
    def test_teacher_creates_private_class_with_code(self):
        response = client_for(self.teacher).post(
            "/api/classes/", {"title": "Group B", "type": "private"}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        data = response.json()
        self.assertEqual((data["my_status"], data["can_manage"]), ("owner", True))
        self.assertRegex(data["join_code"], r"^[A-Z2-9]{8}$")

    def test_only_admin_creates_public_course(self):
        payload = {"title": "Open course", "type": "public", "level": "beginner"}
        response = client_for(self.teacher).post("/api/classes/", payload, format="json")
        self.assertEqual((response.status_code, response.json()), (403, {"code": "public_class_admin_only"}))
        response = client_for(self.admin).post("/api/classes/", payload, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(response.json()["join_code"])

    def test_student_cannot_create(self):
        response = client_for(self.student).post(
            "/api/classes/", {"title": "X", "type": "private"}, format="json"
        )
        self.assertEqual(response.status_code, 403)

    def test_type_cannot_change_and_only_owner_edits(self):
        url = f"/api/classes/{self.private.id}/"
        self.assertEqual(client_for(self.student).patch(url, {"title": "Y"}, format="json").status_code, 404)
        response = client_for(self.teacher).patch(url, {"type": "public"}, format="json")
        self.assertEqual(response.json()["fields"], {"type": ["type_cannot_change"]})
        response = client_for(self.teacher).patch(url, {"title": "Club 2"}, format="json")
        self.assertEqual(response.json()["title"], "Club 2")


class VisibilityTests(ClassTestCase):
    def test_outsiders_see_only_the_card_of_a_private_class(self):
        Lesson.objects.create(classroom=self.private, title="Secret plan")
        client = client_for(self.student)
        url = f"/api/classes/{self.private.id}/"
        card = client.get(url).json()
        self.assertEqual(
            (card["title"], card["lessons_count"], card["can_open"], card["my_status"]),
            ("Club", 1, False, None),
        )
        self.assertIsNone(card["join_code"])
        self.assertIsNone(card["pending_count"])
        self.assertNotIn("Secret plan", str(card))
        for inside in ("lessons/", "leaderboard/", "assignments/", "members/"):
            self.assertEqual(client.get(url + inside).status_code, 404, inside)
        self.assertEqual(client.patch(url, {"title": "X"}, format="json").status_code, 404)
        self.assertEqual(client.delete(url).status_code, 404)
        self.assertTrue(client.get(f"/api/classes/{self.public.id}/").json()["can_open"])

    def test_private_catalog_and_premium_lock(self):
        free = make_user("free", access_tier="free")
        row = client_for(free).get("/api/classes/?scope=private").json()
        self.assertEqual([(c["title"], c["premium_required"]) for c in row], [("Club", True)])
        response = client_for(free).post(f"/api/classes/{self.private.id}/join/")
        self.assertEqual((response.status_code, response.json()), (403, {"code": "premium_required"}))
        row = client_for(self.student).get("/api/classes/?scope=private").json()
        self.assertFalse(row[0]["premium_required"])
        # A public course never needs premium.
        row = client_for(free).get("/api/classes/?scope=public").json()
        self.assertFalse(row[0]["premium_required"])

    def test_owner_sees_the_number_of_requests(self):
        Membership.objects.create(classroom=self.private, user=self.student, status="pending")
        Membership.objects.create(classroom=self.private, user=self.other, status="approved")
        data = client_for(self.teacher).get("/api/classes/").json()[0]
        self.assertEqual((data["pending_count"], data["members_count"]), (1, 1))
        self.assertIsNone(client_for(self.other).get("/api/classes/").json()[0]["pending_count"])

    def test_list_queries_do_not_grow_with_classes(self):
        client = client_for(self.student)
        with CaptureQueriesContext(connection) as before:
            client.get("/api/classes/?scope=private")
        for n in range(5):
            Classroom.objects.create(
                title=f"C{n}", type="private", owner=self.teacher, join_code=f"CODE000{n}"
            )
        with CaptureQueriesContext(connection) as after:
            self.assertEqual(len(client.get("/api/classes/?scope=private").json()), 6)
        self.assertEqual(len(before), len(after))

    def test_join_code_only_for_managers(self):
        Membership.objects.create(classroom=self.private, user=self.student, status="approved")
        data = client_for(self.student).get(f"/api/classes/{self.private.id}/").json()
        self.assertIsNone(data["join_code"])
        data = client_for(self.teacher).get(f"/api/classes/{self.private.id}/").json()
        self.assertEqual(data["join_code"], "ABCD2345")

    def test_lists(self):
        Membership.objects.create(classroom=self.private, user=self.student, status="pending")
        client = client_for(self.student)
        mine = client.get("/api/classes/").json()
        self.assertEqual([(c["title"], c["my_status"]) for c in mine], [("Club", "pending")])
        public = client.get("/api/classes/?scope=public").json()
        self.assertEqual([(c["title"], c["my_status"]) for c in public], [("Tactics", None)])
        # Owners see the user name, never the email.
        self.assertEqual(public[0]["owner"], {"id": self.admin.id, "username": "admin"})


class JoinTests(ClassTestCase):
    def test_public_join_is_instant_and_leave_works(self):
        client = client_for(self.student)
        data = client.post(f"/api/classes/{self.public.id}/join/").json()
        self.assertEqual((data["my_status"], data["members_count"]), ("approved", 1))
        self.assertEqual(client.post(f"/api/classes/{self.public.id}/leave/").status_code, 204)
        response = client.post(f"/api/classes/{self.public.id}/leave/")
        self.assertEqual(response.json(), {"code": "not_a_member"})

    def test_private_request_without_code_and_withdrawal(self):
        client = client_for(self.student)
        url = f"/api/classes/{self.private.id}"
        data = client.post(f"{url}/join/").json()
        self.assertEqual((data["my_status"], data["can_open"]), ("pending", False))
        self.assertEqual(client.post(f"{url}/leave/").status_code, 204)
        self.assertIsNone(client.get(f"{url}/").json()["my_status"])
        self.assertEqual(client.post(f"{url}/join/").json()["my_status"], "pending")

    def test_join_by_code_flow(self):
        client = client_for(self.student)
        preview = client.get("/api/join/abcd2345/").json()  # code is case-insensitive
        self.assertEqual((preview["title"], preview["my_status"]), ("Club", None))
        self.assertIsNone(preview["join_code"])

        self.assertEqual(client.post("/api/join/ABCD2345/").json()["my_status"], "pending")
        response = client.post("/api/join/ABCD2345/")
        self.assertEqual(response.json(), {"code": "join_request_pending"})
        # Pending is not enough to see the class.
        self.assertEqual(client.get(f"/api/classes/{self.private.id}/lessons/").status_code, 404)

        teacher = client_for(self.teacher)
        pending = teacher.get(f"/api/classes/{self.private.id}/members/?status=pending").json()
        self.assertEqual([m["user"]["username"] for m in pending], ["student"])
        self.assertEqual((pending[0]["user"]["rating"], pending[0]["user"]["level"]), (1500, None))
        membership_id = pending[0]["id"]

        # Only the owner decides.
        self.assertEqual(client_for(self.other).post(f"/api/memberships/{membership_id}/approve/").status_code, 404)
        self.assertEqual(teacher.post(f"/api/memberships/{membership_id}/approve/").json()["status"], "approved")
        response = teacher.post(f"/api/memberships/{membership_id}/reject/")
        self.assertEqual(response.json(), {"code": "membership_not_pending"})

        self.assertEqual(client.get(f"/api/classes/{self.private.id}/").json()["my_status"], "approved")
        self.assertEqual(client.post("/api/join/ABCD2345/").json(), {"code": "already_member"})

    def reject(self, hours_ago=0):
        return Membership.objects.create(
            classroom=self.private, user=self.student, status="rejected",
            decided_at=timezone.now() - timedelta(hours=hours_ago),
        )

    def test_rejected_student_waits_a_day_before_asking_again(self):
        membership = self.reject(hours_ago=23)
        client = client_for(self.student)
        url = f"/api/classes/{self.private.id}"
        self.assertIsNotNone(client.get(f"{url}/").json()["retry_at"])
        for path in (f"{url}/join/", "/api/join/ABCD2345/"):
            self.assertEqual(client.post(path).json(), {"code": "join_retry_later"})
        # Withdrawing a declined request does not reset the waiting time.
        self.assertEqual(client.post(f"{url}/leave/").json(), {"code": "not_a_member"})

        Membership.objects.filter(pk=membership.pk).update(
            decided_at=timezone.now() - timedelta(hours=25)
        )
        self.assertIsNone(client.get(f"{url}/").json()["retry_at"])
        self.assertEqual(client.post(f"{url}/join/").json()["my_status"], "pending")

    def test_declined_request_is_shown_for_a_week(self):
        membership = self.reject(hours_ago=48)
        client = client_for(self.student)
        self.assertEqual([c["my_status"] for c in client.get("/api/classes/").json()], ["rejected"])
        Membership.objects.filter(pk=membership.pk).update(
            decided_at=timezone.now() - timedelta(days=8)
        )
        self.assertEqual(client.get("/api/classes/").json(), [])

    def test_owner_can_accept_after_declining_by_mistake(self):
        membership = self.reject()
        teacher = client_for(self.teacher)
        response = teacher.post(f"/api/memberships/{membership.id}/reject/")
        self.assertEqual(response.json(), {"code": "membership_not_pending"})
        response = teacher.post(f"/api/memberships/{membership.id}/approve/")
        self.assertEqual(response.json()["status"], "approved")

    def test_bad_code_and_owner(self):
        response = client_for(self.student).get("/api/join/NOPE0000/")
        self.assertEqual((response.status_code, response.json()), (404, {"code": "join_code_invalid"}))
        response = client_for(self.teacher).post("/api/join/ABCD2345/")
        self.assertEqual(response.json(), {"code": "already_owner"})

    def test_regenerate_code_invalidates_old_one(self):
        data = client_for(self.teacher).post(f"/api/classes/{self.private.id}/regenerate-code/").json()
        self.assertNotEqual(data["join_code"], "ABCD2345")
        self.assertEqual(client_for(self.student).get("/api/join/ABCD2345/").status_code, 404)

    def test_owner_removes_member(self):
        membership = Membership.objects.create(classroom=self.private, user=self.student, status="approved")
        self.assertEqual(client_for(self.teacher).delete(f"/api/memberships/{membership.id}/").status_code, 204)
        self.assertFalse(Membership.objects.filter(pk=membership.pk).exists())


class LessonTests(ClassTestCase):
    def setUp(self):
        super().setUp()
        self.task1 = Task.objects.create(
            title="Back rank", difficulty=900, position_fen=FEN, solution_moves="a1a8", source="teacher"
        )
        self.task2 = Task.objects.create(
            title="Back rank 2", difficulty=950, position_fen=FEN, solution_moves="b1b8", source="teacher"
        )

    def test_owner_creates_lessons_in_order_with_tasks(self):
        client = client_for(self.teacher)
        url = f"/api/classes/{self.private.id}/lessons/"
        first = client.post(
            url,
            {"title": "Mates", "content": "```fen\n" + FEN + "\n```", "level_no": 3,
             "task_ids": [self.task2.id, self.task1.id, self.task2.id]},
            format="json",
        )
        self.assertEqual(first.status_code, 201)
        data = first.json()
        self.assertEqual([t["id"] for t in data["tasks"]], [self.task2.id, self.task1.id])
        self.assertIsNone(data["level_no"])  # levels only in public courses
        self.assertNotIn("solution_moves", str(data))
        second = client.post(url, {"title": "Pins"}, format="json").json()
        self.assertEqual((second["position"], second["previous_id"]), (1, data["id"]))

    def test_validation_and_permissions(self):
        url = f"/api/classes/{self.public.id}/lessons/"
        response = client_for(self.admin).post(url, {"title": "X", "task_ids": [999]}, format="json")
        self.assertEqual(response.json()["fields"], {"task_ids": ["unknown_task"]})
        # A teacher cannot add lessons to someone else's course.
        self.assertEqual(client_for(self.teacher).post(url, {"title": "X"}, format="json").status_code, 403)
        private_url = f"/api/classes/{self.private.id}/lessons/"
        self.assertEqual(client_for(self.student).get(private_url).status_code, 404)

    def test_progress_and_lesson_view(self):
        lesson = Lesson.objects.create(classroom=self.public, title="Mates", position=0)
        lesson.lesson_tasks.create(task=self.task1, position=0)
        lesson.lesson_tasks.create(task=self.task2, position=1)
        empty = Lesson.objects.create(classroom=self.public, title="Intro", position=1)
        client = client_for(self.student)

        def done():
            data = client.get(f"/api/classes/{self.public.id}/lessons/").json()
            return {item["id"]: (item["tasks_count"], item["done"]) for item in data}

        self.assertEqual(done(), {lesson.id: (2, False), empty.id: (0, False)})
        Attempt.objects.create(user=self.student, task=self.task1, is_rated=True, status="solved")
        Attempt.objects.create(user=self.student, task=self.task2, is_rated=True, status="failed")
        self.assertEqual(done()[lesson.id], (2, False))
        Attempt.objects.create(user=self.student, task=self.task2, is_rated=False, status="solved")
        self.assertEqual(done()[lesson.id], (2, True))

        data = client.get(f"/api/lessons/{lesson.id}/").json()
        self.assertEqual([t["my_result"] for t in data["tasks"]], ["solved", "solved"])
        self.assertEqual((data["previous_id"], data["next_id"], data["can_manage"]), (None, empty.id, False))

    def test_lessons_and_classes_come_in_order(self):
        for title, level, position in (("C", 2, 0), ("B", 1, 5), ("A", 1, 1)):
            Lesson.objects.create(
                classroom=self.public, title=title, level_no=level, position=position
            )
        Classroom.objects.create(title="Endgame", type="public", owner=self.admin)
        client = client_for(self.student)
        lessons = client.get(f"/api/classes/{self.public.id}/lessons/").json()
        self.assertEqual([item["title"] for item in lessons], ["A", "B", "C"])
        classes = client.get("/api/classes/?scope=public").json()
        self.assertEqual([item["title"] for item in classes], ["Endgame", "Tactics"])

    def test_lesson_without_puzzles_is_marked_as_read(self):
        intro = Lesson.objects.create(classroom=self.public, title="Intro")
        practice = Lesson.objects.create(classroom=self.public, title="Practice", position=1)
        practice.lesson_tasks.create(task=self.task1)
        hidden = Lesson.objects.create(classroom=self.private, title="Plan")
        client = client_for(self.student)
        self.assertFalse(client.get(f"/api/lessons/{intro.id}/").json()["done"])
        for _ in range(2):  # twice is fine
            self.assertTrue(client.post(f"/api/lessons/{intro.id}/read/").json()["done"])
        response = client.post(f"/api/lessons/{practice.id}/read/")
        self.assertEqual(response.json(), {"code": "lesson_has_puzzles"})
        self.assertEqual(client.post(f"/api/lessons/{hidden.id}/read/").status_code, 404)
        data = client.get(f"/api/classes/{self.public.id}/lessons/").json()
        self.assertEqual([item["done"] for item in data], [True, False])
        # Somebody else's mark does not count.
        self.assertFalse(client_for(self.other).get(f"/api/lessons/{intro.id}/").json()["done"])

    def test_edit_and_delete_lesson(self):
        lesson = Lesson.objects.create(classroom=self.private, title="Old", position=0)
        lesson.lesson_tasks.create(task=self.task1)
        client = client_for(self.teacher)
        data = client.patch(
            f"/api/lessons/{lesson.id}/", {"title": "New", "task_ids": [self.task2.id]}, format="json"
        ).json()
        self.assertEqual((data["title"], [t["id"] for t in data["tasks"]]), ("New", [self.task2.id]))
        data = client.patch(f"/api/lessons/{lesson.id}/", {"content": "Text"}, format="json").json()
        self.assertEqual(len(data["tasks"]), 1)  # tasks kept when task_ids is not sent
        self.assertEqual(client_for(self.student).delete(f"/api/lessons/{lesson.id}/").status_code, 404)
        self.assertEqual(client.delete(f"/api/lessons/{lesson.id}/").status_code, 204)
