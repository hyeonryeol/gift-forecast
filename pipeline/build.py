"""받아 둔 데이터로 앱이 읽을 파일(data/gifts.json, data/words.json)을 만든다.

    python -m pipeline.build          # cache/ 에 받아 둔 것만 쓴다 (키 필요 없음)
    python -m pipeline.build --new    # 최신 주를 API에서 다시 받는다 (GENRANK_API_KEY 필요)

파일에는 계산한 값과 짧은 근거 문장만 넣는다. 답변 전문과 받은 원본은 넣지 않는다.
"""
import json
import sys
from pathlib import Path

from .fetch import ORDER_WEEKS, answered_entities, fetch, weeks_before
from .group import answered, build_groups, english_words, is_place, recommenders
from .mention import mentioned_by
from .order import guesses, places
from .reasons import _keys
from .reasons import extract
from .said import said
from .words import collect

OUT = Path(__file__).resolve().parent.parent / "data" / "gifts.json"
WORDS = OUT.with_name("words.json")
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


def recommended_by(result, group, keys):
    """이 선물을 말한 AI: GenRank가 뽑은 이름 + 답변 글에 이름이 나온 곳 (GenRank가 놓친 언급 보완)"""
    return recommenders(result, group) | mentioned_by(result, keys)


def order_in(result, groups, keys, details):
    """답마다 선물을 말한 순서와, 선물마다 그것을 말한 AI"""
    by = {}
    for gid, group in groups.items():
        if not any(is_place(details.get(i), group["id_names"][i]) for i in group["ids"]):
            models = recommended_by(result, group, keys[gid])
            if models:
                by[gid] = models
    return guesses(result, groups, keys, by), by


def build_question(now, past, details):
    before = past[0]
    entities = answered_entities([now, before])
    slugs = {e["id"]: e.get("slug") for e in entities}
    groups = build_groups(entities, details)
    reasons = extract(now, groups, details)
    keys = _keys(groups, details)
    said_order, by_gift = order_in(now, groups, keys, details)
    gifts = []
    for gid, by in by_gift.items():
        group = groups[gid]
        gifts.append({
            "gid": gid,
            "name": group["name"],
            "also_called": [n for n in group["names"] if n != group["name"]][:6],
            # 같은 물건인지 맞춰 볼 비교용 표기 (GenRank 다른 표기 포함: Hermès ↔ 에르메스, Nintendo Switch ↔ 닌텐도 스위치)
            "match": sorted(keys[gid]),
            "page": genrank_page(group, slugs),
            "by": sorted(by),
            "before": sorted(recommended_by(before, group, keys[gid])),
            # 지난 주마다 이 선물을 말한 AI 수 (오래된 주부터, 끝이 이번 주)
            "weeks": [len(recommended_by(week, group, keys[gid])) for week in reversed(past)] + [len(by)],
            "reasons": {
                reason: [{"ai": model, "quote": quote} for model, quote in hits]
                for reason, hits in sorted(reasons.get(gid, {}).items(), key=lambda kv: -len(kv[1]))
            },
        })
    gifts.sort(key=lambda g: (-len(g["by"]), g["name"]))
    number = {g.pop("gid"): i for i, g in enumerate(gifts)}
    return {
        "slug": now["question"]["slug"],
        "question": now["question"]["text"],
        "topic": TOPICS.get(now["question"]["slug"], ""),
        "answered": sorted(answered(now)),
        "answered_before": sorted(answered(before)),
        "said": said(now),
        # AI마다 선물을 말한 순서 (아래 gifts의 몇 번째인지)
        "guesses": {model: [number[gid] for gid in order] for model, order in said_order.items()},
        "gifts": gifts,
    }


def order_stats(weeks, details):
    """답에서 몇 번째로 말한 선물인지에 따라, 나머지 AI 몇 곳이 똑같은 선물을 말했는지. 주마다 따로 센다."""
    out = []
    for week, items in weeks:
        total, answers = {}, 0
        for item in items.values():
            groups = build_groups(answered_entities([item]), details)
            order, by = order_in(item, groups, _keys(groups, details), details)
            answers += len(order)
            for place, others in places(order, by).items():
                total.setdefault(place, []).extend(others)
        out.append({"week": week, "answers": answers, "places": {p: [len(v), sum(v)] for p, v in total.items()}})
    return out


def build(fresh=False):
    week, now, past, details = fetch(fresh)
    # 주는 사람이 떠올린 물건을 AI도 말했는지 찾아볼 낱말 (이번 주까지 여섯 주)
    asked, words = collect([(week, now), *zip(weeks_before(week, len(past)), past)], list(MODEL_NAMES))
    data = {
        "week": week,
        "source": "GenRank.com",
        "models": MODEL_NAMES,
        "questions": [build_question(now[s], [items[s] for items in past], details) for s in now],
        "order": order_stats([(week, now), *zip(weeks_before(week, ORDER_WEEKS - 1), past)], details),
        "asked": asked,
        # 영어로 넣은 선물 이름을 한글로 읽어 찾도록 앱에 주는 낱말 사전 (GenRank 다른 표기에서 배운 것 + 손으로 넣은 것)
        "words": english_words(),
        # 카카오톡 선물하기 공식 발표에서 손으로 옮긴 값 (출처 주소 포함)
        "kakao": json.loads(KAKAO.read_text(encoding="utf-8")),
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    WORDS.write_text(json.dumps({"week": week, "said": words}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    return data


if __name__ == "__main__":
    data = build(fresh="--new" in sys.argv)
    gifts = [g for q in data["questions"] for g in q["gifts"]]
    print(f"{data['week']} 주: 질문 {len(data['questions'])}개, 선물 {len(gifts)}개 → {OUT}")
