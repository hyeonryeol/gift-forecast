"use strict";
/* ---- AI는 모르는 선물 ----
   1. 주는 사람이 휴대폰을 흔들면 받는 사람에 대한 질문이 하나 나온다. 다시 흔들면 질문이 바뀐다 (recall).
   2. 세 번 답하면, 적은 물건 중에서 AI가 한 번도 안 말한 것을 골라 준다 (result).
   3. 모르겠다고 하면 더 쉬운 질문으로 넘어가고, 세 번 다 모르면 무난하면서 덜 겹치는 선물을 보여 준다 (stranger).
   받는 사람에게는 묻지 않는다. 적은 말은 이 브라우저와 링크의 # 뒤에만 있어서 어떤 서버에도 가지 않는다. */
const TRIES = 3;

/* ---- 질문: 느낌이 아니라 물건 하나가 떠오르는 것만. easy는 한두 번 본 사이에도 답할 수 있는 질문 ----
   ask의 w는 이름, i는 「엄마가」처럼 조사가 붙은 이름. of는 목록에 적을 말, say는 보자기에 쌀 때 미리 채워 둘 한마디 */
const QUESTIONS = [
  { id: "old", ask: (w, i) => `${i} 쓰는 것 중 제일 낡은 건?`, of: "제일 낡은", say: "쓰던 게 많이 낡은 것 같아서 골랐어요." },
  { id: "lost", ask: (w, i) => `${i} 맨날 어디 뒀는지 찾는 건?`, of: "맨날 찾는", say: "맨날 어디 뒀는지 찾길래 골랐어요." },
  { id: "price", ask: (w, i) => `${i} 비싸다고 내려놓은 건?`, of: "비싸다고 내려놓은", say: "비싸다고 내려놓은 게 생각나서 골랐어요." },
  { id: "fix", ask: (w, i) => `${i} 고쳐 가며 쓰는 건?`, of: "고쳐 가며 쓰는", say: "고쳐 가며 쓰는 걸 보고 골랐어요." },
  { id: "borrow", ask: (w, i) => `${i} 자꾸 빌려 쓰는 건?`, of: "자꾸 빌려 쓰는", say: "자꾸 빌려 쓰는 것 같아서 골랐어요." },
  { id: "liked", ask: (w, i) => `${i} 보고 좋다고 한 건?`, of: "보고 좋다고 한", say: "좋다고 한 거, 기억해 뒀어요." },
  { id: "rest", ask: (w, i) => `${i} 쉬는 날 꼭 꺼내는 건?`, of: "쉬는 날 꺼내는", say: "쉬는 날마다 꺼내길래 골랐어요." },
  { id: "desk", easy: true, ask: w => `${w} 책상이나 가방에서 본 건?`, of: "책상이나 가방에서 본", say: "쓰는 걸 본 적이 있어서 골랐어요." },
  { id: "drink", easy: true, ask: (w, i) => `${i} 볼 때마다 마시는 건?`, of: "볼 때마다 마시는", say: "볼 때마다 마시길래 골랐어요." },
  { id: "cold", easy: true, ask: (w, i) => `추운 날 ${i} 꼭 하고 오는 건?`, of: "추운 날 하고 오는", say: "추운 날마다 하고 오길래 골랐어요." },
  { id: "shared", easy: true, ask: (w, i) => `${i} 나눠 준 적 있는 건?`, of: "나눠 준 적 있는", say: "그때 나눠 준 게 생각나서 골랐어요." },
  { id: "carry", easy: true, ask: (w, i) => `${i} 늘 들고 다니는 건?`, of: "늘 들고 다니는", say: "늘 들고 다니길래 골랐어요." },
];
const questionOf = id => QUESTIONS.find(q => q.id === id);
const whoOf = to => to || "그 사람";
const asking = (id, to) => questionOf(id).ask(whoOf(to), josa(whoOf(to), "이", "가"));

