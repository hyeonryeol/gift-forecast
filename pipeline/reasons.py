"""AI 답변 문장에서 선물마다 「왜 추천했는지」를 뽑는다.

이유는 정해진 몇 가지로만 나눈다. 문장을 고르는 규칙은 단순하게 두고,
어느 선물의 이유인지 헷갈리는 문장은 버린다 (틀린 이유를 붙이는 것보다 빠뜨리는 편이 낫다).
"""
import re

from .group import norm, variants

# (이유, 맞는 말, 그 이유를 뒤집는 말)
REASONS = [
    ("무난함", r"무난|유행을?\s*(덜|안)\s*타|호불호(가|는|도)?\s*(적|없|크지\s*않|갈리지\s*않)|실패(가|할\s*일이)?\s*(적|없)|실패\s*확률이\s*(적|낮)|안전한\s*(선택|선물)|누구나\s*좋아|대중적",
     r"호불호(가|는)?\s*(갈려|갈릴|갈리는|있)"),
    ("고급스러움", r"고급스러|고급\s*(선물|라인)|격식|품격|체면|프리미엄|럭셔리|선물\s*느낌|있어\s*보|정성", None),
    ("포장", r"포장|패키지|케이스|선물\s*세트\s*구성|박스", r"포장\s*(이|은)?\s*(아쉽|별로|단순)"),
    ("이름값", r"인지도|유명(?!한\s*\S+(을|를|만))|검증된|국민\s*브랜드|업계\s*1위|대표\s*선물|부동의|(잘|널리)\s*알려|스테디셀러|대표적인|대표\s*(브랜드|제품)|신뢰|믿을\s*수|베스트셀러|익숙한\s*브랜드", None),
    ("부담 없는 가격", r"가성비|부담(이|은|도)?\s*(없|적|덜|스럽지\s*않)|합리적|저렴|가볍게\s*(선물|주|건네)|실속", r"부담스러|부담(이|은)?\s*(있|크|될)"),
    ("실용적", r"실용|매일|데일리|자주\s*(쓰(?!였|인)|쓸|사용)|활용(도)?(가|이)?\s*(높|좋)|보습|흡수력|편하게|편리|오래\s*쓰|일상|필기감|사용감|착용감|촉감|도톰|두툼|고중량|내구성|빨리\s*마르", None),
    ("맛·향", r"맛있|풍미|식감|맛(이|과)\s*(좋|진하|부드|균형)|향(이|은|과)\s*(좋|은은|고급|부드|오래)|잔향|달콤|부드러운\s*(맛|목넘김)|향기(가|로|롭)", None),
    ("특별함", r"특별한|색다른|개성|(?<!에)센스|덜\s*뻔한|감각적|트렌디|희소|한정판|독특|기억에\s*남", None),
    ("건강", r"건강|면역|피로|기력|영양", None),
    ("아이 발달", r"창의력|집중력|성취감|발달|교육|사고력|상상력|소근육", None),
]
COMPILED = [(name, re.compile(good), re.compile(bad) if bad else None) for name, good, bad in REASONS]

SPLIT = re.compile(r"\s*(?:[,|;·/]|，)\s*")
SENTENCE = re.compile(r"(?<=[.!?。])\s+|(?<=[다요])\.\s*")


def clean(text):
    """링크·굵게·각주·검색 결과에 섞인 표시를 걷어낸 문장."""
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = re.sub(r"\(\s*\)", "", text)
    text = re.sub(r"이 제품의 상세 페이지로 이동합니다\.?\s*:?", "", text)  # 검색 결과 화면에 섞인 안내 문구
    text = re.sub(r"\*\*|__|\[\d+(?:,\s*\d+)*\]|\[강조 표시 (?:시작|끝)\]|_[A-Za-z0-9_-]{12,}_\d*", "", text)
    text = re.sub(r"^[\s>*#\-•|0-9.]+", "", text)
    return re.sub(r"\s+", " ", text).strip(" |:-")


def reasons_in(text, names=()):
    """한 조각에서 찾은 이유들. 이름 속 말(「종근당건강」의 건강)은 이유로 보지 않는다."""
    for name in sorted(names, key=len, reverse=True):
        text = text.replace(name, " ")
    found = []
    for name, good, bad in COMPILED:
        if good.search(text) and not (bad and bad.search(text)):
            found.append(name)
    return found


