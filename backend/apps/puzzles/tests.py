from io import StringIO

from django.core.management import call_command
from django.test import SimpleTestCase, TestCase
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.rating.models import RatingEvent

from . import chess_logic
from .models import Attempt, Task

# A real Lichess row (mate in 2). Its first move is the opponent's.
LICHESS_FEN = "5R2/p1p3rk/8/3P2qr/8/1P1Q4/P4KP1/8 b - - 6 42"
LICHESS_MOVES = "h7h6 f8h8 g7h7 h8h7".split()

# Back-rank mate in 1 with two mating moves: a1a8 (stored) and b1b8.
BACK_RANK_FEN = "7k/6pp/8/8/8/8/8/RR4K1 w - - 0 1"


class ChessLogicTests(SimpleTestCase):
    def test_from_lichess_plays_the_opponent_move_first(self):
        fen, moves = chess_logic.from_lichess(LICHESS_FEN, LICHESS_MOVES)
        self.assertEqual(fen, "5R2/p1p3r1/7k/3P2qr/8/1P1Q4/P4KP1/8 w - - 7 43")
        self.assertEqual(moves, ["f8h8", "g7h7", "h8h7"])

    def test_invalid_fen(self):
        for fen in ["", "not a fen", "8/8/8/8/8/8/8/8 w - - 0 1"]:
            with self.assertRaises(chess_logic.PuzzleError) as ctx:
                chess_logic.validate_puzzle(fen, ["e2e4"])
            self.assertEqual(ctx.exception.code, "invalid_fen")

    def test_solution_rules(self):
        cases = [
            ([], "solution_empty", None),
            (["a1a8", "h8h8"], "solution_must_end_with_student_move", None),
            (["a1a9"], "illegal_solution_move", 0),
            (["g1f1", "h8g8", "a1a9"], "illegal_solution_move", 2),
            (["a1a8", "h7h6", "b1b8"], "solution_continues_after_game_end", 0),
        ]
        for moves, code, index in cases:
            with self.assertRaises(chess_logic.PuzzleError, msg=moves) as ctx:
                chess_logic.validate_puzzle(BACK_RANK_FEN, moves)
            self.assertEqual((ctx.exception.code, ctx.exception.index), (code, index))

    def test_validate_normalizes(self):
        fen, moves = chess_logic.validate_puzzle(f"  {BACK_RANK_FEN} ", [" A1A8 "])
        self.assertEqual((fen, moves), (BACK_RANK_FEN, ["a1a8"]))

    def test_any_mating_move_is_correct(self):
        import chess

        board = chess.Board(BACK_RANK_FEN)
        self.assertTrue(chess_logic.check_move(board, "a1a8", "b1b8")[1])
        self.assertFalse(chess_logic.check_move(board, "a1a8", "g1f1")[1])
        with self.assertRaises(chess_logic.PuzzleError):
            chess_logic.check_move(board, "a1a8", "a1h8")


def make_task(fen=BACK_RANK_FEN, moves="a1a8", difficulty=1500, **extra):
    return Task.objects.create(
        title=extra.pop("title", "Back rank"),
        difficulty=difficulty,
        position_fen=fen,
        solution_moves=moves,
        themes=extra.pop("themes", "mate mateIn1"),
        source=extra.pop("source", Task.Source.LICHESS),
        **extra,
    )


class PuzzleApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("stud", "stud@example.com", "pw-12345678")
        self.client = APIClient()
        self.client.force_authenticate(self.user)
        fen, moves = chess_logic.from_lichess(LICHESS_FEN, LICHESS_MOVES)
        self.long_task = make_task(fen, " ".join(moves), title="Mate in 2", themes="mateIn2")
        self.task = make_task()

    def start(self, task):
        response = self.client.post(f"/api/puzzles/{task.id}/attempts/")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def move(self, attempt_id, uci):
        return self.client.post(f"/api/attempts/{attempt_id}/moves/", {"uci": uci}, format="json")

    def test_requires_login(self):
        self.assertEqual(APIClient().get("/api/puzzles/").status_code, 403)

    def test_solution_never_sent(self):
        for url in ["/api/puzzles/", f"/api/puzzles/{self.task.id}/", "/api/puzzles/next/"]:
            self.assertNotIn("a1a8", self.client.get(url).content.decode(), url)
        attempt = self.start(self.task)
        self.assertNotIn("solution", attempt)

    def test_themes_hidden_until_finished(self):
        url = f"/api/puzzles/{self.task.id}/"
        self.assertEqual(self.client.get(url).json()["themes"], [])
        attempt = self.start(self.task)
        self.move(attempt["id"], "a1a8")
        self.assertEqual(self.client.get(url).json()["themes"], ["mate", "mateIn1"])

    def test_solve_multi_move_puzzle_with_opponent_replies(self):
        attempt = self.start(self.long_task)
        self.assertEqual(attempt["fen"], self.long_task.position_fen)
        self.assertTrue(attempt["is_rated"])

        data = self.move(attempt["id"], "f8h8").json()
        self.assertEqual((data["correct"], data["reply"]), (True, "g7h7"))
        self.assertEqual(data["attempt"]["status"], "in_progress")

        data = self.move(attempt["id"], "h8h7").json()
        self.assertEqual((data["correct"], data["reply"]), (True, None))
        self.assertEqual(data["attempt"]["status"], "solved")
        self.assertEqual(data["attempt"]["rating_delta"], 16)
        self.assertEqual(data["rating"], 1516)

    def test_wrong_move_fails_and_costs_rating(self):
        attempt = self.start(self.task)
        data = self.move(attempt["id"], "g1f1").json()
        self.assertFalse(data["correct"])
        self.assertEqual(data["attempt"]["status"], "failed")
        self.assertEqual(data["rating"], 1484)
        event = RatingEvent.objects.get(user=self.user)
        self.assertEqual((event.delta, event.rating_after, event.attempt_id), (-16, 1484, attempt["id"]))

    def test_alternative_mate_solves(self):
        attempt = self.start(self.task)
        self.assertEqual(self.move(attempt["id"], "b1b8").json()["attempt"]["status"], "solved")

    def test_retry_is_not_rated(self):
        attempt = self.start(self.task)
        self.move(attempt["id"], "g1f1")
        retry = self.start(self.task)
        self.assertNotEqual(retry["id"], attempt["id"])
        self.assertFalse(retry["is_rated"])
        data = self.move(retry["id"], "a1a8").json()
        self.assertEqual(data["attempt"]["status"], "solved")
        self.assertIsNone(data["attempt"]["rating_delta"])
        self.assertEqual(data["rating"], 1484)
        self.assertEqual(RatingEvent.objects.filter(user=self.user).count(), 1)

    def test_start_resumes_open_attempt(self):
        attempt = self.start(self.long_task)
        self.move(attempt["id"], "f8h8")
        again = self.start(self.long_task)
        self.assertEqual(again["id"], attempt["id"])
        self.assertTrue(again["is_rated"])
        self.assertNotEqual(again["fen"], self.long_task.position_fen)

    def test_illegal_move_is_rejected_without_failing(self):
        attempt = self.start(self.task)
        for uci in ["a1h8", "zzzz"]:
            response = self.move(attempt["id"], uci)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["fields"], {"uci": ["illegal_move"]})
        self.assertEqual(Attempt.objects.get(pk=attempt["id"]).status, "in_progress")

    def test_finished_attempt_conflict(self):
        attempt = self.start(self.task)
        self.move(attempt["id"], "a1a8")
        response = self.move(attempt["id"], "a1a8")
        self.assertEqual((response.status_code, response.json()), (409, {"code": "attempt_finished"}))

    def test_other_users_attempt_is_not_found(self):
        attempt = self.start(self.task)
        other = User.objects.create_user("other", "other@example.com", "pw-12345678")
        client = APIClient()
        client.force_authenticate(other)
        response = client.post(f"/api/attempts/{attempt['id']}/moves/", {"uci": "a1a8"}, format="json")
        self.assertEqual(response.status_code, 404)

    def test_list_filters_and_results(self):
        attempt = self.start(self.task)
        self.move(attempt["id"], "g1f1")  # failed
        data = self.client.get("/api/puzzles/").json()
        self.assertEqual(data["count"], 2)
        results = {item["id"]: item["my_result"] for item in data["results"]}
        self.assertEqual(results, {self.task.id: "failed", self.long_task.id: None})

        ids = lambda query: [t["id"] for t in self.client.get(f"/api/puzzles/?{query}").json()["results"]]
        self.assertEqual(ids("status=failed"), [self.task.id])
        self.assertEqual(ids("status=new"), [self.long_task.id])
        self.assertEqual(ids("status=solved"), [])
        self.assertEqual(ids("min_rating=1600"), [])
        self.assertEqual(ids("q=back"), [self.task.id])
        self.assertEqual(ids("q=mateIn2"), [self.long_task.id])

        retry = self.start(self.task)
        self.move(retry["id"], "a1a8")
        self.assertEqual(ids("status=solved"), [self.task.id])
        self.assertEqual(ids("status=failed"), [])

    def test_failed_filter_ignores_other_users(self):
        self.move(self.start(self.task)["id"], "g1f1")
        other = User.objects.create_user("other", "other@example.com", "pw-12345678")
        Attempt.objects.create(user=other, task=self.task, status="solved", is_rated=False)
        data = self.client.get("/api/puzzles/?status=failed").json()
        self.assertEqual([t["id"] for t in data["results"]], [self.task.id])

    def test_opening_a_puzzle_is_not_an_attempt(self):
        data = self.client.get(f"/api/puzzles/{self.long_task.id}/").json()
        self.assertEqual(
            (data["attempt"], data["is_rated"], data["position_fen"]),
            (None, True, self.long_task.position_fen),
        )
        self.assertEqual(Attempt.objects.count(), 0)
        attempt = self.start(self.long_task)
        self.move(attempt["id"], "f8h8")
        data = self.client.get(f"/api/puzzles/{self.long_task.id}/").json()
        self.assertEqual(data["attempt"]["id"], attempt["id"])
        self.assertNotEqual(data["attempt"]["fen"], data["position_fen"])

    def test_hints_hidden_in_lists_until_finished(self):
        task = make_task(title="Mate in 1 #zz9", source_id="zz9", source_url="https://lichess.org/x")
        row = lambda: next(
            t for t in self.client.get("/api/puzzles/").json()["results"] if t["id"] == task.id
        )
        detail = lambda: self.client.get(f"/api/puzzles/{task.id}/").json()
        self.assertEqual((row()["title"], row()["themes"]), ("Puzzle #zz9", []))
        self.assertEqual((detail()["title"], detail()["source_url"]), ("Puzzle #zz9", None))
        self.move(self.start(task)["id"], "a1a8")
        self.assertEqual((row()["title"], row()["themes"]), ("Mate in 1 #zz9", ["mate", "mateIn1"]))
        self.assertEqual(detail()["source_url"], "https://lichess.org/x")

    def test_next_picks_untried_task(self):
        attempt = self.start(self.task)
        self.move(attempt["id"], "a1a8")
        self.assertEqual(self.client.get("/api/puzzles/next/").json()["task"]["id"], self.long_task.id)
        attempt = self.start(self.long_task)
        self.assertEqual(self.client.get("/api/puzzles/next/").json(), {"task": None})


