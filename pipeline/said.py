"""답변이 말한 것과 말하지 않은 것을 센다: 인기 있다고 하면서, 남들 선물과 겹칠 수 있다고도 알려 줬는가.

    python -m pipeline.said       # 겹침을 말했을 만한 문장을 모두 뽑아 보여 준다. 새 주마다 직접 읽고 확인할 것

popular  인기 있다, 유명하다, 많이 찾는다고 적은 문장
overlap  다른 사람 선물과 겹치거나 똑같을 수 있다고 알려 준 문장
owned    받는 사람이 이미 가진 것과 겹치는지 보라고 한 문장
"""
import re

from .reasons import clean

POPULAR = re.compile(r"인기(?!가\s*(급감|없|줄|떨어))|유명(한(?!.{0,25}덜 뻔)|하|해)|베스트셀러|스테디셀러|대중적|잘 알려|많이 (찾|팔|선물(?!하기보다)|선택|꼽|추천|언급)|가장 많이|판매량? 1위|국민 (브랜드|선물|간식)")
OVERLAP = re.compile(
    r"(남들|다른 (사람|분|손님|하객|친척|형제|자녀|친구)(들|이|도|과|의|은)?).{0,25}(겹|똑같|같은 (선물|걸|것|제품)|이미 (선물|샀|사))"
    r"|선물(이|끼리|과|은|는|도)?\s*(서로\s*)?(겹|중복)|(겹치|중복되)(는|기 쉬운) 선물|(이미|벌써) (여러|많이) (개 )?받|여러 개 받|또 받"
    r"|(너무|워낙|꽤) (흔|뻔)|(흔한|뻔한) 선물|뻔할 수|흔할 수|식상")
OWNED = re.compile(r"(이미|기존에|평소)[^.]{0,30}(겹치|겹칠|중복)|이미 [^.]{0,14}(있는|쓰는|제품인|가진 제품인|가지고 있는 제품인)지")
# 직접 넓게 읽어 볼 문장 (위 규칙이 놓치는 말이 없는지)
WIDE = re.compile(r"겹치|겹칠|중복|똑같|흔하|흔한|뻔하|뻔한|식상|진부|남들|다른 사람|다른 분|이미 (갖|가지|가진|있|받|쓰)|또 받|여러 개")
LIMIT = 80


def tidy(line):
    """clean()과 같지만, 목록 번호가 아닌 줄 앞 숫자(「2026년 겨울에는」, 「3만 원대」)는 남긴다."""
    body = re.sub(r"^[\s>*#\-•|]*(\d+[.)]\s+)?[\s*]*", "", line)
    head = re.match(r"[\d.]*", body).group()
    return head + clean(body)


def sentences(text):
    for line in (text or "").splitlines():
        if re.match(r"\s*(\[\d+\]|[-*]\s*\[).*\]\(http", line):
            continue  # 쇼핑 검색 결과의 상품 제목
        line = tidy(line)
        for part in re.split(r"(?<=[.!?])\s+", line):
            if part.strip():
                yield part.strip()


def short(sentence, match):
    """맞은 말이 들어 있는 짧은 토막. 답변에 그대로 있는 글자만 쓰고, 앞뒤를 자르면 …를 붙인다."""
    if len(sentence) <= LIMIT:
        return sentence
    cell = next((c.strip() for c in sentence.split("|") if match.group() in c), sentence) if "|" in sentence else sentence
    if len(cell) <= LIMIT:
        return cell
    at = cell.index(match.group())
    start = max(0, min(at - LIMIT // 2, len(cell) - LIMIT))
    if start:
        start = cell.find(" ", start) + 1
    end = len(cell) if start + LIMIT >= len(cell) else cell.rindex(" ", start, start + LIMIT)
    return ("…" if start else "") + cell[start:end] + ("…" if end < len(cell) else "")


def first(text, pattern):
    for sentence in sentences(text):
        m = pattern.search(sentence)
        if m:
            return short(sentence, m)
    return None


def said(result):
    """질문 하나의 답변들에서 {popular, overlap, owned: [{ai, quote}]}. AI마다 첫 문장 하나."""
    out = {"popular": [], "overlap": [], "owned": []}
    for r in result.get("responses", []):
        if r.get("status") != "ok":
            continue
        for key, pattern in (("popular", POPULAR), ("overlap", OVERLAP), ("owned", OWNED)):
            quote = first(r.get("response_text"), pattern)
            if quote:
                out[key].append({"ai": r["model_id"], "quote": quote})
    return out


if __name__ == "__main__":
    from .fetch import fetch

    week, now, before, _ = fetch()
    for label, items in ((week, now), ("지난주", before)):
        answers = [(s, r) for s, i in items.items() for r in i["responses"] if r.get("status") == "ok"]
        found = {s: said(i) for s, i in items.items()}
        print(f"\n{label}: 답 {len(answers)}편, " + ", ".join(f"{k} {sum(len(f[k]) for f in found.values())}편" for k in ("popular", "overlap", "owned")))
        for slug, r in answers:
            for sentence in sentences(r["response_text"]):
                if WIDE.search(sentence):
                    mark = "겹침" if OVERLAP.search(sentence) else "소유" if OWNED.search(sentence) else "  - "
                    print(f"  {mark} {slug[:24]} {r['model_id'].split('/')[1][:12]} | {sentence[:150]}")
