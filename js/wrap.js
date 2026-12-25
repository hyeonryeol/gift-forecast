"use strict";
/* ---- 보자기에 싸서 보내기 ----
   받는 사람이 링크를 열면 보자기에 싸인 선물이 나온다. 흔들면 AI 6곳이 맞혀 보고, 풀면 선물과 한마디가 보인다.
   내용은 모두 링크의 # 뒤에 들어 있어서 어떤 서버에도 가지 않는다. */
const pack = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const cut = (v, n) => String(v || "").slice(0, n);
function decode(text) {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))) || null } catch (_) { return null }
}
function unpack(text) {
  const o = decode(text);
  return !o || !o.n ? null : {
    q: cut(o.q, 80), n: cut(o.n, 60), to: cut(o.to, 12), say: cut(o.say, 80), k: (Array.isArray(o.k) ? o.k : []).map(i => ORDER[i]).filter(Boolean),
    ...(o.o ? { own: true } : {}), ...(o.x ? { none: true } : {}),
  };
}
// 그사이 주가 바뀌어 기록에서 빠진 선물도 풀 수는 있어야 한다
const wrappedGift = w => GIFTS.find(g => g.q.slug === w.q && g.name === w.n) || unknownGift(w.n);
const wrapHref = w => `${encodeURI(ROOT)}gift/#w=${pack({ q: w.q, n: w.n, to: w.to, say: w.say, k: w.k.map(r => ORDER.indexOf(r)), ...(w.own ? { o: 1 } : {}), ...(w.none ? { x: 1 } : {}) })}`;

function renderWrapped(P) {
  const w = S.wrap, g = wrappedGift(w), hits = g.by.length;
  if (w.own) stageThree(S.tries.map(word => rightGuess(word, w.n) ? { word, hit: true, note: "맞혔어요!" } : { word, note: "아니에요" }), `보자기에 싸인 선물${S.tries.length ? `. 맞혀 본 것: ${S.tries.join(", ")}` : ""}`);
  else stage(g, w.k.length ? w.k : ["무난함"], new Set(w.k), "보자기에 싸인 선물");
  if (S.opened) $("app").classList.toggle("opened", true);
  if (!S.opened) {
    title(w.to ? `${w.to}에게 온 선물` : "선물이 왔어요");
    if (w.own) return renderGuess(P);
    $("sentence").textContent = "풀기 전에 흔들어 보세요. AI 6곳이 뭐가 들었는지 맞혀 볼게요.";
    P.innerHTML = `${g.unknown ? "" : `<p>${hits ? `AI ${answeredCount(g)}곳 중 ${only(hits)} 눈치챘어요.` : "눈치챈 AI가 없어요."}</p>`}<button class="main wide" id="untie" type="button">보자기 풀기</button>${g.unknown ? "" : how(g.q)}`;
    $("untie").onclick = () => { S.opened = true; render() };
    bindHow();
    return;
  }
  title(g.name);
  $("sentence").textContent = w.say ? `“${w.say}”` : "당신을 생각하며 고른 선물이에요.";
  P.innerHTML = `${w.none ? `<p>AI 6곳한테 선물을 물어선 안 나온 선물이에요.</p>${askedList()}` : ""}${g.unknown ? "" : `<p>${esc(giftsOf(g.q.topic))}로 AI ${answeredCount(g)}곳 중 ${only(hits)} 말한 선물이에요.</p>`}
  ${w.k.length ? `<h2>이런 점을 보고 골랐대요</h2><div class="why plainly">${w.k.map(r => { const h = (g.reasons[r] || [])[0]; return `<label style="${dye(r)}"><span><b>${esc(r)}</b>${h ? `<small>${esc(AI_NAME[h.ai] || "")} “${esc(h.quote)}”</small>` : ""}</span></label>` }).join("")}</div>` : ""}
  <a class="main wide" id="mine" href="${esc(ROOT)}">나도 선물 찾기</a>${g.unknown ? "" : at(g.q, g)}`;
  $("mine").onclick = e => here(e) && go({ view: "home", gift: null, topic: null });
}
// 떠올려서 고른 선물은 AI 대신 받는 사람이 맞힌다. 이미 정한 선물이라 답이 선물을 바꾸지는 않는다
function rightGuess(word, name) {
  const b = norm(thingOf(name)), same = a => a === b || (a.length > 1 && b.endsWith(a)) || (b.length > 1 && a.endsWith(b));
  const a = norm(thingOf(word));
  return !!a && (same(a) || same(a.replace(/요$/, "")));  // 「슬리퍼요」도 맞힌 것이다. 「담요」는 그대로 먼저 견준다
}
function renderGuess(P) {
  const n = S.tries.length, last = S.tries.at(-1);
  $("sentence").textContent = S.heard ? "뭐가 들었을까요?" : n ? `${josa(last, "은", "는")} 아니에요. 한 번 더 흔들어 보세요.` : mustAsk() ? "보자기를 눌러서 맞혀 보세요. 흔들어도 돼요." : "흔들어 보고 뭐가 들었는지 맞혀 보세요.";
  $("ask").innerHTML = S.heard ? `<form class="search" id="guess"><input id="word" aria-label="뭐가 들었을까요?" placeholder="예: 양말" autocomplete="off" maxlength="20" enterkeyhint="done"><button class="main">맞히기</button></form>` : "";
  P.innerHTML = `${mustAsk() && !S.heard ? `<button class="plain wide" id="motion" type="button">휴대폰을 흔들어서 하기</button>` : ""}
  <button class="plain wide" id="untie" type="button">그냥 풀기</button><p class="src">세 번까지 맞힐 수 있어요.</p>`;
  bindHow();
  $("untie").onclick = () => { S.opened = true; render() };
  if (S.heard) $("guess").onsubmit = e => {
    e.preventDefault();
    const word = $("word").value.trim();
    if (!word) return $("word").focus();
    const tries = [...S.tries, word];
    S = { ...S, tries, heard: false, opened: tries.length >= TRIES || rightGuess(word, S.wrap.n) };
    render(); scrollTo(0, 0);
  };
}
// 흔들고 나면 맞힐 칸이 나온다
function heard() {
  if (S.view !== "wrapped" || S.opened || S.heard) return;
  S.heard = true;
  render();
  $("word").focus({ preventScroll: true });
}

