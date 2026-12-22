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
const SCREENS = [
  ["처음 화면", `go({ view: "home", gift: null, topic: null })`],
  ["아주 뻔한 선물", `open(${COMMON_GIFT})`],
  ["이유는 지키고 덜 뻔하게", `const g = ${COMMON_GIFT}; go({ view: "alts", gift: g, keep: new Set(reasonsOf(g)), pick: 0 })`, 200],
  ["줄 날 정하기", `const g = ${COMMON_GIFT}; go({ view: "alts", gift: g, keep: new Set(reasonsOf(g)), pick: 0 }); $("when").click(); document.querySelectorAll("[data-day]")[1].click()`],
  ["적어 둔 선물", `const g = ${COMMON_GIFT}, a = alternatives(g, new Set(reasonsOf(g)))[0].a; const d = comingDays(ymd(new Date()), 2)[1]; saveGift(a, { ...d, buy: buyDay(ymd(new Date()), d.date, 7) }); go({ view: "home", gift: null, topic: null })`, 380],
  ["AI가 말해 주지 않은 것", `go({ view: "home", gift: null, topic: null })`, ".found"],
];
const MORE = [
  ["분야", `go({ view: "topic", topic: DATA.questions[0] })`],
  ["덜 뻔한 선물", `open(GIFTS.find(g => g.by.length === 1 && reasonsOf(g).length))`],
  ["카톡 교환권 순위에 있는 선물", `find("스타벅스 기프티콘")`],
  ["기록 없는 선물", `find("메가커피 쿠폰")`],
  ["AI가 한 말 펼치기", `go({ view: "home", gift: null, topic: null }); document.querySelectorAll("details").forEach(d => d.open = true)`],
];
// 화면 밖으로 나간 요소와, 44px보다 낮은 단추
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
  return [...new Set(out)];`;

const server = await serve(path.join(HERE, "dist"));
const page = await chrome({ width: 390, height: 844, mobile: true });
const size = (width, scale = 1) => page.send("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: scale, mobile: width < 700 });
const show = async code => {
  await page.goto(server.url);
  await page.run(`localStorage.clear(); ${wait} ${code}; await new Promise(r => setTimeout(r, 60));`);
};
let bad = 0;
try {
  for (const width of WIDTHS) {
    await size(width);
    for (const [name, code] of [...SCREENS, ...MORE]) {
      await show(code);
      for (const p of await page.run(MEASURE)) { bad++; console.log(`${width}px ${name}: ${p}`) }
    }
  }
  console.log(`화면 ${SCREENS.length + MORE.length}개를 폭 ${WIDTHS.join(", ")}px에서 잼: 문제 ${bad}건`);

  await size(390, 2);
  const shots = [];
  for (const [name, code, scroll] of SCREENS) {
    await show(code);
    await page.run(typeof scroll === "string" ? `document.querySelector(${JSON.stringify(scroll)}).scrollIntoView(); scrollBy(0, -16)` : `scrollTo(0, ${scroll || 0})`);
    await page.run(`await new Promise(r => setTimeout(r, 900))`);  // 비와 색이 바뀌는 움직임이 끝날 때까지
    shots.push([name, (await page.send("Page.captureScreenshot", { format: "png" })).data]);
  }
  const png = await page.run(`
    const shots = ${JSON.stringify(shots)}, w = 390, h = 844, gap = 36, top = 58, c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = gap + 3 * (w + gap); c.height = 2 * (top + h) + gap * 2;
    x.fillStyle = "#DDE7ED"; x.fillRect(0, 0, c.width, c.height);
    await document.fonts.load('600 24px "IBM Plex Sans KR"', shots.map(s => s[0]).join(""));
    for (const [i, [name, data]] of shots.entries()) {
      const left = gap + (i % 3) * (w + gap), y = Math.floor(i / 3) * (top + h + gap / 2) + top;
      const img = new Image(); img.src = "data:image/png;base64," + data; await img.decode();
      x.fillStyle = "#14243A"; x.font = '600 24px "IBM Plex Sans KR","Malgun Gothic",sans-serif'; x.fillText((i + 1) + ". " + name, left, y - 18);
      x.save(); x.beginPath(); x.roundRect(left, y, w, h, 22); x.clip(); x.drawImage(img, left, y, w, h); x.restore();
    }
    return c.toDataURL("image/png").split(",")[1];`);
  fs.mkdirSync(path.join(HERE, "docs"), { recursive: true });
  fs.writeFileSync(path.join(HERE, "docs", "screens.png"), Buffer.from(png, "base64"));
  console.log("docs/screens.png");
} finally {
  await page.close();
  server.close();
}
process.exitCode = bad ? 1 : 0;
