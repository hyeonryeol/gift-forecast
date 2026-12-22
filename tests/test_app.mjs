// app.js의 검색·조사·주소를 브라우저 없이 검사한다: node --test tests/test_app.mjs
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
const question = (slug, topic, gifts) => ({ slug, topic, question: topic + " 추천", answered: AIS, answered_before: AIS, gifts });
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

function app({ hash = "", state = null } = {}) {
  const els = {};
  const element = () => ({ innerHTML: "", textContent: "", className: "", dataset: {}, classList: { toggle() {} }, setAttribute() {}, getAttribute: () => null, querySelectorAll: () => [], insertAdjacentHTML() {}, remove() {}, focus() {} });
  const context = vm.createContext({
    document: { documentElement: { dataset: { root: "/" } }, getElementById: id => els[id] ??= element(), querySelectorAll: () => [], title: "" },
    location: { href: "http://x/", pathname: "/", hash },
    history: { state, pushState() {}, replaceState() {} },
    addEventListener() {}, scrollTo() {}, setTimeout: () => 0, clearTimeout() {}, fetch: () => new Promise(() => {}), URL, URLSearchParams,
  });
  vm.runInContext(fs.readFileSync(new URL("../app.js", import.meta.url), "utf8"), context);
  context.INPUT = JSON.stringify(DATA);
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
