from django.test import TestCase
from django.utils import timezone

from apps.accounts.models import User
from apps.accounts.services import submit_teacher_request, review_teacher_request
from apps.assignments.services import save_assignment
from apps.classes.models import Classroom
from apps.classes.services import request_join, decide, leave
from .models import Notification


class InboxTests(TestCase):
    def setUp(self):
        self.owner, self.admin, self.student = [
            User.objects.create(username=r, email=f"{r}@example.org", role=r, access_tier="premium")
            for r in ("teacher", "admin", "student")
        ]
        self.group = Classroom.objects.create(
            title="Club", type="private", owner=self.owner, join_code="TESTCODE"
        )

    def feed(self, user):
        self.client.force_login(user)
        return self.client.get("/api/notifications/").json()

    def test_permissions_and_read(self):
        self.assertEqual(self.client.get("/api/notifications/").status_code, 403)
        request_join(self.student, self.group)
        item = self.feed(self.owner)["items"][0]
        self.assertEqual(item["kind"], "join_pending")
        self.assertEqual(self.feed(self.student)["items"], [])
        url = f"/api/notifications/{item['id']}/read/"
        self.client.post(url)
        self.assertEqual(self.feed(self.owner)["unread"], 1)
        self.client.post(url)
        self.assertEqual(self.feed(self.owner)["unread"], 0)
        leave(self.student, self.group)
        self.assertEqual(self.feed(self.owner)["items"], [])

    def test_decision_assignment_and_revoked_access(self):
        member = request_join(self.student, self.group)
        data = dict(title="Homework", due_at=timezone.now())
        save_assignment(self.owner, self.group, data.copy())
        self.assertEqual(self.feed(self.student)["unread"], 0)
        decide(self.owner, member.pk, False)
        self.assertEqual(self.feed(self.student)["items"][0]["kind"], "join_rejected")
        decide(self.owner, member.pk, True)
        data["title"] = "Second"
        task = save_assignment(self.owner, self.group, data.copy())
        save_assignment(self.owner, self.group, dict(title="Edited"), task)
        rows = self.feed(self.student)["items"]
        self.assertEqual([r["kind"] for r in rows], ["assignment", "join_approved"])
        self.assertEqual(rows[0]["task"], "Edited")
        self.assertEqual(rows[0]["path"], f"/assignments/{task.pk}")
        self.client.post("/api/notifications/read/")
        self.assertEqual(self.feed(self.student)["unread"], 0)
        leave(self.student, self.group)
        self.assertFalse(Notification.objects.exists())

    def test_teacher_review(self):
        app = submit_teacher_request(self.student)
        self.assertEqual(self.feed(self.admin)["items"][0]["kind"], "teacher_pending")
        self.assertEqual(self.feed(self.owner)["items"], [])
        review_teacher_request(app.pk, self.admin, True)
        self.assertEqual(self.feed(self.admin)["items"], [])
        self.assertEqual(self.feed(self.student)["items"][0]["kind"], "teacher_approved")
