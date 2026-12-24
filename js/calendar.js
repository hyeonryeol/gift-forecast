"use strict";
/* ---- 선물 줄 날: 사는 날을 휴대폰 달력에 넣고, 적어 둔 선물이 그사이 뻔해졌는지 다시 보여 준다 ---- */
const LUNAR = { "설날": { 2027: "02-07", 2028: "01-27" }, "추석": { 2027: "09-15", 2028: "10-03" } };
const SOLAR = [["밸런타인데이", "02-14"], ["화이트데이", "03-14"], ["어린이날", "05-05"], ["어버이날", "05-08"], ["스승의 날", "05-15"], ["빼빼로데이", "11-11"], ["크리스마스", "12-25"]];
const pad = n => String(n).padStart(2, "0");
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayOf = text => { const [y, m, d] = text.split("-").map(Number); return new Date(y, m - 1, d) };
const plus = (text, n) => { const d = dayOf(text); d.setDate(d.getDate() + n); return ymd(d) };
const between = (from, to) => Math.round((dayOf(to) - dayOf(from)) / 864e5);
const shortDay = text => { const d = dayOf(text); return `${d.getMonth() + 1}월 ${d.getDate()}일(${"일월화수목금토"[d.getDay()]})` };
// 내일부터 다가오는 선물 날 몇 개
function comingDays(today, count) {
  const y = Number(today.slice(0, 4)), out = [];
  for (const year of [y, y + 1]) {
    for (const [name, md] of SOLAR) out.push({ name, date: `${year}-${md}` });
    for (const [name, by] of Object.entries(LUNAR)) if (by[year]) out.push({ name, date: `${year}-${by[year]}` });
  }
  return out.filter(d => d.date > today).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, count);
}
// 사는 날 = 주는 날에서 며칠 앞. 이미 지났으면 내일
const buyDay = (today, date, lead) => { const b = plus(date, -lead), next = plus(today, 1); return b < next ? next : b };
const pageOf = g => new URL(g.link || hrefOf({ view: "forecast", gift: g }), location.href).href;
function eventOf(g, day) {
  return {
    title: `${g.name} 사는 날`,
    text: `${day.name ? `${day.name}, ` : ""}${shortDay(day.date)}에 ${day.who ? `${day.who}에게 ` : ""}줄 선물이에요.\n${g.link ? "맞힌 답 다시 보기" : "그사이 뻔해졌는지 보기"}: ${pageOf(g)}\n카카오톡 선물하기에서 찾기: ${kakao(g)}`,
    start: `${compact(day.buy)}T090000`, end: `${compact(day.buy)}T093000`,
  };
}
// 선물 날 두 주 앞에 「그날 줄 선물 고르기」. 두 주가 안 남았으면 내일
function remindOf(day, today) {
  const buy = compact(buyDay(today, day.date, 14));
  return { title: `${day.name} 선물 고르기`, text: `${day.name}, ${shortDay(day.date)}\n뭐 받고 싶은지 빈 보자기로 물어보기: ${new URL(encodeURI(ROOT), location.href).href}`, start: `${buy}T090000`, end: `${buy}T093000` };
}
const compact = text => text.replace(/-/g, "");
// 달력 파일(RFC 5545). 한 줄은 75바이트까지라 긴 줄은 접는다
function icsOf(e, stamp) {
  const text = t => t.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n");
  const fold = line => {
    let out = "", size = 0;
    for (const ch of line) {
      const c = ch.codePointAt(0), n = c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
      if (size + n > 74) { out += "\r\n "; size = 1 }
      out += ch; size += n;
    }
    return out;
  };
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//geugeo-malgo//gift//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${e.start}-${stamp}@geugeo-malgo`, `DTSTAMP:${stamp}`, `DTSTART:${e.start}`, `DTEND:${e.end}`,
    `SUMMARY:${text(e.title)}`, `DESCRIPTION:${text(e.text)}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text(e.title)}`, "TRIGGER:PT0S", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n";
}
function downloadIcs(e, name) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([icsOf(e, new Date().toISOString().replace(/[-:]|\.\d+/g, ""))], { type: "text/calendar;charset=utf-8" }));
  link.download = `${name}.ics`.replace(/[\\/:*?"<>|\s]+/g, "-");
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 4000);
}
const googleOf = e => "https://calendar.google.com/calendar/render?" + new URLSearchParams({ action: "TEMPLATE", text: e.title, dates: `${e.start}/${e.end}`, ctz: "Asia/Seoul", details: e.text });

