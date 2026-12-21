"""AI 답변에 나온 이름을 브랜드 단위로 묶는다.

같은 브랜드가 여러 이름으로 나뉘어 있다 (예: 「로시땅」, 「록시땅 시어 버터 핸드크림」, 「록시땅 엑스퍼트 핸드 크림」).
나뉜 채로 세면 AI 6곳이 다 추천한 선물이 1~2곳으로 보이므로, 예보는 묶은 단위로 센다.

규칙
1. 브랜드(종류에 brand가 들어간 이름)끼리 다른 표기가 하나라도 같으면 한 브랜드
2. 제품 이름이나 다른 표기가 브랜드 표기로 시작하면 그 브랜드
3. 남은 것 가운데 첫 단어가 같은 이름이 둘 이상이면 그 단어로 묶음 (흔한 꾸밈말은 제외)
4. 그래도 남으면 혼자 한 묶음
"""
import re
import unicodedata

# 첫 단어로 쓰여도 브랜드가 아닌 꾸밈말
COMMON_WORDS = {
    "프리미엄", "고급", "선물", "선물용", "호텔", "국내", "수제", "명품", "유기농", "클래식", "전통",
    "프랑스", "이탈리아", "칠레", "스페인", "미국", "일본", "벨기에", "스위스", "독일", "호주", "뉴질랜드",
    "샤또", "샤토", "도멘", "클로", "the", "new", "뉴", "더", "올", "미니", "대용량", "세트", "기프트", "스페셜", "한정", "홀리데이", "시즌",
}
HANGUL = re.compile(r"[가-힣]")

# 영문 낱말 → 한글 표기. 같은 물건이 한 답변엔 「Samsung Galaxy」, 다른 답변엔 「갤럭시」로 나와 따로 세어지는 걸 막는다.
# build_groups가 GenRank 다른 표기(「Nintendo Switch」 = 「닌텐도 스위치」)에서 낱말을 배워 채우고,
# 여기엔 GenRank 표기에 없어 손으로 확인한 것만 둔다
EN_KO = {
    "samsung": "삼성", "galaxy": "갤럭시", "airpods": "에어팟", "airtag": "에어태그", "iphone": "아이폰", "ipad": "아이패드",
    "macbook": "맥북", "ballantines": "발렌타인", "macallan": "맥캘란", "glenmorangie": "글렌모렌지", "glenfiddich": "글렌피딕",
    "chivas": "시바스", "regal": "리갈", "johnnie": "조니", "walker": "워커", "royal": "로얄", "salute": "살루트",
    "talisker": "탈리스커", "dalmore": "달모어", "ardbeg": "아드벡", "oban": "오반", "kavalan": "카발란",
}
# 낱말로 못 옮기는 이름 전체 (GenRank가 다른 표기를 주지 않은 것)
NAME_KO = {"thehistoryofwhoo": "더후"}
# 한글끼리 흔들리는 표기 (앞 → 뒤로 맞춤)
KO_SAME = [("글렌모랑지", "글렌모렌지"), ("맥켈란", "맥캘란"), ("글랜", "글렌"), ("모엣샹동", "모에샹동")]
_LEARNED = {}


# 영문 첫 글자로 시작할 수 있는 한글 첫 자음 (jewelry ↔ 뷰티, series ↔ 제트스트림 같은 엇갈린 짝을 거른다)
SOUNDS = {
    "a": "ㅇ", "e": "ㅇ", "i": "ㅇ", "o": "ㅇ", "u": "ㅇ", "y": "ㅇ", "w": "ㅇ", "h": "ㅎㅇ", "b": "ㅂㅃ",
    "c": "ㅋㅅㅊㅆ", "d": "ㄷㄸㅈ", "f": "ㅍㅎ", "g": "ㄱㅈㄲ", "j": "ㅈㅉㅇ", "k": "ㅋㄱㄲ", "l": "ㄹㄴㅇ",
    "m": "ㅁ", "n": "ㄴㅇ", "p": "ㅍㅃ", "q": "ㅋ", "r": "ㄹㄴㅇ", "s": "ㅅㅆ", "t": "ㅌㄸㅊ", "v": "ㅂ",
    "x": "ㅈㅅㅇ", "z": "ㅈㅉ",
}
INITIALS = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"


