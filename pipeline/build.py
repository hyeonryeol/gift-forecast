"""받아 둔 데이터로 앱이 읽을 파일(data/gifts.json)을 만든다.

    python -m pipeline.build          # cache/ 에 받아 둔 것만 쓴다 (키 필요 없음)
    python -m pipeline.build --new    # 최신 주를 API에서 다시 받는다 (GENRANK_API_KEY 필요)

파일에는 계산한 값과 짧은 근거 문장만 넣는다. 답변 전문과 받은 원본은 넣지 않는다.
"""
import json
import sys
from pathlib import Path

from .fetch import answered_entities, fetch
from .group import answered, build_groups, english_words, is_place, recommenders
from .mention import mentioned_by
from .reasons import _keys
from .reasons import extract
from .said import said

OUT = Path(__file__).resolve().parent.parent / "data" / "gifts.json"
KAKAO = Path(__file__).with_name("kakao.json")
MODEL_NAMES = {
    "openai/gpt-6-luna": "ChatGPT",
    "anthropic/claude-haiku-5.5": "Claude",
    "google/gemini-3.5-flash-lite": "Gemini",
    "serpapi/google-ai-overview": "구글 AI 개요",
    "serpapi/naver-ai-mode": "네이버 AI탭",
    "serpapi/naver-ai-overview": "네이버 AI 브리핑",
}


# 화면에 보일 짧은 분야 이름 (검색어로도 쓴다)
TOPICS = {
    "baby-clothing-best-baby-gift": "아기 옷",
    "baby-dolls-transactional-character-figure": "캐릭터 피규어",
    "baby-toys-best-general-2": "어린이날 장난감",
    "beauty-bath-best-hand-cream": "핸드크림",
    "beauty-best-general-4": "부모님 화장품",
    "chocolates-gifting-ko": "초콜릿",
    "electronics-best-general": "전자기기",
    "fashion-accessories-best-scarf-2": "실크 스카프",
    "food-makgeolli-best-general-4": "전통주",
    "food-spirits-best-gift": "위스키",
    "food-tea-best-gift-set": "차 선물세트",
    "food-wine-best-wine-gift": "와인",
    "health-best-general-4": "부모님 건강",
    "home-bedding-transactional-towel": "수건",
    "home-decor-transactional-objet-vase": "인테리어 소품",
    "jewelry-pieces-make-gifts-ko": "주얼리",
    "pens-writing-instruments-make-gifts-ko": "펜",
    "products-best-general-2": "부모님 선물",
}


def genrank_page(group, slugs):
    """이 선물의 GenRank.com 브랜드·제품 페이지 이름 (www.genrank.com/ko-kr/e/<여기>). 화면 이름과 같은 것을 먼저 쓴다."""
    ids = sorted(group["ids"], key=lambda i: (group["id_names"][i] != group["name"], len(group["id_names"][i]), i))
    return next((slugs[i] for i in ids if slugs.get(i)), "")


def build_question(now, before, details):
    entities = answered_entities([now, before])
    slugs = {e["id"]: e.get("slug") for e in entities}
    groups = build_groups(entities, details)
    reasons = extract(now, groups, details)
    keys = _keys(groups, details)
    gifts = []
    for gid, group in groups.items():
        # GenRank가 뽑은 이름 + 답변 글에 이름이 나온 곳 (GenRank가 놓친 언급 보완)
        by = recommenders(now, group) | mentioned_by(now, keys[gid])
        if not by or any(is_place(details.get(i), group["id_names"][i]) for i in group["ids"]):
            continue
        gifts.append({
            "name": group["name"],
            "also_called": [n for n in group["names"] if n != group["name"]][:6],
            # 같은 물건인지 맞춰 볼 비교용 표기 (GenRank 다른 표기 포함: Hermès ↔ 에르메스, Nintendo Switch ↔ 닌텐도 스위치)
            "match": sorted(keys[gid]),
            "page": genrank_page(group, slugs),
            "by": sorted(by),
            "before": sorted(recommenders(before, group) | mentioned_by(before, keys[gid])),
            "reasons": {
                reason: [{"ai": model, "quote": quote} for model, quote in hits]
                for reason, hits in sorted(reasons.get(gid, {}).items(), key=lambda kv: -len(kv[1]))
            },
        })
    gifts.sort(key=lambda g: (-len(g["by"]), g["name"]))
    return {
        "slug": now["question"]["slug"],
        "question": now["question"]["text"],
        "topic": TOPICS.get(now["question"]["slug"], ""),
        "answered": sorted(answered(now)),
        "answered_before": sorted(answered(before)),
        "said": said(now),
        "gifts": gifts,
    }


def build(fresh=False):
    week, now, before, details = fetch(fresh)
    data = {
        "week": week,
        "source": "GenRank.com",
        "models": MODEL_NAMES,
        "questions": [build_question(now[s], before[s], details) for s in now],
        # 영어로 넣은 선물 이름을 한글로 읽어 찾도록 앱에 주는 낱말 사전 (GenRank 다른 표기에서 배운 것 + 손으로 넣은 것)
        "words": english_words(),
        # 카카오톡 선물하기 공식 발표에서 손으로 옮긴 값 (출처 주소 포함)
        "kakao": json.loads(KAKAO.read_text(encoding="utf-8")),
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return data


if __name__ == "__main__":
    data = build(fresh="--new" in sys.argv)
    gifts = [g for q in data["questions"] for g in q["gifts"]]
    print(f"{data['week']} 주: 질문 {len(data['questions'])}개, 선물 {len(gifts)}개 → {OUT}")
