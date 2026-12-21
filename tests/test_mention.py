import unittest

from pipeline.mention import found, mentioned_by


def result(*texts):
    return {"responses": [{"model_id": f"m{i}", "status": "ok", "response_text": t} for i, t in enumerate(texts)]}


class MentionTest(unittest.TestCase):
    def test_word_start_and_end(self):
        self.assertTrue(found("디올 미차, 루이비통 방도", "디올"))
        self.assertTrue(found("에르메스는 비싸요", "에르메스"))
        self.assertTrue(found("삼성 갤럭시 버즈", "삼성"))
        self.assertFalse(found("인삼성분을 담은 라인", "삼성"))
        self.assertFalse(found("클래식 프랄린 트러플 박스", "린트"))
        self.assertFalse(found("빌리지 스타일", "빌리"))

    def test_particles_and_product_words(self):
        self.assertTrue(found("록시땅은 보습력이 좋아요", "록시땅"))
        self.assertTrue(found("록시땅핸드크림 추천", "록시땅"))
        self.assertTrue(found("skii피테라 에센스", "skii"))

    def test_url_is_not_a_mention(self):
        self.assertEqual(mentioned_by(result("공식몰 참고 (m.stonehenge.co.kr)"), {"stonehenge"}), set())
        self.assertEqual(mentioned_by(result("[볼펜](https://product.shopping.naver.com/x)"), {"product"}), set())

    def test_negative_line_and_failed_answer(self):
        r = result("만년필 브랜드(예: 파카, 라미 등)는 포함되지 않았습니다.", "라미 사파리가 무난해요")
        r["responses"][1]["status"] = "failed"
        self.assertEqual(mentioned_by(r, {"라미"}), set())
        self.assertEqual(mentioned_by(result("라미 사파리가 무난해요"), {"라미"}), {"m0"})