def _keys(groups, details):
    keys = {}
    for gid, g in groups.items():
        ks = set()
        for i, name in g["id_names"].items():  # ids와 names는 따로 정렬돼 있어 zip으로 짝지으면 엇갈린다
            ks |= variants(name, (details.get(i) or {}).get("aliases") or ())
        ks |= variants(g["name"])
        keys[gid] = {k for k in ks if len(k) >= 2}
    return keys


def _names(groups):
    out = set()
    for g in groups.values():
        for n in (g["name"], *g["names"]):
            out.add(re.sub(r"\s*\(.*?\)", "", n).strip())
    return {n for n in out if len(n) >= 2}


LABEL = re.compile(r"^(특징|장점|추천\s*이유|이유|추천템|추천\s*제품|대표\s*(모델|제품)|포인트|한\s*줄\s*평)$")


def _mentioned(text, keys):
    n = norm(text)
    return [gid for gid, ks in keys.items() if any(k in n for k in ks)]


CLAUSE = re.compile(r"(?<=[고며서데만])\s*,\s*")


def _from_name(sentence, gid, keys):
    """「A가 무난하고, B를 함께 고려」처럼 이름 앞 조각은 다른 것의 설명이라 버린다."""
    clauses = CLAUSE.split(sentence)
    for i, clause in enumerate(clauses):
        if gid in _mentioned(clause, keys):
            return " ".join(clauses[i:])
    return sentence


def extract(result, groups, details):
    """질문 하나의 답변들에서 {묶음 id: {이유: [(model_id, 근거 문장)]}}."""
    keys = _keys(groups, details)
    names = _names(groups)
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
        title = None    # 이름만 짧게 쓴 줄 (다음 몇 줄이 그 이름의 설명)
        left = 0
        for raw in (response.get("response_text") or "").splitlines():
            if not raw.strip():
                continue
            indented = bool(re.match(r"^\s{2,}[*\-•]", raw)) or bool(re.match(r"^\s*[*\-•]?\s*(특징|장점|추천\s*이유|이유)\s*:", raw))
            is_table = raw.strip().startswith("|")
            line = clean(raw)
            hits = _mentioned(line, keys)
            bare = raw.replace("**", "").strip()
            if re.fullmatch(r"[-*_=]{3,}", bare) or (not hits and bare.endswith(":")):
                current, title, left = None, None, 0  # 가로줄이나 「선물 팁:」 같은 머리줄이면 앞 선물 설명이 끝난 것
                continue
            if raw.lstrip().startswith("#"):
                current = hits[0] if len(hits) == 1 else None
                title, left = (current, 4) if current else (None, 0)
                continue
            if not hits:
                if re.match(r"^([*\-•]|\d+[.)])\s", raw) and not indented:
                    title, left = None, 0  # 들여쓰지 않은 새 목록 항목이 시작되면 앞 이름의 설명이 끝난 것
                head = line.partition(":")[0]
                if ":" in line and len(head) <= 45 and not LABEL.match(head.strip()):
                    current, title, left = None, None, 0  # 「다른 것: 설명」이면 다른 주어가 나온 것
                owner = current if (current and indented) else (title if left > 0 else None)
                if owner and not is_table:
                    for reason in reasons_in(line, names):
                        add(owner, reason, model, line)
                left -= 1
                continue
            current = hits[0] if len(hits) == 1 and not is_table else None
            title, left = (current, 4) if current and len(line) <= 30 and not reasons_in(line, names) else (None, 0)
            # 「이름: 설명」 꼴이면 콜론 앞이 주어
            head, colon, tail = line.partition(":")
            if colon and len(head) <= 45:
                subject = _mentioned(head, keys)
                if len(subject) == 1:
                    for reason in reasons_in(tail, names):
                        add(subject[0], reason, model, line)
                    continue
            for sentence in SENTENCE.split(line):
                here = _mentioned(sentence, keys)
                if len(here) == 1:
                    for reason in reasons_in(_from_name(sentence, here[0], keys), names):
                        add(here[0], reason, model, sentence)
                elif len(here) > 1:
                    # 여러 이름이 나오면 쉼표 등으로 잘라, 이름 하나와 이유가 같이 있는 조각만 쓴다
                    for part in SPLIT.split(sentence):
                        one = _mentioned(part, keys)
                        if len(one) == 1:
                            for reason in reasons_in(part, names):
                                add(one[0], reason, model, part)
    return out
