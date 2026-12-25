// js/의 검색·흔들어 맞히기·보자기 링크·달력을 브라우저 없이 검사한다: node --test tests/test_app.mjs
// 선물 데이터는 매주 바뀌므로, 실제 데이터 대신 작은 가짜 데이터를 넣는다.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const AIS = ["openai/gpt-6-luna", "anthropic/claude-haiku-5.5", "google/gemini-3.5-flash-lite", "serpapi/google-ai-overview", "serpapi/naver-ai-mode", "serpapi/naver-ai-overview"];
const gift = (name, n, match = [], reasons = ["실용적"]) => ({
  name, also_called: [], match, page: "x", by: AIS.slice(0, n), before: [],
  reasons: Object.fromEntries(reasons.map(r => [r, [{ ai: AIS[0], quote: "근거 문장" }]])),
});
const question = (slug, topic, gifts) => ({
  slug, topic, question: topic + " 추천", answered: AIS, answered_before: AIS, gifts,
  guesses: Object.fromEntries(AIS.map(ai => [ai, gifts.flatMap((g, i) => g.by.includes(ai) ? [i] : [])])),
});
const DATA = {
  week: "2026-12-20", words: {},
  asked: { weeks: 6, from: "2026-11-15", answers: 648, questions: 18, known: [["핸드크림", 42, 63, [[0, 63], [1, 6]]], ["텀블러", 6, 15, [[6, 7], [5, 8]]], ["만년필", 27, 63, [[11, 63]]]], everyday: [["손톱깎이", 0, 0, []], ["슬리퍼", 3, 34, [[8, 2], [1, 32]]], ["돋보기", 0, 0, []]] },
  questions: [
    question("beauty-bath-best-hand-cream", "핸드크림", [gift("록시땅", 6), gift("조말론", 4)]),
    question("beauty-best-general-4", "부모님 화장품", [gift("로시땅", 1, ["록시땅"])]),
    question("chocolates-gifting-ko", "초콜릿", [gift("고디바", 5)]),
    question("electronics-best-general", "전자기기", [gift("애플", 5)]),
    question("fashion-accessories-best-scarf-2", "실크 스카프", [gift("닥스", 6), gift("Dior", 4, ["디올"]), gift("Chanel", 1, ["샤넬"]), gift("탠디", 1)]),
    question("food-spirits-best-gift", "위스키", [gift("발렌타인", 3)]),
    question("food-tea-best-gift-set", "차 선물세트", [gift("오설록", 6)]),
    question("food-wine-best-wine-gift", "와인", [gift("루체 (와인)", 1)]),
    question("health-best-general-4", "부모님 건강", [gift("정관장", 2, ["홍삼정"]), gift("오므론", 1)]),
    question("home-bedding-transactional-towel", "수건", [gift("송월타월", 5)]),
    question("jewelry-pieces-make-gifts-ko", "주얼리", [gift("티파니", 3), gift("디올", 1, ["디올목걸이"])]),
    question("pens-writing-instruments-make-gifts-ko", "펜", [gift("몽블랑", 2)]),
    question("products-best-general-2", "부모님 선물", [gift("정관장", 6), gift("코지마", 2), gift("닥스", 3), gift("Dior", 1, ["디올"])]),
  ],
};

// index.html에 적힌 차례 그대로 돌린다
const read = f => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8");
const SCRIPTS = [...read("index.html").matchAll(/<script src="(js\/[a-z]+\.js)">/g)].map(m => m[1]);
function app({ hash = "", path = "/", state = null, data = DATA, storage, share, ready = true } = {}) {
  const els = {};
  const element = () => ({ innerHTML: "", textContent: "", className: "", dataset: {}, classList: { toggle() {} }, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], insertAdjacentHTML() {}, remove() {}, focus() {} });
  const context = vm.createContext({
    document: { documentElement: { dataset: { root: "/" } }, getElementById: id => els[id] ??= element(), querySelectorAll: () => [], title: "" },
    location: { href: "http://x/", pathname: path, hash }, navigator: share ? { share: async o => { share.push(o) } } : {},
    history: { state, pushState() {}, replaceState() {} },
    localStorage: storage, addEventListener() {}, scrollTo() {}, setTimeout: () => 0, clearTimeout() {}, fetch: () => new Promise(() => {}), URL, URLSearchParams, btoa, atob, TextEncoder, TextDecoder,
  });
  for (const f of SCRIPTS) vm.runInContext(read(f), context, { filename: f });
  context.INPUT = JSON.stringify(data);
  if (ready) vm.runInContext("use(JSON.parse(INPUT))", context);
  return { els, run: (code, value) => { context.V = value; return vm.runInContext(code, context) } };
}
const { run } = app(), run0 = run;
const found = word => run(`(() => { const h = search(V); return !h ? null : h.gift ? h.gift.q.topic + " > " + h.gift.name : h.topic.topic })()`, word);

