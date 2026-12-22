"use strict";
// 그거 말고: data/gifts.json(주 1회 GenRank API에서 받아 계산한 값)만 읽는 정적 앱. 키는 여기 없다.
// 같은 코드를 scripts/build_site.mjs가 읽어 질문·선물마다 따로 열리는 페이지를 미리 만든다.

const NAME = "그거 말고";
const GENRANK = "https://www.genrank.com/ko-kr";
// 사이트 맨 위 경로. 미리 만든 페이지는 <html data-root="../../">로 자기 깊이를 알려 준다
const ROOT = new URL(document.documentElement.dataset.root || "./", location.href).pathname;

const AIS = [
  ["openai/gpt-6-luna", "ChatGPT"],
  ["anthropic/claude-haiku-5.5", "클로드"],
  ["google/gemini-3.5-flash-lite", "제미나이"],
  ["serpapi/google-ai-overview", "구글 AI 개요"],
  ["serpapi/naver-ai-mode", "네이버 AI탭"],
  ["serpapi/naver-ai-overview", "네이버 브리핑"],
];
const AI_NAME = Object.fromEntries(AIS);
const COLOR = {
  "무난함": "#79C2AE", "고급스러움": "#8C3A6A", "이름값": "#F2B632", "부담 없는 가격": "#F09AA4",
  "실용적": "#3566AA", "특별함": "#7558B3", "포장": "#E0823A", "맛·향": "#A3B84A",
  "건강": "#3F8A55", "아이 발달": "#9A7350",
};
const ORDER = Object.keys(COLOR);
const RARE = 2;     // AI 2곳 이하가 추천하면 덜 뻔한 선물
const COMMON = 3;   // AI 3곳 이상이 추천하면 뻔한 선물

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[\s·.,'’&\-_/!]/g, "");
// 받침이 있으면 a, 없으면 b. 끝의 괄호와 기호는 빼고 보고, 숫자와 영어는 소리로 짐작한다 (「루나2를」, 「Dior을」)
const josa = (w, a, b) => {
  const t = w.replace(/\([^)]*\)\s*$/, "").replace(/[^0-9a-z가-힣]+$/i, "") || w, end = t[t.length - 1], c = end.charCodeAt(0) - 0xAC00;
  const closed = c >= 0 && c < 11172 ? c % 28 > 0 : /\d/.test(end) ? "013678".includes(end) : /[lmn]$/i.test(t) || /ng$/i.test(t) || /(^|[^A-Z])[A-Z]*R$/.test(t) || /[aeiou]or$/i.test(t);
  return w + (closed ? a : b);
};
const weather = n => n >= 5 ? ["storm", "아주 뻔함"] : n >= COMMON ? ["rain", "뻔함"] : n === RARE ? ["cloudy", "조금 뻔함"] : ["clear", "안 뻔함"];
const inOrder = ms => AIS.map(a => a[0]).filter(m => ms.includes(m));
const sortReasons = rs => [...rs].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

let DATA = null, GIFTS = [], WEEK = "";
let S = { view: "home", gift: null, topic: null, keep: new Set(), pick: 0, word: "", all: false, topics: new Set(), from: null };

