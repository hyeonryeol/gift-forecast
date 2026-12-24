"use strict";
/* ---- 뭐 들었게요? ----
   1. 빈 보자기를 링크로 보낸다.
   2. 받는 사람은 휴대폰을 흔들어 보고, 뭐가 들었을지 세 번까지 맞힌다 (box).
   3. 답이 링크로 돌아오면 AI가 한 번도 안 말한 것을 골라 준다 (told).
   이름과 답은 링크의 # 뒤에만 들어 있어서 어떤 서버에도 가지 않는다. */
const TRIES = 3;
const SOUND = ["가벼워요.", "아무 소리도 안 나요.", "흔들어도 조용해요."];  // 빈 보자기라서 거짓말이 아니다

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

/* ---- 링크 ---- */
const boxHref = b => `${encodeURI(ROOT)}guess/#b=${pack({ to: b.to, ...(b.demo ? { d: 1 } : {}) })}`;
const toldHref = t => `${encodeURI(ROOT)}told/#t=${pack({ to: t.to, g: t.said, ...(t.demo ? { d: 1 } : {}) })}`;
function openBox(text) {
  const o = decode(text);
  return o && { to: cut(o.to, 12), demo: !!o.d };
}
function openTold(text) {
  const o = decode(text), said = o ? words3(o.g) : [];
  return said.length ? { to: cut(o.to, 12), said, demo: !!o.d } : null;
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

/* ---- 1. 보내기 (처음 화면) ---- */
function sendForm() {
  return `<form class="search" id="send"><input id="whom" aria-label="받는 사람" placeholder="받는 사람, 예: 엄마" autocomplete="off" maxlength="12"><button class="main">보내기</button></form><p id="sent" class="sent" role="status"></p><button class="more" id="try" type="button">받는 화면 먼저 해 보기</button>`;
}
function bindSend() {
  const to = () => $("whom").value.trim();
  $("send").onsubmit = e => {
    e.preventDefault();
    pass({ title: "뭐 들었게요?", text: `${to() ? `${to()}, ` : ""}뭐 들었게요? 흔들어 보고 맞혀 보세요.`, url: new URL(boxHref({ to: to() }), location.href).href }, "보자기 링크를 복사했어요. 카톡 대화창에 붙여 넣어 주세요.", "sent");
  };
  $("try").onclick = () => go({ view: "box", box: { to: to() || "엄마", demo: true }, tries: [], heard: false, opened: false });
}
// 처음 화면과 /told/ 에 보여 줄 예시. 앞의 둘은 AI가 많이 말한 선물, 끝은 한 번도 안 말한 물건
function exampleTold() {
  const { known, everyday } = DATA.asked, never = everyday.filter(x => !x[1]);
  return [...known.slice(0, never.length ? 2 : 3), ...never.slice(0, 1)].map(([word, , bits]) => ({ word, by: aisOf(bits) }));
}
const wordsSource = () => { const a = DATA.asked; return `${shortDate(a.from)} 주부터 ${a.weeks}주, 선물 질문 ${a.questions}개에 AI 6곳이 한 답 ${a.answers}편에서 찾아봤어요. 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a>` };
function exampleSection() {
  const list = exampleTold();
  return `<section class="sample"><h2>답은 이렇게 돌아와요</h2><p>엄마가 ${esc(list.slice(0, -1).map(x => x.word).join(", "))}, ${esc(josa(list.at(-1).word, "이라고", "라고"))} 맞혔다면, ${esc(josa(list.at(-1).word, "을", "를"))} 골라 드려요. AI한테 물어선 안 나오는 답이니까요.</p>
  <ul class="week">${list.map(x => `<li><a href="${encodeURI(ROOT)}told/" data-sample><span class="nm">${esc(x.word)}</span><span class="ch">${saidNote(x)}</span>${bars(x)}</a></li>`).join("")}</ul><p class="src">${wordsSource()}</p></section>`;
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

/* ---- 2. 받는 사람이 흔들고 맞히기 ---- */
function renderBox(P) {
  const b = S.box, n = S.tries.length, last = S.tries.at(-1);
  stageThree(S.tries.map(word => ({ word })), n ? `맞힌 것: ${S.tries.join(", ")}` : "보자기에 싸인 선물");
  $("app").classList.toggle("opened", S.opened);
  $("back").hidden = !b.demo;
  if (S.opened) {
    $("ask").innerHTML = "";
    title("비어 있어요");
    $("sentence").textContent = `사실 아직 아무것도 안 넣었어요. 맞힌 답을 보내 주면, 보낸 사람이 그중에서 골라 넣을 거예요.`;
    P.innerHTML = `<button class="main wide" id="reply" type="button">${b.demo ? "보낸 사람 화면 보기" : "답 보내기"}</button><p id="sent" class="sent" role="status"></p>
    <button class="more" id="again" type="button">처음부터 다시 맞히기</button>`;
    const told = { to: b.to, said: S.tries, demo: b.demo };
    $("reply").onclick = () => b.demo ? DATA ? go({ view: "told", told, choose: null }) : location.assign(toldHref(told)) : pass({ title: "맞혔어요?", text: `${S.tries.join(", ")}. 맞혔어요?`, url: new URL(toldHref(told), location.href).href }, "답을 복사했어요. 카톡 대화창에 붙여 넣어 주세요.", "sent");
    $("again").onclick = () => { S = { ...S, tries: [], heard: false, opened: false }; render() };
    return;
  }
  title(`${b.to ? `${b.to}, ` : ""}뭐 들었게요?`);
  $("sentence").textContent = S.heard ? `${SOUND[n]} 뭐가 들었을까요? 들었으면 하는 걸로 맞혀도 돼요.` : n ? `${last}? 아직 비밀이에요. 한 번 더 흔들어 보세요.` : mustAsk() ? "보자기를 눌러 보세요. 흔들어도 돼요." : "휴대폰을 흔들거나 보자기를 눌러 보세요.";
  $("ask").innerHTML = S.heard ? `<form class="search" id="guess"><input id="word" aria-label="뭐가 들었을까요?" placeholder="뭐가 들었을까요?" autocomplete="off" maxlength="20" enterkeyhint="done"><button class="main">맞히기</button></form><p id="hint" class="sent" role="status"></p>` : "";
  P.innerHTML = `${mustAsk() && !S.heard ? `<button class="plain wide" id="motion" type="button">휴대폰을 흔들어서 하기</button>` : ""}
  ${n ? `<button class="more" id="stop" type="button">그만 맞히고 풀어 보기</button>` : ""}
  <p class="src">세 번까지 맞힐 수 있어요. 맞힌 말은 이 화면에만 있고, 마지막에 직접 보내야 보낸 사람에게 가요.</p>`;
  bindHow();
  if (n) $("stop").onclick = () => { S.opened = true; render() };
  if (S.heard) $("guess").onsubmit = e => { e.preventDefault(); guessed($("word").value.trim()) };
}
// 흔들고 나면 맞힐 칸이 나온다
function heard() {
  if (S.view !== "box" || S.opened || S.heard) return;
  S.heard = true;
  render();
  $("word").focus({ preventScroll: true });
}
function guessed(word) {
  if (!word) return $("word").focus();
  const say = text => { $("hint").textContent = text; $("word").focus() };
  if (notGift(word)) return say(`「${word}」${josa(word, "은", "는").slice(word.length)} 보자기에 안 들어가요. 물건으로 맞혀 보세요.`);
  if (S.tries.some(x => norm(x) === norm(word))) return say("벌써 말한 거예요. 다른 걸로 맞혀 보세요.");
  const tries = [...S.tries, word];
  S = { ...S, tries, heard: false, opened: tries.length >= TRIES };
  render();
  scrollTo(0, 0);
}

/* ---- 3. 돌아온 답에서 고르기 ---- */
const wordGift = ({ word, by }, told) => ({ ...unknownGift(word), by, link: toldHref(told) });
function renderTold(P) {
  const t = S.told, who = t.to || "받는 사람";
  if (!WORDS) {
    stageThree(t.said.map(word => ({ word })), `맞힌 것: ${t.said.join(", ")}`);
    title("답이 왔어요");
    $("sentence").textContent = `${josa(who, "이", "가")} 맞힌 걸 AI도 말했는지 찾아보고 있어요.`;
    P.innerHTML = `<p class="state">AI 답을 받는 중이에요.</p>`;
    loadWords().then(() => { if (S.view === "told") { render(); autoShake() } }).catch(() => {
      if (S.view !== "told") return;
      $("sentence").textContent = `${josa(who, "이", "가")} 맞힌 것: ${t.said.join(", ")}`;
      P.innerHTML = `<div class="state"><p>AI 답을 받지 못해서 견주지 못했어요. 인터넷 연결을 확인해 주세요.</p><button class="main" id="retry" type="button">다시 불러오기</button></div>`;
      $("retry").onclick = () => render();
    });
    return;
  }
  const list = t.said.map(word => ({ word, ...saidBy(word) })), least = Math.min(...list.map(x => x.by.length));
  const pick = S.choose ?? list.findIndex(x => x.by.length === least), one = list[pick], g = wordGift(one, t);
  stageThree(list, list.map(x => `${x.word}, ${saidNote(x)}`).join(". "));
  title(one.word);
  $("sentence").textContent = one.by.length === 0 ? `${josa(who, "이", "가")} 말했고, AI 6곳은 한 번도 안 말한 선물이에요.`
    : list.length > 1 && pick === list.findIndex(x => x.by.length === least) ? `${josa(who, "이", "가")} 맞힌 건 모두 AI도 말한 선물이에요. 그중 AI가 가장 적게 말한 거예요.`
    : `${josa(who, "이", "가")} 말했고, ${one.via ? `${josa(one.via, "은", "는")} ` : ""}AI ${one.by.length}곳이 말한 선물이에요.`;
  const rows = list.map((x, i) => ({ x, i })).sort((a, b) => a.x.by.length - b.x.by.length);  // 덜 말한 것부터
  const kept = !t.demo && keepTold(t), common = one.by.length >= COMMON && search(one.word);
  P.innerHTML = `<p class="at">${wordsSource()}</p>
  <ul class="alts">${rows.map(({ x, i }) => `<li${i === pick ? ' class="on"' : ""}><button type="button" class="alt" aria-pressed="${i === pick}"><span class="nm">${esc(x.word)}</span>${bars(x)}<span class="kept">${saidNote(x)}</span></button>${i === pick ? doBar(g, common ? `<button class="more" id="less" type="button">덜 뻔한 걸로 바꾸기</button>` : "") : ""}</li>`).join("")}</ul>
  ${kept ? `<p class="src">맞힌 답은 처음 화면에 적어 뒀어요. 다음 선물 때 다시 볼 수 있어요.</p>` : ""}
  <button class="more" id="more" type="button">다른 사람에게도 빈 보자기 보내기</button>`;
  bindDo(g, [], { to: t.to, say: "맞혔어요! 말한 거 기억해 뒀어요.", said: t.said });
  P.querySelectorAll(".alt").forEach((b, n) => b.onclick = () => { S.choose = rows[n].i; render(); lanesOf(Infinity) });
  if ($("less")) $("less").onclick = () => find(one.word);
  $("more").onclick = () => go({ view: "home", gift: null, topic: null });
}
// 돌아온 답은 이 휴대폰(브라우저)에만 적어 둔다
const TOLD = "geugeo-malgo.told";
function toldList() {
  try { return (JSON.parse(localStorage.getItem(TOLD)) || []).filter(x => x && Array.isArray(x.said)) } catch (_) { return [] }
}
function storeTold(list) {
  try { localStorage.setItem(TOLD, JSON.stringify(list)); return true } catch (_) { return false }
}
function keepTold(t) {
  const link = toldHref(t), list = toldList();
  return list.some(x => x.link === link) || storeTold([{ to: t.to, said: t.said, day: ymd(new Date()), link }, ...list].slice(0, 20));
}
function toldSection() {
  const list = toldList();
  return list.length ? `<section class="mine"><h2>돌아온 답</h2><ul>${list.map((x, i) => `<li><b class="who">${esc(x.to || "받는 사람")}</b><span><a href="${esc(toldHref(x))}">${esc(x.said.join(", "))}</a><small>${shortDay(x.day)}에 온 답</small></span><button type="button" data-untold="${i}" aria-label="${esc(x.to || "받는 사람")}의 답 지우기">지우기</button></li>`).join("")}</ul></section>` : "";
}
function bindTold(P) {
  P.querySelectorAll("[data-untold]").forEach(b => b.onclick = () => { storeTold(toldList().filter((_, i) => i !== Number(b.dataset.untold))); render() });
}
