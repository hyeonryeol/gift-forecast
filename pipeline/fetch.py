"""한 주의 선물 질문 데이터를 받는다: 이번 주, 지난 다섯 주, 브랜드일 수 있는 이름의 자세한 정보.

    GENRANK_API_KEY=... python -m pipeline.fetch

받은 원본은 cache/raw/ 에만 저장된다 (저장소에 올라가지 않음).
"""
import datetime
from pathlib import Path

from . import genrank
from .group import looks_like_brand

QUESTIONS = Path(__file__).with_name("questions.txt")


def question_slugs():
    lines = QUESTIONS.read_text(encoding="utf-8").splitlines()
    return [line.split("\t")[0] for line in lines if line and not line.startswith("#")]


def weeks_before(week, count):
    day = datetime.date.fromisoformat(week)
    return [(day - datetime.timedelta(days=7 * n)).isoformat() for n in range(1, count + 1)]


# 지금 재는 AI 6곳. 11월까지의 답에는 다른 AI도 섞여 있어서, 주끼리 견줄 수 있게 이 여섯만 쓴다
MODELS = (
    "openai/gpt-6-luna", "anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite",
    "serpapi/google-ai-overview", "serpapi/naver-ai-mode", "serpapi/naver-ai-overview",
)
HISTORY = 5       # 지난 몇 주를 함께 볼까 (이번 주까지 여섯 주)
ORDER_WEEKS = 4   # 말한 순서를 세는 주 (이번 주 포함). 이름을 묶으려면 브랜드 정보가 있어야 해서 요청이 많이 든다


def ours(items):
    return {slug: {**item, "responses": [r for r in item.get("responses") or [] if r["model_id"] in MODELS]} for slug, item in items.items()}


def fetch(fresh=False):
    """(주, 이번 주 결과, [지난주, 그 전주, ...], 브랜드 정보)"""
    slugs = question_slugs()
    now = ours(genrank.question_results(slugs, fresh=fresh))
    weeks = {item["week_start"] for item in now.values()}
    if len(weeks) != 1:
        raise genrank.GenRankError(f"질문마다 측정 주가 달라요: {sorted(weeks)}")
    week = weeks.pop()
    past = [ours(genrank.question_results(slugs, week=w)) for w in weeks_before(week, HISTORY)]
    details = {}
    for e in answered_entities([item for items in (now, *past[:ORDER_WEEKS - 1]) for item in items.values()]):
        if looks_like_brand(e["name"]):
            details[e["id"]] = genrank.entity(e["id"])
    return week, now, past, details


def answered_entities(items):
    """답변에 실제로 나온 이름만 (질문 결과의 entities 목록에는 최근 4주의 이름이 모두 들어 있어 훨씬 많다)."""
    seen = {}
    for item in items:
        for response in item.get("responses") or []:
            if response.get("status") == "ok":
                for e in response.get("entities") or []:
                    seen.setdefault(e["id"], e)
    return list(seen.values())


if __name__ == "__main__":
    week, now, past, details = fetch()
    print(f"{week} 주: 질문 {len(now)}개, 지난 {len(past)}주, 브랜드 후보 정보 {len(details)}개")