/* ---- 데이터 ---- */
const slugOf = name => name.toLowerCase().replace(/[^0-9a-z가-힣]+/g, "-").replace(/^-|-$/g, "") || "gift";
function use(data) {
  DATA = data;
  for (const q of DATA.questions) {
    const used = new Set();
    for (const g of q.gifts) {
      g.slug = slugOf(g.name);
      while (used.has(g.slug)) g.slug += "-2";
      used.add(g.slug);
    }
  }
  GIFTS = DATA.questions.flatMap(q => q.gifts.map((g, i) => ({ ...g, id: `${q.slug}/${i}`, q })));
  if (!GIFTS.length) throw new Error("empty");
  const [y, m, d] = DATA.week.split("-").map(Number);
  WEEK = `${y}년 ${m}월 ${d}일 주`;
}
// 미리 만든 페이지는 내용이 이미 있으니 지우지 않고, 늦거나 실패하면 맨 위에 알림만 띄운다
const READY = $("panel").dataset.ready === "1";
let waiting = "";  // 데이터가 오기 전에 넣은 검색어
function notice(html) {
  const old = $("notice");
  if (old) old.remove();
  if (html) $("panel").insertAdjacentHTML("afterbegin", `<div id="notice" class="notice" role="status">${html}</div>`);
}
async function load() {
  if (!READY) render();
  const slow = setTimeout(() => notice("<p>이번 주 데이터를 받는 데 시간이 걸리고 있어요. 조금만 기다려 주세요.</p>"), 2500);
  try {
    const res = await fetch(ROOT + "data/gifts.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    use(await res.json());
    clearTimeout(slow);
    const early = waiting;
    route();
    if (early) find(early);
  } catch (e) {
    clearTimeout(slow);
    DATA = null;
    if (READY) {
      notice(`<p>이번 주 데이터를 받지 못해서 선물 바꾸기가 멈췄어요. 인터넷 연결을 확인해 주세요.</p><button class="plain" id="again" type="button">다시 불러오기</button>`);
      $("again").onclick = () => { notice(""); load() };
      return;
    }
    S.view = "error";
    render();
  }
}
addEventListener("submit", e => {
  if (DATA || !e.target.matches(".search")) return;
  e.preventDefault();
  waiting = e.target.querySelector("input").value.trim();
  if (waiting) notice("<p>이번 주 데이터를 받는 중이에요. 다 받으면 바로 찾아 드릴게요.</p>");
});

function change(g) {
  if (!g.q.answered_before.length) return "지난주 기록 없음";
  const d = g.by.length - g.before.length;
  return d > 0 ? `지난주보다 ${d}곳 늘었어요` : d < 0 ? `지난주보다 ${-d}곳 줄었어요` : "지난주와 같아요";
}
const answeredCount = g => g.q.answered.length;
const reasonsOf = g => sortReasons(Object.keys(g.reasons));

// 같은 질문 안에서 AI 1~2곳만 추천한 선물 중, 남긴 이유를 하나라도 가진 것
function alternatives(g, keep) {
  return g.q.gifts
    .map((a, i) => ({ ...a, id: `${g.q.slug}/${i}`, q: g.q }))
    .filter(a => a.id !== g.id && a.by.length <= RARE && a.by.length < g.by.length)
    .map(a => ({ a, kept: reasonsOf(a).filter(r => keep.has(r)) }))
    .filter(x => x.kept.length)
    .sort((x, y) => commonAnywhere(x.a) - commonAnywhere(y.a) || y.kept.length - x.kept.length || x.a.by.length - y.a.by.length || reasonsOf(y.a).length - reasonsOf(x.a).length)
    .slice(0, 6);
}
// 이 질문의 덜 뻔한 선물들이 가진 이유 (고르면 대안이 반드시 나오는 이유)
function findableReasons(g) {
  const out = new Set();
  g.q.gifts.forEach(a => { if (a.by.length <= RARE && a.by.length < g.by.length) Object.keys(a.reasons).forEach(r => out.add(r)) });
  return sortReasons(out);
}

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

/* ---- 그림 ---- */
const BODY = "M22 90Q100 66 178 90L187 168Q187 183 171 184L29 184Q13 183 13 168Z";
const CELLS = ["0,60 62,60 56,118 0,112", "62,60 128,60 134,104 56,118", "128,60 200,60 200,122 134,104", "0,112 56,118 70,154 0,160", "56,118 134,104 126,150 70,154", "134,104 200,122 200,158 126,150", "0,160 70,154 66,190 0,190", "70,154 126,150 138,190 66,190", "126,150 200,158 200,190 138,190"];
let uid = 0;
function bundle(reasons, on) {
  const id = "b" + (++uid);
  const fill = i => {
    if (!reasons.length) return "#EDF1F4";
    const r = reasons[(reasons.length === 3 ? i + Math.floor(i / 3) : i) % reasons.length];
    return on.has(r) ? COLOR[r] : "#EDF1F4";
  };
  const knot = reasons.find(r => on.has(r)), k = knot ? COLOR[knot] : "#EDF1F4";
  return `<clipPath id="${id}"><path d="${BODY}"/></clipPath><g clip-path="url(#${id})">${CELLS.map((c, i) => `<polygon class="patch" points="${c}" fill="${fill(i)}" stroke="#fff" stroke-width="3"/>`).join("")}</g>
  <path d="${BODY}" fill="none" stroke="#14243A" stroke-width="3.5"/>
  <g stroke="#14243A" stroke-width="3.5" stroke-linejoin="round"><path class="patch" fill="${k}" d="M94 76C66 74 38 58 30 24C62 24 92 44 100 70Z"/><path class="patch" fill="${k}" d="M106 76C134 74 162 58 170 24C138 24 108 44 100 70Z"/><path class="patch" fill="${k}" d="M84 68Q100 56 116 68Q120 84 100 88Q80 84 84 68Z"/></g>`;
}
// 카카오톡 구름은 카카오톡 선물하기 교환권 순위에 있는 선물(스타벅스 기프티콘)에서만 나온다. 이때 보자기는 조금 작아진다
const CLOUD = "M24 62C2 62 2 34 24 33C26 12 54 6 64 22C80 12 96 22 93 36C114 38 112 62 92 62Z";
const drops = i => `<g class="drops">${[20, 38, 56, 74, 92].map((x, j) => `<line x1="${x}" x2="${x - 3}" y1="60" y2="74" style="animation-delay:${-(j * .37 + i * .21) % .9}s"/>`).join("")}</g>`;
const POS = [[68, 8], [196, 0], [322, 8], [70, 82], [196, 74], [322, 82]];
if (!$("scene").innerHTML.trim()) $("scene").innerHTML = `<ellipse cx="196" cy="306" rx="118" ry="9" fill="#14243A" opacity=".18"/><g id="gift"></g><g class="kakao" id="kakao" transform="translate(118 122) scale(1.36)">${drops(2)}<path d="${CLOUD}"/><text x="57" y="50">카톡 선물하기</text></g>` +
  AIS.map(([k, n], i) => `<g class="cloud" data-ai="${k}" transform="translate(${POS[i][0] - 57} ${POS[i][1]})">${drops(i)}<path d="${CLOUD}"/><text x="57" y="51">${n}</text></g>`).join("");

function stage(g, reasons, on, label, kakao = false) {
  const by = g ? g.by : [], answered = g ? g.q.answered : AIS.map(a => a[0]);
  document.querySelectorAll(".cloud").forEach(c => {
    c.classList.toggle("wet", by.includes(c.dataset.ai));
    c.classList.toggle("off", !answered.includes(c.dataset.ai));
  });
  $("kakao").classList.toggle("wet", kakao);
  $("gift").setAttribute("transform", kakao ? "translate(126 180) scale(.68)" : "translate(103 128) scale(.95)");
  $("gift").innerHTML = bundle(reasons, on);
  $("scene").setAttribute("aria-label", label);
}
const questionLink = q => `<a href="${GENRANK}/q/${esc(q.slug)}" target="_blank" rel="noopener">${esc(q.question)}</a>`;
// 화면에 쓴 숫자가 어느 GenRank.com 질문에서 나왔는지 늘 같이 적는다
function src(questions) {
  const from = questions.length === 1
    ? `출처: GenRank.com 「${questionLink(questions[0])}」`
    : `출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a></p><details class="src from"><summary>숫자가 나온 GenRank.com 질문 ${questions.length}개 보기</summary><ul>${questions.map(q => `<li>${questionLink(q)}</li>`).join("")}</ul></details><p class="src">매주 다시 재요.`;
  return `<p class="src">${WEEK} 측정, ${from}<br>뻔함은 AI 추천이 한 선물에 몰린 정도예요. 이유는 AI 답변에서 뽑았어요. 실제 판매량이나 품질 순위가 아니에요.</p>`;
}
const recordLink = g => `<a href="${GENRANK}/e/${encodeURIComponent(g.page)}" target="_blank" rel="noopener">GenRank.com에서 ${esc(g.name)} 기록 보기</a>`;

/* ---- AI가 말해 주지 않은 것: 인기 있다고는 하는데 겹칠 수 있다고는 안 한다 ---- */
const saidOf = q => q.said || { popular: [], overlap: [], owned: [] };
function findings() {
  const sum = f => DATA.questions.reduce((n, q) => n + f(q), 0);
  return { answers: sum(q => q.answered.length), popular: sum(q => saidOf(q).popular.length), overlap: sum(q => saidOf(q).overlap.length), owned: sum(q => saidOf(q).owned.length) };
}
const onlyFew = n => n ? `${n}편뿐이에요` : "한 편도 없어요";
// 답 한 편이 구름 하나. 가로줄은 AI, 세로줄은 질문
function answerSky() {
  const cw = 18, ch = 17, left = 78, w = left + DATA.questions.length * cw, h = AIS.length * ch;
  const cells = AIS.map(([ai, name], r) => `<text x="0" y="${r * ch + 12}">${name}</text>` + DATA.questions.map((q, c) => {
    if (!q.answered.includes(ai)) return "";
    return `<path class="${saidOf(q).popular.some(x => x.ai === ai) ? "said" : ""}" transform="translate(${left + c * cw} ${r * ch + 1}) scale(.145)" d="${CLOUD}"/>`;
  }).join("")).join("");
  return `<svg class="answers" viewBox="0 0 ${w} ${h}" aria-hidden="true">${cells}</svg>`;
}
function kakaoFact(g) {
  const names = new Set(namesOf(g));
  return ((DATA.kakao && DATA.kakao.brands) || []).find(b => names.has(norm(b.name)));
}
// 카카오톡 선물하기 교환권 순위에 있는 선물. 「스타벅스 텀블러」처럼 교환권이 아닌 물건이면 아니다
function voucher(word) {
  const w = norm(word);
  for (const v of (DATA.kakao && DATA.kakao.vouchers) || []) {
    const n = v.names.map(norm).find(n => w.startsWith(n));
    if (n && /^(플레이스|커피|모바일|아메리카노|라떼|e|기프티콘|기프트카드|금액권|상품권|교환권|쿠폰|카드|선물|\d+(만|천)?원?권?)*$/.test(w.slice(n.length))) return v;
  }
  return null;
}
const kakaoSource = () => `<a href="${esc(DATA.kakao.url)}" target="_blank" rel="noopener">카카오 발표</a> (${esc(DATA.kakao.period)})`;
function foundSection() {
  const f = findings();
  if (!f.popular) return "";
  const said = (h, q) => `<li>${esc(AI_NAME[h.ai] || "")} “${esc(h.quote)}”</li>`;
  const list = key => DATA.questions.filter(q => saidOf(q)[key].length).map(q => `<li>${questionLink(q)}<ul>${saidOf(q)[key].map(h => said(h, q)).join("")}</ul></li>`).join("");
  // AI 3곳 이상이 추천했고 카카오 발표에도 나온 브랜드
  const both = ((DATA.kakao && DATA.kakao.brands) || []).map(b => ({ b, g: GIFTS.filter(g => g.by.length >= COMMON && kakaoFact(g) === b).sort((x, y) => y.by.length - x.by.length)[0] })).filter(x => x.g);
  return `<section class="found"><h2><span>비구름은 ${f.popular}개, </span><span>우산 챙기라는 말은 ${f.overlap}번</span></h2>
  <p>AI가 선물을 추천한 답 ${f.answers}편을 모두 살펴봤어요. ${f.popular}편이 인기 있다, 유명하다, 많이 찾는다고 했는데, 그래서 <b>남들 선물과 겹칠 수 있다고 알려 준 답은 ${onlyFew(f.overlap)}.</b></p>
  ${answerSky()}<p class="key"><span class="dot said"></span>인기 있다고 한 답 <span class="dot"></span>그런 말이 없는 답</p>
  ${both.length ? `<p>실제로도 겹치기 쉬워요. 2026년 카카오톡 선물하기 기록과 맞춰 봤어요.</p><ul class="real">${both.map(({ b, g }) => `<li><a href="${esc(hrefOf({ view: "forecast", gift: g }))}" data-g="${esc(g.id)}">${esc(g.name)}</a> AI ${g.by.length}곳 추천<small>${esc(b.fact)}</small></li>`).join("")}</ul><p class="src">출처: ${kakaoSource()}</p>` : ""}
  <details class="src from"><summary>AI가 한 말 그대로 보기</summary>
  <p>인기 있다고 한 답 ${f.popular}편. AI마다 첫 문장만 옮겼어요.</p><ul>${list("popular")}</ul>
  ${f.overlap ? `<p>남들 선물과 겹칠 수 있다고 한 답 ${f.overlap}편</p><ul>${list("overlap")}</ul>` : ""}
  ${f.owned ? `<p>받는 분이 이미 쓰는 것과 겹치는지 보라고 한 답은 ${f.owned}편 있었어요.</p><ul>${list("owned")}</ul>` : ""}</details>
  <p class="src">${WEEK} 측정, 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a></p></section>`;
}

/* ---- 선물 줄 날: 사는 날을 휴대폰 달력에 넣고, 적어 둔 선물이 그사이 뻔해졌는지 다시 보여 준다 ---- */
const LUNAR = { "설날": { 2027: "02-07", 2028: "01-27" }, "추석": { 2027: "09-15", 2028: "10-03" } };
const SOLAR = [["밸런타인데이", "02-14"], ["화이트데이", "03-14"], ["어린이날", "05-05"], ["어버이날", "05-08"], ["스승의 날", "05-15"], ["빼빼로데이", "11-11"], ["크리스마스", "12-25"]];
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = text => { const [y, m, d] = text.split("-").map(Number); return new Date(y, m - 1, d) };
const plus = (text, n) => { const d = dayOf(text); d.setDate(d.getDate() + n); return ymd(d) };
const between = (from, to) => Math.round((dayOf(to) - dayOf(from)) / 864e5);
const shortDay = text => { const d = dayOf(text); return `${d.getMonth() + 1}월 ${d.getDate()}일(${"일월화수목금토"[d.getDay()]})` };
// 내일부터 다가오는 선물 날 몇 개
function comingDays(today, count) {
  const y = Number(today.slice(0, 4)), out = [];
  for (const year of [y, y + 1]) {
    for (const [name, md] of SOLAR) out.push({ name, date: `${year}-${md}` });
    for (const [name, by] of Object.entries(LUNAR)) if (by[year]) out.push({ name, date: `${year}-${by[year]}` });
  }
  return out.filter(d => d.date > today).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, count);
}
// 사는 날 = 주는 날에서 며칠 앞. 이미 지났으면 내일
const buyDay = (today, date, lead) => { const b = plus(date, -lead), next = plus(today, 1); return b < next ? next : b };
const pageOf = g => new URL(hrefOf({ view: "forecast", gift: g }), location.href).href;
function eventOf(g, day) {
  return {
    title: `${g.name} 사는 날`,
    text: `${day.name ? `${day.name}, ` : ""}${shortDay(day.date)}에 줄 선물이에요.\n그사이 뻔해졌는지 보기: ${pageOf(g)}\n카카오톡 선물하기에서 찾기: ${kakao(g)}`,
    start: `${compact(day.buy)}T090000`, end: `${compact(day.buy)}T093000`,
  };
}
const compact = text => text.replace(/-/g, "");
// 달력 파일(RFC 5545). 한 줄은 75바이트까지라 긴 줄은 접는다
function icsOf(e, stamp) {
  const text = t => t.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const fold = line => {
    let out = "", size = 0;
    for (const ch of line) {
      const c = ch.codePointAt(0), n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (size + n > 74) { out += "\r\n "; size = 1 }
      out += ch; size += n;
    }
    return out;
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//geugeo-malgo//gift//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${e.start}-${stamp}@geugeo-malgo`, `DTSTAMP:${stamp}`, `DTSTART:${e.start}`, `DTEND:${e.end}`,
    `SUMMARY:${text(e.title)}`, `DESCRIPTION:${text(e.text)}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(e.title)}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
const googleOf = e => "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${e.start}/${e.end}`, ctz: "Asia/Seoul", details: e.text });

