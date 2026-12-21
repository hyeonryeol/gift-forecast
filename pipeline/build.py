"""받아 둔 데이터로 앱이 읽을 파일(data/gifts.json)을 만든다.

    python -m pipeline.build          # cache/ 에 받아 둔 것만 쓴다 (키 필요 없음)

파일에는 계산한 값과 짧은 근거 문장만 넣는다. 답변 전문과 받은 원본은 넣지 않는다.
"""
import json
from pathlib import Path

from .fetch import answered_entities, fetch
from .group import answered, build_groups, is_place, recommenders
from .reasons import extract

OUT = Path(__file__).resolve().parent.parent / "data" / "gifts.json"
MODEL_NAMES = {
    "openai/gpt-6-luna": "ChatGPT",
    "anthropic/claude-haiku-5.5": "Claude",
    "google/gemini-3.5-flash-lite": "Gemini",
    "serpapi/google-ai-overview": "구글 AI 개요",
    "serpapi/naver-ai-mode": "네이버 AI탭",
    "serpapi/naver-ai-overview": "네이버 AI 브리핑",
}


def build_question(now, before, details):
    entities = answered_entities([now, before])
    groups = build_groups(entities, details)
    reasons = extract(now, groups, details)
    gifts = []
    for gid, group in groups.items():
        by = recommenders(now, group)
        if not by or any(is_place(details.get(i)) for i in group["ids"]):
            continue
        gifts.append({
            "name": group["name"],
            "also_called": [n for n in group["names"] if n != group["name"]][:6],
            "by": sorted(by),
            "before": sorted(recommenders(before, group)),
            "reasons": {
                reason: [{"ai": model, "quote": quote} for model, quote in hits]
                for reason, hits in sorted(reasons.get(gid, {}).items(), key=lambda kv: -len(kv[1]))
            },
        })
    gifts.sort(key=lambda g: (-len(g["by"]), g["name"]))
    return {
        "slug": now["question"]["slug"],
        "question": now["question"]["text"],
        "answered": sorted(answered(now)),
        "answered_before": sorted(answered(before)),
        "gifts": gifts,
    }


def build():
    week, now, before, details = fetch()
    data = {
        "week": week,
        "source": "GenRank.com",
        "models": MODEL_NAMES,
        "questions": [build_question(now[s], before[s], details) for s in now],
    }
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    return data


if __name__ == "__main__":
    data = build()
    gifts = [g for q in data["questions"] for g in q["gifts"]]
    print(f"{data['week']} 주: 질문 {len(data['questions'])}개, 선물 {len(gifts)}개 → {OUT}")
