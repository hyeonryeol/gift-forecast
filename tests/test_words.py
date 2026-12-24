import json
import unittest
from pathlib import Path

from pipeline.words import EVERYDAY, collect, matches, tokens

DATA = Path(__file__).resolve().parent.parent / "data"


def week(*answers):
    return {"q": {"responses": [{"model_id": m, "status": s, "response_text": t} for m, s, t in answers]}}


class WordsTest(unittest.TestCase):
    def test_links_and_verbs_are_left_out(self):
        self.assertEqual(tokens("[홍삼 세트](https://x.com/양말) 추천합니다 www.gift-shop.co.kr/장갑 5만 LED"), {"홍삼", "세트", "5만", "led"})

    def test_short_names_do_not_match_by_accident(self):
        for word, token in [("장화", "가장화려한"), ("꽃", "불꽃"), ("꽃", "꽃다발"), ("차", "자동차"), ("이불", "불편")]:
            self.assertFalse(matches(word, token), (word, token))
        for word, token in [("꽃", "꽃을"), ("차", "차세트"), ("지갑", "반지갑이"), ("모자", "모자가"), ("홍삼", "홍삼정")]:
            self.assertTrue(matches(word, token), (word, token))

    def test_words_of_neighbours_are_not_joined(self):
        self.assertFalse(any(matches("장화", t) for t in tokens("가장 화려한 선물")))
        self.assertFalse(any(matches("이불", t) for t in tokens("무릎이 불편하신 부모님")))

    def test_answers_are_counted_once_and_failed_ones_are_not(self):
        numbers, said = collect([
            ("2026-12-20", week(("a", "ok", "홍삼, 홍삼정, 실내화"), ("b", "failed", "돋보기"))),
            ("2026-12-13", week(("b", "ok", "홍삼이 무난"), ("z", "ok", "돋보기"))),
        ], ["a", "b"])
        self.assertEqual((numbers["answers"], numbers["weeks"], numbers["from"]), (2, 2, "2026-12-13"))
        self.assertEqual(numbers["known"][0], ["홍삼", 2, 3])
        everyday = {w: (n, bits) for w, n, bits in numbers["everyday"]}
        self.assertEqual(everyday["슬리퍼"], (1, 1))  # 「실내화」도 슬리퍼로 센다
        self.assertEqual(everyday["돋보기"], (0, 0))
        self.assertEqual(said["1"].split(), ["실내화", "홍삼", "홍삼정"])

    def test_published_file_has_no_sentences(self):
        words = json.loads((DATA / "words.json").read_text(encoding="utf-8"))
        self.assertEqual(set(words), {"week", "said"})
        for line in words["said"].values():
            self.assertEqual(line.split(" "), sorted(set(line.split(" "))))  # 가나다순이라 답의 말 순서가 남지 않는다
        self.assertEqual(len(json.loads((DATA / "gifts.json").read_text(encoding="utf-8"))["asked"]["everyday"]), len(EVERYDAY))


if __name__ == "__main__":
    unittest.main()
