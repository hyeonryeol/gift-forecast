"use strict";
/* ---- 기록에 없는 선물: 비슷한 분야·이유를 짐작해 다른 분야에서도 안 뻔한 선물을 찾는다 ---- */
// 입력에 이 말이 들어 있으면 → 비슷한 분야(질문 slug)와 흔히 그 선물을 고르는 이유. 사용자가 화면에서 바로 고칠 수 있다
const T = {
  baby: "baby-clothing-best-baby-gift", fig: "baby-dolls-transactional-character-figure", toy: "baby-toys-best-general-2",
  hand: "beauty-bath-best-hand-cream", cos: "beauty-best-general-4", choco: "chocolates-gifting-ko", elec: "electronics-best-general",
  scarf: "fashion-accessories-best-scarf-2", trad: "food-makgeolli-best-general-4", whisky: "food-spirits-best-gift",
  tea: "food-tea-best-gift-set", wine: "food-wine-best-wine-gift", health: "health-best-general-4",
  towel: "home-bedding-transactional-towel", decor: "home-decor-transactional-objet-vase", jewel: "jewelry-pieces-make-gifts-ko",
  pen: "pens-writing-instruments-make-gifts-ko", parents: "products-best-general-2",
};
const GUESS = [
  [/기프티콘|기프트\s*카드|금액권|상품권|쿠폰|교환권|배달의\s*민족|배민|커피|카페|스타벅스|투썸|메가\s*커피|이디야|빽다방|컴포즈|라떼|녹차|홍차|보이차|허브티|티백/, [T.tea, T.choco], ["부담 없는 가격", "무난함", "실용적"]],
  [/케이크|케익|빵|베이커리|디저트|쿠키|마카롱|과자|사탕|젤리|떡|아이스크림|배스킨|초콜[릿렛]/, [T.choco, T.tea], ["맛·향", "부담 없는 가격", "포장"]],
  [/꽃|화분|식물|디퓨저|캔들|향초|무드등|조명|액자|시계\s*인테리어|화병|꽃병|텀블러|머그|와인\s*잔/, [T.decor, T.hand], ["특별함", "포장", "맛·향"]],
  [/향수|바디|로션|립밤|립스틱|샴푸|입욕|핸드워시/, [T.hand, T.cos], ["맛·향", "고급스러움", "실용적"]],
  [/스킨|에센스|(^|[^스])크림(?!빵)|화장품|선크림|쿠션|앰플|세럼/, [T.cos, T.hand], ["고급스러움", "실용적", "이름값"]],
  [/스카프|지갑|가방|벨트|넥타이|머플러|목도리|장갑|양말|모자|옷(?!걸이|장)|패딩|니트|신발|운동화/, [T.scarf, T.parents], ["실용적", "고급스러움", "이름값"]],
  [/반지|귀걸이|팔찌|목걸이|펜던트|주얼리|시계/, [T.jewel, T.scarf], ["특별함", "고급스러움"]],
  [/스피커|턴테이블/, [T.elec, T.decor], ["실용적", "특별함"]],
  [/이어폰|헤드폰|충전기|보조배터리|태블릿|아이패드|워치|키보드|마우스|카메라|게임기|닌텐도|에어팟|아이폰|휴대폰|스마트폰|노트북|청소기/, [T.elec], ["실용적", "특별함"]],
  [/(^|[^예미마기무수화])술(?![관가사래])|맥주|소주|막걸리|사케|하이볼|샴페인|양주|보드카|(^|\s)진(\s|$)/, [T.trad, T.whisky, T.wine], ["고급스러움", "맛·향", "포장"]],
  [/홍삼|영양제|비타민|유산균|안마|마사지|혈압|건강|오메가|루테인/, [T.health, T.parents], ["건강", "실용적"]],
  [/인형|장난감|레고|블록|보드게임|퍼즐|피규어|캐릭터/, [T.toy, T.fig], ["아이 발달", "특별함"]],
  [/아기|출산|돌잔치|돌\s*선물|백일|유아|신생아|내복|기저귀|젖병/, [T.baby, T.toy], ["실용적", "무난함"]],
  [/수건|타월|이불|침구|베개|잠옷|파자마|담요/, [T.towel, T.decor], ["실용적", "부담 없는 가격"]],
  [/펜(?!던트|션|스)|만년필|다이어리|노트(?!북)|문구|필통/, [T.pen], ["실용적", "이름값"]],
  [/한우|정육|고기|과일|선물\s*세트|햄(?!스터|버거)|스팸|참치|(^|\s)김(\s|$)|굴비|견과/, [T.trad, T.tea, T.health], ["무난함", "포장", "고급스러움"]],
  [/현금|용돈|세뱃돈|돈\s*(다발|봉투|꽃)|^돈$/, [T.parents, T.health], ["무난함", "실용적"]],
];
function guess(word) {
  const topics = new Set(), reasons = new Set();
  for (const [re, ts, rs] of GUESS) if (re.test(word)) { ts.forEach(t => topics.add(t)); rs.forEach(r => reasons.add(r)) }
  return { topics, reasons };
}
// 고른 분야(없으면 전부)에서 AI 1~2곳만 추천한 선물 중 남긴 이유를 가진 것. 한 분야가 목록을 다 차지하지 않게 분야마다 3개까지
// 다른 분야에서 AI 3곳 이상이 추천한 이름(핸드크림의 록시땅, 스카프의 에르메스)은 분야를 넘어 찾을 땐 안 뻔한 선물로 치지 않는다
// 이름·다른 이름·GenRank 다른 표기(Hermès ↔ 에르메스)를 비교용으로 모은다
const namesOf = g => [...new Set([g.name, ...(g.also_called || []), ...(g.match || [])].flatMap(n => [norm(n), String(n).toLowerCase().replace(/[\s·.,'’&\-_/!()]/g, "")]))].filter(k => k.length >= 2);
let COMMON_NAMES = null;
const commonAnywhere = g => {
  if (!COMMON_NAMES) COMMON_NAMES = new Set(GIFTS.filter(x => x.by.length >= COMMON).flatMap(namesOf));
  return namesOf(g).some(n => COMMON_NAMES.has(n));
};
function similar(keep, topics, word) {
  const seen = {}, near = guess(word || "").topics, ws = [norm(word || ""), norm(reading(word || ""))].filter(Boolean);
  // 입력과 같은 물건: 표기 하나가 입력(또는 그 한글 읽기) 안에 통째로 들어 있거나, 입력이 표기의 앞부분이면
  const same = a => namesOf(a).some(n => ws.some(w => (n.length >= 3 && w.includes(n)) || (w.length >= 3 && n.startsWith(w))));
  return GIFTS
    .filter(a => a.by.length <= RARE && (!topics.size || topics.has(a.q.slug)) && !commonAnywhere(a) && !same(a))
    .map(a => ({ a, kept: reasonsOf(a).filter(r => keep.has(r)) }))
    .filter(x => x.kept.length)
    .sort((x, y) => y.kept.length - x.kept.length || near.has(y.a.q.slug) - near.has(x.a.q.slug) || x.a.by.length - y.a.by.length || reasonsOf(y.a).length - reasonsOf(x.a).length || x.a.name.localeCompare(y.a.name, "ko"))
    .filter(x => (seen[x.a.q.slug] = (seen[x.a.q.slug] || 0) + 1) <= 3)
    .slice(0, 8);
}
const nearWord = s => s.from ? `${s.from.q.topic} ${s.word}` : s.word;
function unknownGift(word) {
  return { name: word, unknown: true, by: [], before: [], reasons: {}, id: "?", q: { slug: "", topic: "", answered: AIS.map(a => a[0]), answered_before: [], gifts: [] } };
}

// 영어로 넣은 이름을 한글로 읽는다 (「Ballantine 21」 → 「발렌타인 21」). 사전은 GenRank 다른 표기에서 배운 것. 아는 낱말이 없으면 ""
function reading(word) {
  const W = (DATA && DATA.words) || {};
  if (W[norm(word)]) return W[norm(word)];
  let hit = false;
  const out = String(word).replace(/(\d+)\s*years?\s*old/ig, "$1년").split(/\s+/).map(t => {
    const k = t.toLowerCase().replace(/['’]s$/, "s").replace(/[^a-z0-9]/g, "");
    const ko = k.length >= 3 && (W[k] || W[k + "s"] || W[k.replace(/s$/, "")]);
    if (ko) hit = true;
    return ko || t;
  });
  return hit ? out.join(" ") : "";
}
// 물건이 아니라 때·받는 사람·꾸밈말이라 검색에서 빼는 말 (「발렌타인데이 초콜릿」이 위스키 발렌타인으로 가지 않게)
const PARENT = /시?부모님?|엄마|아빠|어머니|아버지|장인어른|장모님|할머니|할아버지|어버이날|효도/g;
const NOT_THING = /[발밸](렌|런)타인\s*데이|화이트\s*데이|빼빼로\s*데이|크리스마스|성탄절|생일|생신|기념일|결혼|집들이|졸업|입학|추석|설날|명절|연말|새해|(여자|남자)\s*친구|여친|남친|친구|아내|남편|와이프|직장|상사|선생님|선물|세트|추천/g;
// 이 말만 넣었으면 그 분야를 보여 준다
const SAME = [
  [/^초콜[릿렛]$/, T.choco], [/^handcream$/, T.hand], [/^(타올|타월)$/, T.towel], [/^(볼펜|만년필)$/, T.pen], [/^(목걸이|팔찌|반지|귀걸이|쥬얼리)$/, T.jewel],
  [/^(차|녹차|홍차|티백)$/, T.tea], [/^막걸리$/, T.trad], [/^(화병|꽃병|오브제)$/, T.decor], [/^(영양제|비타민|건강식품)$/, T.health], [/^(안마의자|안마기|마사지기)$/, T.parents],
];
function search(word) {
  const r = reading(word);
  return findGift(word) || (r ? findGift(r) : null);
}
const topicBySlug = slug => DATA.questions.find(q => q.slug === slug);
// 이름 뒤에 붙은 말이 물건을 가리키는가 (「애플워치」의 「워치」는 맞고 「닥스훈트」의 「훈트」는 아니다)
const isThing = rest => /^(폰|티비|tv|냉장고|세탁기|백|티셔츠)/.test(rest) || guess(rest).topics.size > 0 || DATA.questions.some(q => rest.startsWith(norm(q.topic)));
// 글에 나온 물건의 분야. 분야 이름이 그대로 나오면 그것이 먼저, 없으면 짐작
function topicsIn(text) {
  const named = DATA.questions.filter(q => norm(q.topic).length > 1 && text.includes(norm(q.topic))).map(q => q.slug);
  return new Set([...named, ...guess(text).topics]);
}
// 입력에서 이름을 뺀 나머지가 다른 분야의 물건이면 그 선물이 아니다 (「샤넬 향수」는 스카프로 추천된 샤넬이 아니다)
function fits(g, rest) {
  const topics = topicsIn(rest);
  return !topics.size || topics.has(g.q.slug) || g.q.slug === T.parents;
}
function findGift(word) {
  const flat = t => t.toLowerCase().replace(/[\s·.,'’&\-_/!()]/g, "");
  const plain = String(word).replace(/[발밸](렌|런)타인\s*데이|화이트\s*데이|빼빼로\s*데이/g, " ");
  // 「려 (국순당 증류식 소주)」처럼 괄호 밖이 한 글자면 괄호 속까지 본다
  const short = norm(plain).length < 2, w = short ? flat(plain) : norm(plain);
  if (!w) return null;
  // 낱말이 시작하는 자리와 끝나는 자리
  const starts = new Set(), ends = new Set();
  let at = 0;
  for (const t of (short ? plain : plain.replace(/\(.*?\)/g, " ")).split(/[\s·.,'’&\-_/!()]+/)) { starts.add(at); at += t.length; ends.add(at) }
  const best = list => list.sort((x, y) => y.score - x.score || y.g.by.length - x.g.by.length)[0];
  // 같은 선물이 여러 분야에 있으면 가장 많이 추천된 쪽을 보여 준다 (정관장: 부모님 건강 2곳, 부모님 선물 6곳)
  // 물건 이름도 넣었으면 그 물건의 분야가 먼저다 (디올 목걸이 → 주얼리의 디올)
  const strongest = ({ g, k, rest }) => {
    const main = [...topicsIn(w)][0], first = x => !!main && (x.q.slug === main || x.q.slug === T.parents);
    return { gift: GIFTS.filter(x => namesOf(x).some(n => n === k || n === norm(g.name)) && fits(x, rest)).sort((x, y) => first(y) - first(x) || y.by.length - x.by.length)[0] || g };
  };
  // 1. 입력 안에 선물 이름이 들어 있으면 (「록시땅 핸드크림」 → 록시땅). 짧은 이름은 낱말 앞에서 시작하고 뒤에 물건 이름만 붙을 수 있다
  const holds = k => {
    for (let i = w.indexOf(k); i >= 0; i = w.indexOf(k, i + 1)) {
      if (k.length > (/^[\x00-\x7f]+$/.test(k) ? 3 : 2)) return true;
      if (starts.has(i) && (ends.has(i + k.length) || isThing(w.slice(i + k.length, Math.min(...[...ends].filter(e => e > i + k.length)))))) return true;
    }
    return false;
  };
  const inside = GIFTS.flatMap(g => namesOf(g).filter(holds).map(k => ({ g, k, score: k.length, rest: w.replace(k, " ").trim() }))).filter(x => fits(x.g, x.rest));
  if (inside.length) return strongest(best(inside));
  // 2. 분야 이름으로 끝나면 (「핸드크림」, 「호텔 수건」). 「와인잔」이나 「펜던트」는 아니다
  const thing = flat(plain.replace(NOT_THING, " "));
  const same = SAME.find(([re]) => re.test(thing));
  const q = DATA.questions.find(q => norm(q.topic) === w) || (same && topicBySlug(same[1]))
    || DATA.questions.find(q => q.topic && [...ends].some(e => w.slice(0, e).replace(/(선물)?(세트)?$/, "").endsWith(norm(q.topic)) || w.slice(0, e).endsWith(norm(q.topic))))
    || (!thing.replace(PARENT, "") && thing ? topicBySlug(T.parents) : null)
    || (thing.length >= 2 ? DATA.questions.find(q => norm(q.topic).includes(thing)) : null);
  if (q) return { topic: q };
  // 3. 선물 이름의 일부면 (「살루트」)
  if (thing.length >= 2) {
    const part = GIFTS.flatMap(g => namesOf(g).filter(k => k.includes(thing)).map(k => ({ g, k, score: -k.length, rest: "" })));
    if (part.length) return strongest(best(part));
  }
  return null;
}
// 「생일선물」처럼 물건 이름이 없는 입력
const noThing = word => !norm(String(word).replace(NOT_THING, " "));