test("선물 이름으로 찾는다", () => {
  assert.equal(found("록시땅 핸드크림"), "핸드크림 > 록시땅");
  assert.equal(found("애플워치"), "전자기기 > 애플");
  assert.equal(found("발렌타인 30년"), "위스키 > 발렌타인");
  assert.equal(found("티파니 목걸이"), "주얼리 > 티파니");
});
test("이름이 우연히 들어간 말은 그 선물로 보내지 않는다", () => {
  assert.equal(found("닥스훈트 인형"), null);
  assert.equal(found("애플망고"), null);
  assert.equal(found("발렌타인데이 초콜릿"), "초콜릿");
  assert.equal(found("밸런타인데이 초콜릿"), "초콜릿");
});
test("다른 분야의 물건이면 그 브랜드 기록으로 보내지 않는다", () => {
  assert.equal(found("샤넬 향수"), null);
  assert.equal(found("몽블랑 지갑"), null);
  assert.equal(found("디올"), "실크 스카프 > Dior");
  assert.equal(found("디올 스카프"), "실크 스카프 > Dior");
  assert.equal(found("닥스"), "실크 스카프 > 닥스");
  assert.equal(found("디올 목걸이"), "주얼리 > 디올");
  assert.equal(found("몽블랑 만년필"), "펜 > 몽블랑");
});
test("여러 분야에 있는 선물은 가장 많이 추천된 쪽을 보여 준다", () => {
  for (const word of ["정관장", "홍삼정", "정관장 에브리타임"]) assert.equal(found(word), "부모님 선물 > 정관장");
});
test("분야 이름과 같은 뜻의 말", () => {
  assert.equal(found("호텔 수건"), "수건");
  assert.equal(found("초콜렛 선물"), "초콜릿");
  assert.equal(found("볼펜"), "펜");
  assert.equal(found("엄마 생일선물"), "부모님 선물");
  assert.equal(found("와인잔"), null);
  assert.equal(found("펜던트"), null);
});
test("물건 이름이 없는 입력을 가려낸다", () => {
  for (const word of ["선물", "생일선물", "여자친구 선물", "크리스마스 선물", "!!!"]) {
    assert.equal(found(word), null, word);
    assert.equal(run("noThing(V)", word), true, word);
  }
  assert.equal(run("noThing(V)", "스타벅스 기프티콘"), false);
});
test("짐작 규칙이 비슷한 글자에 걸리지 않는다", () => {
  const topics = word => run("guess(V).topics.size", word);
  for (const word of ["마술 세트", "예술의전당", "햄스터", "옷걸이"]) assert.equal(topics(word), 0, word);
  for (const word of ["술", "전통 술", "진", "김 세트", "수분크림", "용돈"]) assert.ok(topics(word) > 0, word);
});
test("조사", () => {
  const to = name => run(`josa(V, "을", "를")`, name).slice(name.length);
  for (const name of ["록시땅", "Dior", "Lexon", "JBL", "술 (와인)", "마샬 엠버튼 3", "Ilkwang Lighting"]) assert.equal(to(name), "을", name);
  for (const name of ["루체 (와인)", "하만카돈 루나2", "LEGO", "IOPE", "Hermès", "Anker"]) assert.equal(to(name), "를", name);
});
test("고르던 이유가 뒤로 가기와 새로고침 뒤에도 남는다", () => {
  const { run } = app({ hash: "#s=" + encodeURIComponent("스타벅스 기프티콘"), state: { keep: ["무난함"], topics: ["chocolates-gifting-ko"] } });
  assert.equal(run("route(); [S.view, ...S.keep, ...S.topics].join()"), "none,무난함,chocolates-gifting-ko");
});
test("기록이 있는 선물을 다른 분야에서 찾을 때 「기록 없음」이라고 하지 않는다", () => {
  const { run, els } = app();
  run(`go({ view: "none", word: "닥스", from: GIFTS.find(g => g.name === "닥스"), keep: new Set() })`);
  assert.equal(els.verdict.textContent, "다른 분야에서 찾기");
  assert.match(els.sentence.textContent, /AI 6곳이 추천/);
  assert.match(run("hrefOf(S)"), /fq=fashion/);
});