function askWrap(g, kept, first = {}) {
  const d = $("dlg");
  d.setAttribute("aria-label", "보자기에 싸서 보내기");
  d.innerHTML = `<div class="when"><div class="top"><h2>${esc(g.name)}, 보자기에 쌀게요</h2><button id="x" type="button">닫기</button></div>
  <p class="why-wrap">받는 분이 링크를 열어 흔들고 풀어 보는 쪽지예요. 선물은 따로 준비해 주세요.</p>
  <label class="line"><span>받는 분</span><input id="to" maxlength="12" placeholder="예: 김 대리" autocomplete="off" value="${esc(first.to || "")}"></label>
  <label class="line tall"><span>한마디</span><textarea id="say" maxlength="80" rows="3">${esc(first.say || "다들 주는 선물 말고, 따로 골라 봤어요.")}</textarea></label>
  <button class="main wide" id="post" type="button">링크 보내기</button>
  <button class="more" id="peek" type="button">받는 화면 먼저 보기</button><p id="say-toast" role="status"></p></div>`;
  const now = () => ({ q: g.q.slug, n: g.name, to: $("to").value.trim(), say: $("say").value.trim(), k: kept, ...(first.own ? { own: true } : {}), ...(first.none ? { none: true } : {}) });
  $("post").onclick = () => {
    const w = now();
    pass({ title: NAME, text: `${w.to ? `${w.to}, ` : ""}선물이 왔어요. 풀기 전에 흔들어 보세요.`, url: new URL(wrapHref(w), location.href).href }, "링크를 복사했어요. 붙여 넣어 보내 주세요.");
  };
  $("peek").onclick = () => { const w = now(); d.close(); go({ view: "wrapped", wrap: w, opened: false, tries: [], heard: false }) };
  $("x").onclick = () => d.close();
  d.showModal();
}