class TeacherPuzzleTests(TestCase):
    payload = {
        "title": "Back rank",
        "difficulty": 900,
        "position_fen": BACK_RANK_FEN,
        "solution": "a1a8",
        "themes": "mate, backRankMate",
    }

    def client_for(self, role):
        user = User.objects.create_user(role, f"{role}@example.com", "pw-12345678", role=role)
        client = APIClient()
        client.force_authenticate(user)
        return client, user

    def test_student_cannot_create(self):
        client, _ = self.client_for("student")
        self.assertEqual(client.post("/api/puzzles/", self.payload, format="json").status_code, 403)

    def test_teacher_creates_validated_puzzle(self):
        client, teacher = self.client_for("teacher")
        response = client.post("/api/puzzles/", self.payload, format="json")
        self.assertEqual(response.status_code, 201)
        task = Task.objects.get(pk=response.json()["id"])
        self.assertEqual(
            (task.source, task.created_by, task.solution_moves, task.themes),
            ("teacher", teacher, "a1a8", "mate backRankMate"),
        )

    def test_teacher_puzzle_is_not_rated_for_students(self):
        client, _ = self.client_for("teacher")
        payload = {**self.payload, "difficulty": 3000}
        task_id = client.post("/api/puzzles/", payload, format="json").json()["id"]
        student, user = self.client_for("student")
        self.assertIsNone(student.get("/api/puzzles/next/").json()["task"])
        self.assertFalse(student.get(f"/api/puzzles/{task_id}/").json()["is_rated"])
        attempt = student.post(f"/api/puzzles/{task_id}/attempts/").json()
        data = student.post(f"/api/attempts/{attempt['id']}/moves/", {"uci": "a1a8"}, format="json").json()
        self.assertEqual((data["attempt"]["status"], data["rating"]), ("solved", 1500))

    def test_own_puzzle_is_not_rated(self):
        client, _ = self.client_for("teacher")
        task_id = client.post("/api/puzzles/", self.payload, format="json").json()["id"]
        attempt = client.post(f"/api/puzzles/{task_id}/attempts/").json()
        self.assertFalse(attempt["is_rated"])

    def test_same_puzzle_twice_is_rejected(self):
        client, _ = self.client_for("teacher")
        self.assertEqual(client.post("/api/puzzles/", self.payload, format="json").status_code, 201)
        response = client.post("/api/puzzles/", self.payload, format="json")
        self.assertEqual(response.json()["fields"], {"position_fen": ["puzzle_duplicate"]})

    def test_validation_codes(self):
        client, _ = self.client_for("admin")
        cases = [
            ({"position_fen": "bad"}, {"position_fen": ["invalid_fen"]}),
            ({"solution": "a1a9"}, {"solution": ["illegal_solution_move"]}),
            ({"solution": "a1a8 h7h6"}, {"solution": ["solution_must_end_with_student_move"]}),
            ({"themes": "mate; drop"}, {"themes": ["invalid_theme"]}),
            ({"difficulty": 5000}, {"difficulty": ["max_value"]}),
        ]
        for change, fields in cases:
            response = client.post("/api/puzzles/", {**self.payload, **change}, format="json")
            self.assertEqual(response.status_code, 400, change)
            self.assertEqual(response.json()["fields"], fields, change)


class ImportTests(TestCase):
    def test_fixture_imports_idempotently(self):
        call_command("import_puzzles", stdout=StringIO(), stderr=StringIO())
        count = Task.objects.filter(source="lichess").count()
        self.assertGreaterEqual(count, 150)
        call_command("import_puzzles", stdout=StringIO(), stderr=StringIO())
        self.assertEqual(Task.objects.filter(source="lichess").count(), count)
        task = Task.objects.filter(source="lichess").first()
        # Stored solutions start with the student's move and end with one.
        self.assertEqual(len(task.solution) % 2, 1)

    def test_import_keeps_edited_puzzles(self):
        call_command("import_puzzles", stdout=StringIO(), stderr=StringIO())
        task = Task.objects.filter(source="lichess").first()
        original = task.title
        Task.objects.filter(pk=task.pk).update(title="Edited by admin")
        call_command("import_puzzles", stdout=StringIO(), stderr=StringIO())
        task.refresh_from_db()
        self.assertEqual(task.title, "Edited by admin")
        call_command("import_puzzles", update=True, stdout=StringIO(), stderr=StringIO())
        task.refresh_from_db()
        self.assertEqual(task.title, original)