/* ---- 선물 줄 날과 적어 둔 선물 ---- */
const memory = () => { const m = {}; return { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v } } };
test("다가오는 선물 날은 내일부터, 해를 넘겨서도 차례대로", () => {
  assert.equal(run(`comingDays("2026-12-22", 4).map(d => d.name + d.date).join()`), "크리스마스2026-12-25,설날2027-02-07,밸런타인데이2027-02-14,화이트데이2027-03-14");
  assert.equal(run(`comingDays("2026-12-25", 1)[0].name`), "설날");
  assert.equal(run(`comingDays("2027-09-01", 1)[0].name`), "추석");
});
test("사는 날은 주는 날보다 앞이고, 이미 지났으면 내일", () => {
  assert.equal(run(`buyDay("2026-12-22", "2027-02-07", 7)`), "2027-01-31");
  assert.equal(run(`buyDay("2026-12-22", "2026-12-25", 7)`), "2026-12-23");
  assert.equal(run(`buyDay("2026-12-31", "2027-01-01", 3)`), "2027-01-01");
});
test("달력 파일: 줄은 75바이트까지, 쉼표와 줄바꿈은 피해 쓰고, 접은 줄을 펴면 원래 글", () => {
  const ics = run(`icsOf(eventOf(GIFTS.find(g => g.name === "Chanel"), { name: "설날", date: "2027-02-07", buy: "2027-01-31" }), "20261222T000000Z")`);
  const lines = ics.split("\r\n");
  assert.equal(lines.at(-1), "");
  for (const l of lines) assert.ok(Buffer.byteLength(l) <= 75, l);
  const open = ics.replace(/\r\n /g, "");
  assert.match(open, /\r\nDTSTART:20270131T090000\r\nDTEND:20270131T093000\r\n/);
  assert.match(open, /SUMMARY:Chanel 사는 날\r\n/);
  assert.match(open, /DESCRIPTION:설날\\, 2월 7일\(일\)에 줄 선물이에요\.\\n그사이 뻔해졌는지 보기: http:\/\/x\/fashion-accessories-best-scarf-2\/chanel\/\\n/);
});
test("적어 둔 선물은 주가 바뀌면 뻔해졌는지 견준다", () => {
  const storage = memory(), { run } = app({ storage });
  run(`saveGift(GIFTS.find(g => g.name === "조말론"), { name: "설날", date: "2027-02-07", buy: "2027-01-31" })`);
  run(`saveGift(GIFTS.find(g => g.name === "조말론"), { name: "설날", date: "2027-02-07", buy: "2027-01-31" })`);
  assert.equal(run("saved().length"), 1);
  assert.match(run(`savedSection("2026-12-22")`), /D-47/);
  assert.match(run(`savedSection("2026-12-22")`), /12월 27일\(일\) 주에 다시 재요/);
  assert.doesNotMatch(run(`savedSection("2027-02-08")`), /적어 둔 선물/);
  const say = (n, by) => run(`since({ week: "2026-12-13", n: V[0] }, V[1] === null ? undefined : { by: Array(V[1]).fill("x") })`, [n, by]);
  assert.match(say(1, 4), /이제 뻔해졌어요/);
  assert.match(say(1, 2), /조금 뻔해졌어요/);
  assert.match(say(2, 1), /덜 뻔해졌어요/);
  assert.match(say(1, 1), /저장할 때처럼 AI 1곳만/);
  assert.match(say(1, null), /추천에선 빠졌어요/);
});
test("저장을 막은 브라우저에서도 멈추지 않는다", () => {
  const { run } = app({ storage: { getItem() { throw new Error("막힘") }, setItem() { throw new Error("막힘") } } });
  assert.equal(run(`savedSection("2026-12-22")`), "");
  assert.equal(run(`saveGift(GIFTS[0], { name: "", date: "2027-01-01", buy: "2026-12-30" })`), false);
});
test("AI가 말하지 않은 것은 답 수를 그대로 센다", () => {
  const data = structuredClone(DATA);
  data.questions[0].said = { popular: [{ ai: AIS[0], quote: "인기예요" }, { ai: AIS[1], quote: "유명해요" }], overlap: [], owned: [] };
  data.kakao = { url: "https://x", period: "2026년", brands: [{ name: "정관장", fact: "4위" }], busy_days: [] };
  const { run } = app({ data });
  assert.deepEqual({ ...run("findings()") }, { answers: 78, popular: 2, overlap: 0, owned: 0 });
  assert.match(run("foundSection()"), /남들과 겹칠 수 있다고 알려 준 AI는 없었어요/);
  assert.match(run("foundSection()"), /정관장<\/a><small>AI 6곳 추천/);
  data.questions[0].said.overlap = [{ ai: AIS[0], quote: "겹칠 수 있어요" }];
  assert.match(app({ data }).run("foundSection()"), /알려 준 답은 1편뿐이에요<\/h2>/);
});

test("카카오톡 교환권 순위는 교환권을 넣었을 때만 보인다", () => {
  const data = structuredClone(DATA);
  data.kakao = { url: "https://x", period: "2026년", brands: [], vouchers: [{ name: "스타벅스", names: ["스타벅스", "스벅"], rank: 1 }, { name: "배달의민족", names: ["배달의민족", "배민"], rank: 2 }, { name: "이마트·신세계상품권", names: ["이마트", "신세계"], rank: 3 }, { name: "투썸플레이스", names: ["투썸"], rank: 4 }, { name: "올리브영", names: ["올리브영"], rank: 5 }], busy_days: [] };
  const { run } = app({ data });
  const rank = w => run("(voucher(V) || {}).rank", w);
  for (const w of ["스타벅스 기프티콘", "스타벅스", "스벅 아메리카노", "스타벅스 e카드 2만원권", "스타벅스 상품권 3만원"]) assert.equal(rank(w), 1, w);
  for (const [w, n] of [["배민 상품권", 2], ["배민", 2], ["신세계상품권", 3], ["이마트 상품권", 3], ["투썸플레이스 기프티콘", 4], ["올리브영 기프트카드", 5]]) assert.equal(rank(w), n, w);
  for (const w of ["스타벅스 텀블러", "올리브영 핸드크림", "이마트 와인", "투썸 케이크", "메가커피 기프티콘", "록시땅"]) assert.equal(rank(w), undefined, w);
  assert.equal(app().run("voucher(V)", "스타벅스"), null);
});

