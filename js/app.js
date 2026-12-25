"use strict";
/* ---- 화면 ---- */
// 진짜 링크라서 새 탭으로 여는 클릭은 브라우저에 맡기고, 그냥 누르면 화면만 바꾼다
function here(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return false;
  e.preventDefault();
  return true;
}
// origin: 줄마다 붙일 출처. 질문이 섞인 목록이면 질문, 한 질문 안의 목록이면 그 선물의 GenRank.com 기록
function weekList(list, origin = originRecord) {
  return `<ul class="week sourced">${list.map(x => `<li><a href="${esc(hrefOf({ view: "forecast", gift: x }))}" data-g="${esc(x.id)}"><span class="nm">${esc(x.name)}</span><span class="ch">${moved(x)}</span>${bars(x)}</a>${origin(x)}</li>`).join("")}</ul>`;
}
// 지난주와 달라졌을 때만 적는다
const moved = g => g.q.answered_before.length && g.by.length !== g.before.length ? !g.before.length ? "새로 나옴" : `${g.before.length}곳에서 ${g.by.length}곳` : "";
// 분야마다 제일 뻔한 선물 하나
function topicList() {
  return `<ul class="week sourced">${DATA.questions.map(q => {
    const g = GIFTS.filter(x => x.q === q).sort((a, b) => b.by.length - a.by.length)[0];
    return `<li><a href="${esc(hrefOf({ view: "topic", topic: q }))}" data-t="${esc(q.slug)}"><span class="nm">${esc(q.topic)}</span><span class="ch">${esc(g.name)}</span>${bars(g)}</a>${originLink(q)}</li>`;
  }).join("")}</ul>`;
}
// 처음 화면에 예로 들, 이번 주에 가장 빨리 들키면서 바꿀 선물이 셋 이상 있는 것
const example = () => {
  const list = GIFTS.map(g => ({ g, swaps: alternatives(g, new Set(reasonsOf(g))).length })).filter(x => x.swaps);
  return list.sort((x, y) => (y.swaps > 2) - (x.swaps > 2) || y.g.by.length - x.g.by.length || lastTry(x.g) - lastTry(y.g) || x.g.name.localeCompare(y.g.name, "ko"))[0].g;
};
function bindList(P) {
  P.querySelectorAll("[data-g]").forEach(b => b.onclick = e => here(e) && open(GIFTS.find(x => x.id === b.dataset.g)));
}
function bindTopics(P) {
  P.querySelectorAll("[data-t]").forEach(b => b.onclick = e => here(e) && go({ view: "topic", topic: DATA.questions.find(q => q.slug === b.dataset.t) }));
}
function searchForm(value) {
  return `<form class="search" id="f" role="search"><input id="q" aria-label="사려던 선물" placeholder="예: 스타벅스 기프티콘" value="${esc(value)}" autocomplete="off" maxlength="40"><button class="main">흔들기</button></form>`;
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
  const g = S.gift, P = $("panel");
  $("app").className = S.view;
  $("back").hidden = ["home", "loading", "error"].includes(S.view);
  if (DATA) document.title = meta(S).title;
  if (!DATA && S.view !== "error") {
    P.innerHTML = `<p class="state">이번 주 데이터를 불러오는 중이에요.</p>`;
    return;
  }
  if (S.view === "error") {
    $("ask").innerHTML = "";
    title("불러오지 못했어요");
    $("sentence").textContent = "이번 주 선물 데이터를 받지 못했어요.";
    P.innerHTML = `<div class="state"><p>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p><button class="main" id="retry">다시 불러오기</button></div>`;
    $("retry").onclick = () => { S.view = "home"; DATA = null; load() };
    return;
  }

  const ask = S.view === "none" && !S.from && !voucher(S.word);
  $("ask").innerHTML = ask ? searchForm(S.word) : S.view === "home" ? startForm() : "";
  if (ask) bindSearch();
  if (S.view === "recall") return renderRecall(P);
  if (S.view === "result") return renderResult(P);
  if (S.view === "stranger") return renderStranger(P);
  if (S.view === "wrapped") return renderWrapped(P);
  if (S.view === "none") return renderPick(P);
  if (S.view === "similar") return renderSimilar(P);

  if (S.view === "home") {
    const ex = example(), own = reasonsOf(ex), today = ymd(new Date());
    const sample = example3();
    stageThree(sample, `예시. ${sample.map(x => `${x.word}, ${saidNote(x)}`).join(". ")}`);
    title("AI는 모르는 선물");
    $("sentence").textContent = "흔들면 받는 사람에 대한 질문이 나와요. 세 번 답하면, 그중 AI가 한 번도 안 말한 선물을 골라 드려요.";
    const rose = GIFTS.filter(x => x.by.length >= COMMON && x.q.answered_before.length && x.by.length > x.before.length).sort((a, b) => (b.by.length - b.before.length) - (a.by.length - a.before.length) || b.by.length - a.by.length || a.name.localeCompare(b.name, "ko")).slice(0, 5);
    const swap = alternatives(ex, new Set(own)).slice(0, 3), week = `${WEEK} 측정, 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a>`;
    P.innerHTML = `${recalledSection()}${savedSection(today)}${exampleSection()}
    <section><h2>사려던 선물이 있으면 넣어 보세요</h2><p>흔들면 AI 6곳이 뭐가 들었는지 맞혀 봐요. 다 맞히면 뻔한 선물이에요. <a href="${esc(hrefOf({ view: "forecast", gift: ex }))}" data-g="${esc(ex.id)}">${esc(ex.name)}</a>${josa(ex.name, "은", "는").slice(ex.name.length)} ${ex.by.length}곳이 다 맞혔어요.</p>${searchForm("")}</section>
    ${neverSection()}
    <section><h2>${esc(ex.name)} 대신 이건 어때요?</h2><p>AI 1~2곳만 말했지만, ${esc(josa(ex.name, "을", "를"))} 고르는 이유를 하나 이상 똑같이 가진 선물이에요.</p>${altList(swap, 0)}${at(ex.q, ex)}</section>
    ${comingSection(today)}
    ${orderSection()}
    <section><h2>분야마다 제일 뻔한 선물</h2><p class="src top">${week}</p>${topicList()}</section>
    ${foundSection()}
    ${rose.length ? `<section><h2>지난주보다 뻔해진 선물</h2><p class="src top">${week}</p>${weekList(rose, x => originLink(x.q))}</section>` : ""}${src(DATA.questions)}`;
    bindStart(); bindSearch(); bindRecalled(P); bindTopics(P); bindList(P); bindSaved(P); bindComing(P, today); bindDo(swap[0].a, swap[0].kept);
    P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => go({ view: "alts", gift: ex, keep: new Set(own), pick: i }));
    P.querySelectorAll("[data-asked]").forEach(b => b.onclick = () => { const d = P.querySelector(".sample details"); d.open = !d.open });
    P.querySelectorAll("[data-sample]").forEach(b => b.onclick = e => here(e) && go({ view: "result", result: sampleResult(), choose: null }));
    return;
  }

  if (S.view === "topic") {
    const q = S.topic;
    const list = GIFTS.filter(x => x.q === q).sort((a, b) => b.by.length - a.by.length || a.name.localeCompare(b.name, "ko"));
    const top = list[0];
    stage(top || null, [], new Set(), top ? picture(top) : "맞힌 AI 없음");
    title(q.topic);
    $("sentence").textContent = top ? `제일 뻔한 건 ${top.name}. AI ${answeredCount(top)}곳 중 ${top.by.length}곳이 맞혔어요.` : "이번 주엔 AI가 추천한 선물이 없어요.";
    const common = list.filter(x => x.by.length >= COMMON), rare = list.filter(x => x.by.length < COMMON);
    P.innerHTML = `${how(q)}
    <section><h2>${common.length ? `뻔한 선물 ${common.length}개` : "이번 주엔 뻔한 선물이 없어요"}</h2>${weekList(common)}</section>
    ${endsSection(q)}
    <section><h2>덜 뻔한 선물 ${rare.length}개</h2>${weekList(rare)}</section>${MEANING}`;
    bindList(P); bindHow();
    return;
  }

  if (S.view === "forecast") {
    const own = reasonsOf(g), extra = findableReasons(g).filter(r => !own.includes(r)), all = sortReasons([...own, ...extra]);
    stage(g, all, S.keep, picture(g));
    title(howCommon(g.by.length));
    $("sentence").textContent = `AI ${answeredCount(g)}곳 중 ${only(g.by.length)} ${josa(g.name, "을", "를")} 맞혔어요.${g.by.length > RARE ? ` ${howFast(g)}` : ""} ${change(g)}.`;
    const rare = g.by.length <= RARE;
    const fact = kakaoFact(g), warned = saidOf(g.q).overlap.filter(h => g.by.includes(h.ai)).length;
    const weeks = g.weeks || [], least = Math.min(...weeks), again = gaveNote(g, ymd(new Date()));
    const notes = [
      again,
      weeks.length > 3 && least >= COMMON && `최근 ${weeks.length}주 내내 AI ${least}곳 이상이 말한 선물이에요.`,
      fact && `2026년 카카오톡 선물하기에서 ${esc(fact.fact)}예요. ${kakaoSource()}`,
      !rare && g.q.said && !warned && `추천한 AI ${g.by.length}곳 중 남들과 겹칠 수 있다고 알려 준 곳은 없어요.`,
    ].filter(Boolean).map(t => `<p class="note">${t}</p>`).join("");
    const row = r => {
      const qs = g.reasons[r] || [];
      const say = qs.length ? `${esc(AI_NAME[qs[0].ai] || "")} “${esc(qs[0].quote)}”${qs.length > 1 ? ` 외 ${qs.length - 1}곳` : ""}` : "";
      return `<label style="${dye(r)}"><span><b>${esc(r)}</b>${say ? `<small>${say}</small>` : ""}</span>${rare ? "" : `<input type="checkbox" value="${esc(r)}" ${S.keep.has(r) ? "checked" : ""}>`}</label>`;
    };
    if (rare) {
      const other = GIFTS.filter(x => x.q !== g.q && x.by.length >= COMMON && namesOf(x).some(n => namesOf(g).includes(n))).sort((a, b) => b.by.length - a.by.length)[0];
      P.innerHTML = `${how(g.q, g)}
      ${own.length ? `<h2>AI가 고른 이유</h2><div class="why plainly">${own.map(row).join("")}</div>` : `<p>AI가 고른 이유는 따로 말하지 않았어요.</p>`}
      ${other ? `<p class="note">${esc(other.q.topic)} 질문에선 뻔해요. <a id="other" href="${esc(hrefOf({ view: "forecast", gift: other }))}">AI ${other.by.length}곳이 추천했어요</a></p>` : ""}${notes}
      ${doBar(g, `<a class="more" id="topic" href="${esc(hrefOf({ view: "topic", topic: g.q }))}">${esc(g.q.topic)} 더 보기</a>`)}${MEANING}`;
      bindDo(g, own); bindHow();
      if (other) $("other").onclick = e => here(e) && open(other);
      $("topic").onclick = e => here(e) && go({ view: "topic", topic: g.q });
      return;
    }
    P.innerHTML = `${how(g.q, g)}
    ${own.length ? `<h2>지키고 싶은 이유만 남기세요</h2><fieldset class="why">${own.map(row).join("")}</fieldset>` : ""}
    ${extra.length ? `<h2>${own.length ? "AI가 말하지 않은 이유로도 찾을 수 있어요" : "AI가 이유는 말하지 않았어요. 어떤 점을 지킬까요?"}</h2><fieldset class="why">${extra.map(row).join("")}</fieldset>` : ""}
    ${!own.length && !extra.length ? `<p>이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요.</p>` : `<button class="main wide" id="next" ${S.keep.size ? "" : "disabled"}>안 뻔한 선물 찾기</button>`}
    ${notes}${MEANING}`;
    const label = () => { const b = $("next"); if (!b) return; b.disabled = !S.keep.size; b.textContent = S.keep.size ? "안 뻔한 선물 찾기" : "이유를 하나 이상 남겨 주세요" };
    label(); bindHow();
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
      stage(a, all, new Set(kept), picture(a));
      title(a.name);
      $("sentence").textContent = `${g.name} 대신. AI ${answeredCount(a)}곳 중 ${a.by.length}곳만 맞혔어요.`;
      pickAlt(P, i, list[i]);
      $("cardb").onclick = () => card(g, a, kept, all);
    };
    if (list.length) {
      P.innerHTML = `${at(g.q)}${altList(list, null)}${MEANING}`;
      P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { show(i); remember(true); autoShake() });
      show(Math.min(S.pick, list.length - 1));
    } else {
      const can = findableReasons(g);
      P.innerHTML = `<h2>그 이유를 가진 안 뻔한 선물은 없어요</h2><p>${can.length ? "이 이유로는 찾을 수 있어요." : "이번 주엔 같은 분야에서 이유를 확인한 덜 뻔한 선물이 없어요."}</p>
      ${can.length ? `<div class="switch">${can.map(r => `<button type="button" data-r="${esc(r)}">${esc(r)}</button>`).join("")}</div>` : ""}
      <button class="main wide" id="re">이유 다시 고르기</button>
      <button class="more" id="wider" type="button">다른 분야에서 비슷한 선물 찾기</button>${at(g.q)}`;
      P.querySelectorAll("[data-r]").forEach(b => b.onclick = () => go({ keep: new Set([b.dataset.r]), pick: 0 }));
      $("wider").onclick = () => go({ view: "similar", word: g.name, from: g, topics: new Set(), pick: 0 });
      $("re").onclick = () => go({ view: "forecast" });
    }
  }
}

