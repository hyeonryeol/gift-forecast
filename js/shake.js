"use strict";
/* ---- 흔들어 맞히기 ----
   선물을 보자기에 싸고 흔들면 AI 6곳이 안에 든 것을 하나씩 대 본다. 지어낸 말이 아니라,
   그 AI가 GenRank.com 질문에 답하면서 선물을 말한 순서 그대로다 (data/gifts.json의 guesses).
   맞힌 AI의 칸은 어두워진다. 흔들자마자 여러 칸이 어두워지면 그만큼 뻔한 선물이다. */

// 보자기: 남긴 이유마다 조각 색이 다르다
const BODY = "M22 90Q100 66 178 90L187 168Q187 183 171 184L29 184Q13 183 13 168Z";
const CELLS = ["0,60 74,60 72,106 0,103", "74,60 119,60 121,107 72,106", "119,60 200,60 200,110 121,107", "0,103 44,104 45,148 0,146", "44,104 121,107 122,151 45,148", "121,107 157,108 159,152 122,151", "157,108 200,110 200,153 159,152", "0,146 45,148 92,150 93,190 0,190", "92,150 200,153 200,190 93,190"];
const EMPTY = "#fff", SEAM = "#CBD9E1";  // 빈 조각은 흰 천, 이은 자리는 옅은 실
let uid = 0;
function bundle(reasons, on) {
  const id = "b" + (++uid);
  const color = r => r && on.has(r) ? COLOR[r] : EMPTY;
  const fill = i => color(reasons[(reasons.length === 3 ? i + Math.floor(i / 3) : i) % reasons.length]);
  const k = color(reasons.find(r => on.has(r)));
  // 상자는 천에 가려 있다가 보자기를 풀면 보인다
  return `<g class="inside" stroke="${INK}" stroke-width="3" stroke-linejoin="round"><path fill="#fff" d="M52 116H148V181H52Z"/><path fill="${k}" d="M46 96H154V117H46Z"/></g><clipPath id="${id}"><path d="${BODY}"/></clipPath><g class="cloak"><g clip-path="url(#${id})" stroke="${SEAM}" stroke-width="2">${CELLS.map((c, i) => `<polygon class="patch" points="${c}" fill="${fill(i)}"/>`).join("")}</g></g>
  <g class="knot" stroke="${SEAM}" stroke-width="2" stroke-linejoin="round"><path class="patch" fill="${k}" d="M94 77C66 75 38 59 27 26C61 24 92 44 100 70Z"/><path class="patch" fill="${k}" d="M106 77C132 74 158 60 173 21C139 22 108 43 100 70Z"/><path class="patch" fill="${k}" d="M85 68Q100 58 115 67Q121 84 101 89Q79 85 85 68Z"/></g>`;
}

const plain = name => name.replace(/\s*\(.*?\)/g, "").trim() || name;  // 칸이 좁아 「(향)」 같은 덧붙임은 뺀다
// 이 AI가 선물 이름을 말한 순서, 그리고 이 선물은 그중 몇 번째인지 (말하지 않았으면 0)
const namesBy = (q, ai) => ((q.guesses || {})[ai] || []).map(i => plain(q.gifts[i].name));
const placeOf = (g, ai) => ((g.q.guesses || {})[ai] || []).indexOf(g.n) + 1;
const nth = n => n === 1 ? "맨 먼저" : `${n}번째로`;
// 몇 번 흔들어야 맞힐 AI가 다 맞히나
const lastTry = g => Math.max(...AIS.map(([ai]) => placeOf(g, ai)));
const howFast = g => lastTry(g) === 1 ? "모두 한 번에요." : `늦어도 ${lastTry(g)}번 만에요.`;
const shakesFor = g => Math.max(3, lastTry(g));