// 적어 둔 선물은 이 휴대폰(브라우저)에만 남는다
const KEEP = "geugeo-malgo.gifts";
function saved() {
  try { return JSON.parse(localStorage.getItem(KEEP)) || [] } catch (_) { return [] }
}
function store(list) {
  try { localStorage.setItem(KEEP, JSON.stringify(list)); return true } catch (_) { return false }
}
function saveGift(g, day) {
  const item = { q: g.q.slug, name: g.name, n: g.by.length, week: DATA.week, day: day.name, date: day.date, buy: day.buy };
  return store([...saved().filter(x => !(x.q === item.q && x.name === item.name)), item].sort((a, b) => a.date < b.date ? -1 : 1));
}
// 저장할 때와 지금의 추천 수를 견준 한 줄
function since(item, now) {
  if (!now) return "이번 주 AI 추천에선 빠졌어요.";
  if (item.week === DATA.week) return `AI ${now.by.length}곳 추천. ${shortDay(plus(DATA.week, 7))} 주에 다시 재면 달라졌는지 보여 드려요.`;
  const d = now.by.length - item.n;
  if (!d) return `저장할 때처럼 AI ${now.by.length}곳만 추천해요.`.replace("곳만", now.by.length > RARE ? "곳이" : "곳만");
  return `저장할 땐 AI ${item.n}곳, 지금은 ${now.by.length}곳. ${d > 0 ? (now.by.length > RARE ? "이제 뻔해졌어요. 눌러서 바꿔 보세요." : "조금 뻔해졌어요.") : "덜 뻔해졌어요."}`;
}
function savedSection(today) {
  const list = saved().filter(x => x && x.date >= today);
  if (!list.length) return "";
  return `<section class="mine"><h2>적어 둔 선물</h2><ul>${list.map((x, i) => {
    const now = GIFTS.find(g => g.q.slug === x.q && g.name === x.name), left = between(today, x.date), topic = topicBySlug(x.q);
    const href = now ? hrefOf({ view: "forecast", gift: now }) : topic ? hrefOf({ view: "topic", topic }) : ROOT;
    return `<li><b class="dday">${left ? `D-${left}` : "오늘"}</b><span><a href="${esc(href)}" ${now ? `data-g="${esc(now.id)}"` : ""}>${esc(x.name)}</a><small><span>${esc(x.day || "선물 날")} ${shortDay(x.date)}, </span><span>${today < x.buy ? `${shortDay(x.buy)}에 사기` : "이제 사야 해요"}</span></small><small>${since(x, now)}</small></span><button type="button" data-del="${i}" aria-label="${esc(x.name)} 지우기">지우기</button></li>`;
  }).join("")}</ul></section>`;
}
function bindSaved(P, today) {
  P.querySelectorAll("[data-del]").forEach(b => b.onclick = () => {
    store(saved().filter(x => x && x.date >= today).filter((_, i) => i !== Number(b.dataset.del)));
    render();
  });
}

