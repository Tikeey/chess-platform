
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from .models import TeacherRequest, User

STRONG_PASSWORD = "Knight-Fork-2026"


def make_user(username, role=User.Role.STUDENT, password=STRONG_PASSWORD):
    return User.objects.create_user(
        username=username, email=f"{username}@example.com", password=password, role=role
    )


class RegisterTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def register(self, **overrides):
        payload = {
            "username": "newbie",
            "email": "Newbie@Example.com",
            "password": STRONG_PASSWORD,
            "language": "kk",
        }
        payload.update(overrides)
        return self.client.post(reverse("register"), payload, format="json")

    def test_register_creates_student_and_logs_in(self):
        response = self.register()
        self.assertEqual(response.status_code, 201)
        user = response.json()["user"]
        self.assertEqual(user["role"], "student")
        self.assertEqual(user["language"], "kk")
        self.assertEqual(user["email"], "newbie@example.com")
        self.assertNotIn("password", user)
        me = self.client.get(reverse("me")).json()["user"]
        self.assertEqual(me["username"], "newbie")

    def test_role_cannot_be_chosen_at_registration(self):
        response = self.register(role="admin")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(User.objects.get(username="newbie").role, User.Role.STUDENT)

    def test_duplicate_username_and_email_return_codes(self):
        make_user("taken")
        response = self.register(username="TAKEN", email="taken@example.com")
        self.assertEqual(response.status_code, 400)
        body = response.json()
        self.assertEqual(body["code"], "validation_error")
        self.assertEqual(body["fields"]["username"], ["username_taken"])
        self.assertEqual(body["fields"]["email"], ["email_taken"])

    def test_all_field_errors_are_returned_together(self):
        make_user("taken")
        response = self.register(username="taken", password="12345")
        fields = response.json()["fields"]
        self.assertEqual(fields["username"], ["username_taken"])
        self.assertIn("password_too_short", fields["password"])

    def test_password_similar_to_username_is_rejected(self):
        response = self.register(username="grandmaster", password="grandmaster1")
        self.assertIn("password_too_similar", response.json()["fields"]["password"])

    def test_weak_password_returns_validator_codes(self):
        response = self.register(password="12345")
        self.assertEqual(response.status_code, 400)
        codes = response.json()["fields"]["password"]
        self.assertIn("password_too_short", codes)
        self.assertIn("password_entirely_numeric", codes)


class UsernameIsNotAnEmailTests(TestCase):
    def test_at_sign_is_refused(self):
        data = {"username": "victim@example.com", "email": "x@example.com", "password": STRONG_PASSWORD}
        response = self.client.post(reverse("register"), data, content_type="application/json")
        self.assertEqual(response.json()["fields"], {"username": ["username_has_at"]})

    def test_email_owner_wins_over_an_old_username(self):
        User.objects.create_user("victim@example.com", "x@example.com", "other-pass-123")
        User.objects.create_user("victim", "victim@example.com", STRONG_PASSWORD)
        data = {"login": "victim@example.com", "password": STRONG_PASSWORD}
        response = self.client.post(reverse("login"), data, content_type="application/json")
        self.assertEqual(response.json()["user"]["username"], "victim")


class LoginLogoutTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.user = make_user("player")

    def test_login_with_username_or_email(self):
        for identifier in ("player", "PLAYER@example.com"):
            response = self.client.post(
                reverse("login"), {"login": identifier, "password": STRONG_PASSWORD}, format="json"
            )
            self.assertEqual(response.status_code, 200, identifier)
            self.assertEqual(response.json()["user"]["username"], "player")
            self.client.post(reverse("logout"))

    def test_wrong_password_returns_invalid_credentials(self):
        response = self.client.post(
            reverse("login"), {"login": "player", "password": "nope"}, format="json"
        )
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json(), {"code": "invalid_credentials"})

    def test_inactive_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()
        response = self.client.post(
            reverse("login"), {"login": "player", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.json()["code"], "invalid_credentials")

    def test_logout_ends_session(self):
        self.client.force_login(self.user)
        self.assertEqual(self.client.post(reverse("logout")).status_code, 204)
        self.assertIsNone(self.client.get(reverse("me")).json()["user"])

    def test_login_enforces_csrf(self):
        strict = APIClient(enforce_csrf_checks=True)
        response = strict.post(
            reverse("login"), {"login": "player", "password": STRONG_PASSWORD}, format="json"
        )
        self.assertEqual(response.status_code, 403)


class MeTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_anonymous_gets_null_user(self):
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["user"])

    def test_language_change_from_previous_account_tab(self):
        previous = make_user("previous")
        current = make_user("current")
        self.client.force_login(current)
        original = current.language
        target = "kk" if original != "kk" else "en"
        for account, expected_status in [(previous, 409), (current, 200)]:
            response = self.client.patch(
                reverse("me"), {"language": target}, format="json", HTTP_X_EXPECTED_USER=str(account.pk)
            )
            self.assertEqual(response.status_code, expected_status)
            current.refresh_from_db()
            self.assertEqual(current.language, original if account == previous else target)

    def test_update_language_and_timezone(self):
        self.client.force_login(make_user("player"))
        response = self.client.patch(
            reverse("me"), {"language": "en", "timezone": "Asia/Aqtobe"}, format="json"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["user"]["language"], "en")
        self.assertEqual(response.json()["user"]["timezone"], "Asia/Aqtobe")

    def test_invalid_values_rejected(self):
        self.client.force_login(make_user("player"))
        response = self.client.patch(
            reverse("me"), {"language": "de", "timezone": "Mars/Base"}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        fields = response.json()["fields"]
        self.assertEqual(fields["language"], ["invalid_choice"])
        self.assertEqual(fields["timezone"], ["invalid_timezone"])

    def test_role_cannot_be_changed_through_profile(self):
        user = make_user("player")
        self.client.force_login(user)
        self.client.patch(reverse("me"), {"role": "admin"}, format="json")
        user.refresh_from_db()
        self.assertEqual(user.role, User.Role.STUDENT)

    def test_anonymous_cannot_patch(self):
        response = self.client.patch(reverse("me"), {"language": "en"}, format="json")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "not_authenticated")


class PasswordChangeTests(TestCase):
    NEW = "Bishop-Pin-2027"

    def setUp(self):
        self.user = make_user("player")
        self.client = APIClient()
        self.client.force_login(self.user)

    def change(self, current, new):
        return self.client.post(
            reverse("password-change"),
            {"current_password": current, "new_password": new},
            format="json",
        )

    def test_change_keeps_this_session_and_ends_others(self):
        other_device = APIClient()
        other_device.force_login(self.user)
        self.assertEqual(self.change(STRONG_PASSWORD, self.NEW).status_code, 204)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(self.NEW))
        self.assertEqual(self.client.get(reverse("me")).json()["user"]["username"], "player")
        self.assertIsNone(other_device.get(reverse("me")).json()["user"])

    def test_wrong_current_and_weak_new_password(self):
        fields = self.change("nope", "12345678").json()["fields"]
        self.assertEqual(fields["current_password"], ["wrong_password"])
        self.assertIn("password_too_common", fields["new_password"])
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(STRONG_PASSWORD))

    def test_needs_login(self):
        self.client.logout()
        self.assertEqual(self.change(STRONG_PASSWORD, self.NEW).status_code, 403)


class TeacherRequestTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.student = make_user("student")
        self.admin = make_user("boss", role=User.Role.ADMIN)

    def submit(self, user, message="I teach chess."):
        self.client.force_login(user)
        return self.client.post(reverse("my-teacher-request"), {"message": message}, format="json")

    def test_student_submits_one_pending_request(self):
        first = self.submit(self.student)
        self.assertEqual(first.status_code, 201)
        self.assertEqual(first.json()["request"]["status"], "pending")
        second = self.submit(self.student)
        self.assertEqual(second.status_code, 409)
        self.assertEqual(second.json()["code"], "request_already_pending")

    def test_teacher_cannot_submit(self):
        teacher = make_user("teach", role=User.Role.TEACHER)
        response = self.submit(teacher)
        self.assertEqual(response.status_code, 409)
        self.assertEqual(response.json()["code"], "already_teacher")

    def test_my_request_returns_latest(self):
        self.client.force_login(self.student)
        self.assertIsNone(self.client.get(reverse("my-teacher-request")).json()["request"])
        self.submit(self.student)
        latest = self.client.get(reverse("my-teacher-request")).json()["request"]
        self.assertEqual(latest["status"], "pending")

    def test_admin_approves_and_student_becomes_teacher(self):
        request_id = self.submit(self.student).json()["request"]["id"]
        self.client.force_login(self.admin)
        response = self.client.post(reverse("admin-teacher-request-approve", args=[request_id]))
        self.assertEqual(response.status_code, 200)
        body = response.json()["request"]
        self.assertEqual(body["status"], "approved")
        self.assertEqual(body["reviewed_by"]["username"], "boss")
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, User.Role.TEACHER)

    def test_admin_rejects_and_student_can_apply_again(self):
        request_id = self.submit(self.student).json()["request"]["id"]
        self.client.force_login(self.admin)
        self.client.post(reverse("admin-teacher-request-reject", args=[request_id]))
        self.student.refresh_from_db()
        self.assertEqual(self.student.role, User.Role.STUDENT)
        self.assertEqual(self.submit(self.student).status_code, 201)

    def test_request_cannot_be_reviewed_twice(self):
        request_id = self.submit(self.student).json()["request"]["id"]
        self.client.force_login(self.admin)
        self.client.post(reverse("admin-teacher-request-approve", args=[request_id]))
        again = self.client.post(reverse("admin-teacher-request-reject", args=[request_id]))
        self.assertEqual(again.status_code, 409)
        self.assertEqual(again.json()["code"], "request_already_reviewed")

    def test_non_admins_cannot_list_or_review(self):
        request_id = self.submit(self.student).json()["request"]["id"]
        for user in (self.student, make_user("teach", role=User.Role.TEACHER)):
            self.client.force_login(user)
            self.assertEqual(self.client.get(reverse("admin-teacher-requests")).status_code, 403)
            approve = self.client.post(reverse("admin-teacher-request-approve", args=[request_id]))
            self.assertEqual(approve.status_code, 403)
            self.assertEqual(approve.json()["code"], "permission_denied")

    def test_admin_list_filters_by_status(self):
        self.submit(self.student)
        self.client.force_login(self.admin)
        pending = self.client.get(reverse("admin-teacher-requests"), {"status": "pending"}).json()
        self.assertEqual(len(pending), 1)
        approved = self.client.get(reverse("admin-teacher-requests"), {"status": "approved"}).json()
        self.assertEqual(approved, [])
        bad = self.client.get(reverse("admin-teacher-requests"), {"status": "weird"})
        self.assertEqual(bad.status_code, 400)

    def test_unknown_request_returns_404(self):
        self.client.force_login(self.admin)
        response = self.client.post(reverse("admin-teacher-request-approve", args=[999]))
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json()["code"], "not_found")


