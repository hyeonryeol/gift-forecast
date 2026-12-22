// 공유 그림(og/*.png)을 만든다: 처음 화면, 질문 18개, 뻔한 선물마다 한 장. 새 주 데이터를 받으면 다시 돌린다.
//
//   node scripts/build_site.mjs && node scripts/og_images.mjs && node scripts/build_site.mjs
//
// 앱을 크롬으로 열고, 앱의 보자기 그림(bundle)과 카드 도구(wrap, svgImage)를 그대로 빌려 그린다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chrome, serve } from "./chrome.mjs";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(HERE, "og");

async function paint({ title, big, sub, reasons, on, sky }) {
  const W = 1200, H = 630, L = 72, TEXT = 660, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = H;
  const D = `"Bagel Fat One","Malgun Gothic",sans-serif`, B = `"IBM Plex Sans KR","Malgun Gothic",sans-serif`;
  const all = [NAME, title, big, sub, WEEK, "측정 출처: GenRank.com"].join(" ");
  await Promise.all([document.fonts.load(`400 90px "Bagel Fat One"`, all), document.fonts.load(`600 30px "IBM Plex Sans KR"`, all), document.fonts.load(`400 30px "IBM Plex Sans KR"`, all)]);
  x.fillStyle = SKY[sky]; x.fillRect(0, 0, W, H);
  const dark = sky === "storm" || sky === "rain";
  x.fillStyle = dark ? "#fff" : INK;
  x.font = `600 28px ${B}`; x.fillText(title, L, 98);
  let size = 104, lines;
  do { x.font = `400 ${size}px ${D}`; lines = wrap(x, big, TEXT, 9); size -= 6 } while (lines.length > 2 && size > 50);
  if (lines.length > 3) lines = wrap(x, big, TEXT, 3);
  let y = 118;
  for (const l of lines) { y += size * 1.14; x.fillText(l, L, y) }
  y += 76;
  x.font = `600 34px ${B}`;
  for (const l of wrap(x, sub, TEXT, 4)) { x.fillText(l, L, y); y += 48 }
  x.font = `400 24px ${B}`; x.fillText(`${WEEK} 측정, 출처: GenRank.com`, L, H - 56);
  const img = await svgImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 14 192 176" width="400" height="367">${bundle(reasons, new Set(on))}</svg>`);
  x.drawImage(img, W - 400 - 48, 132, 400, 367);
  return c.toDataURL("image/png").split(",")[1];
}

const server = await serve(path.join(HERE, "dist"));
const page = await chrome({ width: 800, height: 800 });
try {
  await page.goto(server.url);
  const jobs = await page.run(`
    while (!DATA) await new Promise(r => setTimeout(r, 50));
    const out = [{ file: "home", title: NAME, big: "안 뻔한데 실용적인 선물", sub: "다들 사는 이유는 그대로, 덜 뻔한 선물로", reasons: ORDER, on: ORDER, sky: "clear" }];
    for (const q of DATA.questions) {
      const common = q.gifts.filter(g => g.by.length >= COMMON), rs = sortReasons(new Set(q.gifts.flatMap(g => Object.keys(g.reasons))));
      out.push({ file: q.slug, title: NAME + " · 뻔한 것과 덜 뻔한 것", big: /선물/.test(q.topic) ? q.topic : q.topic + " 선물", sub: (common.length ? "뻔한 선물: " + common.slice(0, 3).map(g => g.name).join(", ") : "AI 3곳 이상이 똑같이 고른 선물 없음") + " · 덜 뻔한 선물 " + (q.gifts.length - common.length) + "개", reasons: rs, on: rs, sky: weather(q.gifts[0].by.length)[0] });
    }
    for (const g of GIFTS.filter(g => g.by.length >= COMMON)) {
      const own = reasonsOf(g), alts = alternatives(g, new Set(own.length ? own : findableReasons(g))).slice(0, 2).map(x => x.a.name);
      out.push({ file: g.q.slug + "--" + g.slug, title: NAME + " · " + g.q.topic, big: g.name, sub: weather(g.by.length)[1] + ". AI " + answeredCount(g) + "곳 중 " + g.by.length + "곳이 추천" + (alts.length ? ". 덜 뻔한 대안은 " + alts.join(", ") : ""), reasons: own, on: own, sky: weather(g.by.length)[0] });
    }
    return out;`);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT);
  for (const { file, ...job } of jobs) {
    const png = await page.run(`return (${paint})(${JSON.stringify(job)})`);
    fs.writeFileSync(path.join(OUT, file + ".png"), Buffer.from(png, "base64"));
  }
  console.log(`og/ 에 그림 ${jobs.length}장`);
} finally {
  await page.close();
  server.close();
}