function askDay(g) {
  const d = $("dlg"), today = ymd(new Date()), days = comingDays(today, 6);
  let pick = { ...days[0] }, lead = 7;
  d.setAttribute("aria-label", "선물 줄 날");
  d.innerHTML = `<div class="when"><h2>${esc(g.name)}, 언제 줄 거예요?</h2>
  <div class="days" role="group" aria-label="다가오는 날">${days.map((x, i) => `<button type="button" data-day="${i}">${esc(x.name)}<small>${shortDay(x.date)}</small></button>`).join("")}</div>
  <label class="date">다른 날 <input type="date" id="day" min="${plus(today, 1)}"></label>
  <div class="days lead" role="group" aria-label="사는 날">${[[3, "3일 전"], [7, "1주 전"], [14, "2주 전"]].map(([n, t]) => `<button type="button" data-lead="${n}">${t}에 사기</button>`).join("")}</div>
  <p id="plan" role="status"></p>
  <button class="main wide" id="ics" type="button">휴대폰 달력에 넣기</button>
  <a class="plain" id="gcal" target="_blank" rel="noopener">구글 캘린더에 넣기</a>
  <button class="more" id="x" type="button">닫기</button><p id="say-toast" role="status"></p></div>`;
  const now = () => ({ ...pick, buy: buyDay(today, pick.date, lead) });
  const draw = () => {
    d.querySelectorAll("[data-day]").forEach(b => b.setAttribute("aria-pressed", days[b.dataset.day].date === pick.date && days[b.dataset.day].name === pick.name));
    d.querySelectorAll("[data-lead]").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.lead) === lead));
    const day = now(), busy = DATA.kakao && DATA.kakao.busy_days.includes(pick.name);
    const left = between(today, pick.date), late = plus(pick.date, -lead) < day.buy ? `${left}일밖에 안 남아서 ` : "";
    $("plan").textContent = `${late}${shortDay(day.buy)} 아침 9시로 넣어 드려요. 그날 열면 이 선물이 그사이 뻔해졌는지 볼 수 있어요.${busy ? ` ${josa(pick.name, "은", "는")} 카카오톡 선물이 가장 많이 몰리는 날 중 하나예요.` : ""}`;
    $("gcal").href = googleOf(eventOf(g, day));
  };
  const done = () => toast(saveGift(g, now()) ? "처음 화면에도 적어 뒀어요. 다시 오면 그사이 뻔해졌는지 보여 드려요." : "달력에 넣어 주세요. 이 브라우저에선 처음 화면에 적어 둘 수 없어요.");
  d.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { pick = { ...days[b.dataset.day] }; $("day").value = ""; draw() });
  d.querySelectorAll("[data-lead]").forEach(b => b.onclick = () => { lead = Number(b.dataset.lead); draw() });
  $("day").onchange = () => { if ($("day").value > today) { pick = { name: "", date: $("day").value }; draw() } };
  $("ics").onclick = () => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([icsOf(eventOf(g, now()), new Date().toISOString().replace(/[-:]|\.\d+/g, ""))], { type: "text/calendar;charset=utf-8" }));
    link.download = `${g.name}-사는-날.ics`.replace(/[\\/:*?"<>|\s]+/g, "-");
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    done();
  };
  $("gcal").onclick = done;
  $("x").onclick = () => d.close();
  draw();
  d.showModal();
}

// 카카오톡 선물하기 검색. 브랜드 이름만으로는 다른 물건이 섞이는 분야는 물건 이름을 붙여 찾는다
const THING = {
  "beauty-bath-best-hand-cream": "핸드크림", "chocolates-gifting-ko": "초콜릿", "home-bedding-transactional-towel": "수건",
  "fashion-accessories-best-scarf-2": "스카프", "pens-writing-instruments-make-gifts-ko": "펜",
};
function kakao(g) {
  const name = g.name.replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim() || g.name, thing = THING[g.q.slug];
  const word = thing && !norm(name).includes(thing) ? `${name} ${thing}` : name;
  return "https://gift.kakao.com/search/result?query=" + encodeURIComponent(word);
}
// 고른 선물로 이어서 할 일: 사러 가기, 줄 날 정하기, 카드로 남기기, 근거 보기
const DO_BAR = `<div class="do two"><a class="main wide" id="buy" target="_blank" rel="noopener">카카오톡에서 찾기</a><button class="plain" id="when" type="button">줄 날 정하기</button></div><button class="more" id="cardb" type="button">카드 이미지로 저장하거나 보내기</button><p class="record" id="record"></p>`;
function setDo(g) {
  $("buy").href = kakao(g);
  $("buy").setAttribute("aria-label", `${g.name}, 카카오톡 선물하기에서 찾기`);
  $("when").onclick = () => askDay(g);
  $("record").innerHTML = recordLink(g);
}

/* ---- 화면 ---- */
// 진짜 링크라서 새 탭으로 여는 클릭은 브라우저에 맡기고, 그냥 누르면 화면만 바꾼다
function here(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return false;
  e.preventDefault();
  return true;
}
function weekList(list) {
  return `<ul class="week">${list.map(x => `<li><a href="${esc(hrefOf({ view: "forecast", gift: x }))}" data-g="${esc(x.id)}"><span class="w">${weather(x.by.length)[1].replace(" ", "&nbsp;")}</span><span><span class="nm">${esc(x.name)}</span><span class="tp">${esc(x.q.topic)} · AI ${x.by.length}곳</span></span><span class="ch">${change(x).replace("지난주보다 ", "")}</span></a></li>`).join("")}</ul>`;
}
function bindList(P) {
  P.querySelectorAll("[data-g]").forEach(b => b.onclick = e => here(e) && open(GIFTS.find(x => x.id === b.dataset.g)));
}
function searchForm(value) {
  return `<form class="search" id="f" role="search"><input id="q" aria-label="사려던 선물" placeholder="예: 스타벅스 기프티콘" value="${esc(value)}" autocomplete="off" maxlength="40"><button class="main">바꿔 보기</button></form>`;
}
function bindSearch() {
  $("f").onsubmit = e => {
    e.preventDefault();
    const w = $("q").value.trim();
    w ? find(w) : $("q").focus();
  };
}
function find(w) {
  waiting = "";
  const hit = search(w);
  if (!hit && noThing(w) && !voucher(w)) {
    notice("<p>사려던 물건 이름을 넣어 주세요. 예: 스타벅스 기프티콘, 록시땅 핸드크림, 와인</p>");
    return $("q") && $("q").focus();
  }
  if (!hit) return go({ view: "none", word: w, keep: new Set(), topics: new Set(), from: null });
  hit.gift ? open(hit.gift) : go({ view: "topic", topic: hit.topic });
}

