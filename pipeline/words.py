"""AI 답에 나온 낱말을 모은다. 주는 사람이 떠올린 물건을 AI도 말한 적이 있는지 앱이 찾아볼 때 쓴다 (data/words.json).

낱말마다 그 낱말을 쓴 AI만 남긴다. 어느 답에서 몇 번째로 나왔는지는 남기지 않아서 답변 글로 되돌릴 수 없다.
"""
import re

# 물건 이름 뒤에 붙는 말. js/recall.js의 TAIL과 같아야 한다 (tests/test_app.mjs가 확인한다)
TAIL = (
    "은 는 이 가 을 를 의 와 과 도 만 나 로 으로 에 에서 에는 처럼 보다 이나 이라 라는 이라는 등 까지 부터 랑 이랑 류 용 "
    "입니다 이에요 예요 이며 이고 세트 선물 선물세트 선물용 제품 브랜드 추천"
).split()
LINK = re.compile(r"\]\([^)]*\)|https?://\S+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|kr|net|org|io|jp)\b\S*")
VERB = re.compile(r"(습니다|합니다|됩니다|하는|되는|하며|되며|하여|해서|했어요|있는|없는|있고|있어)$")  # 물건 이름일 수 없는 말
KNOWN = "홍삼 안마의자 지갑".split()  # 부모님 선물로 AI가 많이 말한 것. 처음 화면의 예시
# 집에서 흔히 쓰는 물건 20가지. AI가 이걸 말했는지 화면에 그대로 적는다 (사람이 고른 목록). | 뒤는 같은 물건의 다른 이름
EVERYDAY = (
    "슬리퍼|실내화 돋보기|확대경 손톱깎이|손톱깎기 보온병|보온텀블러 앞치마|에이프런 우산 양산 장화|레인부츠 장갑 양말 "
    "모자 이불 베개 전기장판|전기요|온열매트|온수매트 냄비 프라이팬|후라이팬 도마 밥솥 라디오 효자손"
).split()


def tokens(text):
    found = re.findall(r"[가-힣a-z0-9]+", LINK.sub(" ", text or "").lower())
    return {t for t in found if (re.search("[가-힣]", t) or re.search("[a-z]{3}", t)) and not VERB.search(t)}


def matches(word, token):
    """낱말(token)이 그 물건(word)을 말한 것인가. 짧은 이름은 다른 말 속에 우연히 들어가기 쉬워 자리를 따진다."""
    at = token.rfind(word)
    if at < 0:
        return False
    rest = token[at + len(word):]
    ends = not rest or rest in TAIL
    if len(word) == 1:
        return at == 0 and ends
    return len(word) > 2 or ends or token.startswith(word)


def collect(weeks, models):
    """weeks: [(주, {질문: 결과})] → (화면에 쓸 숫자, {AI 비트: "낱말 낱말"}). known과 everyday는 [물건, 나온 답 수, 말한 AI 비트]"""
    bit = {m: 1 << i for i, m in enumerate(models)}
    answers = [(bit[r["model_id"]], tokens(r.get("response_text"))) for _, items in weeks for item in items.values()
               for r in item.get("responses") or [] if r.get("status") == "ok" and r["model_id"] in bit]
    mask = {}
    for b, words in answers:
        for w in words:
            mask[w] = mask.get(w, 0) | b
    said = {}
    for w in sorted(mask):
        said.setdefault(str(mask[w]), []).append(w)

    def count(names):
        names = names.split("|")
        hit = [b for b, words in answers if any(matches(n, t) for n in names for t in words)]
        out = 0
        for b in hit:
            out |= b
        return [names[0], len(hit), out]

    numbers = {
        "weeks": len(weeks), "from": min(w for w, _ in weeks), "answers": len(answers), "questions": len(weeks[0][1]),
        "known": [count(w) for w in KNOWN], "everyday": [count(w) for w in EVERYDAY],
    }
    return numbers, {k: " ".join(v) for k, v in sorted(said.items(), key=lambda kv: int(kv[0]))}