/* ---- AI도 말한 물건인가: data/words.json은 낱말마다 그 말을 쓴 AI를 적어 둔 것 ---- */
// 물건 이름 뒤에 붙는 말. pipeline/words.py의 TAIL과 같아야 한다
const TAIL = new Set("은 는 이 가 을 를 의 와 과 도 만 나 로 으로 에 에서 에는 처럼 보다 이나 이라 라는 이라는 등 까지 부터 랑 이랑 류 용 입니다 이에요 예요 이며 이고 세트 선물 선물세트 선물용 제품 브랜드 추천".split(" "));
let WORDS = null;
function useWords(data) {
  WORDS = Object.entries(data.said).flatMap(([bits, list]) => list.split(" ").map(w => [w, Number(bits)]));
}
async function loadWords() {
  if (WORDS) return;
  const res = await fetch(ROOT + "data/words.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(res.status);
  useWords(await res.json());
}
function matches(word, token) {
  const at = token.lastIndexOf(word);
  if (at < 0) return false;
  const rest = token.slice(at + word.length), ends = !rest || TAIL.has(rest);
  return word.length === 1 ? at === 0 && ends : word.length > 2 || ends || token.startsWith(word);
}
const aisOf = bits => AIS.filter((_, i) => bits >> i & 1).map(a => a[0]);
// 「따뜻한 털 슬리퍼 한 켤레요」에서 물건은 「슬리퍼」
const SAYING = /\s*(아니에요|아니야|아닌가요?|이에요|예요|인가요?|일까요?|이요|이지요?|이죠|같아요?|주세요|사\s?줘)$/;
const COUNT = /\s(한|두|세|네|\d+)\s?(개|켤레|벌|병|상자|박스|세트|장|권|대|자루|쌍|그루|송이)(이?요)?$/;
const PACK = /(.)\s?(선물\s?세트|세트|선물|제품)$/;  // 「양말세트」, 「꽃 선물」
function thingOf(text) {
  const whole = String(text).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^가-힣a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
  return whole.replace(SAYING, "").replace(COUNT, "").replace(PACK, "$1").trim() || whole;
}
// 「가죽장갑」처럼 붙여 쓴 말은 AI가 「가죽」도 「장갑」도 말했으면 장갑으로도 찾는다. 못 찾은 것보다 「AI는 말 안 함」이 틀리는 게 더 나쁘다
function lastPart(word) {
  const said = part => WORDS.some(([token]) => token.startsWith(part) && (token === part || TAIL.has(token.slice(part.length))));
  for (let i = 2; i <= word.length - 2; i++) if (said(word.slice(0, i)) && said(word.slice(i))) return word.slice(i);
  return "";
}
function bitsOf(word) {
  let bits = 0;
  for (const [token, b] of WORDS) if ((bits | b) !== bits && matches(word, token)) bits |= b;
  return bits;
}
// {by: 그 물건을 말한 AI, via: 통째로는 없어서 뒷말로 찾았으면 그 뒷말}
function saidBy(text) {
  const thing = thingOf(text), words = thing.split(" "), joined = words.join("");
  let bits = bitsOf(joined) | ((DATA.asked.everyday.find(x => x[0] === joined) || [])[2] || 0), via = "";  // everyday는 다른 이름까지 함께 센 물건
  const brand = new Set(GIFTS.filter(g => namesOf(g).includes(norm(thing))).flatMap(g => g.by));  // 다른 표기로 말한 브랜드
  if (!bits && !brand.size) {
    const last = words.length > 1 ? words.at(-1) : lastPart(joined);
    // 「텃밭 상자」는 AI가 상자를 말했어도 텃밭을 말한 적이 없으면 안 말한 것이다. 「따뜻한」 같은 꾸미는 말은 보지 않는다
    const about = words.slice(0, -1).filter(w => w.length > 1 && !/[한은는운의]$/.test(w));
    if (last && about.every(bitsOf) && (bits = bitsOf(last))) via = last;
  }
  const by = new Set([...aisOf(bits), ...brand]);
  return { by: AIS.map(a => a[0]).filter(ai => by.has(ai)), via };
}
// 「필요 없어」, 「아무거나」처럼 물건이 아닌 답
const NOT_GIFT = /^(아무\s?거나.*|글쎄.*|모르.*|몰라.*|.*필요\s?없.*|.*괜찮.*|됐.*|없.*|안\s?(줘도|사도|받).*|(니|네|너의)?\s?마음|사랑|건강|행복|너|비밀|.*(얼굴|목소리|손주|손자|손녀|아들|딸))$/;
const notGift = text => !norm(text) || NOT_GIFT.test(thingOf(text)) || NOT_GIFT.test(text.trim()) || noThing(text);

/* ---- 주소 ---- */
const recallHref = r => `${encodeURI(ROOT)}recall/${r.to ? `#to=${encodeURIComponent(r.to)}` : ""}`;
const strangerHref = to => `${encodeURI(ROOT)}stranger/${to ? `#to=${encodeURIComponent(to)}` : ""}`;
const resultHref = t => `${encodeURI(ROOT)}result/#t=${pack({ to: t.to, g: t.said, q: t.q, ...(t.demo ? { d: 1 } : {}) })}`;
function openResult(text) {
  const o = decode(text), asked = o && Array.isArray(o.q) ? o.q : [];
  const list = (o && Array.isArray(o.g) ? o.g : []).map((x, i) => [cut(x, 20).trim(), questionOf(asked[i]) ? asked[i] : ""]).filter(x => x[0]).slice(0, TRIES);
  return list.length ? { to: cut(o.to, 12), said: list.map(x => x[0]), q: list.map(x => x[1]), demo: !!o.d } : null;
}
// 휴대폰은 공유 창을 열고, 공유 창이 없으면 글과 링크를 함께 복사한다
async function pass({ title, text, url }, copied, where) {
  try {
    if (navigator.share) { await navigator.share({ title, text, url }); return true }
    await navigator.clipboard.writeText(`${text}\n${url}`);
    toast(copied, where);
    return true;
  } catch (e) {
    if (!e || e.name !== "AbortError") showLink(url, where);
    return false;
  }
}

/* ---- 처음 화면 ---- */
const newRecall = (to = "") => ({ to, turns: [], q: null, seen: [] });
function startForm() {
  return `<form class="search" id="start"><input id="whom" aria-label="받는 사람" placeholder="누구한테 줘요? 예: 엄마" autocomplete="off" maxlength="12"><button class="main">흔들기</button></form><a class="more" id="unknown" href="${strangerHref()}">잘 모르는 사람이에요</a>`;
}
const start = () => go({ view: "recall", recall: newRecall($("whom").value.trim()) });
function bindStart() {
  $("start").onsubmit = e => { e.preventDefault(); start() };
  $("unknown").onclick = e => here(e) && go({ view: "stranger", to: $("whom").value.trim(), pick: 0 });
}
// 예시. 앞의 둘은 AI가 많이 말한 선물, 끝은 한 번도 안 말한 물건
function example3() {
  const { known, everyday } = DATA.asked, never = everyday.filter(x => !x[1]), q = ["liked", "price", "lost"];
  return [...known.slice(0, never.length ? 2 : 3), ...never.slice(0, 1)].map(([word, , bits], i) => ({ word, q: q[i], by: aisOf(bits) }));
}
const sampleResult = () => { const list = example3(); return { to: "엄마", said: list.map(x => x.word), q: list.map(x => x.q), demo: true } };
const wordsSource = () => { const a = DATA.asked; return `${shortDate(a.from)} 주부터 ${a.weeks}주, 선물 질문 ${a.questions}개에 AI 6곳이 한 답 ${a.answers}편에서 찾아봤어요. 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a>` };
function exampleSection() {
  const list = example3(), last = list.at(-1);
  return `<section class="sample"><h2>이렇게 골라 드려요</h2><p>엄마가 ${list.slice(0, -1).map(x => `${questionOf(x.q).of} ${esc(x.word)}`).join(", ")}, ${questionOf(last.q).of} ${esc(josa(last.word, "을", "를"))} 적었다면 ${esc(josa(last.word, "이", "가"))} 나와요. AI한테 물어선 안 나오는 답이니까요.</p>
  <ul class="week">${list.map(x => `<li><a href="${encodeURI(ROOT)}result/" data-sample><span class="nm">${esc(x.word)}</span><span class="ch">${saidNote(x)}</span>${bars(x)}</a></li>`).join("")}</ul><p class="src">${wordsSource()}</p></section>`;
}
const saidNote = x => x.by.length ? `${x.via ? `${josa(x.via, "은", "는")} ` : ""}AI ${x.by.length}곳이 말함` : "AI는 말 안 함";
// 집에서 흔히 쓰는 물건 20가지를 AI가 말했는지
function neverSection() {
  const { everyday, known, answers } = DATA.asked, never = everyday.filter(x => !x[1]);
  if (!never.length) return "";
  return `<section class="never"><h2>${esc(josa(never[0][0], "을", "를"))} 말한 AI는 없었어요</h2>
  <p>선물을 물은 AI 답 ${answers}편 중 ${known[0][1]}편에 ${esc(josa(known[0][0], "이", "가"))} 나와요. 집에서 흔히 쓰는 물건 ${everyday.length}가지도 찾아봤더니, ${never.length}가지는 한 번도 안 나왔어요.</p>
  <ul>${everyday.map(([word, n]) => `<li${n ? ' class="on"' : ""}><b>${esc(word)}</b>${n}편</li>`).join("")}</ul><p class="src">${wordsSource()}</p></section>`;
}

/* ---- 1. 흔들어서 떠올리기 ---- */
function renderRecall(P) {
  const r = S.recall, n = r.turns.length, last = r.turns.at(-1), some = r.turns.some(t => t.word), done = n >= TRIES;
  stageThree(r.turns.map(t => ({ word: t.word || "모름" })), n ? `적은 것: ${r.turns.map(t => t.word || "모름").join(", ")}` : "빈 보자기");
  title(done ? "다 적었어요" : r.q ? asking(r.q, r.to) : "흔들면 질문이 나와요");
  $("sentence").textContent = done ? "적은 것 중에서 골라 볼게요." : r.q ? "떠오르는 물건을 적어 주세요. 다시 흔들면 질문이 바뀌어요."
    : !n ? "휴대폰을 흔들거나 보자기를 눌러 보세요." : last.word ? `${last.word}, 적어 뒀어요. 한 번 더 흔들어 보세요.` : "괜찮아요. 더 쉬운 걸로 물어볼게요. 한 번 더 흔들어 보세요.";
  $("ask").innerHTML = done ? "" : r.q ? `<form class="search" id="tell"><input id="word" aria-label="떠오르는 물건" placeholder="물건 이름" autocomplete="off" maxlength="20" enterkeyhint="done"><button class="main">적기</button></form><p id="hint" class="sent" role="status"></p><button class="plain wide" id="skip" type="button">모르겠어요</button>`
    : `<button class="main wide" id="roll" type="button">흔들기</button>`;
  P.innerHTML = `${done ? `<button class="main wide" id="end" type="button">골라 보기</button><button class="more" id="redo" type="button">처음부터 다시 떠올리기</button>` : ""}
  ${!done && mustAsk() ? `<button class="plain wide" id="motion" type="button">휴대폰을 흔들어서 하기</button>` : ""}
  ${!done && some ? `<button class="more" id="end" type="button">여기까지만 적고 골라 보기</button>` : ""}
  <p class="src">받는 사람은 몰라요. 적은 말은 이 휴대폰에만 남아요.</p>`;
  bindHow();
  if ($("roll")) $("roll").onclick = () => { quietUntil = 0; shake() };
  if (done || some) $("end").onclick = () => finish(S.recall.turns);
  if (done) $("redo").onclick = () => go({ recall: newRecall(r.to) });
  if (!done && r.q) {
    $("tell").onsubmit = e => { e.preventDefault(); tell($("word").value.trim()) };
    $("skip").onclick = () => turn("");
  }
}
// 흔들기가 끝나면 아직 안 나온 질문을 하나 뽑는다. 한 번이라도 모른다고 했으면 쉬운 질문에서 뽑는다
function draw() {
  const r = S.recall;
  if (S.view !== "recall" || r.turns.length >= TRIES || (r.q && $("word").value.trim())) return;  // 적던 말은 지우지 않는다
  const easy = r.turns.some(t => !t.word), pool = QUESTIONS.filter(q => !!q.easy === easy && q.id !== r.q && !r.turns.some(t => t.q === q.id));
  const fresh = pool.filter(q => !r.seen.includes(q.id)), from = fresh.length ? fresh : pool, q = from[Math.floor(Math.random() * from.length)].id;
  S.recall = { ...r, q, seen: fresh.length ? [...r.seen, q] : [q] };
  render(); remember(true);
  $("word").focus({ preventScroll: true });
}
function tell(word) {
  if (!word) return $("word").focus();
  const say = text => { $("hint").textContent = text; $("word").focus() };
  if (/^(모르|몰라|글쎄)/.test(word)) return turn("");
  if (notGift(word)) return say(`「${word}」${josa(word, "은", "는").slice(word.length)} 보자기에 못 싸요. 물건 이름으로 적어 주세요.`);
  if (S.recall.turns.some(t => norm(t.word) === norm(word))) return say("벌써 적은 거예요. 다른 물건을 적어 주세요.");
  turn(word);
}
function turn(word) {
  const r = S.recall, turns = [...r.turns, { q: r.q, word }];
  S.recall = { ...r, turns, q: null };
  remember(true);
  if (turns.length >= TRIES) return finish(turns);
  render(); scrollTo(0, 0);
}
function finish(turns) {
  const some = turns.filter(t => t.word), to = S.recall.to;
  some.length ? go({ view: "result", result: { to, said: some.map(t => t.word), q: some.map(t => t.q) }, choose: null }) : go({ view: "stranger", to, pick: 0 });
}

/* ---- 2. 떠올린 것 중에서 고르기 ---- */
const wordGift = ({ word, by }, t) => ({ ...unknownGift(word), by, link: resultHref(t) });
function renderResult(P) {
  const t = S.result, who = whoOf(t.to);
  if (!WORDS) {
    stageThree(t.said.map(word => ({ word })), `적은 것: ${t.said.join(", ")}`);
    title("견주는 중");
    $("sentence").textContent = "적은 물건을 AI도 말했는지 찾아보고 있어요.";
    P.innerHTML = `<p class="state">AI 답을 받는 중이에요.</p>`;
    loadWords().then(() => { if (S.view === "result") { render(); autoShake() } }).catch(() => {
      if (S.view !== "result") return;
      title("견주지 못했어요");
      $("sentence").textContent = `적은 것: ${t.said.join(", ")}`;
      P.innerHTML = `<div class="state"><p>AI 답을 받지 못했어요. 인터넷 연결을 확인해 주세요.</p><button class="main" id="retry" type="button">다시 불러오기</button></div>`;
      $("retry").onclick = () => render();
    });
    return;
  }
  const list = t.said.map((word, i) => ({ word, q: questionOf(t.q[i]), ...saidBy(word) })), least = Math.min(...list.map(x => x.by.length));
  const first = list.findIndex(x => x.by.length === least), pick = S.choose ?? first, one = list[pick], g = wordGift(one, t);
  stageThree(list, list.map(x => `${x.word}, ${saidNote(x)}`).join(". "));
  title(one.word);
  $("sentence").textContent = !one.by.length ? `AI 6곳은 한 번도 안 말한 선물이에요. ${josa(who, "을", "를")} 아는 사람만 고를 수 있어요.`
    : list.length > 1 && pick === first ? "적은 건 모두 AI도 말한 선물이에요. 그중 AI가 가장 적게 말한 거예요."
    : `${one.via ? `${josa(one.via, "은", "는")} ` : ""}AI ${one.by.length}곳이 말한 선물이에요.`;
  const rows = list.map((x, i) => ({ x, i })).sort((a, b) => a.x.by.length - b.x.by.length);  // 덜 말한 것부터
  const kept = !t.demo && keepRecalled(t), common = one.by.length >= COMMON && search(one.word);
  P.innerHTML = `<p class="at">${wordsSource()}</p>
  <ul class="alts">${rows.map(({ x, i }) => `<li${i === pick ? ' class="on"' : ""}><button type="button" class="alt" aria-pressed="${i === pick}"><span class="nm">${esc(x.word)}</span>${bars(x)}<span class="kept">${x.q ? `<span>${x.q.of} 것</span>` : ""}<span>${saidNote(x)}</span></span></button>${i === pick ? doBar(g, common ? `<button class="more" id="less" type="button">덜 뻔한 걸로 바꾸기</button>` : "") : ""}</li>`).join("")}</ul>
  ${kept ? `<p class="src">적은 것은 처음 화면에 남겨 뒀어요. 다음 선물 때 다시 볼 수 있어요.</p>` : ""}
  <button class="more" id="redo" type="button">${t.demo ? "내 선물 찾기" : "처음부터 다시 떠올리기"}</button>`;
  bindDo(g, [], { to: t.to, say: one.q && one.q.say, own: true, none: !one.by.length });
  P.querySelectorAll(".alt").forEach((b, n) => b.onclick = () => { S.choose = rows[n].i; render() });
  if ($("less")) $("less").onclick = () => find(one.word);
  $("redo").onclick = () => t.demo ? go({ view: "home", gift: null, topic: null }) : go({ view: "recall", recall: newRecall(t.to) });
}
// 떠올린 것은 이 휴대폰(브라우저)에만 적어 둔다
const RECALLED = "geugeo-malgo.recalled";
function recalled() {
  try { return (JSON.parse(localStorage.getItem(RECALLED)) || []).filter(x => x && Array.isArray(x.said) && Array.isArray(x.q)) } catch (_) { return [] }
}
function storeRecalled(list) {
  try { localStorage.setItem(RECALLED, JSON.stringify(list)); return true } catch (_) { return false }
}
function keepRecalled(t) {
  const list = recalled(), same = x => x.to === t.to && x.said.join() === t.said.join();
  return list.some(same) || storeRecalled([{ to: t.to, said: t.said, q: t.q, day: ymd(new Date()) }, ...list].slice(0, 20));
}
function recalledSection() {
  const list = recalled();
  return list.length ? `<section class="mine"><h2>전에 떠올린 것</h2><ul>${list.map((x, i) => `<li><b class="who">${esc(whoOf(x.to))}</b><span><a href="${esc(resultHref(x))}">${esc(x.said.join(", "))}</a><small>${shortDay(x.day)}에 적음</small></span><button type="button" data-forget="${i}" aria-label="${esc(whoOf(x.to))} 지우기">지우기</button></li>`).join("")}</ul></section>` : "";
}
function bindRecalled(P) {
  P.querySelectorAll("[data-forget]").forEach(b => b.onclick = () => { storeRecalled(recalled().filter((_, i) => i !== Number(b.dataset.forget))); render() });
}

/* ---- 3. 잘 모르는 사람: 무난하면서 덜 겹치는 선물 ---- */
// 잘 모르는 사이에는 남는 물건보다 쓰거나 먹으면 없어지는 것이 부담이 적다고 보고 고른 분야 (사람이 정함)
const USED_UP = ["beauty-bath-best-hand-cream", "chocolates-gifting-ko", "home-bedding-transactional-towel", "food-tea-best-gift-set", "food-wine-best-wine-gift", "food-makgeolli-best-general-4", "food-spirits-best-gift"];
// 분야마다 AI가 무난하다고 했는데 1~2곳만 말한 선물 하나. 「무난」, 「호불호」라고 바로 말한 것부터
function safeGifts() {
  const plainly = g => /무난|호불호/.test(g.reasons["무난함"][0].quote);
  return USED_UP.flatMap(slug => {
    const all = GIFTS.filter(g => g.q.slug === slug), top = all.filter(g => g.by.length >= COMMON).sort((a, b) => b.by.length - a.by.length)[0];
    const a = all.filter(g => g.by.length <= RARE && g.reasons["무난함"]).sort((x, y) => plainly(y) - plainly(x) || commonAnywhere(x) - commonAnywhere(y) || x.by.length - y.by.length)[0];
    return a ? [{ a, kept: ["무난함"], top }] : [];
  });
}
function renderStranger(P) {
  const list = safeGifts(), pick = Math.min(S.pick, list.length - 1);
  list.length ? stage(list[pick].a, ["무난함"], new Set(["무난함"]), picture(list[pick].a)) : stage(null, [], new Set(), "빈 보자기");
  title("무난한 게 맞아요");
  $("sentence").textContent = "잘 모르는 사이면 튀는 선물보다 나아요. 대신 남들과 덜 겹치는 걸로 골랐어요.";
  P.innerHTML = `${list.length ? `<h2>쓰거나 먹으면 없어지는 선물</h2><p>AI가 무난하다고 했는데, 6곳 중 1~2곳만 말한 선물이에요. 술은 마시는 사람인지 먼저 알아보세요.</p>${altList(list, pick, { topic: true })}` : ""}
  <section><h2>생각해 둔 게 있으면 넣어 보세요</h2><p>흔들면 AI 6곳이 맞혀 봐요. 다 맞히면 뻔한 선물이에요.</p>${searchForm("")}</section>
  <section><h2>다른 분야에서 찾기</h2><p>분야마다 제일 뻔한 선물이에요. 누르면 덜 뻔한 선물이 나와요.</p>${topicList()}</section>
  <button class="more" id="redo" type="button">떠오르는 게 있으면 적어 보기</button>${src(list.map(x => x.a.q))}`;
  bindSearch(); bindTopics(P);
  if (list.length) bindDo(list[pick].a, ["무난함"], { to: S.to });
  P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { S.pick = i; render(); autoShake() });
  $("redo").onclick = () => go({ view: "recall", recall: newRecall(S.to) });
}