class SuperuserAndSeedTests(TestCase):
    def test_superuser_is_platform_admin(self):
        user = User.objects.create_superuser("root", "root@example.com", STRONG_PASSWORD)
        self.assertEqual(user.role, User.Role.ADMIN)


class PremiumStubTests(TestCase):
    """6.9: premium is a flag with a demo upgrade; it gates join requests to private classes."""

    def setUp(self):
        from apps.classes.models import Classroom
        from apps.classes.tests import make_user

        self.teacher = make_user("coach", "teacher")
        self.student = make_user("kid", access_tier="free")
        self.classroom = Classroom.objects.create(
            title="Club", type="private", owner=self.teacher, join_code="ABCD2345"
        )
        self.client = APIClient()
        self.client.force_authenticate(self.student)

    def test_free_student_sees_class_but_cannot_ask(self):
        preview = self.client.get("/api/join/ABCD2345/").json()
        self.assertTrue(preview["premium_required"])
        response = self.client.post("/api/join/ABCD2345/")
        self.assertEqual(response.status_code, 403)
        self.assertEqual(response.json()["code"], "premium_required")

    def test_upgrade_then_join(self):
        data = self.client.post("/api/plan/upgrade/").json()
        self.assertEqual(data["access_tier"], "premium")
        self.assertIsNotNone(data["premium_since"])
        self.assertEqual(data["user"]["access_tier"], "premium")
        self.assertEqual(self.client.post("/api/join/ABCD2345/").status_code, 200)
        self.assertEqual(self.client.post("/api/plan/upgrade/").json()["code"], "plan_unchanged")

    def test_cancel_keeps_existing_classes(self):
        from apps.classes.models import Membership

        self.client.post("/api/plan/upgrade/")
        self.client.post("/api/join/ABCD2345/")
        Membership.objects.filter(user=self.student).update(status="approved")
        data = self.client.post("/api/plan/cancel/").json()
        self.assertEqual((data["access_tier"], data["premium_since"]), ("free", None))
        self.assertEqual(self.client.get(f"/api/classes/{self.classroom.id}/").status_code, 200)

    def test_staff_and_public_courses_need_no_premium(self):
        from apps.classes.models import Classroom
        from apps.classes.tests import make_user

        other = make_user("coach2", "teacher", access_tier="free")
        client = APIClient()
        client.force_authenticate(other)
        self.assertEqual(client.post("/api/join/ABCD2345/").status_code, 200)
        course = Classroom.objects.create(title="Open", type="public", owner=self.teacher)
        self.assertEqual(self.client.post(f"/api/classes/{course.id}/join/").status_code, 200)

    def test_plan_shows_price(self):
        data = self.client.get("/api/plan/").json()
        self.assertEqual((data["access_tier"], data["currency"]), ("free", "KZT"))
        self.assertTrue(data["needs_premium_to_join"])
