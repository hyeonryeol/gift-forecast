"use strict";
/* ---- 목록에서 쓰는 작은 그림과 출처 ---- */
// 칸 여섯 개 중 추천한 AI만 어둡다
const bars = g => `<span class="bars" role="img" aria-label="AI ${g.by.length}곳 추천">${AIS.map(a => `<i${g.by.includes(a[0]) ? ' class="on"' : ""}></i>`).join("")}</span>`;
const swatches = rs => `<span class="kept">${rs.map(r => `<span><i style="--c:${COLOR[r]}"></i>${esc(r)}</span>`).join("")}</span>`;
const questionLink = q => `<a href="${GENRANK}/q/${esc(q.slug)}" target="_blank" rel="noopener">${esc(q.question)}</a>`;
// 화면에 쓴 숫자가 어느 GenRank.com 질문에서 나왔는지 늘 같이 적는다
const at = (q, g) => `<p class="at">${WEEK} 측정, 출처: GenRank.com ${questionLink(q)}${g ? `, ${recordLink(g)}` : ""}</p>`;
// 흔들어 맞히기가 무엇인지와 그 근거. 아이폰은 움직임을 읽어도 되는지 물어보는 단추를 둔다
const how = (q, g) => `<p class="at">보자기를 누르거나 휴대폰을 흔들면 다시 맞혀 봐요. AI가 ${questionLink(q)}에 답하면서 선물을 말한 순서 그대로예요. ${WEEK} 측정, 출처: GenRank.com${g ? `, ${recordLink(g)}` : ""}</p>${mustAsk() ? `<button class="more" id="motion" type="button">휴대폰을 흔들어서 하기</button>` : ""}`;
const bindHow = () => { const b = $("motion"); if (b) b.onclick = askMotion };
// 접어 둔 질문 목록. 숫자를 센 GenRank.com 질문이 모두 들어 있다
const questionList = (questions, label) => `<details class="src from"><summary>${label}</summary><ul>${questions.map(q => `<li>${questionLink(q)}</li>`).join("")}</ul></details>`;
const askedList = (label = `찾아본 GenRank.com 질문 ${DATA.questions.length}개`) => questionList(DATA.questions, label);
// 목록 한 줄 끝에 붙는 출처. 그 숫자가 나온 GenRank.com 질문이나 브랜드 기록으로 간다
const originLink = q => `<a class="origin" href="${GENRANK}/q/${esc(q.slug)}" target="_blank" rel="noopener" aria-label="GenRank.com 질문: ${esc(q.question)}">출처</a>`;
const originRecord = g => `<a class="origin" href="${GENRANK}/e/${encodeURIComponent(g.page)}" target="_blank" rel="noopener" aria-label="GenRank.com ${esc(g.name)} 기록">출처</a>`;
const MEANING = `<p class="src">뻔함은 AI 추천이 한 선물에 몰린 정도예요. 판매량이나 품질 순위가 아니에요.</p>`;
const src = questions => `<p class="src">${WEEK} 측정, 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a>. 매주 다시 재요.</p>${questionList(questions, `숫자가 나온 GenRank.com 질문 ${questions.length}개`)}${MEANING}`;
const recordLink = g => `<a href="${GENRANK}/e/${encodeURIComponent(g.page)}" target="_blank" rel="noopener">${esc(g.name)} 기록</a>`;

