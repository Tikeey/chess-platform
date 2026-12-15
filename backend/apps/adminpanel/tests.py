from django.test import TestCase

from apps.accounts.models import TeacherRequest, User
from apps.classes.models import Classroom, Lesson, LessonTask
from apps.classes.tests import client_for, make_user
from apps.puzzles.models import Attempt, Task

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"


class AdminTestCase(TestCase):
    def setUp(self):
        self.admin = make_user("boss", "admin")
        self.teacher = make_user("teacher", "teacher")
        self.student = make_user("student")
        self.client = client_for(self.admin)
        self.classroom = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )
        self.task = Task.objects.create(
            title="Back rank", difficulty=1000, position_fen=FEN, solution_moves="a1a8",
            themes="mateIn1", source="teacher",
        )


class AccessTests(AdminTestCase):
    URLS = [
        "/api/admin/stats/", "/api/admin/users/", "/api/admin/classes/",
        "/api/admin/lessons/", "/api/admin/puzzles/",
    ]

    def test_only_admins(self):
        for user in (self.student, self.teacher):
            for url in self.URLS:
                self.assertEqual(client_for(user).get(url).status_code, 403, url)
        for url in self.URLS:
            self.assertEqual(self.client.get(url).status_code, 200, url)

    def test_stats(self):
        data = self.client.get("/api/admin/stats/").json()
        self.assertEqual(data["users"], {"student": 1, "teacher": 1, "admin": 1})
        self.assertEqual(data["classes"]["private"], 1)
        self.assertEqual(data["puzzles"], 1)


class UserTests(AdminTestCase):
    def test_list_filters(self):
        data = self.client.get("/api/admin/users/", {"role": "teacher"}).json()
        self.assertEqual([u["username"] for u in data["results"]], ["teacher"])
        self.assertEqual(data["results"][0]["owned_classes_count"], 1)
        data = self.client.get("/api/admin/users/", {"q": "STUD"}).json()
        self.assertEqual(data["count"], 1)
        self.assertEqual(self.client.get("/api/admin/users/", {"role": "x"}).status_code, 400)

    def test_create_user(self):
        response = self.client.post(
            "/api/admin/users/",
            {"username": "newt", "email": "NEWT@example.com", "role": "teacher",
             "language": "kk", "password": "Strong-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.content)
        user = User.objects.get(username="newt")
        self.assertEqual((user.email, user.role, user.language), ("newt@example.com", "teacher", "kk"))
        self.assertTrue(user.check_password("Strong-pass-123"))

    def test_create_validates(self):
        response = self.client.post(
            "/api/admin/users/",
            {"username": "teacher", "email": "student@example.com", "role": "student"},
            format="json",
        )
        fields = response.json()["fields"]
        self.assertEqual(set(fields), {"username", "email", "password"})

    def test_change_role_syncs_flags_and_requests(self):
        TeacherRequest.objects.create(user=self.student)
        response = self.client.patch(
            f"/api/admin/users/{self.student.id}/", {"role": "teacher"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        request = TeacherRequest.objects.get(user=self.student)
        self.assertEqual((request.status, request.reviewed_by), ("approved", self.admin))
        self.client.patch(f"/api/admin/users/{self.student.id}/", {"role": "admin"}, format="json")
        self.student.refresh_from_db()
        self.assertTrue(self.student.is_staff and self.student.is_superuser)

    def test_reset_password_and_deactivate(self):
        response = self.client.patch(
            f"/api/admin/users/{self.student.id}/",
            {"password": "Another-pass-456", "is_active": False},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.student.refresh_from_db()
        self.assertTrue(self.student.check_password("Another-pass-456"))
        self.assertFalse(self.student.is_active)

    def test_rating_cannot_be_edited(self):
        self.client.patch(f"/api/admin/users/{self.student.id}/", {"rating": 2500}, format="json")
        self.student.refresh_from_db()
        self.assertEqual(self.student.rating, 1500)

    def test_admin_cannot_lock_themself_out(self):
        url = f"/api/admin/users/{self.admin.id}/"
        for payload in ({"role": "student"}, {"is_active": False}):
            response = self.client.patch(url, payload, format="json")
            self.assertEqual(response.json()["code"], "admin_self_change")
        self.assertEqual(self.client.delete(url).status_code, 409)
        # Editing other own fields is fine.
        self.assertEqual(self.client.patch(url, {"language": "en"}, format="json").status_code, 200)

    def test_class_owner_cannot_be_demoted_or_deleted(self):
        url = f"/api/admin/users/{self.teacher.id}/"
        self.assertEqual(
            self.client.patch(url, {"role": "student"}, format="json").json()["code"],
            "user_owns_classes",
        )
        self.assertEqual(self.client.delete(url).json()["code"], "user_owns_classes")
        self.classroom.delete()
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertFalse(User.objects.filter(pk=self.teacher.pk).exists())


class ListTests(AdminTestCase):
    def test_classes_include_private_with_counts(self):
        data = self.client.get("/api/admin/classes/", {"q": "teach"}).json()
        self.assertEqual(data["results"][0]["title"], "Club")
        self.assertEqual(data["results"][0]["join_code"], "ABCD2345")

    def test_lessons_by_class(self):
        lesson = Lesson.objects.create(classroom=self.classroom, title="Mates", content="", position=1)
        LessonTask.objects.create(lesson=lesson, task=self.task, position=1)
        data = self.client.get("/api/admin/lessons/", {"class": self.classroom.id}).json()
        self.assertEqual(data["results"][0]["tasks_count"], 1)
        self.assertEqual(data["results"][0]["classroom"]["title"], "Club")


class PuzzleTests(AdminTestCase):
    def url(self):
        return f"/api/admin/puzzles/{self.task.id}/"

    def test_list_shows_solution_to_admin(self):
        item = self.client.get("/api/admin/puzzles/").json()["results"][0]
        self.assertEqual(item["solution"], ["a1a8"])

    def test_edit_title_and_themes(self):
        response = self.client.patch(
            self.url(), {"title": "Renamed", "themes": "mateIn1 backRankMate"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.task.refresh_from_db()
        self.assertEqual((self.task.title, self.task.themes), ("Renamed", "mateIn1 backRankMate"))

    def test_edit_solution_is_checked(self):
        response = self.client.patch(self.url(), {"solution": "a1a2 h8g8 b1b8"}, format="json")
        self.assertEqual(response.status_code, 200, response.content)
        response = self.client.patch(self.url(), {"solution": "a1h1"}, format="json")
        self.assertEqual(response.status_code, 400)

    def test_solution_locked_after_attempts(self):
        Attempt.objects.create(user=self.student, task=self.task, status="failed", is_rated=False)
        response = self.client.patch(self.url(), {"solution": "b1b8"}, format="json")
        self.assertEqual(response.json()["code"], "puzzle_has_attempts")
        # The same solution again is not a change.
        self.assertEqual(self.client.patch(self.url(), {"solution": "a1a8"}, format="json").status_code, 200)

    def test_delete_only_unused(self):
        Attempt.objects.create(user=self.student, task=self.task, status="failed", is_rated=False)
        self.assertEqual(self.client.delete(self.url()).json()["code"], "puzzle_in_use")
        Attempt.objects.all().delete()
        self.assertEqual(self.client.delete(self.url()).status_code, 204)
