"""사이트 데이터(data/gifts.json)가 GenRank API 응답과 맞는지 따로 검사한다.

    GENRANK_API_KEY=... python scripts/verify_api.py        # 최신 주를 API에서 새로 받아 비교 (질문 18개 = 18회 차감)
    python scripts/verify_api.py --cached                   # 저장해 둔 원본으로만 비교 (차감 없음)

1. 새로 받은 응답과 저장해 둔 원본이 같은 주·같은 답변인지
2. 선물마다 「추천한 AI」가 실제 답변 글에 그 이름을 쓴 AI와 맞는지 (계산 코드와 따로, 글에서 직접 찾음)
3. 인용문이 그 AI의 실제 답변에 그대로 있는지
4. 지난주 숫자도 지난주 답변 글과 맞는지
5. 「인기 있다」「겹치는지 보라」고 말한 문장이 그 AI의 실제 답변에 그대로 있는지
6. 물건마다 적은 답 수와 출처 질문이 여섯 주 답변 글과 맞는지

숫자나 인용이 틀린 것(FATAL)이 하나라도 있으면 실패로 끝난다. 나머지는 GenRank가 놓친 이름처럼 사람이 읽고 판단할 것이다.
--show=0 을 붙이면 답변 글을 화면에 적지 않는다 (누구나 볼 수 있는 자동 갱신 기록에서 쓴다).
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from pipeline import genrank  # noqa: E402
from pipeline.fetch import question_slugs, weeks_before  # noqa: E402
from pipeline.reasons import clean  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data" / "gifts.json").read_text(encoding="utf-8"))
fresh = "--cached" not in sys.argv


def flat(text):
    return re.sub(r"[\s·.,'’&\-_/!()\[\]*]", "", text or "").lower()


def keys(gift):
    out = set()
    for n in [gift["name"], *gift["also_called"]]:
        for part in [re.sub(r"\(.*?\)", " ", n), *re.findall(r"\((.*?)\)", n)]:
            k = flat(part)
            if len(k) >= 2:
                out.add(k)
    return out


def texts(result):
    return {r["model_id"]: flat(clean_all(r.get("response_text"))) for r in result["responses"] if r.get("status") == "ok"}


def clean_all(text):
    return "\n".join(clean(line) for line in (text or "").splitlines())


problems = []
slugs = question_slugs()

# 1. 새로 받은 것과 저장해 둔 것
cached_now = genrank.question_results(slugs)
cached_before = genrank.question_results(slugs, week=weeks_before(DATA["week"], 1)[0])
if fresh:
    now = {}
    got = genrank.get("/questions/results", cache=False, slugs=",".join(slugs))["results"]
    for item in got:
        now[item["question"]["slug"]] = item
    same = 0
    for slug in slugs:
        a, b = cached_now[slug], now[slug]
        if a["week_start"] != b["week_start"]:
            problems.append(f"[주 다름] {slug}: 저장 {a['week_start']} / 새로 {b['week_start']}")
            continue
        ra = {r["model_id"]: (r["status"], r.get("response_text"), sorted(e["id"] for e in r.get("entities") or [])) for r in a["responses"]}
        rb = {r["model_id"]: (r["status"], r.get("response_text"), sorted(e["id"] for e in r.get("entities") or [])) for r in b["responses"]}
        if ra != rb:
            diff = [m for m in set(ra) | set(rb) if ra.get(m) != rb.get(m)]
            problems.append(f"[답변 다름] {slug}: {diff}")
        else:
            same += 1
    print(f"1. 새로 받은 최신 주 {next(iter(now.values()))['week_start']}: 질문 {len(slugs)}개 중 {same}개가 저장본과 똑같음")
else:
    now = cached_now
    print("1. (--cached) 새로 받지 않고 저장본으로 검사")

# 2·3·4
weeks = {item["week_start"] for item in now.values()}
print(f"   사이트 데이터 주: {DATA['week']}, API 최신 주: {sorted(weeks)}")
if weeks != {DATA["week"]}:
    problems.append(f"[주 다름] 사이트 {DATA['week']} / API {sorted(weeks)}")

from pipeline.fetch import answered_entities  # noqa: E402
from pipeline.group import build_groups  # noqa: E402

details = {}
for f in genrank.CACHE.glob("*.json"):
    d = json.loads(f.read_text(encoding="utf-8"))
    if d.get("_url", "").startswith("/entities/"):
        e = d.get("entity", d)
        details[e.get("id")] = e


def group_keys(group, names_by_id):
    """묶음에 든 모든 이름과 GenRank가 아는 다른 표기. 괄호 안은 영문 표기만."""
    out = set()
    for i in group["ids"]:
        for n in [names_by_id[i], *((details.get(i) or {}).get("aliases") or [])]:
            inside = [x for x in re.findall(r"\((.*?)\)", n) if re.search(r"[A-Za-z]{2}", x)]
            for part in [re.sub(r"\(.*?\)", " ", n), *inside]:
                k = flat(part)
                if len(k) >= 2:
                    out.add(k)
    return out


checked = quotes = before_checked = 0
for q in DATA["questions"]:
    result, last = now[q["slug"]], cached_before[q["slug"]]
    if last["week_start"] != weeks_before(DATA["week"], 1)[0]:
        problems.append(f"[지난주 주 다름] {q['slug']}: {last['week_start']}")
    answered = sorted(r["model_id"] for r in result["responses"] if r.get("status") == "ok")
    if answered != sorted(q["answered"]):
        problems.append(f"[답한 AI 다름] {q['slug']}: 사이트 {q['answered']} / API {answered}")
    ents = answered_entities([result, last])
    names_by_id = {e["id"]: e["name"] for e in ents}
    groups = build_groups(ents, details)
    by_name = {}
    for gid, grp in groups.items():
        by_name.setdefault(grp["name"], grp)
    raw = {r["model_id"]: flat(clean_all(r.get("response_text"))) for r in result["responses"]}
    for week_label, res, field in (("", result, "by"), ("지난주: ", last, "before")):
        said = texts(res)
        # 그 답변에서 GenRank가 뽑은 이름 → 어느 묶음인지
        owner = {}
        for gid, grp in groups.items():
            for i in grp["ids"]:
                owner[i] = grp["name"]
        for g in q["gifts"]:
            grp = by_name.get(g["name"])
            if not grp:
                problems.append(f"[묶음 못 찾음] {q['topic']} / {g['name']}")
                continue
            ks = group_keys(grp, names_by_id)
            in_text = {m for m, t in said.items() if any(k in t for k in ks)}
            counted = set(g[field])
            if field == "by":
                checked += 1
            else:
                before_checked += 1
            for m in sorted(counted - in_text):
                problems.append(f"[{week_label}GenRank는 뽑았는데 글에서 이름을 못 찾음] {q['topic']} / {g['name']} / {m}")
            for m in sorted(in_text - counted):
                resp = next(r for r in res["responses"] if r["model_id"] == m)
                others = sorted({owner.get(e["id"], e["name"]) for e in resp.get("entities") or []
                                 if any(k in flat(e["name"]) for k in ks) and owner.get(e["id"]) != g["name"]})
                if others:
                    problems.append(f"[{week_label}다른 선물로 셈] {q['topic']} / {g['name']} / {m} → {others}")
                else:
                    hit = next(k for k in ks if k in said[m])
                    t = said[m]; i = t.index(hit)
                    problems.append(f"[{week_label}GenRank가 안 뽑음] {q['topic']} / {g['name']} / {m} / …{t[max(0, i - 25):i + 35]}…")
    for g in q["gifts"]:
        for reason, hs in g["reasons"].items():
            for h in hs:
                quotes += 1
                if flat(h["quote"])[:60] not in raw.get(h["ai"], ""):
                    problems.append(f"[인용이 답변에 없음] {q['topic']} / {g['name']} / {reason} / {h['ai']}: {h['quote'][:50]}")

said = 0
for q in DATA["questions"]:
    raw = {r["model_id"]: flat(re.sub(r"\]\([^)]*\)|\[\d+(?:,\s*\d+)*\]", "", r.get("response_text") or "")) for r in now[q["slug"]]["responses"]}
    for kind, hs in q["said"].items():
        for h in hs:
            said += 1
            if flat(h["quote"].strip("…")) not in raw.get(h["ai"], ""):
                problems.append(f"[말한 문장이 답변에 없음] {q['topic']} / {kind} / {h['ai']}: {h['quote'][:50]}")

# 6. 계산 코드(낱말로 나눠 찾기)와 따로, 링크만 지운 글에서 그 이름을 그대로 찾는다
LINK = re.compile(r"\]\([^)]*\)|https?://\S+")
bits = {m: 1 << i for i, m in enumerate(DATA["models"])}
six = [now, *(genrank.question_results(slugs, week=w) for w in weeks_before(DATA["week"], DATA["asked"]["weeks"] - 1))]
things = 0
for word, count, _, at in DATA["asked"]["known"] + DATA["asked"]["everyday"]:
    things += 1
    hits = [(DATA["questions"][n]["slug"], r["model_id"]) for items in six for n, q in enumerate(DATA["questions"])
            for r in items[q["slug"]]["responses"] if r.get("status") == "ok" and r["model_id"] in bits and word in LINK.sub(" ", r.get("response_text") or "")]
    linked = {(DATA["questions"][n]["slug"], m) for n, b in at for m in bits if b & bits[m]}
    if not count and hits:
        problems.append(f"[0편이라고 했는데 글에 있음] {word}: {sorted(set(hits))}")
    if set(hits) - linked:
        problems.append(f"[출처 질문에서 빠짐] {word}: {sorted(set(hits) - linked)}")

print(f"2. 선물 {checked}개의 이번 주 추천 AI를 답변 글과 대조")
print(f"3. 인용 {quotes}개를 답변 원문과 대조")
print(f"4. 선물 {before_checked}개의 지난주 추천 AI를 지난주 답변 글과 대조")
print(f"5. 인기·겹침을 말한 문장 {said}개를 답변 원문과 대조")
print(f"6. 물건 {things}개의 답 수와 출처 질문을 여섯 주 답변 글과 대조")
kinds = {}
for p in problems:
    kinds.setdefault(p.split("]")[0] + "]", []).append(p)
print(f"\n어긋남 {len(problems)}건")
for kind, items in kinds.items():
    print(f"\n{kind} {len(items)}건")
    for p in items[:int(next((a.split("=")[1] for a in sys.argv if a.startswith("--show=")), 40))]:
        print("  " + p.split("] ", 1)[1])
FATAL = ("[주 다름]", "[답변 다름]", "[지난주 주 다름]", "[답한 AI 다름]", "[인용이 답변에 없음]", "[말한 문장이 답변에 없음]", "[0편이라고 했는데 글에 있음]")
bad = [k for k in kinds if k in FATAL]
if bad:
    sys.exit(f"\n틀린 것이 있어요: {', '.join(bad)}")