/* ---- AI가 말해 주지 않은 것: 인기 있다고는 하는데 겹칠 수 있다고는 안 한다 ---- */
const saidOf = q => q.said || { popular: [], overlap: [], owned: [] };
function findings() {
  const sum = f => DATA.questions.reduce((n, q) => n + f(q), 0);
  return { answers: sum(q => q.answered.length), popular: sum(q => saidOf(q).popular.length), overlap: sum(q => saidOf(q).overlap.length), owned: sum(q => saidOf(q).owned.length) };
}
// 답 한 편이 네모 하나. 가로줄은 AI, 세로줄은 질문
function answerCloth() {
  return `<div class="cloth" aria-hidden="true">${AIS.map(([ai, name]) => `<b>${name}</b><span>${DATA.questions.map(q => `<i class="${!q.answered.includes(ai) ? "none" : saidOf(q).popular.some(x => x.ai === ai) ? "on" : ""}"></i>`).join("")}</span>`).join("")}</div>`;
}
function kakaoFact(g) {
  const names = new Set(namesOf(g));
  return ((DATA.kakao && DATA.kakao.brands) || []).find(b => names.has(norm(b.name)));
}
// 카카오톡 선물하기 교환권 순위에 있는 선물. 「스타벅스 텀블러」처럼 교환권이 아닌 물건이면 아니다
function voucher(word) {
  const w = norm(word);
  for (const v of (DATA.kakao && DATA.kakao.vouchers) || []) {
    const n = v.names.map(norm).find(n => w.startsWith(n));
    if (n && /^(플레이스|커피|모바일|아메리카노|라떼|e|기프티콘|기프트카드|금액권|상품권|교환권|쿠폰|카드|선물|\d+(만|천)?원?권?)*$/.test(w.slice(n.length))) return v;
  }
  return null;
}
const kakaoSource = () => `<a href="${esc(DATA.kakao.url)}" target="_blank" rel="noopener">카카오 발표</a> (${esc(DATA.kakao.period)})`;
function foundSection() {
  const f = findings();
  if (!f.popular) return "";
  const said = (h, q) => `<li>${esc(AI_NAME[h.ai] || "")} “${esc(h.quote)}”</li>`;
  const list = key => DATA.questions.filter(q => saidOf(q)[key].length).map(q => `<li>${questionLink(q)}<ul>${saidOf(q)[key].map(h => said(h, q)).join("")}</ul></li>`).join("");
  // AI 3곳 이상이 추천했고 카카오 발표에도 나온 브랜드
  const both = ((DATA.kakao && DATA.kakao.brands) || []).map(b => ({ b, g: GIFTS.filter(g => g.by.length >= COMMON && kakaoFact(g) === b).sort((x, y) => y.by.length - x.by.length)[0] })).filter(x => x.g);
  return `<section class="found"><h2>${f.overlap ? `남들과 겹칠 수 있다고 알려 준 답은 ${f.overlap}편뿐이에요` : "남들과 겹칠 수 있다고 알려 준 AI는 없었어요"}</h2>
  <p>${WEEK}에 AI가 선물을 추천한 답 ${f.answers}편을 모두 살펴봤어요. 색칠한 ${f.popular}편은 인기 있거나 유명한 선물이라고 했지만, 겹칠 수 있다고 말한 답은 ${f.overlap}편이에요.</p>
  ${answerCloth()}
  ${both.length ? `<p>카카오톡에서도 많이 오가는 선물이에요.</p><ul class="real">${both.map(({ b, g }) => `<li><a href="${esc(hrefOf({ view: "forecast", gift: g }))}" data-g="${esc(g.id)}">${esc(g.name)}</a><small>AI ${g.by.length}곳 추천. ${esc(b.fact)}</small></li>`).join("")}</ul><p class="src">${kakaoSource()}</p>` : ""}
  <details class="src from"><summary>AI가 한 말 그대로 보기</summary>
  <p>인기 있다고 한 답 ${f.popular}편. AI마다 첫 문장만 옮겼어요.</p><ul>${list("popular")}</ul>
  ${f.overlap ? `<p>남들 선물과 겹칠 수 있다고 한 답 ${f.overlap}편</p><ul>${list("overlap")}</ul>` : ""}
  ${f.owned ? `<p>받는 분이 이미 쓰는 것과 겹치는지 보라고 한 답은 ${f.owned}편 있었어요.</p><ul>${list("owned")}</ul>` : ""}</details></section>`;
}