def sounds_alike(en, ko):
    if not en or not ko or not ("가" <= ko[0] <= "힣"):
        return False
    return INITIALS[(ord(ko[0]) - 0xAC00) // 588] in SOUNDS.get(en[0], "")


def learn_words(details):
    """GenRank 다른 표기 중 낱말 수가 같은 한글 표기·영문 표기를 낱말끼리 짝지어 EN_KO에 보탠다.

    「Jetstream series」와 「유니 제트스트림」처럼 순서가 엇갈린 표기도 있어서
    한 엔티티 안에서는 다수결로 정하고(비기면 버림), 첫소리가 안 맞는 짝은 버리고,
    엔티티 수로 세어 1등이 확실할 때만 배운다.
    """
    from collections import Counter, defaultdict
    votes = defaultdict(Counter)
    for d in details.values():
        names = [re.sub(r"\(.*?\)", " ", a) for a in [(d or {}).get("name") or "", *((d or {}).get("aliases") or ())]]
        ko = [a.split() for a in names if HANGUL.search(a) and not re.search(r"[A-Za-z]", a)]
        en = [a.split() for a in names if re.search(r"[A-Za-z]{2}", a) and not HANGUL.search(a)]
        here = defaultdict(Counter)
        for k in ko:
            for e in en:
                if len(k) == len(e):
                    for x, y in zip(e, k):
                        x, y = re.sub(r"[^a-z0-9]", "", re.sub(r"['’]s$", "s", x.lower())), norm(y)
                        if len(x) >= 3 and re.search(r"[a-z]", x) and sounds_alike(x, y):
                            here[x][y] += 1
        for x, c in here.items():
            top = c.most_common(2)
            if len(top) == 1 or top[0][1] > top[1][1]:
                votes[x][top[0][0]] += 1
    _LEARNED.clear()
    for x, c in votes.items():
        top = c.most_common(2)
        if x not in EN_KO and (len(top) == 1 or top[0][1] > top[1][1]):
            _LEARNED[x] = top[0][0]


def english_words():
    """앱에 줄 영한 낱말 사전 (build_groups가 낱말을 배운 뒤에 부른다)."""
    return dict(sorted({**_LEARNED, **EN_KO, **NAME_KO}.items()))


def korean_reading(text):
    """「Ballantine's 21 Year Old」 → 「발렌타인21년」. 아는 낱말이 하나도 없으면 빈 문자열."""
    if norm(text) in NAME_KO:
        return NAME_KO[norm(text)]
    text = re.sub(r"(\d+)\s*years?\s*old", r"\1년", text, flags=re.I)
    out, hit = [], False
    for w in text.split():
        k = re.sub(r"[^a-z0-9]", "", re.sub(r"['’]s$", "s", w.lower()))
        ko = EN_KO.get(k) or _LEARNED.get(k)
        hit |= bool(ko)
        out.append(ko or w)
    return norm(" ".join(out)) if hit else ""


def norm(text):
    """비교용 표기: 소문자, 기호·띄어쓰기 없음."""
    text = unicodedata.normalize("NFKC", text).lower()
    return re.sub(r"[^0-9a-z가-힣]", "", text)


# GenRank가 다른 표기로 붙여 두기도 하는 일반 명사 (닌텐도 스위치 = 「게임기」). 이름으로 쓰지 않는다
GENERIC_NAMES = {
    "게임기", "product", "제품", "상품", "브랜드", "선물", "선물세트", "세트", "스마트워치", "무선이어폰", "이어폰",
    "핸드크림", "초콜릿", "위스키", "와인", "향수", "화장품", "스카프", "목걸이", "볼펜", "만년필", "피규어", "장난감",
    "수건", "타월", "타올", "차", "티", "tea", "전통주", "소주", "막걸리", "영양제", "건강식품",
}


def variants(name, aliases=()):
    """이름과 다른 표기에서 비교용 표기를 모두 뽑는다. 괄호 안 표기도 따로 쓴다."""
    out = set()
    for text in (name, *aliases):
        # 괄호 속은 영문 표기만 쓴다. 「루체 (와인)」「마롤로뜨 (유아 의류 브랜드)」의 한글 괄호는 설명이라 이름이 아니다
        inside = [x for x in re.findall(r"\((.*?)\)", text) if re.search(r"[A-Za-z]{2}", x)]
        for part in (re.sub(r"\(.*?\)", " ", text), *inside):
            for key in {spell(norm(part)), spell(korean_reading(part))}:
                # 「0.5mm」「170g」처럼 숫자·단위뿐인 표기는 이름이 아니다
                if len(re.sub(r"[0-9]", "", key)) >= 2 and not re.fullmatch(r"\d+[a-z]{0,3}", key) and key not in GENERIC_NAMES:
                    out.add(key)
    return out


# 브랜드 이름 뒤에 붙는 물건 이름 (송월타올 = 송월)
GENERIC_TAIL = ("타올", "타월", "수건", "화장품", "초콜릿", "초콜렛", "코리아", "전자", "와인", "위스키", "주얼리")


def spell(key):
    """한글끼리 흔들리는 표기를 하나로 (글랜캐런 → 글렌캐런)."""
    for a, b in KO_SAME:
        key = key.replace(a, b)
    return key


def stem(word):
    word = spell(word)
    for tail in GENERIC_TAIL:
        if word.endswith(tail) and len(word) - len(tail) >= 2:
            return word[: -len(tail)]
    return word


def common_words(names):
    """묶인 이름들이 함께 시작하는 단어들 (「캐치! 티니핑」, 「캐치! 티니핑 피규어」 → 「캐치! 티니핑」)."""
    split = [re.sub(r"\(.*?\)", " ", n).split() for n in names]
    out = []
    for words in zip(*split):
        if len({spell(norm(w)) for w in words}) > 1:
            break
        # 철자가 흔들리면 맞춘 쪽 표기를 쓴다 (글렌모랑지·글렌모렌지 → 글렌모렌지)
        out.append(next((w for w in words if norm(w) == spell(norm(w))), words[0]))
    return " ".join(out) or split[0][0]


def shared_label(names):
    """이름 없는 묶음의 화면 이름: 함께 시작하는 단어가 있으면 그것, 없으면 가장 많은 이름에 들어 있는 단어."""
    firsts = {spell(norm(first)) for first in (re.sub(r"\(.*?\)", " ", n).split()[:1] or [""] for n in names) for first in first}
    label = common_words(names)
    if len(firsts) == 1 and norm(label) not in COMMON_WORDS:
        return label
    plain = [re.sub(r"\(.*?\)", " ", n).strip() for n in names]
    pieces = {}
    for n in plain:
        words = n.split()
        for w in [n, *words]:
            k = norm(w)
            if len(k) >= 2 and k not in COMMON_WORDS and not k.isdigit():
                pieces.setdefault(k, w)
    def covers(k):
        return sum(any(norm(t).startswith(k) for t in [n, *n.split()]) for n in plain)
    best = max(pieces, key=lambda k: (covers(k), k in {norm(n) for n in plain}, -len(k)))
    return pieces[best].strip("'\"") if covers(best) > 1 else min(plain, key=len)


def first_word(name):
    words = re.sub(r"\(.*?\)", " ", name).split()
    return norm(words[0]) if words else ""


# 「chocolate shop」(삐아프)처럼 자기 물건을 만드는 가게는 선물이라 shop은 넣지 않는다
PLACE_KINDS = ("store", "retailer", "mall", "market", "platform", "wholesale", "department", "마트", "백화점", "시장", "쇼핑몰")
# 종류가 「organization」으로만 적혀 종류로는 못 거르는 파는 곳
PLACE_NAMES = ("costco", "코스트코", "이마트", "홈플러스", "쿠팡", "올리브영", "다이소", "무신사", "29cm", "카카오톡선물하기", "네이버쇼핑")


def is_place(detail, name=""):
    """선물이 아니라 파는 곳(코스트코, 남대문시장, 카카오톡 선물하기 등). 정보가 없으면 이름으로만 본다."""
    detail = detail or {}
    kind = (detail.get("type") or "").lower()
    names = [norm(n) for n in (name, detail.get("name") or "", *(detail.get("aliases") or ()))]
    return any(k in kind for k in PLACE_KINDS) or any(n in PLACE_NAMES for n in names if n)


BRAND_KINDS = ("brand", "company", "maker", "manufacturer", "label", "house", "브랜드", "회사", "제조")


def is_brand(detail):
    """제품이 아니라 만든 곳(브랜드·회사)인가. GenRank는 「chocolate company」처럼 회사로 적기도 한다."""
    kind = ((detail or {}).get("type") or "").lower()
    return any(k in kind for k in BRAND_KINDS) and "product" not in kind


def looks_like_brand(name):
    """브랜드일 수 있는 짧은 이름. 이런 것만 자세한 정보를 받아 API 횟수를 아낀다."""
    base = re.sub(r"\(.*?\)", " ", name).split()
    return 1 <= len(base) <= 2 and not re.search(r"\d", name)


def display_name(name, aliases=(), members=()):
    """화면에 보일 이름. 한글 표기 가운데 묶인 이름들이 가장 많이 그 말로 시작하는 것 (같으면 짧은 것).

    가장 짧은 표기만 고르면 GenRank 다른 표기에 섞인 잘못된 표기(예: 불가리 → 불조)가 뽑힌다.
    """
    korean = list(dict.fromkeys(a.strip() for a in (name, *aliases) if HANGUL.search(a) and "(" not in a))
    if not korean:
        return name
    keys = [norm(m) for m in (name, *members)]
    score = lambda a: sum(k.startswith(norm(a)) for k in keys)
    best = max(korean, key=lambda a: (score(a), a == name, -len(a)))
    # 묶인 이름 어디에도 안 쓰인 한글 표기뿐이면 믿기 어려우니 원래 이름을 쓴다 (예: OST → 오스트합)
    return best if score(best) or HANGUL.search(name) else name


class _Union:
    def __init__(self):
        self.parent = {}

    def find(self, x):
        self.parent.setdefault(x, x)
        while self.parent[x] != x:
            self.parent[x] = self.parent[self.parent[x]]
            x = self.parent[x]
        return x

    def join(self, a, b):
        a, b = self.find(a), self.find(b)
        if a != b:
            self.parent[max(a, b)] = min(a, b)


def build_groups(entities, details):
    """entities: [{id, name}], details: {id: {type, aliases}} (없는 id는 이름만 씀).

    돌려주는 값: {묶음 id: {"name": 화면 이름, "ids": [이름 id...], "names": [원래 이름...]}}
    """
    names = {e["id"]: e["name"] for e in entities}
    learn_words(details)
    union = _Union()
    keys = {i: variants(n, (details.get(i) or {}).get("aliases") or ()) for i, n in names.items()}
    brands = [i for i in names if is_brand(details.get(i))]

    # 1. 표기가 겹치는 브랜드끼리
    owner = {}
    for b in brands:
        for k in keys[b]:
            if k in owner:
                union.join(owner[k], b)
            owner.setdefault(k, b)

    # 2. 브랜드 표기로 시작하는 이름 (가장 긴 표기를 우선)
    brand_keys = sorted(owner, key=len, reverse=True)
    placed = set(brands)
    for i in names:
        if i in placed:
            continue
        for k in brand_keys:
            if any(v.startswith(k) for v in keys[i]):
                union.join(owner[k], i)
                placed.add(i)
                break

    # 1-2. 다른 이름(또는 그 GenRank 다른 표기)에 연도·용량·세대만 붙은 이름
    # (「샤또 샤스 스플린 2023」 = 「샤또 샤스 스플린」, 「르웨이 LWAY」 = 「르웨이」,
    #  「닌텐도 스위치2」 = Nintendo Switch의 다른 표기 「닌텐도 스위치」)
    #  「Ballantine's 21 Year Old」의 한글 읽기 「발렌타인21년」 = 「발렌타인」)
    tail = re.compile(r"(19|20)\d\d|\d+(ml|g|kg|l|년|개입|병|장|매|종)?|[a-z]+")
    for i in names:
        for j in names:
            if i != j and any(
                len(base) >= 4 and own != base and own.startswith(base) and tail.fullmatch(own[len(base):])
                for own in keys[i] for base in keys[j]
            ):
                union.join(j, i)

    # 1-3. 브랜드 이름 바로 뒤에 붙은 제품 이름 (「에어팟」 = 「애플 에어팟 5」가 든 애플)
    brand_keys = {k for b in brands for k in keys[b] if len(k) >= 2}
    for i in names:
        if i in brands:
            continue
        own = {k for k in keys[i] if len(k) >= 3}
        hosts = {
            j for j in names if j != i
            for kj in keys[j] for bk in brand_keys if kj.startswith(bk)
            for k in own if kj[len(bk):].startswith(k) and tail.fullmatch(kj[len(bk) + len(k):] or "0")
        }
        if len({union.find(j) for j in hosts}) == 1:
            union.join(next(iter(hosts)), i)
            continue
        # 제품 이름의 첫 단어가 브랜드 바로 뒤에 오는 이름이 한 브랜드에 둘 이상이면 그 브랜드의 제품 줄
        # (「갤럭시 버즈4」: 삼성 묶음에 「Samsung Galaxy Watch9」 「Samsung Galaxy Buds 4 Pro」 → 삼성)
        raw = (re.sub(r"\(.*?\)", " ", names[i]).split() or [""])[0]
        word = spell(korean_reading(raw) or norm(raw))
        if len(word) < 2 or word in COMMON_WORDS or word in GENERIC_NAMES or any(word.startswith(bk) for bk in brand_keys):
            continue
        # 붙여 쓴 이름(「갤럭시워치 울트라」)은 첫 단어의 앞부분(갤럭시, 세 글자 이상)으로도 맞춰 본다. 긴 것부터
        for size in range(len(word), 2, -1):
            line = word[:size]
            lines = {}
            for j in names:
                if j != i and any(kj.startswith(bk + line) for kj in keys[j] for bk in brand_keys if kj.startswith(bk)):
                    lines.setdefault(union.find(j), set()).add(j)
            if len(lines) == 1 and len(next(iter(lines.values()))) >= 2:
                union.join(next(iter(next(iter(lines.values())))), i)
                break

    # 1-1. 종류와 상관없이 표기가 똑같은 이름끼리 (Jetstream의 다른 표기 「제트스트림」 = 「제트스트림」)
    exact = {}
    for i in names:
        for k in keys[i]:
            # 「WCF」처럼 세 글자 이하 영문은 여러 작품에 걸친 시리즈 이름일 수 있어 같은 것으로 보지 않는다
            if re.fullmatch(r"[a-z0-9]{1,3}", k):
                continue
            if k in exact:
                union.join(exact[k], i)
                placed.update((i, exact[k]))
            exact.setdefault(k, i)

    # 3. 첫 단어가 같은 나머지 (첫 단어가 다른 이름의 표기와 같으면 그 이름과도 묶음)
    stems = {}
    for i in brands:
        for k in keys[i]:
            if stem(k) != k:
                stems.setdefault(stem(k), i)
    by_word = {}
    for i in names:
        if i not in placed:
            # 영문 첫 단어는 한글로 읽어 본다 (「Ballantine's 21 Year Old」 → 발렌타인)
            raw = (re.sub(r"\(.*?\)", " ", names[i]).split() or [""])[0]
            w = stem(korean_reading(raw) or first_word(names[i]))
            if len(w) >= 2 and w not in COMMON_WORDS and not w.isdigit():
                by_word.setdefault(w, []).append(i)
    for word, members in by_word.items():
        if word in exact:
            members = [exact[word], *members]
        elif word in stems:
            members = [stems[word], *members]
        if len(members) >= 2:
            for m in members[1:]:
                union.join(members[0], m)

    groups = {}
    for i in names:
        groups.setdefault(union.find(i), []).append(i)

    # 4. 다른 선물 이름이 단어째 들어간 이름 (「전주 이강주 2병 세트」 → 이강주, 「유니 제트스트림 퓨어몰트」 → 제트스트림)
    def tokens(name):
        return [norm(t) for t in re.sub(r"\(.*?\)", " ", name).split()]

    def anchor_keys(ids):
        ks = set()
        for i in ids:
            if i in brands:
                ks |= keys[i]
        if len(ids) > 1:
            ks.add(stem(norm(common_words([names[i] for i in ids]))))
        elif len(tokens(names[ids[0]])) == 1:  # 한 단어짜리 이름 (이강주, 청명주)
            ks |= keys[ids[0]]
        return {k for k in ks if len(k) >= 2 and k not in COMMON_WORDS and not k.isdigit()}

    anchors = {root: anchor_keys(ids) for root, ids in groups.items()}
    moves = []
    for root, ids in groups.items():
        if any(i in brands for i in ids):
            continue
        fits = [
            other for other, ks in anchors.items()
            if other != root and ks and all(any(t in ks or stem(t) in ks for t in tokens(names[i])) for i in ids)
        ]
        if len(fits) == 1:
            moves.append((fits[0], root))
    for target, root in moves:
        union.join(target, root)
    groups = {}
    for i in names:
        groups.setdefault(union.find(i), []).append(i)

    out = {}
    for root, ids in groups.items():
        brand = next((i for i in ids if i in brands), None)
        if brand:
            label = display_name(names[brand], (details.get(brand) or {}).get("aliases") or (), [names[i] for i in ids])
        elif len(ids) > 1:
            label = shared_label([names[i] for i in ids])
        else:
            label = names[ids[0]]
        out[root] = {"name": label, "ids": sorted(ids), "names": sorted(names[i] for i in ids),
                     "id_names": {i: names[i] for i in ids}}
    return out


def recommenders(result, group):
    """이 묶음을 답변에 넣은 AI(model_id) 집합. 답변이 실패한 AI는 세지 않는다."""
    ids = set(group["ids"])
    return {
        r["model_id"]
        for r in result.get("responses", [])
        if r.get("status") == "ok" and any(e["id"] in ids for e in r.get("entities") or [])
    }


def answered(result):
    return {r["model_id"] for r in result.get("responses", []) if r.get("status") == "ok"}
