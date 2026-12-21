"use strict";
// 안뻔실 (가제): data/gifts.json(주 1회 GenRank API에서 받아 계산한 값)만 읽는 정적 앱. 키는 여기 없다.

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
const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b) };
const weather = n => n >= 5 ? ["storm", "아주 뻔함"] : n >= COMMON ? ["rain", "뻔함"] : n === RARE ? ["cloudy", "조금 뻔함"] : ["clear", "안 뻔함"];
const inOrder = ms => AIS.map(a => a[0]).filter(m => ms.includes(m));
const sortReasons = rs => [...rs].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

let DATA = null, GIFTS = [], WEEK = "";
let S = { view: "home", gift: null, topic: null, keep: new Set(), pick: 0, word: "", all: false };

/* ---- 데이터 ---- */
async function load() {
  render();
  try {
    const res = await fetch("data/gifts.json", { cache: "no-cache" });
    if (!res.ok) throw new Error(res.status);
    DATA = await res.json();
    GIFTS = DATA.questions.flatMap(q => q.gifts.map((g, i) => ({ ...g, id: `${q.slug}/${i}`, q })));
    if (!GIFTS.length) throw new Error("empty");
    const [y, m, d] = DATA.week.split("-").map(Number);
    WEEK = `${y}년 ${m}월 ${d}일 주`;
    route();
  } catch (e) {
    S.view = "error";
    render();
  }
}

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
    .sort((x, y) => y.kept.length - x.kept.length || x.a.by.length - y.a.by.length || reasonsOf(y.a).length - reasonsOf(x.a).length)
    .slice(0, 6);
}
// 이 질문의 덜 뻔한 선물들이 가진 이유 (고르면 대안이 반드시 나오는 이유)
function findableReasons(g) {
  const out = new Set();
  g.q.gifts.forEach(a => { if (a.by.length <= RARE && a.by.length < g.by.length) Object.keys(a.reasons).forEach(r => out.add(r)) });
  return sortReasons(out);
}

function search(word) {
  const w = norm(word);
  if (w.length < 1) return null;
  const keysOf = g => [g.name, ...g.also_called].map(norm).filter(k => k.length >= 2);
  const best = list => list.sort((x, y) => y.score - x.score || y.g.by.length - x.g.by.length)[0];
  // 1. 입력 안에 선물 이름이 들어 있으면 (「록시땅 핸드크림」 → 록시땅)
  const inside = GIFTS.flatMap(g => keysOf(g).filter(k => w.includes(k)).map(k => ({ g, score: k.length })));
  if (inside.length) return { gift: best(inside).g };
  // 2. 분야 이름이면 (「핸드크림」)
  const q = DATA.questions.find(q => q.topic && (w.includes(norm(q.topic)) || (w.length >= 2 && norm(q.topic).includes(w))));
  if (q) return { topic: q };
  // 3. 선물 이름의 일부면 (「살루트」)
  if (w.length >= 2) {
    const part = GIFTS.flatMap(g => keysOf(g).filter(k => k.includes(w)).map(k => ({ g, score: -k.length })));
    if (part.length) return { gift: best(part).g };
  }
  return null;
}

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
const POS = [[68, 8], [196, 0], [322, 8], [70, 82], [196, 74], [322, 82]];
$("scene").innerHTML = `<ellipse cx="196" cy="306" rx="118" ry="9" fill="#14243A" opacity=".18"/><g id="gift" transform="translate(103 128) scale(.95)"></g>` +
  AIS.map(([k, n], i) => `<g class="cloud" data-ai="${k}" transform="translate(${POS[i][0] - 57} ${POS[i][1]})"><g class="drops">${[20, 38, 56, 74, 92].map((x, j) => `<line x1="${x}" x2="${x - 3}" y1="60" y2="74" style="animation-delay:${-(j * .37 + i * .21) % .9}s"/>`).join("")}</g><path d="M24 62C2 62 2 34 24 33C26 12 54 6 64 22C80 12 96 22 93 36C114 38 112 62 92 62Z"/><text x="57" y="51">${n}</text></g>`).join("");

