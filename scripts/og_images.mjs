// 공유 그림(og/*.png)을 만든다: 처음 화면, 빈 보자기와 보자기에 싼 선물(카톡 미리보기), 질문 18개, 뻔한 선물마다 한 장. 새 주 데이터를 받으면 다시 돌린다.
//
//   node scripts/build_site.mjs && node scripts/og_images.mjs && node scripts/build_site.mjs
//
// 앱을 크롬으로 열고, 앱의 그림(drawLanes)과 줄바꿈(wrap)을 그대로 빌려 그린다.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chrome, serve } from "./chrome.mjs";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(HERE, "og");

async function paint({ title, big, sub, reasons, on, tries, names, plain }) {
  const W = 1200, H = 630, L = 64, TEXT = 500, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = H;
  const all = [NAME, title, big, sub, WEEK, "측정 출처: GenRank.com", ...AIS.map(a => a[1]), ...tries.flatMap(t => [t.text, t.note])].join(" ");
  await Promise.all([700, 600, 500, 400].map(n => document.fonts.load(`${n} 30px "IBM Plex Sans KR"`, all)));
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.fillStyle = INK;
  x.font = `600 28px ${FONT}`; x.fillText(title, L, 96);
  x.letterSpacing = "-3px";
  let size = 100, lines;
  do { size -= 4; x.font = `700 ${size}px ${FONT}`; lines = wrap(x, big, TEXT, 9) } while (lines.length > 2 && size > 48);
  if (lines.length > 3) lines = wrap(x, big, TEXT, 3);
  let y = 122;
  for (const l of lines) { y += size * 1.16; x.fillText(l, L, y) }
  x.letterSpacing = "0px";
  y += 72;
  x.font = `500 32px ${FONT}`;
  for (const l of wrap(x, sub, TEXT, 4)) { x.fillText(l, L, y); y += 47 }
  x.font = `400 22px ${FONT}`; if (!plain) x.fillText(`${WEEK} 측정, 출처: GenRank.com`, L, H - 52);
  await drawLanes(x, 620, 0, 580, H, { tries, reasons, on: new Set(on), size: names ? 24 : 18, ...(names ? { names } : {}) });
  return c.toDataURL("image/png").split(",")[1];
}

const server = await serve(path.join(HERE, "dist"));
// 브라우저 세 개가 그림을 나눠 그린다
const pages = await Promise.all([0, 1, 2].map(() => chrome({ width: 800, height: 800 })));
try {
  await Promise.all(pages.map(p => p.goto(server.url)));
  const ready = `while (!DATA) await new Promise(r => setTimeout(r, 50));`;
  await Promise.all(pages.map(p => p.run(ready)));
  const page = pages[0];
  const jobs = await page.run(`
    const triesOf = g => AIS.map(([ai]) => tryOf(g, ai)), names = ["첫\u00a0번째", "두\u00a0번째", "세\u00a0번째"], none = [], blank = n => Array(n).fill({ text: "?", note: "" });
    const said = exampleTold().map(x => ({ text: x.word, note: saidNote(x), hit: x.by.length > 0 }));
    const out = [
      { file: "home", title: NAME, big: "빈 보자기를 보내 보세요", sub: "받는 사람이 흔들어 보고 맞힌 답에서, AI가 한 번도 안 말한 선물을 골라 드려요", reasons: none, on: none, tries: said, names },
      { file: "guess", title: "보자기가 왔어요", big: "뭐 들었게요?", sub: "휴대폰을 흔들어 보고 세 번 안에 맞혀 보세요", reasons: none, on: none, tries: blank(3), names, plain: true },
      { file: "gift", title: "보자기가 왔어요", big: "풀기 전에 흔들어 보세요", sub: "선물이 들어 있어요", reasons: ["무난함", "실용적", "정성"].filter(r => COLOR[r]), on: ORDER, tries: blank(6), plain: true },
    ];
    for (const q of DATA.questions) {
      const common = q.gifts.filter(g => g.by.length >= COMMON), rs = sortReasons(new Set(q.gifts.flatMap(g => Object.keys(g.reasons))));
      out.push({ file: q.slug, title: NAME, big: giftsOf(q.topic), sub: (common.length ? "뻔한 선물: " + common.slice(0, 3).map(g => g.name).join(", ") : "AI 3곳 이상이 똑같이 고른 선물 없음") + ". 덜 뻔한 선물 " + (q.gifts.length - common.length) + "개", reasons: rs, on: rs, tries: triesOf(GIFTS.filter(g => g.q === q).sort((a, b) => b.by.length - a.by.length)[0]) });
    }
    for (const g of GIFTS.filter(g => g.by.length >= COMMON)) {
      const own = reasonsOf(g), alts = alternatives(g, new Set(own.length ? own : findableReasons(g))).slice(0, 2).map(x => x.a.name);
      out.push({ file: g.q.slug + "--" + g.slug, title: g.q.topic + ", " + NAME, big: g.name, sub: howCommon(g.by.length) + ". AI " + answeredCount(g) + "곳 중 " + g.by.length + "곳이 맞힘" + (alts.length ? ". 덜 뻔한 대안은 " + alts.join(", ") : ""), reasons: own, on: own, tries: triesOf(g) });
    }
    return out;`);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT);
  const left = [...jobs];
  await Promise.all(pages.map(async p => {
    for (let job; (job = left.shift());) {
      const { file, ...what } = job, png = await p.run(`return (${paint})(${JSON.stringify(what)})`);
      fs.writeFileSync(path.join(OUT, file + ".png"), Buffer.from(png, "base64"));
    }
  }));
  console.log(`og/ 에 그림 ${jobs.length}장`);
} finally {
  await Promise.all(pages.map(p => p.close()));
  server.close();
}
