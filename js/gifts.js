"use strict";
// 그거 말고: data/gifts.json(주 1회 GenRank API에서 받아 계산한 값)만 읽는 정적 앱. 키는 여기 없다.
// 같은 코드를 scripts/build_site.mjs가 읽어 질문·선물마다 따로 열리는 페이지를 미리 만든다.
//
//   gifts.js     데이터 받기, 덜 뻔한 선물 고르기      search.js    넣은 말로 선물 찾기
//   shake.js     흔들면 AI 6곳이 맞혀 보기             findings.js  데이터에서 찾은 것, 출처 링크
//   buy.js       카카오톡에서 찾기                     calendar.js  달력, 선물 날 알림, 선물 기록
//   ask.js       빈 보자기 보내기, 맞히기, 돌아온 답   wrap.js      보자기에 싸서 링크로 보내기
//   card.js      이미지로 보내기                       app.js       화면과 주소

const NAME = "그거 말고", INK = "#14243A";
const GENRANK = "https://www.genrank.com/ko-kr";
// 사이트 맨 위 경로. 미리 만든 페이지는 <html data-root="../../">로 자기 깊이를 알려 준다
const ROOT = new URL(document.documentElement.dataset.root || "./", location.href).pathname;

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
  "무난함": "#7FB8A4", "고급스러움": "#8A2F4F", "이름값": "#E9B44C", "부담 없는 가격": "#E7A1A6",
  "실용적": "#2F62A3", "특별함": "#6C4E9B", "포장": "#D96C32", "맛·향": "#A8B545",
  "건강": "#3C7F4E", "아이 발달": "#96704B",
};
// 천 조각 색과, 그 위에 얹을 체크 표시 색 (밝은 천에는 짙은 표시)
const PALE = ["무난함", "이름값", "부담 없는 가격", "맛·향"];
const dye = r => `--c:${COLOR[r]};--k:${PALE.includes(r) ? "#14243A" : "#fff"}`;
const ORDER = Object.keys(COLOR);
const RARE = 2;     // AI 2곳 이하가 추천하면 덜 뻔한 선물
const COMMON = 3;   // AI 3곳 이상이 추천하면 뻔한 선물

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const norm = s => String(s).toLowerCase().replace(/\(.*?\)/g, " ").replace(/[\s·.,'’&\-_/!]/g, "");
// 받침이 있으면 a, 없으면 b. 끝의 괄호와 기호는 빼고 보고, 숫자와 영어는 소리로 짐작한다 (「루나2를」, 「Dior을」)
const josa = (w, a, b) => {
  const t = w.replace(/\([^)]*\)\s*$/, "").replace(/[^0-9a-z가-힣]+$/i, "") || w, end = t[t.length - 1], c = end.charCodeAt(0) - 0xAC00;
  const closed = c >= 0 && c < 11172 ? c % 28 > 0 : /\d/.test(end) ? "013678".includes(end) : /[lmn]$/i.test(t) || /ng$/i.test(t) || /(^|[^A-Z])[A-Z]*R$/.test(t) || /[aeiou]or$/i.test(t);
  return w + (closed ? a : b);
};
const giftsOf = topic => /선물/.test(topic) ? topic : `${topic} 선물`;
const only = n => `${n}곳${n > RARE ? "이" : "만"}`;  // 「6곳이」, 「1곳만」
const howCommon = n => n >= 5 ? "아주 뻔함" : n >= COMMON ? "뻔함" : n === RARE ? "조금 뻔함" : "안 뻔함";
const sortReasons = rs => [...rs].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));

let DATA = null, GIFTS = [], WEEK = "";
let S = { view: "home", gift: null, topic: null, keep: new Set(), pick: 0, word: "", wrap: null, opened: false, box: null, tries: [], heard: false, told: null, choose: null, topics: new Set(), from: null };

/* ---- 데이터 ---- */
const slugOf = name => name.toLowerCase().replace(/[^0-9a-z가-힣]+/g, "-").replace(/^-|-$/g, "") || "gift";
function use(data) {
  DATA = data;
  for (const q of DATA.questions) {
    const used = new Set();
    for (const [n, g] of q.gifts.entries()) {
      g.n = n;  // guesses가 가리키는 번호
      g.slug = slugOf(g.name);
      while (used.has(g.slug)) g.slug += "-2";
      used.add(g.slug);
    }
  }
  GIFTS = DATA.questions.flatMap(q => q.gifts.map((g, i) => ({ ...g, id: `${q.slug}/${i}`, q })));
  if (!GIFTS.length) throw new Error("empty");
  const [y, m, d] = DATA.week.split("-").map(Number);
  WEEK = `${y}년 ${m}월 ${d}일 주`;
}
// 미리 만든 페이지는 내용이 이미 있으니 지우지 않고, 늦거나 실패하면 맨 위에 알림만 띄운다
const READY = $("panel").dataset.ready === "1";
let waiting = "";  // 데이터가 오기 전에 넣은 검색어
function notice(html) {
  const old = $("notice");
  if (old) old.remove();
  // 검색 칸이 있으면 바로 그 아래에 알린다
  if (html) ($("f") || $("panel")).insertAdjacentHTML($("f") ? "afterend" : "afterbegin", `<div id="notice" class="notice" role="status">${html}</div>`);
}
async function fetchData() {
  const res = await fetch(ROOT + "data/gifts.json", { cache: "no-cache" });
  if (!res.ok) throw new Error(res.status);
  return res.json();
}
async function load() {
  if (early()) return fetchData().then(use).catch(() => {});  // 맞히는 화면은 선물 데이터를 기다리지 않고 바로 연다
  if (!READY) render();
  const slow = setTimeout(() => notice("<p>이번 주 데이터를 받는 데 시간이 걸리고 있어요. 조금만 기다려 주세요.</p>"), 2500);
  try {
    use(await fetchData());
    clearTimeout(slow);
    const typed = waiting;
    route();
    if (typed) find(typed);
    else if (["home", "forecast", "wrapped", "told"].includes(S.view)) setTimeout(() => { if (!busy) autoShake() }, 500);
  } catch (e) {
    clearTimeout(slow);
    DATA = null;
    if (READY) {
      notice(`<p>이번 주 데이터를 받지 못해서 선물 바꾸기가 멈췄어요. 인터넷 연결을 확인해 주세요.</p><button class="plain" id="again" type="button">다시 불러오기</button>`);
      $("again").onclick = () => { notice(""); load() };
      return;
    }
    S.view = "error";
    render();
  }
}
addEventListener("submit", e => {
  if (DATA || !e.target.matches(".search")) return;
  e.preventDefault();
  if (e.target.id !== "f") return notice("<p>아직 준비 중이에요. 잠시 뒤에 다시 눌러 주세요.</p>");
  waiting = e.target.querySelector("input").value.trim();
  if (waiting) notice("<p>이번 주 데이터를 받는 중이에요. 다 받으면 바로 찾아 드릴게요.</p>");
});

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
    .sort((x, y) => commonAnywhere(x.a) - commonAnywhere(y.a) || y.kept.length - x.kept.length || x.a.by.length - y.a.by.length || reasonsOf(y.a).length - reasonsOf(x.a).length)
    .slice(0, 6);
}
// 이 질문의 덜 뻔한 선물들이 가진 이유 (고르면 대안이 반드시 나오는 이유)
function findableReasons(g) {
  const out = new Set();
  g.q.gifts.forEach(a => { if (a.by.length <= RARE && a.by.length < g.by.length) Object.keys(a.reasons).forEach(r => out.add(r)) });
  return sortReasons(out);
}