// 안 뻔한 선물 목록. 고른 줄만 펼쳐서 근거 문장과 할 일을 보여 준다
const IMAGE = `<button class="more" id="cardb" type="button">이미지로 보내기</button>`;
const proof = ({ a, kept }) => { const h = a.reasons[kept[0]][0], n = placeOf(a, h.ai); return `<p class="q">${esc(AI_NAME[h.ai] || "")}${n ? `, ${nth(n)} 말한 선물.` : ""} “${esc(h.quote)}” <a href="${GENRANK}/q/${esc(a.q.slug)}" target="_blank" rel="noopener" aria-label="GenRank.com 질문: ${esc(a.q.question)}">출처</a></p>` };
function altList(list, pick, { topic, links = "" } = {}) {
  return `<ul class="alts">${list.map((x, i) => `<li${i === pick ? ' class="on"' : ""}><button type="button" class="alt"${pick === null ? "" : ` aria-pressed="${i === pick}"`}><span class="nm">${esc(x.a.name)}${topic ? `<small>${esc(x.a.q.topic)}${x.top ? `, ${esc(x.top.name)} 말고` : ""}</small>` : ""}</span>${bars(x.a)}${swatches(x.kept)}</button>${proof(x)}${i === pick ? doBar(x.a, links) : ""}</li>`).join("")}</ul>`;
}
function pickAlt(P, i, { a, kept }) {
  P.querySelectorAll(".alts li").forEach((li, j) => {
    li.classList.toggle("on", j === i);
    li.querySelector(".alt").setAttribute("aria-pressed", j === i);
    const old = li.querySelector(".do");
    if (old) old.remove();
    if (j === i) li.insertAdjacentHTML("beforeend", doBar(a, IMAGE));
  });
  bindDo(a, kept);
}

