"""답변 글에 선물 이름이 나왔는지 직접 찾는다.

GenRank가 답변에서 이름을 뽑지 못한 경우가 있어서(예: 클로드의 실크 스카프 답변에 나온 에르메스·디올),
추천한 AI는 「GenRank가 뽑은 이름」과 「답변 글에 이름이 나온 곳」을 합쳐 센다.
오탐을 막으려고 이름은 단어 첫머리에서 시작해야 하고(「인삼성분」의 삼성 ×),
끝도 단어 끝·조사·물건 이름이어야 한다(「프랄린트러플」의 린트 ×, 「빌리지」의 빌리 ×).
"""
import re

from .group import GENERIC_TAIL, norm
from .reasons import clean

SEP = re.compile(r"[\s·.,'’‘&\-_/!?()\[\]{}*:|;\"“”~+=<>#@`]+")
PARTICLES = (
    "은", "는", "이", "가", "을", "를", "의", "와", "과", "도", "나", "로", "으로", "에", "에서", "처럼", "보다",
    "같은", "만", "까지", "부터", "랑", "이나", "이라", "라는", "이라는", "등", "세트", "선물", "제품", "브랜드",
    "핸드크림", "스카프", "목걸이", "볼펜", "만년필", "피규어", "시리즈", "라인", "공식", "매장", "에센스",
)
NEGATIVE = re.compile(r"포함되지\s*않|제외|빼고|말고는|비추천|피하세요|피하는\s*게")


def _tokens(line):
    """줄을 단어로 자르고, 이어 붙인 글자와 단어가 시작하는 위치를 돌려준다."""
    flat, starts = "", set()
    for word in SEP.split(line):
        word = norm(word)
        if word:
            starts.add(len(flat))
            flat += word
    return flat, starts


def _hangul(ch):
    return "가" <= ch <= "힣"


def found(line, key):
    flat, starts = _tokens(line)
    at = flat.find(key)
    while at >= 0:
        end = at + len(key)
        if at in starts:
            if end == len(flat) or end in starts:
                return True
            nxt = flat[end]
            if _hangul(key[-1]) != _hangul(nxt):
                return True  # 한글 뒤 영문·숫자, 영문 뒤 한글
            rest = flat[end:]
            if _hangul(nxt) and any(rest.startswith(p) for p in (*PARTICLES, *GENERIC_TAIL)):
                return True
        at = flat.find(key, at + 1)
    return False


URL = re.compile(r"https?://\S+|\(?\b[\w.-]+\.(?:com|co\.kr|kr|net|org|io|jp)\b[^\s)]*\)?")


def first_line(text, keys):
    """글에서 이름(keys 중 하나)이 처음 나온 줄 번호. 없으면 None."""
    keys = [k for k in keys if len(k) >= 2 and not k.isdigit()]
    for n, raw in enumerate((text or "").splitlines()):
        line = clean(URL.sub(" ", raw))  # 링크 주소 속 글자(stonehenge.co.kr)는 이름이 아니다
        if line and not NEGATIVE.search(line) and any(found(line, k) for k in keys):
            return n
    return None


def mentioned_by(result, keys):
    """답변 글에 이름(keys 중 하나)이 나온 AI(model_id) 집합. 답변이 실패한 AI는 세지 않는다."""
    return {
        r["model_id"] for r in result.get("responses") or []
        if r.get("status") == "ok" and first_line(r.get("response_text"), keys) is not None
    }
