// 설치된 크롬을 화면 없이 띄워 조종하는 최소 도구 (추가 패키지 없음). 공유 그림을 만들고 화면을 잴 때만 쓴다.
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const CHROME = [
  process.env.CHROME,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(p => p && fs.existsSync(p));
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };

// 폴더 하나를 base 경로 아래에서 보여 주는 서버 (GitHub Pages처럼 /gift-forecast/ 밑에 둘 수 있다)
export function serve(dir, base = "/") {
  return new Promise(ok => {
    const server = http.createServer((req, res) => {
      const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      let file = path.join(dir, p.startsWith(base) ? p.slice(base.length) : "?");
      if (p.endsWith("/")) file = path.join(file, "index.html");
      if (!path.resolve(file).startsWith(path.resolve(dir)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end() }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}${base}`, close: () => server.close() }));
  });
}

export async function chrome({ width, height, scale = 1, mobile = false }) {
  if (!CHROME) throw new Error("크롬을 못 찾았어요. CHROME 환경변수에 실행 파일 경로를 넣어 주세요.");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "gift-chrome-"));
  const child = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "about:blank"], { stdio: "ignore" });
  const portFile = path.join(profile, "DevToolsActivePort");
  while (!fs.existsSync(portFile) || !fs.readFileSync(portFile, "utf8").includes("\n")) await new Promise(r => setTimeout(r, 50));
  const port = fs.readFileSync(portFile, "utf8").split("\n")[0];
  const target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page");
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise(ok => { ws.onopen = ok });
  let id = 0;
  const pending = new Map(), listeners = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id) { const { ok, fail } = pending.get(m.id); pending.delete(m.id); m.error ? fail(new Error(m.error.message)) : ok(m.result) }
    else listeners.forEach(f => f(m));
  };
  const send = (method, params = {}) => new Promise((ok, fail) => { pending.set(++id, { ok, fail }); ws.send(JSON.stringify({ id, method, params })) });
  await send("Page.enable"); await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile });
  return {
    send, on: f => listeners.push(f),
    async goto(url) {
      const loaded = new Promise(ok => { const f = m => { if (m.method === "Page.loadEventFired") { listeners.splice(listeners.indexOf(f), 1); ok() } }; listeners.push(f) });
      await send("Page.navigate", { url }); await loaded;
    },
    async run(code) {
      const r = await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async close() {
      const gone = new Promise(ok => child.once("exit", ok));
      send("Browser.close").catch(() => {});  // 답을 주기 전에 꺼질 수 있어서 꺼지는 것만 기다린다
      await gone;
      await new Promise(r => setTimeout(r, 300));
      // 윈도우가 파일을 늦게 놓아줄 때가 있다. 임시 폴더라 못 지워도 일은 끝난 것으로 본다
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    },
  };
}
