import unittest

from pipeline.reasons import clean, extract, reasons_in

GROUPS = {
    "a": {"name": "가나초코", "ids": ["a"], "names": ["가나초코"]},
    "b": {"name": "다라크림", "ids": ["b"], "names": ["다라크림"]},
}


def result(text, model="m1"):
    return {"responses": [{"model_id": model, "status": "ok", "response_text": text}]}


class ReasonTest(unittest.TestCase):
    def test_words(self):
        self.assertIn("무난함", reasons_in("호불호가 적어서 누구에게 줘도 괜찮아요"))
        self.assertNotIn("무난함", reasons_in("향이 강해 호불호가 갈릴 수 있어요"))
        self.assertIn("부담 없는 가격", reasons_in("가격이 부담이 덜해요"))
        self.assertNotIn("부담 없는 가격", reasons_in("가격이 부담스러울 수 있어요"))

    def test_one_name_per_line(self):
        out = extract(result("- 가나초코: 호불호가 적고 포장이 예뻐요."), GROUPS, {})
        self.assertEqual(set(out["a"]), {"무난함", "포장"})

    def test_two_names_split_by_comma(self):
        text = "| 2만 원대 | 가나초코는 실용적, 다라크림은 향이 좋음 |"
        out = extract(result(text), GROUPS, {})
        self.assertEqual(set(out["a"]), {"실용적"})
        self.assertEqual(set(out["b"]), {"맛·향"})

    def test_indented_detail_belongs_to_item_above(self):
        text = "*   가나초코\n    *   특징: 대중적인 맛이라 실패가 적어요\n*   상사 선물: 격식을 갖추려면"
        out = extract(result(text), GROUPS, {})
        self.assertEqual(set(out["a"]), {"무난함"})
        self.assertNotIn("고급스러움", out.get("a", {}))

    def test_ambiguous_sentence_is_dropped(self):
        out = extract(result("가나초코와 다라크림 모두 고급스러워요"), GROUPS, {})
        self.assertEqual(out, {})

    def test_failed_answer_ignored(self):
        r = {"responses": [{"model_id": "x", "status": "failed", "response_text": "가나초코는 무난해요"}]}
        self.assertEqual(extract(r, GROUPS, {}), {})

    def test_clean(self):
        self.assertEqual(clean("- **가나초코**: 맛있어요 [1] [강조 표시 시작]"), "가나초코: 맛있어요")


if __name__ == "__main__":
    unittest.main()
