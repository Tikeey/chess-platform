from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from apps.classes.models import Classroom, Membership
from apps.classes.tests import client_for, make_user
from apps.puzzles.models import Task

FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"


class SearchTests(TestCase):
    def setUp(self):
        self.admin = make_user("admin", "admin")
        self.teacher = make_user("kasparova", "teacher")
        self.other_teacher = make_user("forkmaster", "teacher")
        self.student = make_user("student")
        self.public = Classroom.objects.create(
            title="Tactics for beginners", description="Forks and pins", type="public",
            owner=self.admin,
        )
        self.mine = Classroom.objects.create(
            title="Chess club A", type="private", owner=self.teacher, join_code="AAAA2345"
        )
        self.pending = Classroom.objects.create(
            title="Chess club pending", type="private", owner=self.teacher, join_code="BBBB2345"
        )
        self.hidden = Classroom.objects.create(
            title="Secret chess club", type="private", owner=self.other_teacher,
            join_code="CCCC2345",
        )
        Membership.objects.create(classroom=self.mine, user=self.student, status="approved")
        Membership.objects.create(classroom=self.pending, user=self.student, status="pending")
        self.fork = Task.objects.create(
            title="Tactic #abc", difficulty=1200, position_fen=FEN, solution_moves="a1a8",
            themes="fork middlegame", source="lichess", source_id="abc12",
        )
        Task.objects.create(
            title="Mate in one", difficulty=900, position_fen=FEN, solution_moves="a1a8",
            themes="mateIn1", source="teacher",
        )

    def search(self, query, user=None):
        response = client_for(user or self.student).get("/api/search/", {"q": query})
        self.assertEqual(response.status_code, 200)
        return response.json()

    def titles(self, data, kind="classes"):
        return [item["title"] for item in data["results"][kind]["items"]]

    def test_needs_login(self):
        self.assertEqual(APIClient().get("/api/search/", {"q": "chess"}).status_code, 403)

    def test_short_query_returns_nothing(self):
        data = self.search(" c ")
        self.assertEqual(data["query"], "")
        for kind in ("classes", "puzzles", "teachers"):
            self.assertEqual(data["results"][kind], {"count": 0, "items": []})

    def test_student_sees_only_classes_they_may_open(self):
        data = self.search("chess")
        # Approved member of club A; pending in "pending"; outsider of the secret one.
        self.assertEqual(self.titles(data), ["Chess club A"])
        self.assertEqual(data["results"]["classes"]["count"], 1)

    def test_owner_and_admin_see_their_private_classes(self):
        self.assertEqual(
            self.titles(self.search("chess", self.teacher)), ["Chess club A", "Chess club pending"]
        )
        self.assertEqual(len(self.titles(self.search("chess", self.admin))), 3)

    def test_classes_match_description_case_insensitive(self):
        self.assertEqual(self.titles(self.search("FORKS")), ["Tactics for beginners"])

    def test_title_prefix_ranks_first(self):
        Classroom.objects.create(title="Advanced club chess", type="public", owner=self.admin)
        self.assertEqual(
            self.titles(self.search("chess")), ["Chess club A", "Advanced club chess"]
        )

    def test_puzzles_by_title_theme_and_lichess_id(self):
        self.assertEqual(self.titles(self.search("mate"), "puzzles"), ["Mate in one"])
        self.assertEqual(self.titles(self.search("fork"), "puzzles"), ["Tactic #abc"])
        self.assertEqual(self.titles(self.search("ABC12"), "puzzles"), ["Tactic #abc"])
        item = self.search("fork")["results"]["puzzles"]["items"][0]
        self.assertNotIn("solution_moves", item)

    def test_teachers_with_visible_classes_only(self):
        data = self.search("kasp")
        teachers = data["results"]["teachers"]["items"]
        self.assertEqual([t["username"] for t in teachers], ["kasparova"])
        # The pending class is not shown to the student.
        self.assertEqual([c["title"] for c in teachers[0]["classes"]], ["Chess club A"])

    def test_students_and_admins_are_not_teachers(self):
        self.assertEqual(self.search("stud")["results"]["teachers"]["count"], 0)
        self.assertEqual(self.search("admin")["results"]["teachers"]["count"], 0)

    def test_hidden_class_owner_found_without_the_class(self):
        teachers = self.search("forkm")["results"]["teachers"]["items"]
        self.assertEqual(teachers[0]["classes"], [])

    @override_settings(SEARCH_LIMIT=1)
    def test_count_is_total_items_are_limited(self):
        Classroom.objects.create(title="Chess openings", type="public", owner=self.admin)
        data = self.search("chess")
        self.assertEqual(data["results"]["classes"]["count"], 2)
        self.assertEqual(len(data["results"]["classes"]["items"]), 1)