// round번 흔들었을 때 AI 한 곳의 칸에 적을 말. 끝까지 흔들었으면 맞혔는지, 아니면 맨 먼저 댄 선물
function tryOf(g, ai, round = Infinity) {
  if (!g || !g.q.answered.includes(ai)) return { off: !!g && !!g.q.slug, text: "", note: "" };
  const place = placeOf(g, ai), names = namesBy(g.q, ai);
  // 받는 사람이 푸는 화면에서는 맞힌 AI도 이름을 말하지 않는다
  if (place && place <= round) return { hit: true, text: S.view === "wrapped" && !S.opened ? "쉿!" : plain(g.name), note: place === 1 ? "한 번에" : `${place}번 만에` };
  if (round >= shakesFor(g)) return { text: names[0] ? `${names[0]}?` : "", note: "못 맞힘" };
  return { text: names[round - 1] ? `${names[round - 1]}?` : "…", note: "" };
}

/* ---- 그림 한 장: AI마다 세로 칸 하나, 가운데 보자기 ---- */
// 카톡 칸은 카카오톡 선물하기 교환권 순위에 있는 선물(스타벅스 기프티콘)에서만 나온다
if (!$("scene").innerHTML.trim()) $("scene").innerHTML = AIS.map(([k, n]) => `<div class="lane" data-ai="${k}"><b>${n.replace(/ (?=[^ ]+$)/, "<br>")}</b><p class="try"></p></div>`).join("") + `${["첫 번째", "두 번째", "세 번째"].map((n, i) => `<div class="lane-guess" data-n="${i}"><b>${n}</b><p class="try"></p></div>`).join("")}<div class="lane-kakao" id="kakao"><b>카톡<br>선물하기</b></div><button id="box" type="button" aria-label="보자기 흔들기"><svg id="gift" viewBox="4 14 192 176" preserveAspectRatio="xMidYMax" aria-hidden="true"></svg></button>`;

let inside = null, three = null, round = 0, timer = 0, busy = false, quietUntil = 0, reveal = null;
function lanes(n) {
  document.querySelectorAll(".lane").forEach(c => {
    const t = tryOf(inside, c.dataset.ai, n);
    c.classList.toggle("hit", !!t.hit);
    c.classList.toggle("off", !!t.off);
    c.querySelector(".try").innerHTML = `${esc(t.text)}${t.note ? `<small>${t.note}</small>` : ""}`;
  });
}
// 주는 사람이 떠올린 세 가지, 또는 받는 사람이 맞힌 세 가지. AI도 말한 것은 어두워지고, AI가 안 말한 것만 밝게 남는다
function lanesOf(n) {
  document.querySelectorAll(".lane-guess").forEach(c => {
    const i = Number(c.dataset.n), x = (three || [])[i], known = !!x && !!x.by && i < n;
    const note = known ? saidNote(x) : x && x.note;
    c.classList.toggle("hit", known ? x.by.length > 0 : !!x && !!x.hit);
    c.querySelector(".try").innerHTML = x ? `${esc(x.word)}${note ? `<small>${esc(note)}</small>` : ""}` : "";
  });
}
function stageThree(list, label) {
  stopShake();
  inside = null; three = list;
  $("app").classList.toggle("three", true);
  lanesOf(Infinity);
  $("gift").innerHTML = bundle([], new Set());
  $("scene").setAttribute("aria-label", label);
}
// 긴 선물 이름은 제목을 작게
function title(text) { $("verdict").textContent = text; $("verdict").classList.toggle("long", text.length > 9) }
function stage(g, reasons, on, label, kakao = false) {
  stopShake();
  inside = g; three = null;
  $("app").classList.toggle("three", false);
  lanes(Infinity);
  $("kakao").classList.toggle("hit", kakao);
  $("gift").innerHTML = bundle(reasons, on);
  $("scene").setAttribute("aria-label", label);
}
const picture = g => `${g.name}: AI ${answeredCount(g)}곳 중 ${g.by.length}곳이 맞힘`;

