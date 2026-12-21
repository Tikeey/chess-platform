from django.conf import settings
from django.test import TestCase
from rest_framework.test import APIClient

from apps.accounts.models import OnboardingStatus, User
from apps.classes.models import Classroom
from apps.puzzles.models import Attempt, Task
from apps.rating.levels import level_for
from apps.rating.models import RatingEvent

from .models import OnboardingTest

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"  # a1a8 mates; g1f2 is legal but wrong
ANSWERS = {"experience": "rules", "goals": ["tactics"]}


def make_task(n, difficulty):
    return Task.objects.create(
        title=f"T{n}", difficulty=difficulty, position_fen=FEN, solution_moves="a1a8",
        source="lichess", source_id=f"s{n}",
    )


class OnboardingTestCase(TestCase):
    def setUp(self):
        # Two candidates per band, plus puzzles outside every band.
        for n, difficulty in enumerate([1000, 1050, 1400, 1450, 1800, 1850, 600, 2100]):
            make_task(n, difficulty)
        self.client = APIClient()
        response = self.client.post(
            "/api/auth/register/",
            {"username": "newbie", "email": "newbie@example.com", "password": "a-long-pass-123"},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.user = User.objects.get(username="newbie")

    def get(self):
        return self.client.get("/api/onboarding/").json()

    def start(self):
        return self.client.post("/api/onboarding/", ANSWERS, format="json")

    def play(self, task_id, correct):
        attempt = self.client.post(f"/api/puzzles/{task_id}/attempts/", {}, format="json").json()
        uci = "a1a8" if correct else "g1f2"
        return self.client.post(f"/api/attempts/{attempt['id']}/moves/", {"uci": uci}, format="json").json()


class FlowTests(OnboardingTestCase):
    def test_selected_puzzles_survive_admin_deletion_until_the_last_move(self):
        tasks = self.start().json()["test"]["tasks"]
        admin = APIClient()
        admin.force_authenticate(User.objects.create_user(username="reviewer", role="admin"))
        usage = admin.get("/api/admin/puzzles/").json()["results"]
        self.assertEqual(sum(row["used_count"] for row in usage), 3)
        for task in tasks:
            self.assertTrue(task["title"].startswith("Puzzle #"))
            response = admin.delete(f"/api/admin/puzzles/{task['id']}/")
            self.assertEqual((response.status_code, response.json()["code"]), (409, "puzzle_in_use"))
            self.assertEqual(self.get()["test"]["status"], "in_progress")
            self.play(task["id"], correct=True)
        self.assertEqual(self.get()["test"]["initial_rating"], 1500)
        self.assertEqual(RatingEvent.objects.filter(user=self.user).count(), 1)

    def test_new_user_is_pending_and_gets_three_puzzles_from_the_bands(self):
        state = self.get()
        self.assertEqual((state["status"], state["can_start"], state["test"]), ("pending", True, None))
        test = self.start().json()["test"]
        difficulties = [task["difficulty"] for task in test["tasks"]]
        self.assertEqual(len(difficulties), 3)
        self.assertTrue(1000 <= difficulties[0] <= 1050)
        self.assertTrue(1400 <= difficulties[1] <= 1450)
        self.assertTrue(1800 <= difficulties[2] <= 1850)
        self.assertNotIn("solution_moves", test["tasks"][0])

    def test_one_mistake_gives_1300_and_intermediate(self):
        tasks = self.start().json()["test"]["tasks"]
        first = self.play(tasks[0]["id"], correct=True)
        self.assertFalse(first["attempt"]["is_rated"])
        self.assertIsNone(first["attempt"]["rating_delta"])
        self.play(tasks[1]["id"], correct=False)
        last = self.play(tasks[2]["id"], correct=True)
        self.assertEqual(last["rating"], 1300)

        state = self.get()
        self.assertEqual(state["status"], "done")
        self.assertEqual(
            (state["test"]["status"], state["test"]["mistakes"], state["test"]["initial_rating"], state["test"]["level"]),
            ("completed", 1, 1300, "intermediate"),
        )
        self.assertEqual(state["user"]["level"], "intermediate")
        event = RatingEvent.objects.get(user=self.user)
        self.assertEqual((event.reason, event.delta, event.rating_after), ("onboarding", -200, 1300))

    def test_all_failed_gives_900_beginner_and_retries_do_not_count(self):
        tasks = self.start().json()["test"]["tasks"]
        self.play(tasks[0]["id"], correct=False)
        self.play(tasks[0]["id"], correct=True)  # a retry: the first attempt counts
        self.play(tasks[1]["id"], correct=False)
        self.play(tasks[2]["id"], correct=False)
        state = self.get()
        self.assertEqual((state["test"]["initial_rating"], state["test"]["level"]), (900, "beginner"))
        self.assertEqual(Attempt.objects.filter(user=self.user, is_rated=True).count(), 0)

    def test_cannot_retake(self):
        tasks = self.start().json()["test"]["tasks"]
        for task in tasks:
            self.play(task["id"], correct=True)
        self.assertEqual(self.get()["test"]["initial_rating"], 1500)
        response = self.start()
        self.assertEqual((response.status_code, response.json()), (409, {"code": "onboarding_unavailable"}))

    def test_start_twice_returns_the_same_test(self):
        first = self.start().json()["test"]["tasks"]
        self.assertEqual(self.start().json()["test"]["tasks"], first)
        self.assertEqual(OnboardingTest.objects.count(), 1)

    def test_questionnaire_is_validated(self):
        response = self.client.post("/api/onboarding/", {"experience": "grandmaster"}, format="json")
        self.assertEqual(response.json()["fields"], {"experience": ["invalid_choice"], "goals": ["required"]})


class GoalTests(OnboardingTestCase):
    def post(self, **answers):
        return self.client.post("/api/onboarding/", {"experience": "rules", **answers}, format="json")

    def test_several_goals_are_saved_without_repeats(self):
        state = self.post(goals=["endgame", "tactics", "endgame"]).json()
        self.assertEqual(state["test"]["goals"], ["endgame", "tactics"])

    def test_one_old_style_goal_is_a_list_of_one(self):
        self.assertEqual(self.post(goal="basics").json()["test"]["goals"], ["basics"])

    def test_goals_are_required_and_known(self):
        self.assertEqual(self.post(goals=[]).status_code, 400)
        self.assertEqual(self.post(goals=["chess960"]).status_code, 400)
        self.assertEqual(OnboardingTest.objects.count(), 0)


class OrderTests(OnboardingTestCase):
    def test_hard_easy_medium_writes_the_rating_once(self):
        tasks = self.start().json()["test"]["tasks"]
        self.play(tasks[2]["id"], correct=False)
        self.play(tasks[0]["id"], correct=True)
        self.assertFalse(RatingEvent.objects.filter(user=self.user).exists())
        self.assertEqual(self.play(tasks[1]["id"], correct=True)["rating"], 1300)
        self.play(tasks[2]["id"], correct=True)  # a retry after the test
        events = RatingEvent.objects.filter(user=self.user, reason="onboarding")
        self.assertEqual([(e.delta, e.rating_after) for e in events], [(-200, 1300)])

    def test_two_unfinished_puzzles_keep_their_positions(self):
        # Two student moves each, so a puzzle can be left in the middle.
        Task.objects.update(position_fen="7k/8/8/8/8/8/8/R5K1 w - - 0 1", solution_moves="a1a7 h8g8 a7a8")
        tasks = self.start().json()["test"]["tasks"]
        ids = [task["id"] for task in tasks]
        positions = {}
        for task_id in (ids[2], ids[0]):
            attempt = self.client.post(f"/api/puzzles/{task_id}/attempts/", {}, format="json").json()
            data = self.client.post(f"/api/attempts/{attempt['id']}/moves/", {"uci": "a1a7"}, format="json").json()
            positions[task_id] = data["attempt"]["fen"]
        state = self.get()["test"]["tasks"]
        self.assertEqual([task["id"] for task in state], ids)
        self.assertEqual([task["result"] for task in state], ["in_progress", None, "in_progress"])
        for task_id, fen in positions.items():
            self.assertEqual(self.client.get(f"/api/puzzles/{task_id}/").json()["attempt"]["fen"], fen)


class SkipTests(OnboardingTestCase):
    def test_skip_then_take_later(self):
        self.assertEqual(self.client.post("/api/onboarding/skip/").json()["status"], "skipped")
        self.assertTrue(self.get()["can_start"])
        self.assertEqual(self.start().status_code, 200)

    def test_no_test_after_a_rated_puzzle(self):
        self.client.post("/api/onboarding/skip/")
        outside = Task.objects.get(difficulty=600)
        self.assertTrue(self.play(outside.id, correct=True)["attempt"]["is_rated"])
        self.assertFalse(self.get()["can_start"])
        self.assertEqual(self.start().status_code, 409)

    def test_first_rated_start_closes_placement_even_if_move_is_interrupted(self):
        outside = Task.objects.get(difficulty=600)
        url = f"/api/puzzles/{outside.id}/"
        self.assertTrue(self.client.get(url).json()["placement_available"])
        opened = self.client.post(url + "attempts/").json()
        self.assertEqual(opened["onboarding"], "calibrating")
        self.assertFalse(self.get()["can_start"])
        self.assertFalse(self.client.get(url).json()["placement_available"])
        self.assertEqual(self.start().status_code, 409)
        self.assertEqual(self.client.post(url + "attempts/").json()["id"], opened["id"])
        self.assertFalse(RatingEvent.objects.filter(user=self.user).exists())

    def test_unrated_start_keeps_placement_available(self):
        task = Task.objects.create(title="Practice", source="teacher", difficulty=900,
                                   position_fen=FEN, solution_moves="a1a8")
        self.client.post(f"/api/puzzles/{task.pk}/attempts/")
        self.assertTrue(self.get()["can_start"])
        self.assertEqual(self.start().status_code, 200)

    def test_rated_puzzles_wait_until_the_test_is_finished(self):
        outside = Task.objects.get(difficulty=600)
        tasks = self.start().json()["test"]["tasks"]
        # A legacy open attempt from before the placement cutoff changed.
        opened = Attempt.objects.create(user=self.user, task=outside, is_rated=True)
        other = Task.objects.get(difficulty=2100)
        blocked = [
            self.client.post(f"/api/puzzles/{other.id}/attempts/"),
            self.client.post(f"/api/attempts/{opened.id}/moves/", {"uci": "a1a8"}, format="json"),
        ]
        for response in blocked:
            self.assertEqual((response.status_code, response.json()), (409, {"code": "onboarding_in_progress"}))
        for task in tasks:
            self.play(task["id"], correct=True)
        self.assertEqual(self.get()["test"]["initial_rating"], 1500)
        self.assertTrue(self.play(outside.id, correct=True)["attempt"]["is_rated"])

    def test_level_is_unknown_without_the_test(self):
        self.client.post("/api/onboarding/skip/")
        self.assertIsNone(self.client.get("/api/auth/me/").json()["user"]["level"])
        data = self.play(Task.objects.get(difficulty=600).id, correct=True)
        self.assertEqual((data["onboarding"], data["level"]), ("calibrating", None))
        self.assertFalse(self.get()["can_start"])
        for n in range(settings.LEVEL_MIN_RATED - 1):
            task = make_task(100 + n, 1500)
            data = self.play(task.id, correct=False)
        self.assertEqual((data["onboarding"], data["level"]), ("done", level_for(data["rating"])))

    def test_cannot_skip_a_running_test(self):
        self.start()
        response = self.client.post("/api/onboarding/skip/")
        self.assertEqual(response.json(), {"code": "onboarding_in_progress"})

    def test_existing_users_are_done(self):
        old = User.objects.create_user("old", "old@example.com", "pw-12345678", onboarding=OnboardingStatus.DONE)
        client = APIClient()
        client.force_authenticate(old)
        self.assertFalse(client.get("/api/onboarding/").json()["can_start"])


class RecommendationTests(OnboardingTestCase):
    def test_courses_for_the_level_and_goal_come_first(self):
        admin = User.objects.create_user("admin", "a@example.com", "pw-12345678", role="admin")
        Classroom.objects.create(title="Advanced play", type="public", level="advanced", owner=admin)
        Classroom.objects.create(title="Endgame basics", type="public", level="beginner", owner=admin)
        Classroom.objects.create(title="Tactics for beginners", type="public", level="beginner", owner=admin)
        Classroom.objects.create(title="Private", type="private", owner=admin, join_code="ABCD2345")
        tasks = self.start().json()["test"]["tasks"]
        for task in tasks:
            self.play(task["id"], correct=False)  # 900: beginner; goal: tactics
        titles = [course["title"] for course in self.get()["recommended"]]
        self.assertEqual(titles, ["Tactics for beginners", "Endgame basics", "Advanced play"])

    def test_every_chosen_goal_counts_and_the_level_still_wins(self):
        admin = User.objects.create_user("admin", "a@example.com", "pw-12345678", role="admin")
        for title, level in [("Tactics and endgame", "advanced"), ("A plain course", "beginner"),
                             ("Endgame tactics", "beginner"), ("Tactics only", "beginner")]:
            Classroom.objects.create(title=title, type="public", level=level, owner=admin)
        self.client.post("/api/onboarding/", {"experience": "new", "goals": ["tactics", "endgame"]}, format="json")
        for task in self.get()["test"]["tasks"]:
            self.play(task["id"], correct=False)
        titles = [course["title"] for course in self.get()["recommended"]]
        self.assertEqual(titles, ["Endgame tactics", "Tactics only", "A plain course"])

    def test_beginner_courses_while_the_level_is_unknown(self):
        admin = User.objects.create_user("admin", "a@example.com", "pw-12345678", role="admin")
        Classroom.objects.create(title="A advanced", type="public", level="advanced", owner=admin)
        Classroom.objects.create(title="B first steps", type="public", level="beginner", owner=admin)
        titles = [course["title"] for course in self.get()["recommended"]]
        self.assertEqual(titles, ["B first steps", "A advanced"])
