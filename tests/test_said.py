import unittest

from pipeline.said import OVERLAP, OWNED, POPULAR, said, sentences, short


class SaidTest(unittest.TestCase):
    def test_popular(self):
        for t in ["친구 선물로 인기가 많아요.", "가장 유명한 브랜드예요.", "선물로 많이 찾는 제품입니다."]:
            self.assertTrue(POPULAR.search(t), t)
        for t in ["수건을 많이 선물하기보다 깔끔한 구성이 좋다면", "유명한 위스키를 웬만큼 마셔본 사람에게 조금 덜 뻔한 선택지", "향이 은은해요."]:
            self.assertFalse(POPULAR.search(t), t)

    def test_overlap_means_other_peoples_gifts(self):
        for t in ["다른 손님들과 선물이 겹칠 수 있어요.", "남들도 같은 선물을 살 수 있으니", "너무 흔한 선물이라", "이미 여러 개 받으셨을 수 있어요."]:
            self.assertTrue(OVERLAP.search(t), t)
        for t in ["색이 겹치지 않아요.", "랜덤 피규어는 중복이 나올 수 있으니", "흔하지 않은 브랜드로", "겹치는 성분을 먼저 확인해 보세요."]:
            self.assertFalse(OVERLAP.search(t), t)

    def test_owned(self):
        self.assertTrue(OWNED.search("아이가 이미 가지고 있는 블록과 겹치지 않는지 확인해 보세요."))
        self.assertTrue(OWNED.search("이미 가지고 있는 제품인지 먼저 확인해 보세요."))
        self.assertFalse(OWNED.search("이미 쓰시는 제품이 있다면 같은 제품을 고르는 게 안전해요."))

    def test_sentences_keep_leading_year_and_skip_product_links(self):
        self.assertEqual(list(sentences("- 2026년 겨울에는 인기예요.\n* **4~6세:** 블록이 인기예요.\n1. 라미가 좋아요.\n- [인기 1위 볼펜](https://x.y)")), ["2026년 겨울에는 인기예요.", "4~6세: 블록이 인기예요.", "라미가 좋아요."])

    def test_short_quote_is_verbatim(self):
        t = "가" * 60 + " 이 제품은 선물로 인기가 많아요 " + "나" * 60
        q = short(t, POPULAR.search(t))
        self.assertIn(q.strip("…"), t)
        self.assertIn("인기", q)
        self.assertLessEqual(len(q.strip("…")), 80)

    def test_failed_answers_do_not_count(self):
        r = {"responses": [{"model_id": "a", "status": "ok", "response_text": "인기가 많아요."}, {"model_id": "b", "status": "failed", "response_text": "인기가 많아요."}]}
        self.assertEqual([h["ai"] for h in said(r)["popular"]], ["a"])


if __name__ == "__main__":
    unittest.main()
