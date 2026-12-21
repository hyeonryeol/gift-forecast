"""손으로 센 값과 비교한다 (2026-12-20 주, 답변 원문을 직접 읽어 센 값).

    python -m pipeline.build && python scripts/check_counts.py
"""
import json
import sys
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data" / "gifts.json"
# (질문 slug, 이름에 들어간 말, 이번 주 AI 수, 지난주 AI 수)
# 록시땅 지난주: GenRank는 Claude 답변에서 이름을 뽑지 않았지만 본문에 「록시땅: 올리브영 핸드크림 부문 1위」가 있어 6곳 (글 속 언급 보완)
EXPECTED = [
    ("beauty-bath-best-hand-cream", "록시땅", 6, 6),
    ("chocolates-gifting-ko", "페레로", 5, 4),
    ("chocolates-gifting-ko", "고디바", 5, 5),
    ("food-spirits-best-gift", "로얄", 4, 2),
    ("home-bedding-transactional-towel", "테리파머", 3, 4),
]

data = json.loads(DATA.read_text(encoding="utf-8"))
if data["week"] != "2026-12-20":
    sys.exit(f"손으로 센 주(2026-12-20)와 데이터 주({data['week']})가 달라 비교할 수 없어요.")
questions = {q["slug"]: q for q in data["questions"]}
bad = 0
for slug, word, now, before in EXPECTED:
    found = [g for g in questions[slug]["gifts"] if word in g["name"] or any(word in n for n in g["also_called"])]
    if len(found) != 1:
        print(f"✗ {word}: 묶음이 {len(found)}개 {[g['name'] for g in found]}")
        bad += 1
        continue
    g = found[0]
    ok = (len(g["by"]), len(g["before"])) == (now, before)
    bad += not ok
    print(f"{'✓' if ok else '✗'} {g['name']}: 이번 주 {len(g['by'])}곳(기대 {now}), 지난주 {len(g['before'])}곳(기대 {before})")
sys.exit(1 if bad else 0)
