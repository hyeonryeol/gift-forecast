// 휴대폰과 넓은 화면 여러 폭에서 주요 화면을 열어 옆으로 넘치거나 누르기 어려운 곳이 없는지 재고,
// README에 넣을 휴대폰 화면 그림(docs/screens.png)을 만든다.
//
//   node scripts/build_site.mjs && node scripts/check_screens.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chrome, serve } from "./chrome.mjs";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WIDTHS = [320, 360, 390, 430, 768, 1280];
const wait = `while (!DATA) await new Promise(r => setTimeout(r, 30)); await document.fonts.ready;`;
const COMMON_GIFT = `GIFTS.filter(g => g.by.length >= COMMON && reasonsOf(g).length > 2 && alternatives(g, new Set(reasonsOf(g))).length > 2).sort((a, b) => b.by.length - a.by.length || (b.name === "록시땅") - (a.name === "록시땅"))[0]`;
const WRAPPED = `const g = ${COMMON_GIFT}, x = alternatives(g, new Set(reasonsOf(g)))[0]; go({ view: "wrapped", opened: false, wrap: { q: x.a.q.slug, n: x.a.name, to: "김 대리", say: "다들 주는 선물 말고, 따로 골라 봤어요.", k: x.kept } })`;
const RECALL = (words, q, to = "김 대리") => `go({ view: "recall", recall: { ...newRecall("${to}"), turns: ${JSON.stringify(words.map((word, i) => ({ q: ["low", "liked", "borrow"][i], word })))}, q: ${JSON.stringify(q)}, seen: [] } })`;
const RESULT = (said, q = ["low", "liked", "borrow"]) => `await loadWords(); go({ view: "result", result: { to: "김 대리", said: ${JSON.stringify(said)}, q: ${JSON.stringify(q)} }, choose: null })`;
const GIFT = (tries, opened = false) => `go({ view: "wrapped", heard: ${!opened}, opened: ${opened}, tries: ${JSON.stringify(tries)}, wrap: { q: "", n: "손톱깎이", to: "김 대리", say: "자꾸 빌려 쓰는 것 같아서 골랐어요.", k: [], own: true, none: true } })`;
const SCREENS = [
  ["흔들면 질문이 나온다", `go({ view: "home", gift: null, topic: null })`],
  ["떠오르는 물건을 적는다", RECALL(["핸드크림", "텀블러"], "borrow")],
  ["AI가 안 말한 걸 골라 준다", RESULT(["핸드크림", "텀블러", "손톱깎이"])],
  ["받은 사람이 맞히면 풀린다", GIFT(["핸드크림", "손톱깎이"], true)],
  ["모르는 사람이면 무난한 것", `go({ view: "stranger", to: "김 대리", pick: 0 })`],
  ["다 맞히면 아주 뻔함", `open(${COMMON_GIFT})`],
  ["이유는 지키고 덜 뻔하게", `const g = ${COMMON_GIFT}; go({ view: "alts", gift: g, keep: new Set(reasonsOf(g)), pick: 0 })`, 200],
  ["적어 둔 선물과 떠올린 것", `storeRecalled([{ to: "김 대리", said: ["핸드크림", "텀블러", "손톱깎이"], q: ["low", "liked", "borrow"], day: ymd(new Date()) }]); const g = ${COMMON_GIFT}, a = alternatives(g, new Set(reasonsOf(g)))[0].a; const d = comingDays(ymd(new Date()), 2)[1]; saveGift(a, { ...d, buy: buyDay(ymd(new Date()), d.date, 7) }); go({ view: "home", gift: null, topic: null })`, ".mine"],
];
const MORE = [
  ["줄 날 정하기", `const g = ${COMMON_GIFT}; go({ view: "alts", gift: g, keep: new Set(reasonsOf(g)), pick: 0 }); $("when").click(); document.querySelectorAll("[data-day]")[1].click()`],
  ["보자기에 싸서 링크로 보내기", WRAPPED],
  ["받은 사람이 풀면", `${WRAPPED}; $("untie").click()`],
  ["흔드는 중", `open(${COMMON_GIFT}); shake(); step(); clearTimeout(timer)`],
  ["첫 질문을 기다릴 때", `go({ view: "recall", recall: newRecall("열두 글자까지 넣은 이름") })`],
  ["긴 이름의 쉬운 질문", RECALL(["냄비", ""], "desk", "열두 글자까지 넣은 이름")],
  ["긴 이름의 긴 질문", RECALL(["냄비"], "envy", "열두 글자까지 넣은 이름")],
  ["물건이 아닌 답", `${RECALL(["안마의자"], "old")}; $("word").value = "아무거나"; $("tell").requestSubmit()`],
  ["긴 답 두 개", RECALL(["아주 길게 적은 선물 이름 스무 글자", "띄어쓰기없이스무글자를꽉채운이름이에요"], "borrow")],
  ["세 번 다 적고 돌아왔을 때", RECALL(["홍삼", "", "돋보기"], null)],
  ["긴 답에서 고르기", RESULT(["아주 길게 적은 따뜻한 겨울용 양말", "띄어쓰기없이스무글자를꽉채운등산양말", "무선 전기장판"])],
  ["모두 AI도 말한 답", RESULT(["핸드크림", "만년필", "초콜릿"], ["envy", "into", "low"])],
  ["떠올린 것을 보자기에 싸는 창", `${RESULT(["핸드크림", "손톱깎이"])}; $("wrap").click()`],
  ["선물을 받아 맞히는 중", GIFT(["핸드크림"])],
  ["세 번 다 틀렸을 때", GIFT(["핸드크림", "띄어쓰기없이스무글자를꽉채운이름이에요", "꽃"], true)],
  ["보자기에 싸는 창", `const g = ${COMMON_GIFT}; go({ view: "alts", gift: g, keep: new Set(reasonsOf(g)), pick: 0 }); $("wrap").click()`],
  ["준 선물", `store([{ q: "x", name: "록시땅", n: 6, week: "2026-01-04", day: "퇴사", date: "2026-05-08", buy: "2026-05-01", who: "김 대리" }]); go({ view: "home", gift: null, topic: null })`],
  ["분야", `go({ view: "topic", topic: DATA.questions[0] })`],
  ["덜 뻔한 선물", `open(GIFTS.find(g => g.by.length === 1 && reasonsOf(g).length))`],
  ["카톡 교환권 순위에 있는 선물", `find("스타벅스 기프티콘")`],
  ["기록 없는 선물", `find("메가커피 쿠폰")`],
  ["AI가 한 말 펼치기", `go({ view: "home", gift: null, topic: null }); document.querySelectorAll("details").forEach(d => d.open = true)`],
];
// 화면 밖으로 나간 요소, 44px보다 낮은 단추, 그림에 가린 AI의 답
const MEASURE = `
  const out = [], W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W) out.push("화면이 옆으로 밀림 " + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll("#app *, dialog[open] *")) {
    if (e.closest("svg") || !e.getClientRects().length) continue;
    const r = e.getBoundingClientRect(), name = e.tagName.toLowerCase() + (e.id ? "#" + e.id : e.className ? "." + e.className : "");
    if (r.width && (r.right > W + 1 || r.left < -1)) out.push("넘침 " + name + " " + Math.round(r.right));
    if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== "inline" && e.clientWidth) out.push("글이 칸을 넘음 " + name);
    if (e.matches("button, .main, .plain") && r.height < 43.5) out.push("낮은 단추 " + name + " " + Math.round(r.height));
  }
  for (const e of document.querySelectorAll(".try")) if (e.clientHeight && e.scrollHeight > e.clientHeight + 1) out.push("칸 속 글이 넘침 " + e.textContent);
  const names = [...document.querySelectorAll(".scene b, .try small")].map(b => b.getBoundingClientRect().bottom), top = $("gift").getBoundingClientRect().top;
  if (Math.max(...names) > top + 1) out.push("보자기가 AI의 답을 덮음 " + Math.round(Math.max(...names) - top));
  return [...new Set(out)];`;

