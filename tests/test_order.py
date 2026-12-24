import unittest

from pipeline.order import guesses, places

GROUPS = {"a": {"ids": {"e1", "e2"}}, "b": {"ids": {"e3"}}, "c": {"ids": {"e4"}}}
KEYS = {"a": {"록시땅"}, "b": {"이솝"}, "c": {"헉슬리"}}


def answer(model, text, *ranks, status="ok"):
    return {"model_id": model, "status": status, "response_text": text, "entities": [{"id": i, "rank": r} for i, r in ranks]}


class OrderTest(unittest.TestCase):
    def test_rank_order_and_first_name_of_a_group(self):
        r = {"responses": [answer("m", "이솝\n록시땅\n록시땅 시어", ("e2", 3), ("e1", 2), ("e3", 1))]}
        self.assertEqual(guesses(r, GROUPS, KEYS, {"a": {"m"}, "b": {"m"}}), {"m": ["b", "a"]})

    def test_name_without_rank_goes_by_its_line(self):
        r = {"responses": [answer("m", "록시땅이 무난해요\n헉슬리도 좋아요\n이솝은 고급스러워요", ("e1", 1), ("e3", 2))]}
        self.assertEqual(guesses(r, GROUPS, KEYS, {"a": {"m"}, "b": {"m"}, "c": {"m"}}), {"m": ["a", "c", "b"]})

    def test_only_counted_gifts_and_good_answers(self):
        r = {"responses": [answer("m", "록시땅\n이솝", ("e1", 1), ("e3", 2)), answer("n", "", status="failed")]}
        self.assertEqual(guesses(r, GROUPS, KEYS, {"b": {"m"}}), {"m": ["b"]})

    def test_places_count_other_ais_and_short_answers_have_no_last(self):
        by = {"a": {"m", "n"}, "b": {"m", "n"}, "c": {"m"}}
        out = places({"m": ["a", "b", "c"], "n": ["b", "a"]}, by)
        self.assertEqual((out["1"], out["2"], out["3"], out["last"]), ([1, 1], [1, 1], [0], [0]))


if __name__ == "__main__":
    unittest.main()
