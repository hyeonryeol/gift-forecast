"""이유 뽑기가 얼마나 되는지 잰다."""
import json
from collections import Counter
from pathlib import Path

d = json.loads((Path(__file__).resolve().parent.parent / "data" / "gifts.json").read_text(encoding="utf-8"))
popular = [(q, g) for q in d["questions"] for g in q["gifts"] if len(g["by"]) >= 3]
rare = [(q, g) for q in d["questions"] for g in q["gifts"] if len(g["by"]) <= 2]
has = lambda g: bool(g["reasons"])
print(f"뻔한 선물(3곳 이상) {len(popular)}개 중 이유 있음 {sum(has(g) for _, g in popular)}")
print(f"대안 후보(1~2곳) {len(rare)}개 중 이유 있음 {sum(has(g) for _, g in rare)}")
print("이유 종류:", Counter(r for _, g in popular + rare for r in g["reasons"]).most_common())
no_alt = 0
for q, g in popular:
    alts = [a for a in q["gifts"] if len(a["by"]) <= 2 and set(a["reasons"]) & set(g["reasons"])]
    no_alt += not alts
    print(f"  {len(g['by'])}곳 {g['name'][:14]:14} 이유 {list(g['reasons'])[:4]} → 대안 {len(alts)}개 {[a['name'][:10] for a in alts[:3]]}")
print(f"대안이 하나도 없는 뻔한 선물 {no_alt}/{len(popular)}")
