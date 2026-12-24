"use strict";
/* ---- 카드 ---- */
const FONT = `"IBM Plex Sans KR","Malgun Gothic",sans-serif`;
function wrap(x, text, maxW, maxLines) {
  // 한국어는 띄어쓰기 단위로, 한 단어가 너무 길면 글자 단위로 자른다
  const lines = [];
  let line = "";
  for (const word of text.split(/(\s+)/)) {
    const next = line + word;
    if (x.measureText(next).width <= maxW || !line.trim()) {
      if (x.measureText(next).width <= maxW) { line = next; continue }
      for (const ch of word) {
        if (x.measureText(line + ch).width > maxW) { lines.push(line); line = "" }
        line += ch;
      }
      continue;
    }
    lines.push(line.trimEnd());
    line = word.trimStart();
  }
  if (line.trim()) lines.push(line.trimEnd());
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last && x.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}
// 화면과 같은 그림: AI 여섯 칸에 저마다 댄 이름, 가운데 보자기. tries는 AI 순서대로 tryOf()가 돌려준 값
async function drawLanes(x, left, top, w, h, { tries, reasons, on, size = 26, names = AIS.map(a => a[1]) }) {
  const lane = w / names.length;
  x.textAlign = "center";
  names.forEach((name, i) => {
    const a = Math.round(left + i * lane), b = Math.round(left + (i + 1) * lane), mid = (a + b) / 2, t = tries[i];
    x.fillStyle = t.hit ? "#213A5C" : t.off ? "#fff" : "#DCE9F0";
    x.fillRect(a, top, b - a, h);
    if (i) { x.fillStyle = "#fff"; x.fillRect(a - 1, top, 2, h) }
    x.fillStyle = t.hit ? "#fff" : INK; x.font = `600 ${size * .82}px ${FONT}`;
    name.split(/ (?=[^ ]+$)/).forEach((l, k) => x.fillText(l, mid, top + size * (1.6 + k * 1.05)));
    x.font = `${t.hit ? 700 : 400} ${size}px ${FONT}`;
    const lines = wrap(x, t.text, b - a - size * .5, 3);
    lines.forEach((l, k) => x.fillText(l, mid, top + size * (4.3 + k * 1.2)));
    x.font = `400 ${size * .8}px ${FONT}`;
    x.fillText(t.note, mid, top + size * (4.3 + lines.length * 1.2));
  });
  x.textAlign = "left";
  const bw = Math.min(w * .62, (h - size * 8.6) * 192 / 176), bh = bw * 176 / 192;
  const img = await svgImage(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 14 192 176" width="${Math.round(bw)}" height="${Math.round(bh)}">${bundle(reasons, on)}</svg>`);
  x.drawImage(img, left + (w - bw) / 2, top + h - bh * .985, bw, bh);
}
function svgImage(svg) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = fail;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  });
}
async function drawCard(g, a, kept, all) {
  // 구글 웹 글꼴은 글자 묶음별로 나눠 받으므로, 카드에 쓸 글자를 넘겨 그 묶음까지 받아 둔다
  const q0 = a.reasons[kept[0]] && a.reasons[kept[0]][0], tries = AIS.map(([ai]) => tryOf(a, ai));
  const text = [...tries.flatMap(t => [t.text, t.note]), g.name, a.name, NAME, "대신 안 뻔한데 실용적인 선물 지킨 이유 곳 중 만 맞혔어요 측정 출처", kept.join(","), WEEK, q0 ? q0.quote : "", ...AIS.map(x => x[1])].join(" ");
  await Promise.all([700, 600, 400].map(n => document.fonts.load(`${n} 30px "IBM Plex Sans KR"`, text))).catch(() => {});
  const W = 1080, H = 1350, L = 72, MW = W - L * 2, c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = W; c.height = H;
  x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
  x.fillStyle = INK; x.letterSpacing = "-2px";
  let y = 128, size = 132, lines;
  x.font = `700 50px ${FONT}`;
  for (const l of wrap(x, `${g.name} 대신`, MW, 2)) { x.fillText(l, L, y); y += 62 }
  do { size -= 8; x.font = `700 ${size}px ${FONT}`; lines = wrap(x, a.name, MW, 9) } while (lines.length > 2 && size > 64);
  y += size * .72;
  for (const l of wrap(x, a.name, MW, 2)) { x.fillText(l, L, y); y += size * 1.12 }
  x.letterSpacing = "0px";
  // 아래 글은 바닥에서부터 자리를 잡고, 그림은 남은 칸을 채운다
  x.font = `400 28px ${FONT}`;
  const quote = q0 ? wrap(x, `${AI_NAME[q0.ai] || ""} “${q0.quote}”`, MW, 2) : [];
  const quoteY = H - 128 - (quote.length - 1) * 42, whyY = quoteY - 58;
  quote.forEach((l, i) => x.fillText(l, L, quoteY + i * 42));
  x.font = `600 36px ${FONT}`;
  x.fillText(wrap(x, `지킨 이유: ${kept.join(", ")}`, MW, 1)[0], L, whyY);
  x.fillText(`AI ${answeredCount(a)}곳 중 ${a.by.length}곳만 맞혔어요`, L, whyY - 52);
  x.font = `400 24px ${FONT}`; x.fillStyle = "#4B5C72";
  x.fillText(`${NAME}. ${WEEK} 측정, 출처: GenRank.com`, L, H - 52, MW);
  const top = y - size * .72;
  await drawLanes(x, 0, top, W, whyY - 122 - top, { tries, reasons: all, on: new Set(kept), size: 25 });
  return c;
}
const fileName = (g, a) => `${NAME}-${g.name}-대신-${a.name}.png`.replace(/[\\/:*?"<>|\s]+/g, "-");
function toast(text, where = "say-toast") { const t = $(where); if (t) { t.textContent = text; if (t.scrollIntoView) t.scrollIntoView({ block: "nearest" }) } }

async function card(g, a, kept, all) {
  const d = $("dlg");
  d.setAttribute("aria-label", "선물 카드");
  d.innerHTML = `<div class="card"><p class="making">카드를 그리는 중이에요.</p></div>
  <div class="acts"><button class="main" id="sh" type="button">공유하기</button><button class="plain" id="sv" type="button" disabled>저장</button><button class="plain" id="x" type="button">닫기</button></div><p id="say-toast" role="status"></p>`;
  $("x").onclick = () => d.close();
  d.showModal();
  let canvas;
  try {
    canvas = await drawCard(g, a, kept, all);
    canvas.className = "shot";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", `${g.name} 대신 ${a.name}. 지킨 이유: ${kept.join(", ")}`);
    d.querySelector(".card").replaceChildren(canvas);
    $("sv").disabled = false;
  } catch (e) {
    d.querySelector(".card").innerHTML = `<p class="making">카드를 그리지 못했어요. 링크로 공유해 주세요.</p>`;
  }
  $("sv").onclick = () => canvas.toBlob(blob => {
    if (!blob) return toast("이미지를 만들지 못했어요. 다시 눌러 주세요.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = fileName(g, a);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    toast("이미지를 저장했어요.");
  }, "image/png");
  $("sh").onclick = () => share(g, a, kept, canvas);
}
async function share(g, a, kept, canvas) {
  const url = location.href, text = `${g.name} 대신 ${a.name}: ‘${kept.join(", ")}’은 그대로, 덜 뻔한 선물`;
  try {
    if (canvas && navigator.canShare) {
      const blob = await new Promise(r => canvas.toBlob(r, "image/png"));
      const file = blob && new File([blob], fileName(g, a), { type: "image/png" });
      if (file && navigator.canShare({ files: [file] })) return await navigator.share({ files: [file], text: `${text}\n${url}` });
    }
    if (navigator.share) return await navigator.share({ title: NAME, text, url });
    await navigator.clipboard.writeText(url);
    toast("링크를 복사했어요. 붙여 넣어 보내 주세요.");
  } catch (e) {
    if (e && e.name === "AbortError") return;  // 공유 창을 그냥 닫은 경우
    showLink(url);
  }
}
// 공유도 복사도 막힌 브라우저에서는 링크를 보여 준다
function showLink(url, where = "say-toast") {
  const t = $(where);
  if (!t) return;
  let shown = url;
  try { shown = decodeURI(url) } catch (_) {}
  t.innerHTML = `이 링크를 복사해 보내 주세요.<input class="copy" readonly aria-label="공유 링크" value="${esc(shown)}">`;
  const box = t.querySelector("input");
  box.focus(); box.select();
}
