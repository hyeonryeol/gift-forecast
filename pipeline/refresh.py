"""새 주 측정이 나왔으면 데이터를 다시 만든다. .github/workflows/refresh.yml이 매주 돌린다.

    GENRANK_API_KEY=... python -m pipeline.refresh

최신 주를 먼저 한 번만 받아 보고(질문 18개), 이미 가진 주이거나 아직 덜 잰 주면 아무것도 바꾸지 않는다.
새 주면 지난 주들과 브랜드 정보까지 받아 data/의 두 파일을 만들고, GitHub Actions에 새 주의 날짜를 알린다.
"""
import json
import os
import sys

from . import genrank
from .build import OUT, build
from .fetch import MODELS, ours, question_slugs

ENOUGH = 0.9  # 질문마다 AI 6곳의 답 중 이만큼은 와 있어야 다 잰 것으로 본다


def why_not(now, have, slugs):
    """새로 만들지 않을 까닭. 만들어도 되면 빈 글."""
    weeks = {item["week_start"] for item in now.values()}
    if set(now) != set(slugs):
        return f"아직 안 나온 질문이 {len(set(slugs) - set(now))}개 있어요."
    if len(weeks) != 1:
        return f"질문마다 측정 주가 달라요. 아직 재는 중이에요: {sorted(weeks)}"
    week = weeks.pop()
    if week <= have:
        return f"새로 나온 주가 없어요. 가진 데이터: {have} 주"
    ok = sum(r.get("status") == "ok" for item in now.values() for r in item["responses"])
    if ok < ENOUGH * len(slugs) * len(MODELS):
        return f"{week} 주의 답이 {ok}편뿐이에요. 다 모이면 다시 할게요."
    return ""


def main():
    if not os.environ.get("GENRANK_API_KEY", "").strip():
        print("::notice::GENRANK_API_KEY가 없어서 갱신을 건너뛰었어요. 저장소 Settings > Secrets and variables > Actions에 넣으면 돼요.")
        return
    slugs, have = question_slugs(), json.loads(OUT.read_text(encoding="utf-8"))["week"]
    reason = why_not(ours(genrank.question_results(slugs, fresh=True)), have, slugs)
    if reason:
        print(f"::notice::{reason}")
        return
    data = build()  # 방금 받은 최신 주는 cache/에 있다
    print(f"{have} 주 → {data['week']} 주: 선물 {sum(len(q['gifts']) for q in data['questions'])}개, 답 {data['asked']['answers']}편")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f:
            f.write(f"week={data['week']}\n")


if __name__ == "__main__":
    try:
        main()
    except genrank.GenRankError as error:
        sys.exit(f"::error::{error}")
