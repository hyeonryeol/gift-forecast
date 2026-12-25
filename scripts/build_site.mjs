// 배포할 사이트(dist/)를 만든다: 처음 화면, 질문 18개, 선물마다 내용이 이미 들어 있는 HTML 한 장씩.
// 잘 모르는 사람에게 줄 선물(stranger/), 그리고 검색에는 내놓지 않을 화면 셋(recall/ 떠올리기, result/ 고른 결과의 예시, gift/ 보자기에 싼 선물)도 만든다.
//
//   node scripts/build_site.mjs
//
// 화면을 그리는 코드는 js/ 하나뿐이다. 여기서는 아주 작은 가짜 document를 주고 그 코드를 그대로 돌려
// 나온 글자를 index.html 틀에 끼워 넣는다. 그래서 미리 만든 화면과 브라우저 화면이 어긋나지 않는다.
// 스타일(app.css)은 페이지마다 <style>로 넣어, 첫 화면이 다른 파일을 기다리지 않게 한다.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(HERE, "dist");
const SITE = (process.env.SITE_URL || "https://hyeonryeol.github.io/gift-forecast/").replace(/\/*$/, "/");
const read = f => fs.readFileSync(path.join(HERE, f), "utf8");
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---- 앱 코드를 돌릴 가짜 document ---- */
function element() {
  const classes = new Set(), attrs = {};
  return {
    innerHTML: "", textContent: "", className: "", hidden: false, dataset: {}, attrs, classes,
    classList: { toggle: (c, on) => on ? classes.add(c) : classes.delete(c) },
    setAttribute: (k, v) => { attrs[k] = v }, getAttribute: k => attrs[k] ?? null,
    querySelector: () => null, querySelectorAll: () => [], insertAdjacentHTML() {}, remove() {},
  };
}
const els = {}, get = id => els[id] ??= element();
let lanes = [], three = [];
const context = vm.createContext({
  document: { documentElement: { dataset: { root: "/" } }, getElementById: get, querySelectorAll: q => q === ".lane" ? lanes : q === ".lane-guess" ? three : [], title: "" },
  location: { href: SITE, pathname: "/", hash: "" },
  history: { pushState() {}, replaceState() {} },
  addEventListener() {}, scrollTo() {}, setTimeout: () => 0, clearTimeout() {},
  fetch: () => new Promise(() => {}),  // 데이터는 아래에서 직접 넣는다
  URL, URLSearchParams, console, btoa, atob, TextEncoder, TextDecoder,
});
const run = code => vm.runInContext(code, context);
const template = read("index.html"), SCRIPTS = [...template.matchAll(/<script src="(js\/[a-z]+\.js)">/g)].map(m => m[1]);
SCRIPTS.forEach(f => run(read(f)));
const lane = dataset => { const said = element(); return Object.assign(element(), { dataset, said, querySelector: () => said }) };
lanes = run("AIS.map(a => a[0])").map(ai => lane({ ai }));
three = [0, 1, 2].map(n => lane({ n: String(n) }));
context.INPUT = read("data/gifts.json");
context.INPUT_WORDS = read("data/words.json");
run("use(JSON.parse(INPUT)); useWords(JSON.parse(INPUT_WORDS))");

function render(state) {
  context.STATE = state;
  run("S = { ...S, gift: null, topic: null, keep: new Set(), pick: 0, ...STATE() }; render()");
  let scene = get("scene").innerHTML;
  for (const c of lanes) scene = scene.replace(new RegExp(`class="lane" data-ai="${c.dataset.ai.replace(/[./]/g, "\\$&")}"(>.*?<p class="try">)`), (_, name) => `class="${["lane", ...c.classes].join(" ")}" data-ai="${c.dataset.ai}"${name}${c.said.innerHTML}`);
  for (const c of three) scene = scene.replace(new RegExp(`class="lane-guess" data-n="${c.dataset.n}"(>.*?<p class="try">)`), (_, name) => `class="${["lane-guess", ...c.classes].join(" ")}" data-n="${c.dataset.n}"${name}${c.said.innerHTML}`);
  scene = scene.replace(/(<svg id="gift"[^>]*>)<\/svg>/, (_, open) => open + get("gift").innerHTML + "</svg>");
  return { view: [get("app").className, ...get("app").classes].join(" "), back: !get("back").hidden, ask: get("ask").innerHTML, verdict: get("verdict").textContent, sentence: get("sentence").textContent, label: get("scene").attrs["aria-label"] || "", scene, panel: get("panel").innerHTML, meta: run("meta(S)") };
}

/* ---- 틀에 끼워 넣기 ---- */
const css = read("app.css").replace(/\/\*[^]*?\*\//g, "").replace(/\n\s*/g, "\n").trim();
function put(html, from, to) {
  if (html.split(from).length !== 2) throw new Error(`index.html에서 바꿀 자리를 못 찾음: ${from}`);
  return html.replace(from, () => to);
}
function page(p, { url, root, image, hidden }) {
  // app.js는 사이트 맨 위를 "/"로 알고 링크를 만들었다. 이 페이지 깊이에 맞는 상대 주소로 바꾼다
  const relink = html => html.replace(/href="\/(?!\/)/g, `href="${root}`);
  const og = `${hidden ? `<meta name="robots" content="noindex">` : `<link rel="canonical" href="${esc(url)}">`}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(run("NAME"))}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(p.meta.title)}">
<meta property="og:description" content="${esc(p.meta.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
</head>`;
  let h = template;
  h = put(h, `<html lang="ko">`, `<html lang="ko" data-root="${root}">`);
  h = h.replace(/<title>.*<\/title>/, () => `<title>${esc(p.meta.title)}</title>`);
  h = h.replace(/<meta name="description" content=".*">/, () => `<meta name="description" content="${esc(p.meta.description)}">`);
  h = put(h, "</head>", og);
  h = put(h, `<link rel="stylesheet" href="app.css">`, `<style>\n${css}\n</style>`);
  h = h.replace(/src="js\//g, `src="${root}js/`);
  h = put(h, `id="app" class="home"`, `id="app" class="${p.view}"`);
  h = put(h, `id="ask"></div>`, `id="ask">${p.ask}</div>`);
  if (p.back) h = put(h, `type="button" hidden>처음으로`, `type="button">처음으로`);
  h = h.replace(/(<h1 id="verdict">).*(<\/h1><p id="sentence">).*(<\/p><\/div>)/, (_, a, b, c) => a + esc(p.verdict) + b + esc(p.sentence) + c);
  h = h.replace(/(<div class="scene" [^>]*)><\/div>/, (_, a) => `${a} aria-label="${esc(p.label)}">${p.scene}</div>`);
  h = h.replace(/<main class="panel" id="panel">.*<\/main>/, () => `<main class="panel" id="panel" data-ready="1">${relink(p.panel)}</main>`);
  return h;
}
function write(file, text) {
  const to = path.join(OUT, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
}

/* ---- 만들기 ---- */
fs.rmSync(OUT, { recursive: true, force: true });
for (const f of ["app.css", ...SCRIPTS, "data/gifts.json", "data/words.json"]) write(f, read(f));
if (fs.existsSync(path.join(HERE, "og"))) fs.cpSync(path.join(HERE, "og"), path.join(OUT, "og"), { recursive: true });
const picture = (...names) => {  // 선물 그림이 없으면 그 질문 그림, 그것도 없으면 처음 화면 그림
  const file = names.find(n => fs.existsSync(path.join(HERE, "og", n + ".png"))) || "home";
  return SITE + encodeURI(`og/${file}.png`);
};
const questions = JSON.parse(context.INPUT).questions, urls = [];
// hidden: 앱 안에서만 여는 화면. 검색에 나오지 않게 하고 주소 목록에도 넣지 않는다
const add = (dir, p, image, hidden = false) => {
  const url = SITE + encodeURI(dir);
  write(dir + "index.html", page(p, { url, root: "../".repeat(dir.split("/").length - 1) || "./", image, hidden }));
  if (!hidden) urls.push(url);
};
add("", render(() => ({ view: "home" })), picture("home"));
questions.forEach((q, qi) => {
  add(`${q.slug}/`, render(() => run(`({ view: "topic", topic: DATA.questions[${qi}] })`)), picture(q.slug));
  q.gifts.forEach((g, gi) => {
    const p = render(() => run(`(() => { const gift = GIFTS.find(x => x.id === ${JSON.stringify(`${q.slug}/${gi}`)}); return { view: "forecast", gift, keep: new Set(reasonsOf(gift)) } })()`));
    const slug = run(`DATA.questions[${qi}].gifts[${gi}].slug`);
    add(`${q.slug}/${slug}/`, p, picture(`${q.slug}--${slug}`, q.slug));
  });
});
add("stranger/", render(() => ({ view: "stranger", to: "" })), picture("stranger", "home"));
add("recall/", render(() => run(`({ view: "recall", recall: newRecall() })`)), picture("home"), true);
add("result/", render(() => run(`({ view: "result", result: sampleResult(), choose: null })`)), picture("home"), true);
add("gift/", render(() => ({ view: "wrapped", wrap: { q: "", n: "선물", to: "", say: "", k: [], own: true }, opened: false, tries: [], heard: false })), picture("gift"), true);
const week = JSON.parse(context.INPUT).week;
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${esc(u)}</loc><lastmod>${week}</lastmod></url>`).join("\n")}\n</urlset>\n`);
write("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE}sitemap.xml\n`);
// 지난주에 있던 선물이 이번 주 답변에서 빠지면 그 주소는 없어진다. 빈 화면 대신 돌아갈 길을 준다
const base = new URL(SITE).pathname;
write("404.html", `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>없는 페이지 | ${run("NAME")}</title><link rel="stylesheet" href="${base}app.css"></head><body><main class="panel"><h1>이 선물은 이번 주 기록에 없어요</h1><p>매주 다시 재기 때문에, AI가 더는 추천하지 않는 선물은 페이지가 사라져요.</p><p><a href="${base}">처음 화면에서 다시 찾기</a></p></main></body></html>\n`);
write(".nojekyll", "");
console.log(`dist/ 에 페이지 ${urls.length}장`);