function renderPick(P) {
  const from = S.from, common = from ? new Set(reasonsOf(from)) : guess(S.word).reasons, sent = from ? null : voucher(S.word);
  stage(null, [], new Set(), sent ? "AI 여섯 곳은 못 맞혔고, 카톡 선물하기에서는 많이 보낸 선물" : "맞힌 AI 없음", !!sent);
  title(from ? "다른 분야에서 찾기" : sent ? `카톡 ${sent.rank}위` : "기록 없음");
  $("sentence").textContent = from ? `${josa(S.word, "은", "는")} ${from.q.topic} 질문에서 AI ${from.by.length}곳이 추천했어요.` : sent ? `${josa(sent.name, "은", "는")} 2026년 카톡 선물하기에서 남에게 보낸 교환권 거래액 ${sent.rank}위예요. 이번 주 AI 6곳의 추천엔 없었어요.` : `이번 주 AI 선물 답변엔 ${josa(S.word, "이", "가")} 없어요. 고른 이유로 비슷한 선물을 찾아 드릴게요.`;
  P.innerHTML = `${sent ? `<p class="at">출처: ${kakaoSource()}</p>` : ""}
  <h2>어떤 점이 좋아서 골랐어요?</h2>
  <fieldset class="why">${[...ORDER.filter(r => common.has(r)), ...ORDER.filter(r => !common.has(r))].map(r => `<label style="${dye(r)}"><span><b>${esc(r)}</b></span><input type="checkbox" value="${esc(r)}" ${S.keep.has(r) ? "checked" : ""}></label>`).join("")}</fieldset>
  <details class="narrow" ${S.topics.size ? "open" : ""}><summary>분야 좁히기</summary><ul>${DATA.questions.map(q => `<li><button type="button" data-t="${esc(q.slug)}" aria-pressed="${S.topics.has(q.slug)}">${esc(q.topic)}</button></li>`).join("")}</ul></details>
  <button class="main wide" id="find"></button>${src(DATA.questions)}`;
  const label = () => { const b = $("find"); b.disabled = !S.keep.size; b.textContent = S.keep.size ? "안 뻔한 선물 찾기" : "이유를 하나 이상 골라 주세요" };
  label();
  P.querySelectorAll(".why input").forEach(i => i.onchange = () => { i.checked ? S.keep.add(i.value) : S.keep.delete(i.value); label(); remember(true) });
  P.querySelectorAll("[data-t]").forEach(b => b.onclick = () => {
    const t = b.dataset.t; S.topics.has(t) ? S.topics.delete(t) : S.topics.add(t);
    b.setAttribute("aria-pressed", S.topics.has(t));
    remember(true);
  });
  $("find").onclick = () => go({ view: "similar", pick: 0 });
}