const server = await serve(path.join(HERE, "dist"));
const size = (page, width, scale = 1) => page.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: scale, mobile: width < 700 });
const show = (page, code) => page.run(`localStorage.clear(); if ($("dlg").open) $("dlg").close(); scrollTo(0, 0); ${wait} ${code}; await new Promise(r => setTimeout(r, 60));`);
async function browser(work) {
  const page = await chrome({ width: 390, height: 844, mobile: true });
  // 움직임을 줄인 기기로 열어, 저절로 흔들지 않고 결과만 나오게 한다
  await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try { await page.goto(server.url); return await work(page) } finally { await page.close() }
}
// 브라우저 세 개가 폭을 두 개씩 나눠 맡고, 하나는 그림을 찍는다
const measure = widths => browser(async page => {
  const out = [];
  for (const width of widths) {
    await size(page, width);
    for (const [name, code] of [...SCREENS, ...MORE]) {
      await show(page, code);
      for (const p of await page.run(MEASURE)) out.push(`${width}px ${name}: ${p}`);
    }
  }
  return out;
});
const draw = () => browser(async page => {
  await size(page, 390, 2);
  const shots = [];
  for (const [name, code, scroll] of SCREENS) {
    await show(page, code);
    await page.run(typeof scroll === "string" ? `document.querySelector(${JSON.stringify(scroll)}).scrollIntoView(); scrollBy(0, -16)` : `scrollTo(0, ${scroll || 0})`);
    await page.run(`await new Promise(r => setTimeout(r, 700))`);  // 색이 바뀌는 움직임이 끝날 때까지
    shots.push([name, (await page.send("Page.captureScreenshot", { format: "png" })).data]);
  }
  const png = await page.run(`
    const shots = ${JSON.stringify(shots)}, w = 390, h = 844, gap = 36, top = 58, c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = gap + 4 * (w + gap); c.height = Math.ceil(shots.length / 4) * (top + h) + gap * 2;
    x.fillStyle = "#C9D3DB"; x.fillRect(0, 0, c.width, c.height);
    await document.fonts.load('600 24px "IBM Plex Sans KR"', shots.map(s => s[0]).join(""));
    for (const [i, [name, data]] of shots.entries()) {
      const left = gap + (i % 4) * (w + gap), y = Math.floor(i / 4) * (top + h + gap / 2) + top;
      const img = new Image(); img.src = "data:image/png;base64," + data; await img.decode();
      x.fillStyle = "#14243A"; x.font = '600 24px "IBM Plex Sans KR","Malgun Gothic",sans-serif'; x.fillText((i + 1) + ". " + name, left, y - 18);
      x.save(); x.beginPath(); x.rect(left, y, w, h); x.clip(); x.drawImage(img, left, y, w, h); x.restore();
    }
    return c.toDataURL("image/png").split(",")[1];`);
  fs.mkdirSync(path.join(HERE, "docs"), { recursive: true });
  fs.writeFileSync(path.join(HERE, "docs", "screens.png"), Buffer.from(png, "base64"));
});
try {
  const [a, b, c] = await Promise.all([measure(WIDTHS.slice(0, 2)), measure(WIDTHS.slice(2, 4)), measure(WIDTHS.slice(4)), draw()]);
  const bad = [...a, ...b, ...c];
  bad.forEach(x => console.log(x));
  console.log(`화면 ${SCREENS.length + MORE.length}개를 폭 ${WIDTHS.join(", ")}px에서 잼: 문제 ${bad.length}건\ndocs/screens.png`);
  process.exitCode = bad.length ? 1 : 0;
} finally {
  server.close();
}
