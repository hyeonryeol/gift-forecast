import unittest

from pipeline.group import build_groups, korean_reading, learn_words, norm, recommenders


def entities(*names):
    return [{"id": f"e{i}", "name": n} for i, n in enumerate(names)]


class GroupTest(unittest.TestCase):
    def find(self, groups, name):
        return next(g for g in groups.values() if name in g["names"])

    def test_product_joins_brand_by_alias(self):
        es = entities("로시땅", "록시땅 시어 버터 핸드크림", "록시땅 엑스퍼트 핸드 크림", "아비노 스킨 릴리프 핸드크림")
        details = {"e0": {"type": "brand", "aliases": ["록시땅", "L'Occitane"]}}
        groups = build_groups(es, details)
        loccitane = self.find(groups, "로시땅")
        self.assertEqual(len(loccitane["ids"]), 3)
        self.assertEqual(loccitane["name"], "로시땅")
        self.assertEqual(len(self.find(groups, "아비노 스킨 릴리프 핸드크림")["ids"]), 1)

    def test_brands_with_same_alias_merge(self):
        es = entities("Godiva", "고디바", "고디바 클래식 골드 12개입")
        details = {"e0": {"type": "chocolate brand", "aliases": ["고디바"]}, "e1": {"type": "brand", "aliases": []}}
        groups = build_groups(es, details)
        self.assertEqual(len(groups), 1)
        self.assertEqual(next(iter(groups.values()))["name"], "고디바")

    def test_company_counts_as_brand(self):
        es = entities("Godiva", "고디바 클래식 골드 12개입", "고디바 프레스티지")
        details = {"e0": {"type": "chocolate company", "aliases": ["고디바"]},
                   "e2": {"type": "chocolate product", "aliases": ["고디바 프레스티지"]}}
        groups = build_groups(es, details)
        self.assertEqual(len(groups), 1)

    def test_first_word_groups_products_without_brand(self):
        es = entities("테리파머 10장 세트", "테리파머 170g 호텔수건", "프리미엄 호텔 수건", "프리미엄 티 세트")
        groups = build_groups(es, {})
        self.assertEqual(len(self.find(groups, "테리파머 10장 세트")["ids"]), 2)
        # 흔한 꾸밈말은 브랜드로 묶지 않는다
        self.assertEqual(len(self.find(groups, "프리미엄 티 세트")["ids"]), 1)

    def test_recommenders_skip_failed_answers(self):
        group = {"ids": ["e0", "e1"]}
        result = {"responses": [
            {"model_id": "a", "status": "ok", "entities": [{"id": "e1"}]},
            {"model_id": "b", "status": "ok", "entities": [{"id": "e9"}]},
            {"model_id": "c", "status": "failed", "entities": [{"id": "e0"}]},
        ]}
        self.assertEqual(recommenders(result, group), {"a"})

    def test_display_name_prefers_alias_shared_by_members(self):
        es = entities("Bvlgari", "불가리 세르펜티")
        details = {"e0": {"type": "jewelry brand", "aliases": ["불조", "불가리", "BVLGARI"]}}
        groups = build_groups(es, details)
        self.assertEqual(next(iter(groups.values()))["name"], "불가리")

    def test_chateau_is_not_a_brand(self):
        groups = build_groups(entities("샤또 딸보", "샤또 샤스 스플린"), {})
        self.assertEqual(len(groups), 2)

    def test_same_alias_merges_even_if_not_brand(self):
        es = entities("Jetstream", "제트스트림 0.5mm", "제트스트림 3색 펜")
        details = {"e0": {"type": "ballpoint pen", "aliases": ["제트스트림"]}}
        self.assertEqual(len(build_groups(es, details)), 1)

    def test_spec_in_brackets_is_not_a_name(self):
        es = entities("동아 스피디볼 (0.5mm)", "제트스트림 (0.5mm)")
        self.assertEqual(len(build_groups(es, {})), 2)

    def test_korean_description_in_brackets_is_not_a_name(self):
        groups = build_groups(entities("루체 (와인)", "몬테스 알파 와인"), {})
        self.assertEqual(len(groups), 2)

    def test_brand_with_product_word_tail(self):
        es = entities("송월타올", "송월 호텔컬렉션 220g 5장", "송월타월 뱀부무지 200g 4장")
        details = {"e0": {"type": "towel brand", "aliases": ["송월타월"]}}
        self.assertEqual(len(build_groups(es, details)), 1)

    def test_label_is_shared_words(self):
        groups = build_groups(entities("캐치! 티니핑", "캐치! 티니핑 피규어 & 하우스 시리즈"), {})
        self.assertEqual(next(iter(groups.values()))["name"], "캐치! 티니핑")

    def test_name_containing_other_gift_as_word(self):
        es = entities("이강주", "전주 이강주 2병 세트", "한산소곡주 선물세트")
        groups = build_groups(es, {})
        merged = [g for g in groups.values() if len(g["ids"]) == 2]
        self.assertEqual(len(merged), 1)
        self.assertEqual(sorted(merged[0]["names"]), ["이강주", "전주 이강주 2병 세트"])

    def test_label_when_names_start_differently(self):
        es = entities("이강주", "전주 이강주 2병 세트")
        self.assertEqual(next(iter(build_groups(es, {}).values()))["name"], "이강주")
        es = entities("솔송주", "프리미엄 솔송주 전용잔 패키지")
        self.assertEqual(next(iter(build_groups(es, {}).values()))["name"], "솔송주")

    def test_short_latin_series_name_does_not_merge(self):
        es = entities("디즈니 월드 콜렉터블 피규어 (WCF)", "스튜디오 지브리 월드 콜렉터블 피규어 (WCF)")
        self.assertEqual(len(build_groups(es, {})), 2)

    def test_year_suffix_is_same_wine(self):
        es = entities("샤또 샤스 스플린", "샤또 샤스 스플린 2023", "르웨이", "르웨이 LWAY")
        self.assertEqual(len(build_groups(es, {})), 2)

    def test_generic_alias_is_not_a_name(self):
        es = entities("Nintendo Switch", "닌텐도 게임기 세트")
        details = {"e0": {"type": "game console", "aliases": ["게임기"]}}
        self.assertEqual(len(build_groups(es, details)), 2)

    def test_english_and_korean_names_of_same_thing(self):
        # GenRank 다른 표기에서 배운 낱말 (Nintendo Switch = 닌텐도 스위치)
        es = entities("Nintendo Switch", "닌텐도 스위치2", "Samsung Galaxy", "삼성", "삼성 갤럭시 워치")
        details = {"e0": {"type": "gaming console", "aliases": ["닌텐도 스위치", "Switch"]},
                   "e3": {"type": "brand", "aliases": ["Samsung"]}}
        groups = build_groups(es, details)
        self.assertEqual(len(self.find(groups, "Nintendo Switch")["ids"]), 2)
        self.assertEqual(len(self.find(groups, "삼성")["ids"]), 3)

    def test_english_name_with_age_joins_korean_brand(self):
        groups = build_groups(entities("발렌타인 12년", "발렌타인 17년", "Ballantine's 21 Year Old"), {})
        self.assertEqual(len(groups), 1)

    def test_product_right_after_brand_joins_it(self):
        es = entities("애플", "애플 에어팟 5", "에어팟", "디즈니 캐릭터 레고 세트", "레고")
        details = {"e0": {"type": "brand", "aliases": ["Apple"]}, "e3": {"type": "brand", "aliases": []}}
        groups = build_groups(es, details)
        self.assertEqual(len(self.find(groups, "애플")["ids"]), 3)
        # 브랜드 바로 뒤가 아니면 (디즈니 「캐릭터」 레고) 묶지 않는다
        self.assertEqual(len(self.find(groups, "레고")["ids"]), 1)

    def test_korean_spelling_variants(self):
        groups = build_groups(entities("글렌모랑지 오리지널 10년", "글렌모렌지 오리지널 12년"), {})
        self.assertEqual(len(groups), 1)
        self.assertEqual(next(iter(groups.values()))["name"], "글렌모렌지 오리지널")

    def test_product_line_joins_brand(self):
        # 삼성 묶음에 「Samsung Galaxy …」가 둘 이상 → 「갤럭시 …」 제품 줄도 삼성
        es = entities("삼성", "Samsung Galaxy Watch9", "Samsung Galaxy Buds 4 Pro", "갤럭시 버즈4", "갤럭시워치 울트라")
        details = {"e0": {"type": "brand", "aliases": ["Samsung"]}}
        self.assertEqual(len(build_groups(es, details)), 1)

    def test_one_mention_is_not_a_product_line(self):
        es = entities("디즈니", "디즈니 레고 세트", "레고 테크닉", "레고 프렌즈")
        details = {"e0": {"type": "brand", "aliases": ["Disney"]}}
        self.assertEqual(len(self.find(build_groups(es, details), "레고 테크닉")["ids"]), 2)

    def test_learned_words_skip_crossed_pairs(self):
        # 순서가 엇갈린 표기(「Jetstream series」 ↔ 「유니 제트스트림」)에서 series=제트스트림을 배우면 안 된다
        details = {"e0": {"name": "Jetstream", "aliases": ["Jetstream series", "유니 제트스트림", "제트스트림 시리즈", "제트스트림"]},
                   "e1": {"name": "Nintendo Switch", "aliases": ["닌텐도 스위치", "일반 스위치", "닌텐도 스위치 (기본형)"]}}
        learn_words(details)
        self.assertEqual(korean_reading("Nintendo Switch"), "닌텐도스위치")
        self.assertNotIn("제트스트림", korean_reading("Galaxy Watch series"))

    def test_norm(self):
        self.assertEqual(norm("L'Occitane (록시땅)"), "loccitane록시땅")


if __name__ == "__main__":
    unittest.main()