// 적어 둔 선물은 이 휴대폰(브라우저)에만 남는다
const KEEP = "geugeo-malgo.gifts";
function saved() {
  try { return JSON.parse(localStorage.getItem(KEEP)) || [] } catch (_) { return [] }
}
function store(list) {
  try { localStorage.setItem(KEEP, JSON.stringify(list)); return true } catch (_) { return false }
}
function saveGift(g, day) {
  const item = { q: g.q.slug, name: g.name, n: g.by.length, week: DATA.week, day: day.name, date: day.date, buy: day.buy, who: day.who || "", ...(g.link ? { link: g.link } : {}) };
  return store([...saved().filter(x => !(x.q === item.q && x.name === item.name)), item].sort((a, b) => a.date < b.date ? -1 : 1));
}
// 저장할 때와 지금의 추천 수를 견준 한 줄
function since(item, now) {
  if (item.link) return "직접 말해 준 선물이에요.";
  if (!now) return "이번 주 AI 추천에선 빠졌어요.";
  if (item.week === DATA.week) return `AI ${now.by.length}곳 추천. ${shortDay(plus(DATA.week, 7))} 주에 다시 재요.`;
  const d = now.by.length - item.n;
  if (!d) return `저장할 때처럼 AI ${now.by.length}곳만 추천해요.`.replace("곳만", now.by.length > RARE ? "곳이" : "곳만");
  return `저장할 땐 AI ${item.n}곳, 지금은 ${now.by.length}곳. ${d > 0 ? (now.by.length > RARE ? "이제 뻔해졌어요. 눌러서 바꿔 보세요." : "조금 뻔해졌어요.") : "덜 뻔해졌어요."}`;
}
const whoSay = x => x.who ? `${x.who}에게 ` : "";
// 줄 날이 지나면 「준 선물」로 남아서, 다음에 같은 걸 또 주지 않게 한다
function savedSection(today) {
  const list = saved().map((x, i) => ({ ...x, i })).filter(x => x.name && x.date), next = list.filter(x => x.date >= today), past = list.filter(x => x.date < today).reverse();
  const row = (x, head, lines) => {
    const now = GIFTS.find(g => g.q.slug === x.q && g.name === x.name), topic = topicBySlug(x.q);
    const href = x.link ? x.link : now ? hrefOf({ view: "forecast", gift: now }) : topic ? hrefOf({ view: "topic", topic }) : ROOT;
    return `<li><b class="dday">${head}</b><span><a href="${esc(href)}" ${now ? `data-g="${esc(now.id)}"` : ""}>${esc(x.name)}</a>${lines(now)}</span><button type="button" data-del="${x.i}" aria-label="${esc(x.name)} 지우기">지우기</button></li>`;
  };
  const left = x => between(today, x.date);
  return (next.length ? `<section class="mine"><h2>적어 둔 선물</h2><ul>${next.map(x => row(x, left(x) ? `D-${left(x)}` : "오늘",
    now => `<small><span>${esc(whoSay(x))}</span><span>${esc(x.day || "선물 날")} ${shortDay(x.date)}, </span><span>${today < x.buy ? `${shortDay(x.buy)}에 사기` : "이제 사야 해요"}</span></small><small>${since(x, now)}</small>`)).join("")}</ul></section>` : "")
    + (past.length ? `<section class="mine"><h2>준 선물</h2><ul>${past.map(x => row(x, `${x.date.slice(0, 4)}`, () => `<small>${esc(whoSay(x))}${esc(x.day || "")} ${shortDay(x.date)}</small>`)).join("")}</ul></section>` : "");
}
// 예전에 주었거나 주려고 적어 둔 선물이면 알려 준다
function gaveNote(g, today) {
  const x = saved().filter(x => x && x.name === g.name && x.date).at(-1);
  if (!x) return "";
  return x.date < today ? `${x.date.slice(0, 4)}년 ${esc(x.day || shortDay(x.date))}에 ${esc(whoSay(x))}준 선물이에요.` : `${esc(x.day || shortDay(x.date))}에 ${esc(whoSay(x))}주려고 적어 둔 선물이에요.`;
}
function bindSaved(P) {
  P.querySelectorAll("[data-del]").forEach(b => b.onclick = () => { store(saved().filter((_, i) => i !== Number(b.dataset.del))); render() });
}