function stage(g, reasons, on, label) {
  const by = g ? g.by : [], answered = g ? g.q.answered : AIS.map(a => a[0]);
  document.querySelectorAll(".cloud").forEach(c => {
    c.classList.toggle("wet", by.includes(c.dataset.ai));
    c.classList.toggle("off", !answered.includes(c.dataset.ai));
  });
  $("gift").innerHTML = bundle(reasons, on);
  $("scene").setAttribute("aria-label", label);
}
const src = () => `<p class="src">${WEEK} 측정, 출처: <a href="https://www.genrank.com/ko-kr">GenRank.com</a><br>뻔함은 AI 추천이 한 선물에 몰린 정도예요. 이유는 AI 답변에서 뽑았어요. 실제 판매량이나 품질 순위가 아니에요.</p>`;

/* ---- 화면 ---- */
function weekList(list) {
  return `<ul class="week">${list.map(x => `<li><button type="button" data-g="${esc(x.id)}"><span class="w">${weather(x.by.length)[1].replace(" ", "&nbsp;")}</span><span><span class="nm">${esc(x.name)}</span><span class="tp">${esc(x.q.topic)} · AI ${x.by.length}곳</span></span><span class="ch">${change(x).replace("지난주보다 ", "")}</span></button></li>`).join("")}</ul>`;
}
function bindList(P) {
  P.querySelectorAll("[data-g]").forEach(b => b.onclick = () => open(GIFTS.find(x => x.id === b.dataset.g)));
}
function searchForm(value) {
  return `<form class="search" id="f" role="search"><input id="q" aria-label="사려던 선물" placeholder="예: 록시땅 핸드크림" value="${esc(value)}" autocomplete="off" maxlength="40"><button class="main">바꿔 보기</button></form>`;
}
function bindSearch() {
  $("f").onsubmit = e => {
    e.preventDefault();
    const w = $("q").value.trim();
    if (!w) return $("q").focus();
    const hit = search(w);
    if (!hit) return go({ view: "none", word: w });
    hit.gift ? open(hit.gift) : go({ view: "topic", topic: hit.topic });
  };
}