function renderSimilar(P) {
  const base = S.from || unknownGift(S.word);
  const list = similar(S.keep, S.topics, nearWord(S));
  const all = sortReasons(S.keep);
  const where = S.topics.size ? [...S.topics].map(t => (DATA.questions.find(q => q.slug === t) || {}).topic).filter(Boolean).join(", ") : "모든 분야";
  const show = i => {
    const { a, kept } = list[i];
    S.pick = i;
    stage(a, all, new Set(kept), picture(a));
    title(a.name);
    $("sentence").textContent = `${S.word} 대신. AI ${answeredCount(a)}곳 중 ${a.by.length}곳만 맞혔어요.`;
    pickAlt(P, i, list[i]);
    $("cardb").onclick = () => card(base, a, kept, all);
  };
  if (!list.length) {
    stage(null, [], new Set(), "맞힌 AI 없음");
    title("못 찾았어요");
    $("sentence").textContent = `${where}에서 그 이유를 가진 안 뻔한 선물이 없어요.`;
    P.innerHTML = `<p>분야를 빼거나 이유를 바꾸면 찾을 수 있어요.</p>
    <button class="main wide" id="re">이유·분야 다시 고르기</button>${src(DATA.questions)}`;
    $("re").onclick = () => go({ view: "none" });
    return;
  }
  P.innerHTML = `${altList(list, null, { topic: true })}
  <button class="more" id="re" type="button">이유 다시 고르기</button>${src([...new Set(list.map(x => x.a.q))])}`;
  P.querySelectorAll(".alt").forEach((b, i) => b.onclick = () => { show(i); remember(true); autoShake() });
  show(Math.min(S.pick, list.length - 1));
  $("re").onclick = () => go({ view: "none" });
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
  if (s.view === "wrapped") return wrapHref(s.wrap);
  if (s.view === "recall") return recallHref(s.recall);
  if (s.view === "result") return resultHref(s.result);
  if (s.view === "stranger") return strangerHref(s.to);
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
  if (s.view === "topic") {
    const common = s.topic.gifts.filter(g => g.by.length >= COMMON).map(g => g.name), rare = s.topic.gifts.length - common.length;
    return {
      title: `${giftsOf(s.topic.topic)}: 뻔한 것과 덜 뻔한 것 | ${NAME}`,
      description: `「${s.topic.question}」 ${common.length ? `AI 여러 곳이 똑같이 고른 뻔한 선물은 ${common.slice(0, 3).join(", ")}. ` : "AI 3곳 이상이 똑같이 고른 선물은 없어요. "}덜 뻔한 선물 ${rare}개도 함께 볼 수 있어요. ${tail}`,
    };
  }
  if ((s.view === "forecast" || s.view === "alts") && s.gift) {
    const g = s.gift, own = reasonsOf(g), n = `${g.q.topic} 질문에 답한 AI ${answeredCount(g)}곳 중 ${g.by.length}곳이 추천한 선물.`;
    if (g.by.length <= RARE) return { title: `${g.name}: ${howCommon(g.by.length)} (${g.q.topic}) | ${NAME}`, description: `${n}${own.length ? ` 고른 이유는 ${own.join(", ")}.` : ""} ${tail}` };
    const alts = alternatives(g, new Set(own.length ? own : findableReasons(g))).slice(0, 3).map(x => x.a.name);
    return { title: `${g.name} 대신 뭐가 좋을까? ${howCommon(g.by.length)} (${g.q.topic}) | ${NAME}`, description: `${n}${own.length ? ` 다들 사는 이유는 ${own.join(", ")}.` : ""}${alts.length ? ` 덜 뻔한 대안: ${alts.join(", ")}.` : ""} ${tail}` };
  }
  if (s.view === "similar" || s.view === "none") return { title: `${s.word} 대신 안 뻔한 선물 | ${NAME}`, description: tail };
  if (s.view === "wrapped") return { title: `${s.wrap.to ? `${s.wrap.to}에게 온 선물` : "선물이 왔어요"} | ${NAME}`, description: tail };
  if (s.view === "recall") return { title: `흔들어서 떠올리기 | ${NAME}`, description: "흔들면 받는 사람에 대한 질문이 하나씩 나와요. 떠오르는 물건을 세 번 적으면 됩니다." };
  if (s.view === "result") return { title: `AI는 모르는 선물 | ${NAME}`, description: `떠올린 물건 중에서 AI가 한 번도 안 말한 선물을 골라 드려요. ${tail}` };
  if (s.view === "stranger") return { title: `잘 모르는 사람에게 줄 무난한 선물 | ${NAME}`, description: `AI가 무난하다고 했는데 6곳 중 1~2곳만 말한 선물. ${safeGifts().map(x => `${x.a.q.topic} ${x.a.name}`).join(", ")}. ${tail}` };
  return { title: `${NAME}: AI는 모르는 선물`, description: `휴대폰을 흔들면 받는 사람에 대한 질문이 나옵니다. 세 번 답하면 그중 AI가 한 번도 안 말한 선물을 골라 줍니다. 잘 모르는 사람이면 무난하면서 덜 겹치는 선물을 보여 줍니다. ${tail}` };
}
function remember(replace) {
  const h = hrefOf(S), same = h === location.pathname + location.hash;
  // 고르는 중인 이유·분야는 주소에 없으니 기록에 같이 넣어, 뒤로 가기나 새로고침 뒤에도 남게 한다
  history[replace || same ? "replaceState" : "pushState"]({ keep: [...S.keep], topics: [...S.topics], ...(S.view === "recall" ? { recall: S.recall } : {}) }, "", h);
}
function go(n) {
  S = { ...S, ...n };
  render(); remember(false); scrollTo(0, 0);
  if (greets()) autoShake();
}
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
  const wrap = p.get("w") ? unpack(p.get("w")) : null;
  const from = p.get("fq") ? GIFTS.find(x => x.q.slug === p.get("fq") && x.name === p.get("s")) || null : null;
  const result = p.get("t") ? openResult(p.get("t")) : topicSlug === "result" ? sampleResult() : null, to = cut(p.get("to"), 12);
  if (result) {
    S = { ...S, ...base, view: "result", result, choose: null };
  } else if (topicSlug === "recall") {
    const left = history.state && history.state.recall;  // 새로고침 전에 적던 것. 그사이 질문이 바뀌었으면 처음부터 한다
    S = { ...S, ...base, view: "recall", recall: left && (!left.q || questionOf(left.q)) ? left : newRecall(to) };
  } else if (topicSlug === "stranger") {
    S = { ...S, ...base, view: "stranger", to };
  } else if (wrap) {
    S = { ...S, ...base, view: "wrapped", wrap, opened: false, tries: [], heard: false };
  } else if (gift && p.get("k")) {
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
