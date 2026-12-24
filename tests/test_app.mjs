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
function app({ hash = "", state = null, data = DATA, storage } = {}) {
  const els = {};
  const element = () => ({ innerHTML: "", textContent: "", className: "", dataset: {}, classList: { toggle() {} }, setAttribute() {}, getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], insertAdjacentHTML() {}, remove() {}, focus() {} });
  const context = vm.createContext({
    document: { documentElement: { dataset: { root: "/" } }, getElementById: id => els[id] ??= element(), querySelectorAll: () => [], title: "" },
    location: { href: "http://x/", pathname: "/", hash },
    history: { state, pushState() {}, replaceState() {} },
    localStorage: storage, addEventListener() {}, scrollTo() {}, setTimeout: () => 0, clearTimeout() {}, fetch: () => new Promise(() => {}), URL, URLSearchParams, btoa, atob, TextEncoder, TextDecoder,
  });
  for (const f of SCRIPTS) vm.runInContext(read(f), context, { filename: f });
  context.INPUT = JSON.stringify(data);
  vm.runInContext("use(JSON.parse(INPUT))", context);
  return { els, run: (code, value) => { context.V = value; return vm.runInContext(code, context) } };
}
const { run } = app();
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
  assert.match(link, /^\/#w=[\w-]+$/);
  assert.deepEqual(JSON.parse(run("JSON.stringify(unpack(V))", link.split("=")[1])), w);
  for (const bad of ["", "%%%", "e30", "bnVsbA"]) assert.equal(run("unpack(V)", bad), null, bad);
});
test("보자기 링크를 열면 풀기 전에는 선물 이름을 보여 주지 않는다", () => {
  const link = app().run("wrapHref(V)", { q: "beauty-bath-best-hand-cream", n: "조말론", to: "엄마", say: "<b>축하해</b>", k: ["실용적"] });
  const { run, els } = app({ hash: link.slice(1) });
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
  const { run, els } = app({ hash: link.slice(1) });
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