function stopShake() {
  clearTimeout(timer);
  busy = false;
  $("app").classList.toggle("shaking", false);
  if (reveal) { const done = reveal; reveal = null; done() }
}
// 한 번 흔들면 끝까지 대 본다. 흔드는 중에 또 흔들면 다음 답으로 바로 넘어간다
function shake() {
  if (!busy) {
    if (Date.now() < quietUntil) return;
    busy = true; round = 0;
    $("app").classList.toggle("shaking", true);
    if (S.view === "forecast") {  // 다 흔들 때까지 결과를 숨긴다
      const said = $("verdict").textContent;
      title("흔드는 중");
      reveal = () => title(said);
    }
    if (S.view === "result" && WORDS) {
      const said = $("verdict").textContent;
      title("견주는 중");
      reveal = () => title(said);
    }
    if (S.view === "recall") reveal = draw;
    if (S.view === "wrapped" && S.wrap.own) reveal = heard;
  }
  step();
}
function step() {
  clearTimeout(timer);
  const end = inside ? shakesFor(inside) : three && three.some(x => x.by) ? TRIES + 1 : 2;
  round++;
  if (three) lanesOf(round >= end ? Infinity : round - 1);
  if (inside) lanes(round >= end ? Infinity : round);
  if (round < end) { timer = setTimeout(step, Math.max(170, Math.min(three ? 620 : 480, 3000 / end))); return }
  timer = setTimeout(() => { stopShake(); quietUntil = Date.now() + 900 }, 420);
}
const calm = () => typeof matchMedia !== "function" || matchMedia("(prefers-reduced-motion:reduce)").matches;
// 화면이 바뀌면 한 번은 저절로 흔든다 (움직임을 줄인 기기에서는 결과만 보여 준다)
function autoShake() { if (!calm()) { quietUntil = 0; shake() } else if (S.view === "recall") draw() }
// 저절로 흔들 화면인가. 받는 사람이 맞히는 화면은 직접 흔들 때까지 기다린다
function greets() {
  if (S.view === "wrapped") return !S.wrap.own;
  if (S.view === "result") return !!WORDS;
  if (S.view === "recall") return !S.recall.turns.length && !S.recall.q;
  return ["forecast", "alts", "similar", "stranger"].includes(S.view);
}

/* ---- 휴대폰을 흔들면 보자기도 흔들린다 ---- */
let lastJolt = 0, felt = false;  // felt: 움직임 값이 실제로 들어오는 기기인가
function onMotion(e) {
  const a = e.acceleration, g = e.accelerationIncludingGravity;
  if (!felt && ((a && a.x !== null) || (g && g.x !== null))) { felt = true; if ($("motion")) $("motion").remove() }
  const force = a && a.x !== null ? Math.hypot(a.x, a.y, a.z) : g && g.x !== null ? Math.abs(Math.hypot(g.x, g.y, g.z) - 9.8) : 0;
  if (force < 13 || Date.now() - lastJolt < 240 || $("dlg").open) return;
  lastJolt = Date.now();
  if (navigator.vibrate) navigator.vibrate(25);
  S.view === "home" && DATA ? start() : shake();
}
addEventListener("devicemotion", onMotion);
// 아이폰은 움직임을 읽어도 되는지 한 번 물어봐야 해서 단추를 따로 둔다
const mustAsk = () => !felt && typeof DeviceMotionEvent !== "undefined" && typeof DeviceMotionEvent.requestPermission === "function" && matchMedia("(pointer:coarse)").matches;
async function askMotion() {
  try {
    if (await DeviceMotionEvent.requestPermission() === "granted") { if ($("motion")) $("motion").outerHTML = "<span>이제 휴대폰을 흔들어 보세요.</span>"; return }
  } catch (_) { /* 거절과 같게 본다 */ }
  const b = $("motion");
  if (b) b.outerHTML = "<span>지금은 휴대폰 움직임을 쓸 수 없어요. 보자기를 눌러 주세요.</span>";
}
$("box").onclick = () => { if (S.view === "home" && DATA) return start(); quietUntil = 0; shake() };