/* ---- 흔들어 맞히기 ---- */
const SHAKE = structuredClone(DATA);
// 핸드크림: ChatGPT는 록시땅을 첫 번째로, 클로드는 두 번째로 말했고 나머지는 말하지 않았다
SHAKE.questions[0] = question("beauty-bath-best-hand-cream", "핸드크림", [gift("록시땅", 2), gift("조말론 (향)", 6)]);
SHAKE.questions[0].guesses = { ...SHAKE.questions[0].guesses, [AIS[0]]: [0, 1], [AIS[1]]: [1, 0] };
test("흔들 때마다 AI가 말한 순서대로 대고, 맞히면 몇 번 만인지 적는다", () => {
  const { run } = app({ data: SHAKE });
  const say = (ai, round) => run("(t => [!!t.hit, t.text, t.note].join())(tryOf(GIFTS[0], V[0], V[1]))", [ai, round]);
  assert.equal(say(AIS[0], 1), "true,록시땅,한 번에");
  assert.equal(say(AIS[1], 1), "false,조말론?,");
  assert.equal(say(AIS[1], 2), "true,록시땅,2번 만에");
  assert.equal(say(AIS[2], 2), "false,…,");
  assert.equal(say(AIS[2], 3), "false,조말론?,못 맞힘");
  assert.equal(run("shakesFor(GIFTS[0])"), 3);
});
test("AI마다 말한 순서에는 그 AI가 추천한 선물이 빠짐없이 한 번씩 있다", () => {
  const data = JSON.parse(read("data/gifts.json"));
  for (const q of data.questions) for (const ai of q.answered) {
    const said = q.gifts.flatMap((g, i) => g.by.includes(ai) ? [i] : []);
    assert.deepEqual([...q.guesses[ai]].sort((a, b) => a - b), said, `${q.slug} ${ai}`);
  }
});
test("맨 먼저 말한 선물과 맨 끝에 말한 선물은 답 수로 평균을 낸다", () => {
  const data = structuredClone(DATA);
  data.order = [{ week: "2026-12-20", answers: 108, places: { 1: [10, 30], 2: [10, 10], last: [10, 5] } }, { week: "2026-12-13", answers: 108, places: { 1: [30, 50], 2: [10, 10], last: [10, 15] } }];
  const { run } = app({ data });
  assert.equal(run("orderSums().place(1)"), 2);
  assert.equal(run(`orderSums().place("last")`), 1);
  assert.equal(run("orderSums().always"), true);
  assert.match(run("orderSection()"), /12월 13일 주부터 2주, 선물 질문 13개에 AI 6곳이 한 답 216편/);
  assert.equal(app().run("orderSection()"), "");
});

