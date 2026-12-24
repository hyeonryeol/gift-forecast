"use strict";
/* ---- 보자기에 싸서 보내기 ----
   받는 사람이 링크를 열면 보자기에 싸인 선물이 나온다. 흔들면 AI 6곳이 맞혀 보고, 풀면 선물과 한마디가 보인다.
   내용은 모두 링크의 # 뒤에 들어 있어서 어떤 서버에도 가지 않는다. */
const pack = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const cut = (v, n) => String(v || "").slice(0, n);
function decode(text) {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))) || null } catch (_) { return null }
}
// 받는 사람이 맞힌 말 세 가지까지
const words3 = v => (Array.isArray(v) ? v : []).map(x => cut(x, 20).trim()).filter(Boolean).slice(0, 3);
function unpack(text) {
  const o = decode(text), said = o ? words3(o.g) : [];
  return !o || !o.n ? null : { q: cut(o.q, 80), n: cut(o.n, 60), to: cut(o.to, 12), say: cut(o.say, 80), k: (Array.isArray(o.k) ? o.k : []).map(i => ORDER[i]).filter(Boolean), ...(said.length ? { said } : {}) };
}
// 그사이 주가 바뀌어 기록에서 빠진 선물도 풀 수는 있어야 한다
const wrappedGift = w => GIFTS.find(g => g.q.slug === w.q && g.name === w.n) || unknownGift(w.n);
const wrapHref = w => `${encodeURI(ROOT)}gift/#w=${pack({ q: w.q, n: w.n, to: w.to, say: w.say, k: w.k.map(r => ORDER.indexOf(r)), g: w.said })}`;

function renderWrapped(P) {
  const w = S.wrap, g = wrappedGift(w), hits = g.by.length;
  // 맞힌 답에서 고른 선물이면 AI 대신 받는 사람이 맞힌 세 가지를 보여 주고, 풀면 맞힌 칸이 어두워진다
  if (w.said) stageThree(w.said.map(word => S.opened && norm(word) === norm(w.n) ? { word, hit: true, note: "맞혔어요!" } : { word }), `보자기에 싸인 선물. 맞힌 것: ${w.said.join(", ")}`);
  else stage(g, w.k.length ? w.k : ["무난함"], new Set(w.k), "보자기에 싸인 선물");
  if (S.opened) $("app").classList.toggle("opened", true);
  if (!S.opened) {
    title(w.to ? `${w.to}에게 온 선물` : "선물이 왔어요");
    $("sentence").textContent = w.said ? "말한 것 중 하나가 들었어요. 흔들어 보고 풀어 보세요." : "풀기 전에 흔들어 보세요. AI 6곳이 뭐가 들었는지 맞혀 볼게요.";
    P.innerHTML = `${g.unknown ? "" : `<p>${hits ? `AI ${answeredCount(g)}곳 중 ${only(hits)} 눈치챘어요.` : "눈치챈 AI가 없어요."}</p>`}<button class="main wide" id="untie" type="button">보자기 풀기</button>${g.unknown ? "" : how(g.q)}`;
    $("untie").onclick = () => { S.opened = true; render() };
    bindHow();
    return;
  }
  title(g.name);
  $("sentence").textContent = w.say ? `“${w.say}”` : "당신을 생각하며 고른 선물이에요.";
  P.innerHTML = `${g.unknown ? "" : `<p>${esc(giftsOf(g.q.topic))}로 AI ${answeredCount(g)}곳 중 ${only(hits)} 말한 선물이에요.</p>`}
  ${w.k.length ? `<h2>이런 점을 보고 골랐대요</h2><div class="why plainly">${w.k.map(r => { const h = (g.reasons[r] || [])[0]; return `<label style="${dye(r)}"><span><b>${esc(r)}</b>${h ? `<small>${esc(AI_NAME[h.ai] || "")} “${esc(h.quote)}”</small>` : ""}</span></label>` }).join("")}</div>` : ""}
  <a class="main wide" id="mine" href="${esc(ROOT)}">나도 덜 뻔한 선물 찾기</a>${g.unknown ? "" : at(g.q, g)}`;
  $("mine").onclick = e => here(e) && go({ view: "home", gift: null, topic: null });
}

function askWrap(g, kept, first = {}) {
  const d = $("dlg");
  d.setAttribute("aria-label", "보자기에 싸서 보내기");
  d.innerHTML = `<div class="when"><div class="top"><h2>${esc(g.name)}, 보자기에 쌀게요</h2><button id="x" type="button">닫기</button></div>
  <p class="why-wrap">받는 분이 링크를 열어 흔들고 풀어 보는 쪽지예요. 선물은 따로 준비해 주세요.</p>
  <label class="line"><span>받는 분</span><input id="to" maxlength="12" placeholder="예: 엄마" autocomplete="off" value="${esc(first.to || "")}"></label>
  <label class="line tall"><span>한마디</span><textarea id="say" maxlength="80" rows="3">${esc(first.say || "다들 주는 선물 말고, 따로 골라 봤어요.")}</textarea></label>
  <button class="main wide" id="post" type="button">링크 보내기</button>
  <button class="more" id="peek" type="button">받는 화면 먼저 보기</button><p id="say-toast" role="status"></p></div>`;
  const now = () => ({ q: g.q.slug, n: g.name, to: $("to").value.trim(), say: $("say").value.trim(), k: kept, ...(first.said ? { said: first.said } : {}) });
  $("post").onclick = () => {
    const w = now();
    pass({ title: NAME, text: `${w.to ? `${w.to}, ` : ""}선물이 왔어요. 풀기 전에 흔들어 보세요.`, url: new URL(wrapHref(w), location.href).href }, "링크를 복사했어요. 붙여 넣어 보내 주세요.");
  };
  $("peek").onclick = () => { const w = now(); d.close(); go({ view: "wrapped", wrap: w, opened: false }) };
  $("x").onclick = () => d.close();
  d.showModal();
}
