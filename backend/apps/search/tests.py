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

    def test_private_classes_are_found_but_stay_locked(self):
        items = self.search("chess")["results"]["classes"]["items"]
        self.assertEqual(
            [(c["title"], c["my_status"], c["can_open"], c["join_code"]) for c in items],
            [
                ("Chess club A", "approved", True, None),
                ("Chess club pending", "pending", False, None),
                ("Secret chess club", None, False, None),
            ],
        )

    def test_classes_match_description_case_insensitive(self):
        self.assertEqual(self.titles(self.search("FORKS")), ["Tactics for beginners"])

    def test_title_prefix_ranks_first(self):
        Classroom.objects.create(title="Advanced club chess", type="public", owner=self.admin)
        self.assertEqual(
            self.titles(self.search("chess")),
            ["Chess club A", "Chess club pending", "Advanced club chess", "Secret chess club"],
        )

    def test_puzzles_by_title_theme_and_lichess_id(self):
        self.assertEqual(self.titles(self.search("mate"), "puzzles"), ["Mate in one"])
        self.assertEqual(self.titles(self.search("fork"), "puzzles"), ["Tactic #abc"])
        self.assertEqual(self.titles(self.search("ABC12"), "puzzles"), ["Tactic #abc"])
        item = self.search("fork")["results"]["puzzles"]["items"][0]
        self.assertNotIn("solution_moves", item)

    def test_teachers_with_their_classes(self):
        data = self.search("kasp")
        teachers = data["results"]["teachers"]["items"]
        self.assertEqual([t["username"] for t in teachers], ["kasparova"])
        self.assertEqual(
            [c["title"] for c in teachers[0]["classes"]], ["Chess club A", "Chess club pending"]
        )

    def test_localized_theme_names_and_id_labels(self):
        for word in ("Fork", "ВИЛКА", "Шанышқы", "ШАНЫШҚЫ", "Puzzle #abc12", "Есеп #ABC12", "Задача #abc12"):
            with self.subTest(word=word):
                self.assertEqual(self.titles(self.search(word), "puzzles"), [self.fork.title])
        for query in ("##", "abc#", "wrong#abc12", "Задача #"):
            with self.subTest(query=query):
                self.assertEqual(self.titles(self.search(query), "puzzles"), [])

    def test_inactive_teacher_is_not_listed(self):
        self.teacher.is_active = False
        self.teacher.save(update_fields=["is_active"])
        self.assertEqual(self.search("kasp")["results"]["teachers"]["count"], 0)

    def test_cyrillic_and_kazakh_content_and_whitespace(self):
        self.public.title = "Шахмат үйірмесі"
        self.public.description = "Разбор партий"
        self.public.save()
        self.teacher.username = "Мұғалім"
        self.teacher.save()
        self.assertEqual(self.titles(self.search("  ШАХМАТ   ҮЙІРМЕСІ ")), [self.public.title])
        self.assertEqual(self.titles(self.search("РАЗБОР")), [self.public.title])
        self.assertEqual(self.search("МҰҒАЛІМ")["results"]["teachers"]["count"], 1)

    def test_long_query_and_literal_wildcards(self):
        self.assertEqual(len(self.search("x" * 500)["query"]), 100)
        self.assertFalse(any(row["count"] for row in self.search("%_")["results"].values()))

    def test_teacher_cards_do_not_include_private_data(self):
        teacher = self.search("forkmaster")["results"]["teachers"]["items"][0]
        self.assertNotIn("email", teacher)
        self.assertEqual(teacher["classes"], [
            {"id": self.hidden.pk, "title": self.hidden.title, "type": "private"}
        ])

    def test_students_and_admins_are_not_teachers(self):
        self.assertEqual(self.search("stud")["results"]["teachers"]["count"], 0)
        self.assertEqual(self.search("admin")["results"]["teachers"]["count"], 0)

    @override_settings(SEARCH_LIMIT=1)
    def test_count_is_total_items_are_limited(self):
        Classroom.objects.create(title="Chess openings", type="public", owner=self.admin)
        data = self.search("chess")
        self.assertEqual(data["results"]["classes"]["count"], 4)
        self.assertEqual(len(data["results"]["classes"]["items"]), 1)
