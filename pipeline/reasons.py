"""AI 답변 문장에서 선물마다 「왜 추천했는지」를 뽑는다.

이유는 정해진 몇 가지로만 나눈다. 문장을 고르는 규칙은 단순하게 두고,
어느 선물의 이유인지 헷갈리는 문장은 버린다 (틀린 이유를 붙이는 것보다 빠뜨리는 편이 낫다).
"""
import re

from .group import norm, variants

# (이유, 맞는 말, 그 이유를 뒤집는 말)
REASONS = [
    ("무난함", r"무난|호불호(가|는|도)?\s*(적|없|크지\s*않|갈리지\s*않)|실패(가|할\s*일이)?\s*(적|없)|실패\s*확률이\s*(적|낮)|안전한\s*(선택|선물)|누구나\s*좋아|대중적",
     r"호불호(가|는)?\s*(갈려|갈릴|갈리는|있)"),
    ("고급스러움", r"고급스러|고급\s*(선물|라인)|격식|품격|체면|프리미엄|럭셔리|선물\s*느낌|있어\s*보|정성", None),
    ("포장", r"포장|패키지|케이스|선물\s*세트\s*구성|박스", r"포장\s*(이|은)?\s*(아쉽|별로|단순)"),
    ("이름값", r"인지도|유명|(잘|널리)\s*알려|스테디셀러|대표적인|대표\s*(브랜드|제품)|신뢰|믿을\s*수|베스트셀러|익숙한\s*브랜드", None),
    ("부담 없는 가격", r"가성비|부담(이|은|도)?\s*(없|적|덜|스럽지\s*않)|합리적|저렴|가볍게\s*(선물|주|건네)|실속", r"부담스러|부담(이|은)?\s*(있|크|될)"),
    ("실용적", r"실용|매일|데일리|자주\s*쓰|활용(도)?(가|이)?\s*(높|좋)|보습|흡수력|편하게|편리|오래\s*쓰|일상", None),
    ("맛·향", r"맛있|풍미|식감|맛(이|과)\s*(좋|진하|부드|균형)|향(이|은|과)\s*(좋|은은|고급|부드|오래)|향기|잔향|달콤|부드러운\s*(맛|목넘김)|목넘김", None),
    ("특별함", r"특별한|색다른|개성|센스|감각적|트렌디|희소|한정판|독특|기억에\s*남", None),
    ("건강", r"건강|면역|피로|기력|영양", None),
]
COMPILED = [(name, re.compile(good), re.compile(bad) if bad else None) for name, good, bad in REASONS]

SPLIT = re.compile(r"\s*(?:[,|;·/]|，)\s*")
SENTENCE = re.compile(r"(?<=[.!?。])\s+|(?<=[다요])\.\s*")


def clean(text):
    """링크·굵게·각주·검색 결과에 섞인 표시를 걷어낸 문장."""
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\(\s*\)", "", text)
    text = re.sub(r"\*\*|__|\[\d+(?:,\s*\d+)*\]|\[강조 표시 (?:시작|끝)\]|_[A-Za-z0-9_-]{12,}_\d*", "", text)
    text = re.sub(r"^[\s>*#\-•|0-9.]+", "", text)
    return re.sub(r"\s+", " ", text).strip(" |:-")


def reasons_in(text):
    """한 조각에서 찾은 이유들."""
    found = []
    for name, good, bad in COMPILED:
        if good.search(text) and not (bad and bad.search(text)):
            found.append(name)
    return found


def _keys(groups, details):
    keys = {}
    for gid, g in groups.items():
        ks = set()
        for i, name in zip(g["ids"], g["names"]):
            ks |= variants(name, (details.get(i) or {}).get("aliases") or ())
        ks |= variants(g["name"])
        keys[gid] = {k for k in ks if len(k) >= 2}
    return keys


def _mentioned(text, keys):
    n = norm(text)
    return [gid for gid, ks in keys.items() if any(k in n for k in ks)]


def extract(result, groups, details):
    """질문 하나의 답변들에서 {묶음 id: {이유: [(model_id, 근거 문장)]}}."""
    keys = _keys(groups, details)
    out = {}

    def add(gid, reason, model, quote):
        bucket = out.setdefault(gid, {}).setdefault(reason, [])
        if all(m != model for m, _ in bucket):
            bucket.append((model, quote[:100]))

    for response in result.get("responses", []):
        if response.get("status") != "ok":
            continue
        model = response["model_id"]
        current = None  # 바로 위 줄에서 이름이 하나만 나온 선물 (들여쓴 설명 줄이 이어질 때 씀)
        for raw in (response.get("response_text") or "").splitlines():
            if not raw.strip():
                continue
            indented = bool(re.match(r"^\s{2,}[*\-•]", raw)) or bool(re.match(r"^\s*[*\-•]?\s*(특징|장점|추천\s*이유|이유)\s*:", raw))
            is_table = raw.strip().startswith("|")
            line = clean(raw)
            hits = _mentioned(line, keys)
            if raw.lstrip().startswith("#"):
                current = hits[0] if len(hits) == 1 else None
                continue
            if not hits:
                if current and indented and not is_table:
                    for reason in reasons_in(line):
                        add(current, reason, model, line)
                continue
            current = hits[0] if len(hits) == 1 and not is_table else None
            for sentence in SENTENCE.split(line):
                here = _mentioned(sentence, keys)
                if len(here) == 1:
                    for reason in reasons_in(sentence):
                        add(here[0], reason, model, sentence)
                elif len(here) > 1:
                    # 여러 이름이 나오면 쉼표 등으로 잘라, 이름 하나와 이유가 같이 있는 조각만 쓴다
                    for part in SPLIT.split(sentence):
                        one = _mentioned(part, keys)
                        if len(one) == 1:
                            for reason in reasons_in(part):
                                add(one[0], reason, model, part)
    return out
