import unittest
from datetime import datetime, timedelta, timezone
from backend.scoring import IST, Link, Scoring


class ReferralTests(unittest.TestCase):
    def setUp(self):
        self.at = datetime(2026, 12, 21, 10, tzinfo=IST)
        self.s = Scoring({
            "A": Link("ana", "one", "x"),
            "B": Link("ana", "one", "linkedin"),
            "C": Link("ana", "two", "x"),
            "D": Link("ben", "three", "x"),
            "E": Link("ben", "three", "generic"),
        })

    def visit(self, code="A", visitor="v1", at=None, product="one", eligible=True):
        return self.s.visit(code, product, visitor, at or self.at, eligible=eligible)

    def test_one_daily_bonus_per_channel(self):
        self.assertEqual(self.visit(), 3)
        self.assertEqual(self.visit(visitor="v2"), 2)
        self.assertEqual(self.visit("B", "v3"), 3)

    def test_refresh_and_switching_channels(self):
        self.visit()
        self.assertEqual(self.visit(), 0)
        self.assertEqual(self.visit("B"), 0)
        self.assertEqual(self.visit("B", "v2"), 3)

    def test_bonus_shared_across_builders_own_products(self):
        self.visit()
        self.assertEqual(self.visit("C", product="two"), 2)
        self.assertEqual(self.visit("D", product="three"), 3)

    def test_no_bonus_for_generic_link(self):
        self.assertEqual(self.visit("E", product="three"), 2)

    def test_excluded_visits_cannot_claim_daily_bonus(self):
        self.assertEqual(self.visit(visitor="ana"), 0)
        self.assertEqual(self.visit(eligible=False), 0)
        self.assertEqual(self.visit(code="fake"), 0)
        self.assertEqual(self.visit(product="wrong"), 0)
        self.assertEqual(self.visit(), 3)

    def test_next_day_same_week(self):
        self.visit()
        tomorrow = self.at + timedelta(days=1)
        self.assertEqual(self.visit(at=tomorrow), 0)
        self.assertEqual(self.visit(visitor="v2", at=tomorrow), 3)

    def test_monday_reset_in_india(self):
        sunday = datetime(2026, 12, 20, 18, 29, tzinfo=timezone.utc)
        monday = sunday + timedelta(minutes=1)
        self.assertEqual(self.visit(at=sunday), 3)
        self.assertEqual(self.s.weekly_score("one", monday), 0)
        self.assertEqual(self.visit(at=monday), 3)
        self.assertEqual(self.s.lifetime("ana"), 6)

    def test_first_referrer_and_retries(self):
        self.visit()
        later = self.at + timedelta(hours=1)
        self.visit("D", at=later, product="three")
        self.assertEqual(self.s.verified_signup("u1", "v1", later), 5)
        self.assertEqual(self.s.verified_signup("u1", "v1", later), 0)
        self.assertEqual(self.s.first_publication("u1", later), 10)
        self.assertEqual(self.s.first_publication("u1", later), 0)
        self.assertEqual(self.s.lifetime("ana"), 18)
        self.assertEqual(self.s.lifetime("ben"), 3)

    def test_expired_referral(self):
        self.visit()
        later = self.at + timedelta(days=7)
        self.assertEqual(self.s.verified_signup("u1", "v1", later), 0)
        self.assertEqual(self.s.first_publication("u1", later), 0)

    def test_no_signup_reward_for_owner(self):
        self.visit()
        self.assertEqual(self.s.verified_signup("ana", "v1", self.at), 0)
        self.assertEqual(self.s.first_publication("ana", self.at), 0)
