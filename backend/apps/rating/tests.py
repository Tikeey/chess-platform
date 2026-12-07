from django.test import SimpleTestCase, TestCase

from apps.accounts.models import User

from . import elo
from .models import RatingEvent
from .services import apply_change


class EloTests(SimpleTestCase):
    def test_equal_ratings_give_half_expected_score(self):
        self.assertAlmostEqual(elo.expected_score(1500, 1500), 0.5)

    def test_equal_ratings_move_half_k(self):
        self.assertEqual(elo.rating_delta(1500, 1500, solved=True, k=32), 16)
        self.assertEqual(elo.rating_delta(1500, 1500, solved=False, k=32), -16)

    def test_harder_task_pays_more_and_costs_less(self):
        # 400 points harder: E = 1/11.
        self.assertEqual(elo.rating_delta(1500, 1900, solved=True, k=32), 29)
        self.assertEqual(elo.rating_delta(1500, 1900, solved=False, k=32), -3)

    def test_easier_task_pays_less_and_costs_more(self):
        self.assertEqual(elo.rating_delta(1900, 1500, solved=True, k=32), 3)
        self.assertEqual(elo.rating_delta(1900, 1500, solved=False, k=32), -29)


class LedgerTests(TestCase):
    def test_apply_change_updates_rating_and_writes_event(self):
        user = User.objects.create_user("u", "u@example.com", "pw-12345678")
        self.assertEqual(user.rating, 1500)

        apply_change(user.id, 12, RatingEvent.Reason.PUZZLE)
        apply_change(user.id, -5, RatingEvent.Reason.PUZZLE)

        user.refresh_from_db()
        self.assertEqual(user.rating, 1507)
        self.assertEqual(
            list(user.rating_events.order_by("id").values_list("delta", "rating_after")),
            [(12, 1512), (-5, 1507)],
        )