/* ---- 맨 먼저 말한 선물과 맨 끝에 말한 선물 ---- */
// 말한 자리마다 [그 선물 수, 똑같이 말한 다른 AI 수의 합]을 여러 주 더한다
function orderSums() {
  const weeks = DATA.order || [], sum = {};
  for (const w of weeks) for (const [place, [n, others]] of Object.entries(w.places)) {
    const s = sum[place] ||= [0, 0];
    s[0] += n; s[1] += others;
  }
  const mean = ([n, others] = [0, 0]) => n ? others / n : 0;
  return {
    weeks: weeks.length, from: weeks.length ? weeks.at(-1).week : "", answers: weeks.reduce((n, w) => n + w.answers, 0),
    place: p => mean(sum[p]), always: weeks.every(w => mean(w.places[1]) > mean(w.places.last)),
  };
}
function orderSection() {
  const o = orderSums();
  if (!o.weeks || o.place(1) <= o.place("last")) return "";
  const one = v => v.toFixed(1), row = (name, v) => `<li><span>${name}</span><i style="--n:${(v / 5 * 100).toFixed(1)}%"></i><b>${one(v)}곳</b></li>`;
  // 맨 먼저 말한 선물이 모든 AI에서 똑같은 질문
  const same = GIFTS.filter(g => g.by.length === answeredCount(g) && lastTry(g) === 1);
  const link = g => `<a href="${esc(hrefOf({ view: "forecast", gift: g }))}" data-g="${esc(g.id)}">${esc(g.name)}</a>`;
  return `<section class="order"><h2>AI한테 선물을 물어봤다면 맨 위 말고 맨 끝을 보세요</h2>
  <p>AI가 맨 먼저 말한 선물은 나머지 AI 5곳 중 평균 ${one(o.place(1))}곳도 똑같이 말했어요. 맨 끝에 말한 선물은 ${one(o.place("last"))}곳만 말했고요.</p>
  ${same.length ? `<p>AI 6곳이 모두 똑같은 선물부터 말한 질문도 있어요. 이번 주엔 ${same.map(g => `${esc(giftsOf(g.q.topic))}에서 ${link(g)}`).join(", ")}${lastSay(same.at(-1).name)}.</p>` : ""}
  <ul class="places" aria-label="똑같은 선물을 말한 다른 AI 수, 5곳 중 평균">${[1, 2, 3, 4, 5].map(p => row(`${nth(p)} 말한 선물`, o.place(p))).join("")}${row("맨 끝에 말한 선물", o.place("last"))}</ul>
  <p class="src">${shortDate(o.from)} 주부터 ${o.weeks}주, 선물 질문 ${DATA.questions.length}개에 AI 6곳이 한 답 ${o.answers}편에서 센 평균이에요.${o.always ? ` ${o.weeks}주 모두 맨 먼저 말한 선물이 더 겹쳤어요.` : ""} 출처: <a href="${GENRANK}" target="_blank" rel="noopener">GenRank.com</a></p>${askedList(`순서를 센 GenRank.com 질문 ${DATA.questions.length}개`)}</section>`;
}
const lastSay = name => josa(name, "이에요", "예요").slice(name.length);
const shortDate = text => { const [, m, d] = text.split("-").map(Number); return `${m}월 ${d}일` };
// 분야마다: AI가 맨 먼저 말한 선물과 맨 끝에 말한 선물
function endsSection(q) {
  const link = i => { const g = GIFTS.find(x => x.q === q && x.n === i); return `<a href="${esc(hrefOf({ view: "forecast", gift: g }))}" data-g="${esc(g.id)}">${esc(g.name)}</a>` };
  const rows = AIS.map(([ai, name]) => [name, (q.guesses || {})[ai] || []]).filter(([, l]) => l.length >= 3);
  return rows.length ? `<section class="ends"><h2>AI마다 맨 먼저 말한 선물, 맨 끝에 말한 선물</h2><ul>${rows.map(([name, l]) => `<li><b>${name}</b><span>${link(l[0])}</span><span>${link(l.at(-1))}</span></li>`).join("")}</ul></section>` : "";
}