/* ---- 보자기에 싸서 보내기 ---- */
test("보자기 링크는 한글과 기호를 그대로 옮기고, 망가진 링크에도 멈추지 않는다", () => {
  const { run } = app();
  const w = { q: "beauty-bath-best-hand-cream", n: "조말론", to: "엄마", say: "생일 축하해! <b>&\"❤️\"</b>", k: ["실용적", "포장"] };
  const link = run("wrapHref(V)", w);
  assert.match(link, /^\/gift\/#w=[\w-]+$/);
  assert.deepEqual(JSON.parse(run("JSON.stringify(unpack(V))", link.split("=")[1])), w);
  for (const bad of ["", "%%%", "e30", "bnVsbA"]) assert.equal(run("unpack(V)", bad), null, bad);
});
test("보자기 링크를 열면 풀기 전에는 선물 이름을 보여 주지 않는다", () => {
  const link = app().run("wrapHref(V)", { q: "beauty-bath-best-hand-cream", n: "조말론", to: "엄마", say: "<b>축하해</b>", k: ["실용적"] });
  const { run, els } = app({ hash: link.slice(link.indexOf("#")) });
  run("route()");
  const seen = () => [els.verdict, els.sentence, els.panel, els.scene].map(e => e.textContent + e.innerHTML).join(" ");
  assert.equal(els.verdict.textContent, "엄마에게 온 선물");
  assert.doesNotMatch(seen(), /조말론/);
  assert.equal(run("tryOf(wrappedGift(S.wrap), V).text", AIS[0]), "쉿!");
  els.untie.onclick();
  assert.equal(els.verdict.textContent, "조말론");
  assert.match(els.sentence.textContent, /축하해/);
  assert.doesNotMatch(els.panel.innerHTML, /<b>축하해/);
});
test("기록에서 빠진 선물이 든 보자기도 풀린다", () => {
  const link = app().run("wrapHref(V)", { q: "없는-질문", n: "<i>없는 선물</i>", to: "", say: "", k: [] });
  const { run, els } = app({ hash: link.slice(link.indexOf("#")) });
  run("route()");
  assert.equal(els.verdict.textContent, "선물이 왔어요");
  els.untie.onclick();
  assert.equal(els.verdict.textContent, "<i>없는 선물</i>");
  assert.doesNotMatch(els.panel.innerHTML, /<i>없는/);
});
test("줄 날이 지난 선물은 「준 선물」로 남고, 또 고르면 알려 준다", () => {
  const { run } = app({ storage: memory() });
  run(`saveGift(GIFTS.find(g => g.name === "조말론"), { name: "어버이날", date: "2026-05-08", buy: "2026-05-01", who: "엄마" })`);
  assert.match(run(`savedSection("2026-12-24")`), /준 선물<\/h2>[^]*조말론[^]*엄마에게 어버이날 5월 8일\(금\)/);
  assert.equal(run(`gaveNote(GIFTS.find(g => g.name === "조말론"), "2026-12-24")`), "2026년 어버이날에 엄마에게 준 선물이에요.");
  assert.equal(run(`gaveNote(GIFTS.find(g => g.name === "록시땅"), "2026-12-24")`), "");
});
test("선물 날 알림은 두 주 앞이고, 두 주가 안 남았으면 내일", () => {
  assert.equal(run(`remindOf({ name: "설날", date: "2027-02-07" }, "2026-12-24").start`), "20270124T090000");
  assert.equal(run(`remindOf({ name: "설날", date: "2027-02-07" }, "2027-02-01").start`), "20270202T090000");
});

/* ---- AI는 모르는 선물: 흔들어서 떠올리고, 그중에서 고르고, 모르는 사람이면 무난한 것 ---- */
// 「질문 번호:AI 비트」마다 그 말들. 0은 핸드크림, 8은 부모님 건강, 12는 부모님 선물 질문
const SAID = { said: { "0:1,1:1,8:63,12:7": "홍삼 홍삼을 세트", "2:4,12:1": "양말 양말과", "12:2": "장갑이 가죽 가방 아가방은 모자장수", "6:1": "차 차세트 차이 의자에" } };
const knowing = (o = {}) => { const a = app(o); a.run("useWords(V)", SAID); return a };
const hashOf = link => link.slice(link.indexOf("#"));
const submit = (els, form, word) => { els.word.value = word; els[form].onsubmit({ preventDefault() {} }) };
const roll = run => run("quietUntil = 0; shake(); stopShake()");
test("흔들 때마다 질문이 바뀌고, 세 번 적으면 고른 결과로 넘어간다", () => {
  const { run, els } = knowing({ path: "/recall/", hash: "#to=" + encodeURIComponent("엄마"), storage: memory() });
  run("route()");
  assert.equal(els.verdict.textContent, "흔들면 질문이 나와요");
  const seen = new Set();
  for (let i = 0; i < 7; i++) { els.word && (els.word.value = ""); roll(run); seen.add(run("S.recall.q")); assert.match(els.verdict.textContent, /엄마가 .+\?$/) }
  assert.equal(seen.size, 7);  // 아는 사이 질문 일곱 개가 한 번씩 다 나온다
  for (const [i, word] of ["홍삼", "양말", "돋보기"].entries()) {
    if (!run("S.recall.q")) roll(run);
    submit(els, "tell", word);
    if (i < 2) assert.match(els.sentence.textContent, new RegExp(`^${word}, 적어 뒀어요`));
  }
  assert.equal(run("S.view"), "result");
  assert.equal(els.verdict.textContent, "돋보기");
  assert.equal(new Set(run("S.result.q")).size, 3);
});
test("적던 말이 있으면 흔들려도 질문을 바꾸지 않는다", () => {
  const { run, els } = app({ path: "/recall/" });
  run("route()"); roll(run);
  const q = run("S.recall.q");
  els.word.value = "돋보";
  roll(run);
  assert.equal(run("S.recall.q"), q);
});
test("모르겠다고 하면 쉬운 질문으로, 세 번 다 모르면 무난한 선물로 간다", () => {
  const { run, els } = app({ path: "/recall/", hash: "#to=" + encodeURIComponent("김 대리") });
  run("route()"); roll(run);
  assert.equal(run("!!questionOf(S.recall.q).easy"), false);
  els.skip.onclick(); roll(run);
  assert.equal(run("questionOf(S.recall.q).easy"), true);
  els.word.value = ""; submit(els, "tell", "모르겠어요"); roll(run);
  assert.equal(run("S.recall.turns.length"), 2);
  assert.equal(run("questionOf(S.recall.q).easy"), true);
  els.skip.onclick();
  assert.equal(run("S.view + S.to"), "stranger김 대리");
  assert.equal(els.verdict.textContent, "무난한 게 맞아요");
});
test("모르는 사람에게는 AI가 무난하다고 했고 두 곳까지만 말한 선물을 보여 준다", () => {
  const data = structuredClone(DATA), hand = data.questions[0];
  hand.gifts.push(gift("헉슬리", 1, [], ["무난함"]), gift("이솝", 5, [], ["무난함"]), gift("모름", 1, [], ["실용적"]));
  const { run, els } = app({ data, path: "/stranger/" });
  run("route()");
  assert.equal(run("safeGifts().map(x => x.a.name + '<' + x.top.name).join()"), "헉슬리<록시땅");
  assert.match(els.panel.innerHTML, /핸드크림, 록시땅 말고/);
  assert.match(els.panel.innerHTML, /gift\.kakao\.com/);
  // 그런 선물이 하나도 없는 주에도 화면은 나온다
  const none = app({ path: "/stranger/" });
  none.run("route()");
  assert.match(none.els.panel.innerHTML, /다른 분야에서 찾기/);
});
test("실제 데이터에도 모르는 사람에게 보여 줄 선물이 있고 모두 두 곳까지만 말했다", () => {
  const { run } = app({ data: JSON.parse(read("data/gifts.json")) }), list = run("safeGifts()");
  assert.ok(list.length >= 3, `${list.length}개`);
  for (const { a } of list) { assert.ok(a.by.length <= 2, a.name); assert.ok(a.reasons["무난함"][0].quote, a.name) }
});
test("물건이 아닌 답과 벌써 적은 답은 받지 않는다", () => {
  const { run, els } = app({ path: "/recall/" });
  run("route()"); roll(run);
  for (const word of ["아무거나", "필요 없어", "선물", "!!", "없어", "괜찮아", "우리 아들 얼굴", ""]) { submit(els, "tell", word); assert.equal(run("S.recall.turns.length"), 0, word) }
  assert.match(els.hint.textContent, /우리 아들 얼굴/);
  submit(els, "tell", "슬리퍼"); els.word.value = ""; roll(run); submit(els, "tell", "슬 리퍼");
  assert.equal(run("S.recall.turns.length"), 1);
  for (const word of ["사과", "비밀번호 자물쇠", "너구리 라면", "마음에 드는 가방"]) assert.equal(run("notGift(V)", word), false, word);
});
test("뒤로 가기나 새로고침 뒤에도 적던 것이 남는다", () => {
  const recall = { to: "엄마", turns: [{ q: "old", word: "냄비" }, { q: "low", word: "" }], q: null, seen: [] }, { run, els } = app({ path: "/recall/", state: { keep: [], topics: [], recall } });
  run("route()");
  assert.match(els.sentence.textContent, /더 쉬운 걸로/);
  els.end.onclick();
  assert.deepEqual(JSON.parse(run("JSON.stringify(S.result)")), { to: "엄마", said: ["냄비"], q: ["old"] });
  const gone = app({ path: "/recall/", state: { recall: { ...recall, q: "없어진 질문" } } });  // 앱이 바뀌기 전에 열어 둔 화면
  gone.run("route()");
  assert.equal(gone.els.verdict.textContent, "흔들면 질문이 나와요");
});
test("떠올린 것 중에서 AI가 한 번도 안 말한 것을 고른다", () => {
  const link = run0("resultHref(V)", { to: "엄마", said: ["홍삼", "양말", "돋보기"], q: ["liked", "old", "borrow"] }), { run, els } = knowing({ path: "/result/", hash: hashOf(link), storage: memory() });
  run("route()");
  assert.equal(els.verdict.textContent, "돋보기");
  assert.match(els.sentence.textContent, /AI 6곳은 한 번도 안 말한 선물이에요. 엄마를 아는/);
  assert.match(els.panel.innerHTML, /돋보기[^]*자꾸 빌려 쓰는 것[^]*AI는 말 안 함[^]*양말[^]*AI 2곳이 말함[^]*홍삼[^]*AI 6곳이 말함/);
  assert.match(els.panel.innerHTML, /gift\.kakao\.com[^"]*%EB%8F%8B%EB%B3%B4%EA%B8%B0/);
  run("render()");
  assert.equal(run("recalled().length"), 1);
  assert.match(run("recalledSection()"), /엄마[^]*홍삼, 양말, 돋보기/);
});
test("적은 물건마다 그 말이 나온 GenRank.com 질문이 붙는다", () => {
  const { run, els } = knowing({ hash: hashOf(run0("resultHref(V)", { to: "", said: ["홍삼", "양말", "손톱깎이"], q: [] })) });
  run("route()");
  const rows = els.panel.innerHTML.split("<li").join("\n<li").split(/(?=<li(?: class="on")?><button)/).slice(1), links = row => [...row.matchAll(/ko-kr\/q\/([^"]+)"[^>]*>[^<]+<\/a>( AI \d곳)?/g)].map(m => m[1] + (m[2] || ""));
  assert.equal(rows.length, 3);
  assert.equal(links(rows[0]).length, DATA.questions.length);  // 한 번도 안 나온 물건은 찾아본 질문 모두
  assert.match(rows[0], /질문 13개를 찾아봤지만 없었어요/);
  assert.deepEqual(links(rows[1]), ["chocolates-gifting-ko AI 1곳", "products-best-general-2 AI 1곳"]);
  assert.deepEqual(links(rows[2]), ["health-best-general-4 AI 6곳", "products-best-general-2 AI 3곳", "beauty-bath-best-hand-cream AI 1곳"]);  // 많이 말한 질문부터 셋
  assert.match(rows[2], /그 밖에 질문 1개/);
  // 다른 표기로 말한 브랜드는 그 선물이 나온 질문으로 간다
  assert.deepEqual(JSON.parse(run("JSON.stringify(saidBy('디올').from.map(f => [f.q.topic, f.n]))")), [["실크 스카프", 4], ["주얼리", 1], ["부모님 선물", 1]]);
});
test("목록의 줄마다 출처가 붙는다", () => {
  const { run, els } = knowing();
  run("route()");
  const list = html => [...html.matchAll(/<ul class="week sourced">([^]*?)<\/ul>/g)].flatMap(m => m[1].split("<li>").slice(1));
  assert.ok(list(els.panel.innerHTML).length > 10);
  for (const row of list(els.panel.innerHTML)) assert.match(row, /class="origin"/);
  run("go({ view: 'topic', topic: DATA.questions[0] })");
  assert.equal(list(els.panel.innerHTML).length, 2);
  for (const row of list(els.panel.innerHTML)) assert.match(row, /class="origin" href="https:\/\/www\.genrank\.com\/ko-kr\/e\/x"/);
});
test("모두 AI도 말한 것이면 가장 적게 말한 것을 고르고 그렇게 적는다", () => {
  const { run, els } = knowing({ hash: hashOf(run0("resultHref(V)", { to: "", said: ["홍삼", "장갑", "양말"], q: [] })) });
  run("route()");
  assert.equal(els.verdict.textContent, "장갑");
  assert.match(els.sentence.textContent, /^적은 건 모두 AI도 말한 선물/);
  run("S.choose = 0; render()");
  assert.match(els.sentence.textContent, /AI 6곳이 말한 선물이에요/);
});
test("적은 말에서 물건만 골라 AI 답과 견준다", () => {
  const { run } = knowing(), n = word => run("saidBy(V).by.length", word);
  for (const [word, thing] of [["따뜻한 털 양말 두 켤레요", "따뜻한 털 양말"], ["홍삼 선물세트", "홍삼"], ["양말세트", "양말"], ["차", "차"], ["담요", "담요"], ["슬리퍼 아니야?", "슬리퍼"], ["꽃 선물", "꽃"], ["선물", "선물"]]) assert.equal(run("thingOf(V)", word), thing, word);
  for (const [word, count] of [["홍삼 선물세트", 6], ["따뜻한 양말 두 켤레요", 2], ["가죽장갑", 1], ["슬리퍼", 2], ["모자", 1], ["차", 1], ["담요", 0], ["돋보기", 0], ["Dior", 4], ["디올", 4], ["텃밭 의자", 0]]) assert.equal(n(word), count, word);
  assert.equal(run("saidNote(saidBy(V))", "털 양말"), "양말은 AI 2곳이 말함");
  assert.equal(run("saidNote(saidBy(V))", "홍삼"), "AI 6곳이 말함");
});
test("망가진 링크와 태그가 든 링크에도 멈추지 않고, 이름과 적은 말은 글자로만 보인다", () => {
  for (const bad of ["", "%%%", "e30", "bnVsbA", "MTIz"]) assert.equal(run0("openResult(V)", bad), null, bad);
  const { run, els } = knowing({ storage: memory(), hash: hashOf(run0("resultHref(V)", { to: "<b>엄마</b>", said: ["<img src=x>", "홍삼", "양말", "네 번째", "a".repeat(99)], q: ["<i>", "old", "없는 질문"] })) });
  run("route()");
  assert.equal(run("S.result.said.length"), 3);
  assert.deepEqual([...run("S.result.q")], ["", "old", ""]);
  assert.doesNotMatch(els.panel.innerHTML + run("recalledSection()"), /<img|<b>엄마/);
  const other = app({ path: "/recall/", hash: "#to=" + encodeURIComponent("<i>엄마</i>") });
  other.run("route()"); roll(other.run);
  assert.doesNotMatch(other.els.panel.innerHTML + other.els.ask.innerHTML, /<i>/);
});
test("떠올려서 고른 선물을 싸서 보내면 받는 사람이 맞힌다", () => {
  const w = { q: "", n: "털 슬리퍼", to: "엄마", say: "자꾸 빌려 쓰길래", k: [], own: true, none: true }, link = run0("wrapHref(V)", w);
  assert.deepEqual(JSON.parse(run0("JSON.stringify(unpack(V))", link.split("#w=")[1])), w);
  const open = () => { const a = app({ path: "/gift/", hash: hashOf(link) }); a.run("route()"); return a };
  const seen = els => [els.verdict, els.sentence, els.panel, els.ask].map(e => e.textContent + e.innerHTML).join(" ");
  const { run, els } = open();
  assert.equal(run("greets()"), false);  // 받는 사람이 직접 흔들 때까지 기다린다
  assert.doesNotMatch(seen(els), /슬리퍼/);
  roll(run); submit(els, "guess", "홍삼");
  assert.match(els.sentence.textContent, /^홍삼은 아니에요/);
  assert.doesNotMatch(seen(els), /슬리퍼/);
  roll(run); submit(els, "guess", "슬리퍼요");
  assert.equal(els.verdict.textContent, "털 슬리퍼");
  assert.equal(run("three.map(x => x.hit ? 1 : 0).join()"), "0,1");
  assert.match(els.panel.innerHTML, /선물을 물어선 안 나온 선물/);
  for (const [word, name, right] of [["담요", "담요", true], ["담요요", "무릎 담요", true], ["가죽장갑", "장갑", true], ["장", "장갑", false], ["요", "슬리퍼", false], ["!!", "슬리퍼", false], ["양말", "슬리퍼", false]]) assert.equal(run(`rightGuess(V[0], V[1])`, [word, name]), right, `${word} ${name}`);
  const wrong = open();
  for (const word of ["홍삼", "꽃", "와인"]) { roll(wrong.run); submit(wrong.els, "guess", word) }
  assert.equal(wrong.els.verdict.textContent, "털 슬리퍼");
});
test("처음 화면의 예시와 집에서 쓰는 물건은 데이터의 답 수 그대로", () => {
  const { run, els } = knowing();
  run("route()");
  assert.match(els.panel.innerHTML, /김 대리가 거의 다 써 가는 핸드크림, 보고 좋다고 한 텀블러, 자꾸 빌려 쓰는 손톱깎이를 적으면 손톱깎이가 나와요/);
  assert.match(els.panel.innerHTML, /손톱깎이를 말한 AI는 없었어요[^]*답 648편 중 42편에 핸드크림이 나와요[^]*물건 3가지도 찾아봤더니, 2가지는 한 번도/);
  assert.match(els.panel.innerHTML, /href="[^"]*\/q\/health-best-general-4"[^>]*><b>슬리퍼<\/b>3편/);  // 가장 많이 나온 질문으로 간다
  run("$(V)", "whom").value = " 엄마 ";
  els.start.onsubmit({ preventDefault() {} });
  assert.equal(run("S.view + S.recall.to"), "recall엄마");
});
test("질문마다 이름과 조사가 맞고, 미리 채울 한마디가 80자를 넘지 않는다", () => {
  for (const id of run0("QUESTIONS.map(q => q.id)")) {
    assert.match(run0("asking(V, '김 대리')", id), /김 대리(가| 책상)/, id);
    assert.match(run0("asking(V, '')", id), /그 사람(이| 책상)/, id);
    assert.ok(run0("questionOf(V).say.length", id) <= 80);
  }
  assert.deepEqual([...run0("[QUESTIONS.filter(q => !q.easy).length >= TRIES, QUESTIONS.filter(q => q.easy).length >= TRIES]")], [true, true]);
});
test("화면과 데이터가 같은 규칙으로 낱말을 찾는다", () => {
  const py = read("pipeline/words.py").match(/TAIL = \(([^]*?)\)\.split/)[1].replace(/["\n]/g, " ").trim().split(/\s+/).sort();
  assert.deepEqual([...run0("[...TAIL]")].sort(), py);
  const { run } = app({ data: JSON.parse(read("data/gifts.json")) });
  assert.equal(JSON.parse(read("data/words.json")).week, run("DATA.week"));
  run("useWords(V)", JSON.parse(read("data/words.json")));
  // AI가 말한 물건은 미리 센 값과 어긋나지 않고, 한 번도 안 나온 물건은 낱말에서도 안 나온다
  for (const [word, n, bits, at] of [...run("DATA.asked.known"), ...run("DATA.asked.everyday")]) {
    assert.deepEqual([...run("saidBy(V).by", word)], n ? [...run("aisOf(V)", bits)] : [], word);
    const from = run("saidBy(V).from.map(f => f.q.slug)", word);  // 출처로 걸리는 질문도 미리 센 것을 모두 담는다
    for (const [q] of at) assert.ok(from.includes(run("DATA.questions[V].slug", q)), word);
  }
});