function render() {
  const g = S.gift, sky = $("sky"), P = $("panel");
  $("app").className = S.view;
  $("back").hidden = ["home", "loading", "error"].includes(S.view);
  if (DATA) document.title = meta(S).title;
  if (!DATA && S.view !== "error") {
    P.innerHTML = `<p class="state">이번 주 데이터를 불러오는 중이에요.</p>`;
    return;
  }
  if (S.view === "error") {
    sky.dataset.w = "clear";
    $("verdict").textContent = "불러오지 못했어요";
    $("sentence").textContent = "이번 주 선물 데이터를 받지 못했어요.";
    P.innerHTML = `<div class="state"><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><button class="main" id="retry">다시 불러오기</button></div>`;
    $("retry").onclick = () => { S.view = "home"; DATA = null; load() };
    return;
  }

  if (S.view === "none") return renderPick(sky, P);
  if (S.view === "similar") return renderSimilar(sky, P);

  if (S.view === "home") {
    sky.dataset.w = "clear";
    stage(null, [], new Set(), "구름 여섯 개. 구름 하나가 AI 한 곳");
    $("verdict").textContent = "안 뻔한데 실용적인 선물";
    $("sentence").textContent = "사려던 선물을 넣으면, 좋은 점은 살리고 덜 뻔한 선물로 바꿔 드려요.";
    const common = GIFTS.filter(x => x.by.length >= COMMON).sort((a, b) => b.by.length - a.by.length || a.name.localeCompare(b.name, "ko"));
    const shown = S.all ? common : common.slice(0, 8);
    const count = n => GIFTS.filter(x => x.by.length === n).length;
    const today = ymd(new Date());
    P.innerHTML = `${searchForm("")}${savedSection(today)}
    <h2>분야별로 보기</h2><p class="hint">선물 질문 ${DATA.questions.length}개에 AI 6곳이 한 답을 모았어요.</p>
    <ul class="topics">${DATA.questions.map(q => `<li><a href="${esc(hrefOf({ view: "topic", topic: q }))}" data-t="${esc(q.slug)}">${esc(q.topic)}</a></li>`).join("")}</ul>
    ${foundSection()}
    <h2>이번 주 뻔한 선물</h2><p class="hint">AI가 추천한 선물 ${GIFTS.length}개 중 ${count(6)}개는 AI 6곳이 전부 추천했고, ${count(1)}개는 한 곳만 추천했어요. 눌러서 바꿔 보세요.</p>
    ${weekList(shown)}${!S.all && common.length > shown.length ? `<button class="more" id="all" type="button">${common.length}개 전부 보기</button>` : ""}${src(DATA.questions)}`;
    bindSearch(); bindList(P); bindSaved(P, today);
    P.querySelectorAll("[data-t]").forEach(b => b.onclick = e => here(e) && go({ view: "topic", topic: DATA.questions.find(q => q.slug === b.dataset.t) }));
    if ($("all")) $("all").onclick = () => { S.all = true; render() };
    return;
  }

  if (S.view === "topic") {
    const q = S.topic;
    const list = GIFTS.filter(x => x.q === q).sort((a, b) => b.by.length - a.by.length || a.name.localeCompare(b.name, "ko"));
    const top = list[0];
    sky.dataset.w = weather(top ? top.by.length : 0)[0];
    stage(top || null, [], new Set(), `${q.topic}: 가장 많이 추천된 선물은 AI 6곳 중 ${top ? top.by.length : 0}곳`);
    $("verdict").textContent = q.topic;
    $("sentence").textContent = `「${q.question}」에 AI가 추천한 선물이에요.`;
    const common = list.filter(x => x.by.length >= COMMON), rare = list.filter(x => x.by.length < COMMON);
    P.innerHTML = `${searchForm("")}
    ${common.length ? `<h2>뻔한 선물</h2><p class="hint">눌러서 덜 뻔한 선물로 바꿔 보세요.</p>${weekList(common)}` : `<h2>이번 주엔 뻔한 선물이 없어요</h2><p class="hint">AI 3곳 이상이 똑같이 고른 선물이 없어요. 어느 걸 골라도 덜 뻔해요.</p>`}
    <p class="sub">${common.length ? "덜 뻔한 선물" : "AI가 추천한 선물"} ${rare.length}개</p>${weekList(rare)}${src([q])}`;
    bindSearch(); bindList(P);
    return;
  }

  if (S.view === "forecast") {
    const own = reasonsOf(g), extra = findableReasons(g).filter(r => !own.includes(r)), all = sortReasons([...own, ...extra]);
    const [w, ko] = weather(g.by.length);
    sky.dataset.w = w;
    stage(g, all, S.keep, `${g.name}: AI ${answeredCount(g)}곳 중 ${g.by.length}곳이 추천`);
    $("verdict").textContent = ko;
    $("sentence").textContent = `${g.q.topic} 질문에 답한 AI ${answeredCount(g)}곳 중 ${g.by.length}곳이 ${josa(g.name, "을", "를")} 추천했어요. ${change(g)}.`;
    const rare = g.by.length <= RARE;
    const missing = AIS.map(a => a[0]).filter(m => g.q.answered.includes(m) && !g.by.includes(m)).map(m => AI_NAME[m]);
    const diff = g.by.length ? `<p class="diff">추천한 곳: ${inOrder(g.by).map(m => `<span>${esc(AI_NAME[m])}</span>`).join(", ")}${missing.length ? `<br>추천 안 한 곳: ${missing.map(n => `<span>${esc(n)}</span>`).join(", ")}` : ""}<br>${recordLink(g)}</p>` : "";
    const fact = kakaoFact(g), warned = saidOf(g.q).overlap.filter(h => g.by.includes(h.ai)).length;
    const real = `${fact ? `<p class="diff">실제로도 많이 오가요: 2026년 카카오톡 선물하기에서 ${esc(fact.fact)}예요. 출처: ${kakaoSource()}</p>` : ""}${rare || !g.q.said || warned ? "" : `<p class="diff">추천한 ${g.by.length}곳 중 남들 선물과 겹칠 수 있다고 알려 준 곳은 없어요.</p>`}`;
    const row = (r, has) => {
      const qs = g.reasons[r] || [];
      const say = qs.length ? `${esc(AI_NAME[qs[0].ai] || "")} “${esc(qs[0].quote)}”${qs.length > 1 ? ` 외 ${qs.length - 1}곳` : ""}` : "AI가 이 선물에 대해선 말하지 않은 이유예요.";
      return `<label class="${has ? "" : "add"}" style="--c:${COLOR[r]}"><span class="sw"></span><span><b>${esc(r)}</b><small>${say}</small></span>${rare ? "" : `<input type="checkbox" value="${esc(r)}" ${S.keep.has(r) ? "checked" : ""}>`}</label>`;
    };
    if (rare) {
      const other = GIFTS.filter(x => x.q !== g.q && x.by.length >= COMMON && namesOf(x).some(n => namesOf(g).includes(n))).sort((a, b) => b.by.length - a.by.length)[0];
      P.innerHTML = `<h2>${other ? `${esc(g.q.topic)} 분야에선 덜 뻔한 선물이에요` : g.by.length < RARE ? "이미 안 뻔한 선물이에요" : "이 정도면 덜 뻔한 선물이에요"}</h2><p class="hint">AI ${answeredCount(g)}곳 중 ${g.by.length}곳만 추천했어요.${own.length ? " AI가 이 선물을 고른 이유예요." : ""}</p>${diff}${other ? `<p class="diff">다른 분야에선 뻔해요: <a id="other" href="${esc(hrefOf({ view: "forecast", gift: other }))}">${esc(other.q.topic)} 질문에선 AI ${other.by.length}곳이 추천</a></p>` : ""}
      ${own.length ? `<fieldset class="why">${own.map(r => row(r, true)).join("")}</fieldset>` : `<p>AI가 이 선물을 고른 이유는 따로 말하지 않았어요.</p>`}${real}
      <div class="do two"><a class="main wide" id="buy" target="_blank" rel="noopener" href="${esc(kakao(g))}" aria-label="${esc(g.name)}, 카카오톡 선물하기에서 찾기">카카오톡에서 찾기</a><button class="plain" id="when" type="button">줄 날 정하기</button></div>
      <p class="record"><a id="topic" href="${esc(hrefOf({ view: "topic", topic: g.q }))}">${esc(g.q.topic)} 분야 더 보기</a></p>${src([g.q])}`;
      $("when").onclick = () => askDay(g);
      if (other) $("other").onclick = e => here(e) && open(other);
      $("topic").onclick = e => here(e) && go({ view: "topic", topic: g.q });
      return;
    }
    const head = own.length ? "다들 이걸 사는 이유" : "AI가 이유는 말하지 않았어요";
    const hint = own.length ? "지키고 싶은 이유만 남기세요. 이 이유를 그대로 가진 안 뻔한 선물을 찾아요." : "이 선물에서 지키고 싶은 점을 골라 주세요. 그 점을 가진 안 뻔한 선물을 찾아요.";
    P.innerHTML = `<h2>${head}</h2><p class="hint">${hint}</p>${diff}${real}
    ${own.length ? `<fieldset class="why">${own.map(r => row(r, true)).join("")}</fieldset>` : ""}
    ${extra.length ? `<p class="sub">${own.length ? "다른 이유로 찾을 수도 있어요" : "고를 수 있는 이유"}</p><fieldset class="why">${extra.map(r => row(r, false)).join("")}</fieldset>` : ""}
    ${!own.length && !extra.length ? `<p>이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요.</p>` : `<button class="main wide" id="next" ${S.keep.size ? "" : "disabled"}>안 뻔한 선물 찾기</button>`}${src([g.q])}`;
    const label = () => { const b = $("next"); if (!b) return; b.disabled = !S.keep.size; b.textContent = S.keep.size ? "안 뻔한 선물 찾기" : "이유를 하나 이상 남겨 주세요" };
    label();
    P.querySelectorAll("input").forEach(i => i.onchange = () => { i.checked ? S.keep.add(i.value) : S.keep.delete(i.value); stage(g, all, S.keep, $("scene").getAttribute("aria-label")); label(); remember(true) });
    if ($("next")) $("next").onclick = () => go({ view: "alts", pick: 0 });
    return;
  }

  if (S.view === "alts") {
    const all = sortReasons([...reasonsOf(g), ...findableReasons(g).filter(r => !reasonsOf(g).includes(r))]);
    const list = alternatives(g, S.keep);
    const show = i => {
      const { a, kept } = list[i];
      S.pick = i;
      const [w, ko] = weather(a.by.length);
      sky.dataset.w = w;
      stage(a, all, new Set(kept), `${a.name}: AI ${answeredCount(a)}곳 중 ${a.by.length}곳이 추천`);
      $("verdict").textContent = ko;
      $("sentence").textContent = `${g.name}의 ‘${kept.join(", ")}’ 이유는 그대로, AI는 ${a.by.length}곳만 추천해요.`;
      P.querySelectorAll(".alt").forEach((b, j) => b.setAttribute("aria-pressed", j === i));
      setDo(a);
    };
    if (list.length) {
      P.innerHTML = `<h2>안 뻔한데 실용적인 선물</h2><p class="hint">같은 이유는 같은 색 조각이에요. 눌러 보면 비가 그쳐요.</p>
      <div class="alts">${list.map(({ a, kept }) => {
        const q = a.reasons[kept[0]][0];
        return `<button type="button" class="alt"><svg viewBox="4 14 192 176" aria-hidden="true">${bundle(all, new Set(kept))}</svg><span><b>${esc(a.name)}</b><span>지킨 이유: ${esc(kept.join(", "))}<br>AI ${a.by.length}곳만 추천 (${inOrder(a.by).map(m => esc(AI_NAME[m])).join(", ")})</span><span class="q">${esc(AI_NAME[q.ai] || "")} “${esc(q.quote)}”</span></span></button>`;
      }).join("")}</div>
      ${DO_BAR}${src([g.q])}`;
      P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { show(i); remember(true) });
      show(Math.min(S.pick, list.length - 1));
      $("cardb").onclick = () => card(g, list[S.pick].a, list[S.pick].kept, all);
    } else {
      sky.dataset.w = weather(g.by.length)[0];
      const can = findableReasons(g);
      P.innerHTML = `<h2>그 이유를 가진 안 뻔한 선물을 못 찾았어요</h2><p class="hint">${can.length ? "이 이유로는 찾을 수 있어요." : "이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요."}</p>
      ${can.length ? `<div class="switch">${can.map(r => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}
      <button class="main wide" id="re">이유 다시 고르기</button>
      <button class="more" id="wider" type="button">다른 분야에서 비슷한 선물 찾기</button>${src([g.q])}`;
      P.querySelectorAll("[data-r]").forEach(b => b.onclick = () => go({ keep: new Set([b.dataset.r]), pick: 0 }));
      $("wider").onclick = () => go({ view: "similar", word: g.name, from: g, topics: new Set(), pick: 0 });
      $("re").onclick = () => go({ view: "forecast" });
    }
  }
}

function renderPick(sky, P) {
  const from = S.from, common = from ? new Set(reasonsOf(from)) : guess(S.word).reasons, sent = from ? null : voucher(S.word);
  sky.dataset.w = sent ? "rain" : "clear";
  stage(null, [], new Set(), sent ? "AI 구름 여섯 개는 하얗고, 카톡 선물하기 구름에서만 비가 온다" : "구름 여섯 개. 구름 하나가 AI 한 곳", !!sent);
  $("verdict").textContent = from ? "다른 분야에서 찾기" : sent ? `카톡 ${sent.rank}위` : "기록 없음";
  $("sentence").textContent = from ? `${josa(S.word, "은", "는")} ${from.q.topic} 질문에서 AI ${from.by.length}곳이 추천했어요. 지키고 싶은 이유를 고르면 다른 분야에서도 안 뻔한 선물을 찾아 드릴게요.` : sent ? `${josa(sent.name, "은", "는")} 2026년 카톡 선물하기에서 남에게 보낸 교환권 거래액 ${sent.rank}위예요. 이번 주 AI 6곳의 추천엔 없었어요.` : `이번 주 AI 선물 답변엔 ${josa(S.word, "이", "가")} 없어요. 왜 골랐는지 알려 주면 비슷한데 안 뻔한 선물을 찾아 드릴게요.`;
  P.innerHTML = `${searchForm(S.word)}
  <h2>${esc(josa(S.word, "을", "를"))} 왜 골랐어요?</h2><p class="hint">지키고 싶은 이유를 골라 주세요. 이 이유를 가진 안 뻔한 선물을 ${DATA.questions.length}개 분야에서 찾아요.</p>
  <fieldset class="why">${[...ORDER.filter(r => common.has(r)), ...ORDER.filter(r => !common.has(r))].map(r => `<label style="--c:${COLOR[r]}"><span class="sw"></span><span><b>${esc(r)}</b>${common.has(r) ? `<small>${from ? "AI가 이 선물을 고른 이유" : "이런 선물에 흔한 이유"}</small>` : ""}</span><input type="checkbox" value="${esc(r)}" ${S.keep.has(r) ? "checked" : ""}></label>`).join("")}</fieldset>
  <p class="sub">분야 좁히기 (안 골라도 돼요)</p><p class="hint">고르면 그 분야에서만 찾아요. 안 고르면 전부에서 찾되, 비슷한 분야를 먼저 보여 줘요.</p>
  <ul class="topics">${DATA.questions.map(q => `<li><button type="button" data-t="${esc(q.slug)}" aria-pressed="${S.topics.has(q.slug)}">${esc(q.topic)}</button></li>`).join("")}</ul>
  <button class="main wide" id="find"></button>${sent ? `<p class="src">카톡 순위 출처: ${kakaoSource()}. 브랜드별 거래액 순위예요.</p>` : ""}${src(DATA.questions)}`;
  bindSearch();
  const label = () => { const b = $("find"); b.disabled = !S.keep.size; b.textContent = S.keep.size ? "비슷한데 안 뻔한 선물 찾기" : "이유를 하나 이상 골라 주세요" };
  label();
  P.querySelectorAll(".why input").forEach(i => i.onchange = () => { i.checked ? S.keep.add(i.value) : S.keep.delete(i.value); label(); remember(true) });
  P.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
    const t = b.dataset.t; S.topics.has(t) ? S.topics.delete(t) : S.topics.add(t);
    b.setAttribute("aria-pressed", S.topics.has(t));
    remember(true);
  });
  $("find").onclick = () => go({ view: "similar", pick: 0 });
}

function renderSimilar(sky, P) {
  const base = S.from || unknownGift(S.word);
  const list = similar(S.keep, S.topics, nearWord(S));
  const all = sortReasons(S.keep);
  const where = S.topics.size ? [...S.topics].map(t => (DATA.questions.find(q => q.slug === t) || {}).topic).filter(Boolean).join(", ") : "모든 분야";
  const show = i => {
    const { a, kept } = list[i];
    S.pick = i;
    sky.dataset.w = weather(a.by.length)[0];
    stage(a, all, new Set(kept), `${a.name}: AI ${answeredCount(a)}곳 중 ${a.by.length}곳이 추천`);
    $("verdict").textContent = weather(a.by.length)[1];
    $("sentence").textContent = `${S.word}의 ‘${kept.join(", ")}’ 이유는 그대로, ${josa(a.name, "은", "는")} AI ${a.by.length}곳만 추천해요.`;
    P.querySelectorAll(".alt").forEach((b, j) => b.setAttribute("aria-pressed", j === i));
    setDo(a);
  };
  if (!list.length) {
    sky.dataset.w = "clear";
    stage(null, [], new Set(), "구름 여섯 개");
    $("verdict").textContent = "못 찾았어요";
    $("sentence").textContent = `${where}에서 그 이유를 가진 안 뻔한 선물이 없어요.`;
    P.innerHTML = `<h2>조건을 넓혀 보세요</h2><p class="hint">분야를 빼거나 이유를 바꾸면 찾을 수 있어요.</p>
    <button class="main wide" id="re">이유·분야 다시 고르기</button>${src(DATA.questions)}`;
    $("re").onclick = () => go({ view: "none" });
    return;
  }
  P.innerHTML = `<h2>${esc(S.word)} 대신 안 뻔한 선물</h2><p class="hint">${esc(where)}에서 ‘${esc(S.keep.size ? [...all].join(", ") : "")}’ 이유를 가진, AI 1~2곳만 추천한 선물이에요.</p>
  <div class="alts">${list.map(({ a, kept }) => {
    const q = a.reasons[kept[0]][0];
    return `<button type="button" class="alt"><svg viewBox="4 14 192 176" aria-hidden="true">${bundle(all, new Set(kept))}</svg><span><b>${esc(a.name)}</b><span>${esc(a.q.topic)} · 지킨 이유: ${esc(kept.join(", "))}<br>AI ${a.by.length}곳만 추천 (${inOrder(a.by).map(m => esc(AI_NAME[m])).join(", ")})</span><span class="q">${esc(AI_NAME[q.ai] || "")} “${esc(q.quote)}”</span></span></button>`;
  }).join("")}</div>
  ${DO_BAR}
  <button class="more" id="re" type="button">이유·분야 다시 고르기</button>${src([...new Set(list.map(x => x.a.q))])}`;
  P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { show(i); remember(true) });
  show(Math.min(S.pick, list.length - 1));
  $("cardb").onclick = () => card(base, list[S.pick].a, list[S.pick].kept, all);
  $("re").onclick = () => go({ view: "none" });
}

/* ---- 카드 ---- */
const SKY = { storm: "#3B5373", rain: "#527294", cloudy: "#A9C3D6", clear: "#BFE5F3" };
const INK = "#14243A";
function wrap(x, text, maxW, maxLines) {
  // 한국어는 띄어쓰기 단위로, 한 단어가 너무 길면 글자 단위로 자른다
  const lines = [];
  let line = "";
  for (const word of text.split(/(\s+)/)) {
    const next = line + word;
    if (x.measureText(next).width <= maxW || !line.trim()) {
      if (x.measureText(next).width <= maxW) { line = next; continue }
      for (const ch of word) {
        if (x.measureText(line + ch).width > maxW) { lines.push(line); line = "" }
        line += ch;
      }
      continue;
    }
    lines.push(line.trimEnd());
    line = word.trimStart();
  }
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && x.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}
function pills(x, y, by, answered) {
  const W = 936, gap = 10, w = (W - gap * 5) / 6, h = 54;
  x.font = `600 22px "IBM Plex Sans KR","Malgun Gothic",sans-serif`;
  x.textAlign = "center"; x.textBaseline = "middle";
  AIS.forEach(([m, name], i) => {
    const left = 72 + i * (w + gap), on = by.includes(m), off = !answered.includes(m);
    x.beginPath(); x.roundRect(left, y, w, h, 27);
    x.fillStyle = on ? "#1B2C45" : off ? "rgba(255,255,255,.35)" : "#fff"; x.fill();
    x.fillStyle = on ? "#fff" : INK;
    x.fillText(name, left + w / 2, y + h / 2 + 1);
  });
  x.textAlign = "left"; x.textBaseline = "alphabetic";
  return y + h;
}
function svgImage(svg) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}
async function drawCard(g, a, kept, all) {
  // 구글 웹 글꼴은 글자 묶음별로 나눠 받으므로, 카드에 쓸 글자를 넘겨 그 묶음까지 받아 둔다
  const q0 = a.reasons[kept[0]] && a.reasons[kept[0]][0];
  const text = [g.name, a.name, NAME, "대신 안 뻔한데 실용적인 선물 지킨 이유 뻔함 곳 중 추천 측정 출처 판매량 품질 순위 아니에요 몰린 정도", kept.join(","), WEEK, q0 ? q0.quote : "", ...AIS.map(x => x[1])].join(" ");
  await Promise.all([
    document.fonts.load(`400 100px "Bagel Fat One"`, text),
    document.fonts.load(`600 30px "IBM Plex Sans KR"`, text),
    document.fonts.load(`400 30px "IBM Plex Sans KR"`, text),
  ]).catch(() => {});
  const W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d"), L = 72, MW = W - L * 2;
  // Bagel Fat One은 굵기가 하나뿐이라 700으로 쓰면 캔버스가 글자를 억지로 부풀려 뭉갠다
  const DISPLAY = `"Bagel Fat One","Malgun Gothic",sans-serif`, BODYF = `"IBM Plex Sans KR","Malgun Gothic",sans-serif`;
  x.fillStyle = SKY[weather(a.by.length)[0]]; x.fillRect(0, 0, W, H);
  x.fillStyle = INK;
  x.font = `600 28px ${BODYF}`; x.fillText(`${NAME} · 안 뻔한데 실용적인 선물`, L, 96);
  let y = 190;
  x.font = `400 56px ${DISPLAY}`;
  for (const l of wrap(x, `${g.name} 대신`, MW, 2)) { x.fillText(l, L, y); y += 70 }
  y += 40;
  x.font = `400 96px ${DISPLAY}`;
  for (const l of wrap(x, a.name, MW, 2)) { x.fillText(l, L, y); y += 106 }
  y += 4;
  const row = (gift) => {
    x.font = `600 28px ${BODYF}`; x.fillStyle = INK;
    const nm = gift.name.length > 22 ? gift.name.slice(0, 21) + "…" : gift.name;
    x.fillText(gift.unknown ? `${nm}  이번 주 AI 선물 답변에 없음` : `${nm}  ${weather(gift.by.length)[1]} · AI ${gift.q.answered.length}곳 중 ${gift.by.length}곳 추천`, L, y, MW);
    y = pills(x, y + 18, gift.by, gift.q.answered) + 34;
  };
  row(g); row(a);
  // 아래 글은 바닥에서부터 자리를 잡고, 보자기는 남은 칸에 맞춰 줄인다. 이름과 근거가 모두 길어도 겹치지 않는다
  x.font = `400 27px ${BODYF}`;
  const quote = q0 ? wrap(x, `${AI_NAME[q0.ai] || ""} “${q0.quote}”`, MW, 2) : [];
  x.font = `600 38px ${BODYF}`;
  const why = wrap(x, `지킨 이유: ${kept.join(", ")}`, MW, 2);
  const quoteY = H - 106 - (quote.length - 1) * 40, whyY = quoteY - 54 - (why.length - 1) * 48;
  const h = Math.min(385, whyY - 52 - (y - 10)), w = h * 420 / 385;
  const img = await svgImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 14 192 176" width="420" height="385">${bundle(all, new Set(kept))}</svg>`);
  x.drawImage(img, (W - w) / 2, y - 10 + (whyY - 52 - (y - 10) - h) / 2, w, h);
  x.fillStyle = INK;
  why.forEach((l, i) => x.fillText(l, L, whyY + i * 48));
  x.font = `400 27px ${BODYF}`;
  quote.forEach((l, i) => x.fillText(l, L, quoteY + i * 40));
  x.font = `400 22px ${BODYF}`; x.fillStyle = "#33465E";
  x.fillText(`${WEEK} 측정, 출처: GenRank.com. 뻔함은 AI 추천이 몰린 정도예요. 판매량·품질 순위가 아니에요.`, L, H - 58, MW);
  return c;
}
const fileName = (g, a) => `${NAME}-${g.name}-대신-${a.name}.png`.replace(/[\\/:*?"<>|\s]+/g, "-");
function toast(text) { const t = $("say-toast"); if (t) { t.textContent = text; if (t.scrollIntoView) t.scrollIntoView({ block: "nearest" }) } }

async function card(g, a, kept, all) {
  const d = $("dlg");
  d.setAttribute("aria-label", "선물 카드");
  d.innerHTML = `<div class="card"><p class="making">카드를 그리는 중이에요.</p></div>
  <div class="acts"><button class="plain" id="x" type="button">닫기</button><button class="main" id="sv" type="button" disabled>이미지 저장</button><button class="main" id="sh" type="button">공유하기</button></div><p id="say-toast" role="status"></p>`;
  $("x").onclick = () => d.close();
  d.showModal();
  let canvas;
  try {
    canvas = await drawCard(g, a, kept, all);
    canvas.className = "shot";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${g.name} 대신 ${a.name}. 지킨 이유: ${kept.join(", ")}`);
    d.querySelector(".card").replaceChildren(canvas);
    $("sv").disabled = false;
  } catch (e) {
    d.querySelector(".card").innerHTML = `<p class="making">카드를 그리지 못했어요. 링크로 공유해 주세요.</p>`;
  }
  $("sv").onclick = () => canvas.toBlob(blob => {
    if (!blob) return toast("이미지를 만들지 못했어요. 다시 눌러 주세요.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName(g, a);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    toast("이미지를 저장했어요.");
  }, "image/png");
  $("sh").onclick = () => share(g, a, kept, canvas);
}
async function share(g, a, kept, canvas) {
  const url = location.href, text = `${g.name} 대신 ${a.name}: ‘${kept.join(", ")}’은 그대로, 덜 뻔한 선물`;
  try {
    if (canvas && navigator.canShare) {
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      const file = blob && new File([blob], fileName(g, a), { type: "image/png" });
      if (file && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: `${text}\n${url}` });
    }
    if (navigator.share) return await navigator.share({ title: NAME, text, url });
    await navigator.clipboard.writeText(url);
    toast("링크를 복사했어요. 붙여 넣어 보내 주세요.");
  } catch (e) {
    if (e && e.name === "AbortError") return;  // 공유 창을 그냥 닫은 경우
    const t = $("say-toast");
    if (!t) return;
    let shown = url;
    try { shown = decodeURI(url) } catch (_) {}
    t.innerHTML = `이 링크를 복사해 보내 주세요.<input class="copy" readonly aria-label="공유 링크" value="${esc(shown)}">`;
    const box = t.querySelector("input");
    box.focus(); box.select();
  }
}

/* ---- 이동: 분야와 선물은 진짜 주소(/질문/선물/), 고른 이유와 대안은 # 뒤에 남겨 뒤로 가기와 공유 링크가 되게 한다 ---- */
function hrefOf(s) {
  const p = new URLSearchParams();
  let path = ROOT;
  if (s.view === "topic" && s.topic) path += `${s.topic.slug}/`;
  if ((s.view === "forecast" || s.view === "alts") && s.gift) {
    path += `${s.gift.q.slug}/${s.gift.slug}/`;
    if (s.view === "alts") {
      p.set("k", [...s.keep].join(","));
      const list = alternatives(s.gift, s.keep);
      if (list[s.pick]) p.set("a", list[s.pick].a.name);
    }
  }
  if (s.view === "none") { p.set("s", s.word); if (s.from) p.set("fq", s.from.q.slug) }
  if (s.view === "similar") {
    p.set("s", s.word); p.set("k", [...s.keep].join(","));
    if (s.topics.size) p.set("tp", [...s.topics].join(","));
    if (s.from) { p.set("fq", s.from.q.slug) }
    const list = similar(s.keep, s.topics, nearWord(s));
    if (list[s.pick]) p.set("a", list[s.pick].a.name);
  }
  const h = p.toString();
  return encodeURI(path) + (h ? "#" + h : "");
}
// 페이지마다 다른 제목과 설명 (검색 결과·공유 미리보기에 쓰인다)
function meta(s) {
  const tail = `${WEEK} 측정, 출처 GenRank.com`;
  const gifts = t => /선물/.test(t) ? t : `${t} 선물`;
  if (s.view === "topic") {
    const common = s.topic.gifts.filter(g => g.by.length >= COMMON).map(g => g.name), rare = s.topic.gifts.length - common.length;
    return {
      title: `${gifts(s.topic.topic)}: 뻔한 것과 덜 뻔한 것 | ${NAME}`,
      description: `「${s.topic.question}」 ${common.length ? `AI 여러 곳이 똑같이 고른 뻔한 선물은 ${common.slice(0, 3).join(", ")}. ` : "AI 3곳 이상이 똑같이 고른 선물은 없어요. "}덜 뻔한 선물 ${rare}개도 함께 볼 수 있어요. ${tail}`,
    };
  }
  if ((s.view === "forecast" || s.view === "alts") && s.gift) {
    const g = s.gift, own = reasonsOf(g), n = `${g.q.topic} 질문에 답한 AI ${answeredCount(g)}곳 중 ${g.by.length}곳이 추천한 선물.`;
    if (g.by.length <= RARE) return { title: `${g.name}: ${weather(g.by.length)[1]} (${g.q.topic}) | ${NAME}`, description: `${n}${own.length ? ` 고른 이유는 ${own.join(", ")}.` : ""} ${tail}` };
    const alts = alternatives(g, new Set(own.length ? own : findableReasons(g))).slice(0, 3).map(x => x.a.name);
    return { title: `${g.name} 대신 뭐가 좋을까? ${weather(g.by.length)[1]} (${g.q.topic}) | ${NAME}`, description: `${n}${own.length ? ` 다들 사는 이유는 ${own.join(", ")}.` : ""}${alts.length ? ` 덜 뻔한 대안: ${alts.join(", ")}.` : ""} ${tail}` };
  }
  if (s.view === "similar" || s.view === "none") return { title: `${s.word} 대신 안 뻔한 선물 | ${NAME}`, description: tail };
  return { title: `${NAME}: 안 뻔한데 실용적인 선물`, description: `사려던 선물이 얼마나 뻔한지 AI 6곳의 추천으로 보고, 다들 그 선물을 사는 이유는 지키면서 덜 뻔한 선물로 바꿔 줍니다. AI 답 ${findings().answers}편 중 남들 선물과 겹칠 수 있다고 알려 준 답은 ${findings().overlap}편. ${tail}` };
}
function remember(replace) {
  const h = hrefOf(S), same = h === location.pathname + location.hash;
  // 고르는 중인 이유·분야는 주소에 없으니 기록에 같이 넣어, 뒤로 가기나 새로고침 뒤에도 남게 한다
  history[replace || same ? "replaceState" : "pushState"]({ keep: [...S.keep], topics: [...S.topics] }, "", h);
}
function go(n) { S = { ...S, ...n }; render(); remember(false); scrollTo(0, 0) }
function open(g) {
  const keep = new Set(reasonsOf(g));
  go({ view: "forecast", gift: g, keep, pick: 0 });
}
function route() {
  const p = new URLSearchParams(location.hash.slice(1));
  const base = { view: "home", gift: null, topic: null, pick: 0 };
  const [topicSlug, giftSlug] = decodeURIComponent(location.pathname).slice(decodeURIComponent(ROOT).length).replace(/index\.html$/, "").split("/");
  const topic = DATA.questions.find(q => q.slug === topicSlug);
  const gift = topic && giftSlug && GIFTS.find(x => x.q === topic && x.slug === giftSlug);
  const kept = history.state && history.state.keep, reasons = rs => new Set(rs.filter(r => COLOR[r]));
  const topicsOf = ts => new Set(ts.filter(topicBySlug));
  const from = p.get("fq") ? GIFTS.find(x => x.q.slug === p.get("fq") && x.name === p.get("s")) || null : null;
  if (gift && p.get("k")) {
    const keep = new Set(p.get("k").split(",").filter(r => COLOR[r]));
    const pick = Math.max(0, alternatives(gift, keep).findIndex(x => x.a.name === p.get("a")));
    S = { ...S, ...base, view: "alts", gift, keep, pick };
  } else if (gift) {
    S = { ...S, ...base, view: "forecast", gift, keep: kept ? reasons(kept) : new Set(reasonsOf(gift)) };
  } else if (topic) {
    S = { ...S, ...base, view: "topic", topic };
  } else if (p.get("s") && p.get("k")) {
    const keep = new Set(p.get("k").split(",").filter(r => COLOR[r]));
    const topics = topicsOf((p.get("tp") || "").split(","));
    const pick = Math.max(0, similar(keep, topics, nearWord({ from, word: p.get("s") })).findIndex(x => x.a.name === p.get("a")));
    S = { ...S, ...base, view: "similar", word: p.get("s"), keep, topics, from, pick };
  } else if (p.get("s")) {
    S = { ...S, ...base, view: "none", word: p.get("s"), keep: reasons(kept || []), topics: topicsOf((history.state && history.state.topics) || []), from };
  }
  else S = { ...S, ...base };
  render();
}
addEventListener("popstate", () => { if (DATA) { route(); scrollTo(0, 0) } });
$("back").onclick = () => go({ view: "home", gift: null, topic: null });
load();
