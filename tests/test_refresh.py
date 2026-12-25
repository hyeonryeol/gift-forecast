import unittest

from pipeline.fetch import MODELS
from pipeline.refresh import why_not

SLUGS = ["a", "b"]


def asked(week="2026-12-27", ok=len(MODELS), slugs=SLUGS, **weeks):
    return {s: {"week_start": weeks.get(s, week), "responses": [{"model_id": m, "status": "ok" if i < ok else "failed"} for i, m in enumerate(MODELS)]} for s in slugs}


class RefreshTest(unittest.TestCase):
    def test_a_finished_new_week_is_taken(self):
        self.assertEqual(why_not(asked(), "2026-12-20", SLUGS), "")

    def test_the_same_or_an_older_week_is_left_alone(self):
        self.assertIn("새로 나온 주가 없어요", why_not(asked(), "2026-12-27", SLUGS))
        self.assertIn("새로 나온 주가 없어요", why_not(asked("2026-12-20"), "2026-12-27", SLUGS))

    def test_a_week_still_being_measured_is_left_alone(self):
        self.assertIn("측정 주가 달라요", why_not(asked(b="2026-12-20"), "2026-12-20", SLUGS))
        self.assertIn("답이 8편뿐", why_not(asked(ok=4), "2026-12-20", SLUGS))
        self.assertIn("안 나온 질문이 1개", why_not(asked(slugs=["a"]), "2026-12-20", SLUGS))


if __name__ == "__main__":
    unittest.main()