function render() {
  const g = S.gift, sky = $("sky"), P = $("panel");
  $("app").className = S.view;
  $("back").hidden = ["home", "loading", "error"].includes(S.view);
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

  if (S.view === "home" || S.view === "none") {
    sky.dataset.w = "clear";
    stage(null, [], new Set(), "구름 여섯 개. 구름 하나가 AI 한 곳");
    const none = S.view === "none";
    $("verdict").textContent = none ? "기록 없음" : "안 뻔한데 실용적인 선물";
    $("sentence").textContent = none ? `AI 6곳의 이번 주 선물 답변에서 ${josa(S.word, "을", "를")} 찾지 못했어요.` : "다들 사는 선물의 좋은 점은 살리고, 덜 뻔한 선물로 바꿔 드려요.";
    const common = GIFTS.filter(x => x.by.length >= COMMON).sort((a, b) => b.by.length - a.by.length || a.name.localeCompare(b.name, "ko"));
    const shown = S.all ? common : common.slice(0, 8);
    P.innerHTML = `${searchForm(none ? S.word : "")}
    ${none ? `<h2>브랜드 이름만 넣거나, 분야에서 골라 보세요</h2><p class="hint">예: 「록시땅」, 「위스키」</p>` : ""}
    <h2>${none ? "분야" : "분야별로 보기"}</h2><p class="hint">선물 질문 ${DATA.questions.length}개에 AI 6곳이 한 답을 모았어요.</p>
    <ul class="topics">${DATA.questions.map(q => `<li><button type="button" data-t="${esc(q.slug)}">${esc(q.topic)}</button></li>`).join("")}</ul>
    <h2>이번 주 뻔한 선물</h2><p class="hint">AI 여러 곳이 똑같이 추천할수록 뻔해요. 눌러서 바꿔 보세요.</p>
    ${weekList(shown)}${!S.all && common.length > shown.length ? `<button class="more" id="all" type="button">${common.length}개 전부 보기</button>` : ""}${src()}`;
    bindSearch(); bindList(P);
    P.querySelectorAll("[data-t]").forEach(b => b.onclick = () => go({ view: "topic", topic: DATA.questions.find(q => q.slug === b.dataset.t) }));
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
    <p class="sub">${common.length ? "덜 뻔한 선물" : "AI가 추천한 선물"} ${rare.length}개</p>${weekList(rare.slice(0, 12))}${src()}`;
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
    const diff = g.by.length ? `<p class="diff">추천한 곳: ${inOrder(g.by).map(m => `<span>${esc(AI_NAME[m])}</span>`).join(", ")}${missing.length ? `<br>추천 안 한 곳: ${missing.map(n => `<span>${esc(n)}</span>`).join(", ")}` : ""}</p>` : "";
    const row = (r, has) => {
      const qs = g.reasons[r] || [];
      const say = qs.length ? `${esc(AI_NAME[qs[0].ai] || "")} “${esc(qs[0].quote)}”${qs.length > 1 ? ` 외 ${qs.length - 1}곳` : ""}` : "AI가 이 선물에 대해선 말하지 않은 이유예요.";
      return `<label class="${has ? "" : "add"}" style="--c:${COLOR[r]}"><span class="sw"></span><span><b>${esc(r)}</b><small>${say}</small></span>${rare ? "" : `<input type="checkbox" value="${esc(r)}" ${S.keep.has(r) ? "checked" : ""}>`}</label>`;
    };
    if (rare) {
      P.innerHTML = `<h2>${g.by.length < RARE ? "이미 안 뻔한 선물이에요" : "이 정도면 덜 뻔한 선물이에요"}</h2><p class="hint">AI ${answeredCount(g)}곳 중 ${g.by.length}곳만 추천했어요.${own.length ? " AI가 이 선물을 고른 이유예요." : ""}</p>${diff}
      ${own.length ? `<fieldset class="why">${own.map(r => row(r, true)).join("")}</fieldset>` : `<p>AI가 이 선물을 고른 이유는 따로 말하지 않았어요.</p>`}
      <button class="main wide" id="topic">${esc(g.q.topic)} 분야 더 보기</button>${src()}`;
      $("topic").onclick = () => go({ view: "topic", topic: g.q });
      return;
    }
    const head = own.length ? "다들 이걸 사는 이유" : "AI가 이유는 말하지 않았어요";
    const hint = own.length ? "지키고 싶은 이유만 남기세요. 이 이유를 그대로 가진 안 뻔한 선물을 찾아요." : "이 선물에서 지키고 싶은 점을 골라 주세요. 그 점을 가진 안 뻔한 선물을 찾아요.";
    P.innerHTML = `<h2>${head}</h2><p class="hint">${hint}</p>${diff}
    ${own.length ? `<fieldset class="why">${own.map(r => row(r, true)).join("")}</fieldset>` : ""}
    ${extra.length ? `<p class="sub">${own.length ? "다른 이유로 찾을 수도 있어요" : "고를 수 있는 이유"}</p><fieldset class="why">${extra.map(r => row(r, false)).join("")}</fieldset>` : ""}
    ${!own.length && !extra.length ? `<p>이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요.</p>` : `<button class="main wide" id="next" ${S.keep.size ? "" : "disabled"}></button>`}${src()}`;
    const label = () => { const b = $("next"); if (!b) return; b.disabled = !S.keep.size; b.textContent = S.keep.size ? "안 뻔한 선물 찾기" : "이유를 하나 이상 남겨 주세요" };
    label();
    P.querySelectorAll("input").forEach(i => i.onchange = () => { i.checked ? S.keep.add(i.value) : S.keep.delete(i.value); stage(g, all, S.keep, $("scene").getAttribute("aria-label")); label() });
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
    };
    if (list.length) {
      P.innerHTML = `<h2>안 뻔한데 실용적인 선물</h2><p class="hint">같은 이유는 같은 색 조각이에요. 눌러 보면 비가 그쳐요.</p>
      <div class="alts">${list.map(({ a, kept }) => {
        const q = a.reasons[kept[0]][0];
        return `<button type="button" class="alt"><svg viewBox="4 14 192 176" aria-hidden="true">${bundle(all, new Set(kept))}</svg><span><b>${esc(a.name)}</b><span>지킨 이유: ${esc(kept.join(", "))}<br>AI ${a.by.length}곳만 추천 (${inOrder(a.by).map(m => esc(AI_NAME[m])).join(", ")})</span><span class="q">${esc(AI_NAME[q.ai] || "")} “${esc(q.quote)}”</span></span></button>`;
      }).join("")}</div>
      <button class="main wide" id="cardb">카드로 저장하기</button>${src()}`;
      P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { show(i); remember(true) });
      show(Math.min(S.pick, list.length - 1));
      $("cardb").onclick = () => card(g, list[S.pick].a, list[S.pick].kept, all);
    } else {
      sky.dataset.w = weather(g.by.length)[0];
      const can = findableReasons(g);
      P.innerHTML = `<h2>그 이유를 가진 안 뻔한 선물을 못 찾았어요</h2><p class="hint">${can.length ? "이 이유로는 찾을 수 있어요." : "이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요."}</p>
      ${can.length ? `<div class="switch">${can.map(r => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}
      <button class="main wide" id="re">이유 다시 고르기</button>${src()}`;
      P.querySelectorAll("[data-r]").forEach(b => b.onclick = () => go({ keep: new Set([b.dataset.r]), pick: 0 }));
      $("re").onclick = () => go({ view: "forecast" });
    }
  }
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
  const text = [g.name, a.name, "대신 안뻔실 실용적인 선물 지킨 이유 뻔함 곳 중 추천 측정 출처 판매량 품질 순위 아니에요 몰린 정도", kept.join(","), WEEK, q0 ? q0.quote : "", ...AIS.map(x => x[1])].join(" ");
  await Promise.all([
    document.fonts.load(`700 100px "Bagel Fat One"`, text),
    document.fonts.load(`600 30px "IBM Plex Sans KR"`, text),
    document.fonts.load(`400 30px "IBM Plex Sans KR"`, text),
  ]).catch(() => {});
  const W = 1080, H = 1350, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const x = c.getContext("2d"), L = 72, MW = W - L * 2;
  const DISPLAY = `"Bagel Fat One","Malgun Gothic",sans-serif`, BODYF = `"IBM Plex Sans KR","Malgun Gothic",sans-serif`;
  x.fillStyle = SKY[weather(a.by.length)[0]]; x.fillRect(0, 0, W, H);
  x.fillStyle = INK;
  x.font = `600 28px ${BODYF}`; x.fillText("안뻔실 · 안 뻔한데 실용적인 선물", L, 96);
  let y = 190;
  x.font = `700 56px ${DISPLAY}`;
  for (const l of wrap(x, `${g.name} 대신`, MW, 2)) { x.fillText(l, L, y); y += 70 }
  y += 22;
  x.font = `700 96px ${DISPLAY}`;
  for (const l of wrap(x, a.name, MW, 2)) { x.fillText(l, L, y); y += 106 }
  y += 4;
  const row = (gift) => {
    x.font = `600 28px ${BODYF}`; x.fillStyle = INK;
    x.fillText(`${gift.name.length > 22 ? gift.name.slice(0, 21) + "…" : gift.name}  ${weather(gift.by.length)[1]} · AI ${gift.q.answered.length}곳 중 ${gift.by.length}곳 추천`, L, y);
    y = pills(x, y + 18, gift.by, gift.q.answered) + 34;
  };
  row(g); row(a);
  const img = await svgImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 14 192 176" width="420" height="385">${bundle(all, new Set(kept))}</svg>`);
  x.drawImage(img, (W - 420) / 2, y - 6, 420, 385);
  y += 400;
  x.fillStyle = INK; x.font = `600 38px ${BODYF}`;
  x.fillText(`지킨 이유: ${kept.join(", ")}`, L, y);
  y += 54;
  const q = a.reasons[kept[0]] && a.reasons[kept[0]][0];
  if (q) {
    x.font = `400 27px ${BODYF}`;
    for (const l of wrap(x, `${AI_NAME[q.ai] || ""} “${q.quote}”`, MW, 2)) { x.fillText(l, L, y); y += 40 }
  }
  x.font = `400 22px ${BODYF}`; x.fillStyle = "#33465E";
  x.fillText(`${WEEK} 측정, 출처: GenRank.com. 뻔함은 AI 추천이 몰린 정도예요. 판매량·품질 순위가 아니에요.`, L, H - 58, MW);
  return c;
}
const fileName = (g, a) => `안뻔실-${g.name}-대신-${a.name}.png`.replace(/[\\/:*?"<>|\s]+/g, "-");
function toast(text) { const t = $("say-toast"); if (t) t.textContent = text }

async function card(g, a, kept, all) {
  const d = $("dlg");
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
    if (navigator.share) return await navigator.share({ title: "안뻔실", text, url });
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

/* ---- 이동: 화면 상태를 주소 # 뒤에 남겨 뒤로 가기와 공유 링크가 되게 한다 ---- */
function hashOf(s) {
  const p = new URLSearchParams();
  if (s.view === "topic" && s.topic) p.set("t", s.topic.slug);
  if ((s.view === "forecast" || s.view === "alts") && s.gift) {
    p.set("q", s.gift.q.slug); p.set("g", s.gift.name);
    if (s.view === "alts") {
      p.set("k", [...s.keep].join(","));
      const list = alternatives(s.gift, s.keep);
      if (list[s.pick]) p.set("a", list[s.pick].a.name);
    }
  }
  if (s.view === "none") p.set("s", s.word);
  const h = p.toString();
  return h ? "#" + h : "";
}
function remember(replace) {
  const h = hashOf(S);
  if (h === location.hash) return;
  history[replace ? "replaceState" : "pushState"](null, "", h || location.pathname + location.search);
}
function go(n) { S = { ...S, ...n }; render(); remember(false); scrollTo(0, 0) }
function open(g) {
  const keep = new Set(reasonsOf(g));
  go({ view: "forecast", gift: g, keep, pick: 0 });
}
function route() {
  const p = new URLSearchParams(location.hash.slice(1));
  const base = { view: "home", gift: null, topic: null, pick: 0 };
  if (p.get("t")) {
    const topic = DATA.questions.find(q => q.slug === p.get("t"));
    S = { ...S, ...base, ...(topic ? { view: "topic", topic } : {}) };
  } else if (p.get("g")) {
    const gift = GIFTS.find(x => x.q.slug === p.get("q") && x.name === p.get("g")) || GIFTS.find(x => x.name === p.get("g"));
    if (!gift) S = { ...S, ...base, view: "none", word: p.get("g") };
    else if (p.get("k")) {
      const keep = new Set(p.get("k").split(",").filter(r => COLOR[r]));
      const pick = Math.max(0, alternatives(gift, keep).findIndex(x => x.a.name === p.get("a")));
      S = { ...S, ...base, view: "alts", gift, keep, pick };
    } else S = { ...S, ...base, view: "forecast", gift, keep: new Set(reasonsOf(gift)) };
  } else if (p.get("s")) S = { ...S, ...base, view: "none", word: p.get("s") };
  else S = { ...S, ...base };
  render();
}
addEventListener("popstate", () => { if (DATA) { route(); scrollTo(0, 0) } });
$("back").onclick = () => go({ view: "home", gift: null, topic: null });
load();