// 다가오는 선물 날. 누르면 두 주 앞에 선물 고르는 일정이 달력에 들어간다
const soon = today => comingDays(today, 6).filter(d => between(today, d.date) > 3).slice(0, 3);
function comingSection(today) {
  const days = soon(today), busy = (DATA.kakao && DATA.kakao.busy_days) || [];
  return `<section class="coming"><h2>다가오는 선물 날</h2><ul>${days.map((d, i) => `<li><b class="dday">D-${between(today, d.date)}</b><span><b>${esc(d.name)}</b><small>${shortDay(d.date)}${busy.includes(d.name) ? ", 카톡 선물이 많이 몰리는 날" : ""}</small></span><button type="button" data-remind="${i}" aria-label="${esc(d.name)} 두 주 전에 알림 넣기">2주 전 알림</button></li>`).join("")}</ul><p id="remind-toast" class="src" role="status">누르면 선물 고르는 일정이 휴대폰 달력에 들어가요.</p></section>`;
}
function bindComing(P, today) {
  const days = soon(today);
  P.querySelectorAll("[data-remind]").forEach(b => b.onclick = () => {
    const d = days[b.dataset.remind];
    downloadIcs(remindOf(d, today), `${d.name} 선물 고르기`);
    $("remind-toast").textContent = `${shortDay(buyDay(today, d.date, 14))} 아침 9시 일정을 만들었어요. 달력에서 저장해 주세요.`;
  });
}

function askDay(g, to = "") {
  const d = $("dlg"), today = ymd(new Date()), days = comingDays(today, 6);
  let pick = { ...days[0] }, lead = 7;
  d.setAttribute("aria-label", "선물 줄 날");
  d.innerHTML = `<div class="when"><div class="top"><h2>${esc(g.name)}, 언제 줄 거예요?</h2><button id="x" type="button">닫기</button></div>
  <div class="days" role="group" aria-label="다가오는 날">${days.map((x, i) => `<button type="button" data-day="${i}">${esc(x.name)}<small>${shortDay(x.date)}</small></button>`).join("")}</div>
  <label class="date"><span>다른 날</span><input type="date" id="day" min="${plus(today, 1)}"></label>
  <label class="line"><span>누구에게</span><input id="who" maxlength="12" placeholder="예: 엄마" autocomplete="off" value="${esc(to)}"></label>
  <p class="label">언제 살까요?</p><div class="lead" role="group" aria-label="사는 날">${[[3, "3일 전"], [7, "1주 전"], [14, "2주 전"]].map(([n, t]) => `<button type="button" data-lead="${n}">${t}</button>`).join("")}</div>
  <p id="plan" role="status"></p>
  <button class="main wide" id="ics" type="button">휴대폰 달력에 넣기</button>
  <a class="more" id="gcal" target="_blank" rel="noopener">구글 캘린더에 넣기</a><p id="say-toast" role="status"></p></div>`;
  const now = () => ({ ...pick, who: $("who").value.trim(), buy: buyDay(today, pick.date, lead) });
  const draw = () => {
    d.querySelectorAll("[data-day]").forEach(b => b.setAttribute("aria-pressed", days[b.dataset.day].date === pick.date && days[b.dataset.day].name === pick.name));
    d.querySelectorAll("[data-lead]").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.lead) === lead));
    const day = now(), busy = DATA.kakao && DATA.kakao.busy_days.includes(pick.name);
    const left = between(today, pick.date), late = plus(pick.date, -lead) < day.buy ? `${left}일밖에 안 남아서 ` : "";
    $("plan").textContent = `${late}${shortDay(day.buy)} 아침 9시 일정으로 넣어요.${busy ? ` ${josa(pick.name, "은", "는")} 카톡 선물이 많이 몰리는 날이에요.` : ""}`;
    $("gcal").href = googleOf(eventOf(g, day));
  };
  const done = () => toast(saveGift(g, now()) ? g.link ? "적어 뒀어요. 처음 화면에서 다시 볼 수 있어요." : "적어 뒀어요. 처음 화면에서 그사이 뻔해졌는지 볼 수 있어요." : "달력에 넣어 주세요. 이 브라우저에선 처음 화면에 적어 둘 수 없어요.");
  d.querySelectorAll("[data-day]").forEach(b => b.onclick = () => { pick = { ...days[b.dataset.day] }; $("day").value = ""; draw() });
  d.querySelectorAll("[data-lead]").forEach(b => b.onclick = () => { lead = Number(b.dataset.lead); draw() });
  $("day").onchange = () => { if ($("day").value > today) { pick = { name: "", date: $("day").value }; draw() } };
  $("who").oninput = draw;
  $("ics").onclick = () => { downloadIcs(eventOf(g, now()), `${g.name} 사는 날`); done() };
  $("gcal").onclick = done;
  $("x").onclick = () => d.close();
  draw();
  d.showModal();
}
