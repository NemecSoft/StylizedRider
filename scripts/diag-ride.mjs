/**
 * 临时探针：连上真实 WebView2 窗口的 CDP，采一段帧时间，再看服务端 diag。
 * 用法：node scripts/tmp-exe-probe.mjs <cdpPort> <httpPort> <秒>
 */
import WebSocket from "ws";

const cdpPort = Number(process.argv[2] || 9221);
const httpPort = Number(process.argv[3] || 8200);
const seconds = Number(process.argv[4] || 30);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findPage() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json();
      const page = list.find((t) => t.type === "page" && /^http:\/\/127\.0\.0\.1/.test(t.url));
      if (page?.webSocketDebuggerUrl) return page;
    } catch {}
    await sleep(500);
  }
  throw new Error("no page target on " + cdpPort);
}

function cdp(ws) {
  let id = 0;
  const pending = new Map();
  ws.on("message", (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? rej(new Error(JSON.stringify(msg.error))) : res(msg.result);
    }
  });
  return (method, params = {}) =>
    new Promise((res, rej) => {
      const n = ++id;
      pending.set(n, { res, rej });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
}

const ev = (send, expression, awaitPromise = false) =>
  send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise });

const page = await findPage();
console.log("target:", page.url);
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 64 * 1024 * 1024 });
await new Promise((r, j) => (ws.once("open", r), ws.once("error", j)));
const send = cdp(ws);
await send("Runtime.enable");
await send("Page.enable");

const state = async () => (await ev(send, `document.querySelector('#app')?.dataset?.state || window.__nr?.Z?.state || ''`)).result?.value;

// 没有 __nr 说明是普通 URL：切到 ?debug 再测（调试钩子只在 ?debug 下挂出去）
if (!(await ev(send, `!!window.__nr`)).result?.value) {
  console.log("navigating to ?debug ...");
  await send("Page.navigate", { url: `http://127.0.0.1:${httpPort}/?debug` });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev(send, `!!window.__nr`)).result?.value) break;
  }
}

// 进房：点建房，等状态到 ride（建房会走 dive→rise→ride）
let info = (await ev(send, `(() => ({ hasBtn: !!document.querySelector('#create-room'), st: window.__nr?.Z?.state }))()`)).result.value;
console.log("title probe:", info);
if (info.hasBtn) {
  await ev(send, `document.querySelector('#create-room').click()`);
  await sleep(1500);
  const joined = (await ev(send, `window.__nr?.Pu?.roomCode || ''`)).result?.value;
  console.log("room code:", joined);
}

// 等落地骑行
for (let i = 0; i < 60; i++) {
  const st = (await ev(send, `window.__nr?.Z?.state`)).result?.value;
  if (st === "ride") break;
  await sleep(500);
}
console.log("state:", (await ev(send, `window.__nr?.Z?.state`)).result?.value);

// 按住 W 骑
const key = (type) =>
  send("Input.dispatchKeyEvent", { type, key: "w", code: "KeyW", windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
await key("keyDown");

// 在页面里采帧
const probe = `
new Promise((resolve) => {
  const t = [];
  let last = performance.now();
  const t0 = last;
  function tick(now) {
    t.push(now - last);
    last = now;
    if (now - t0 < ${seconds * 1000}) requestAnimationFrame(tick);
    else {
      const s = t.slice(3).sort((a, b) => a - b);
      const q = (p) => +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2);
      resolve({
        frames: s.length,
        fps: +(s.length / ((now - t0) / 1000)).toFixed(1),
        p50: q(0.5), p95: q(0.95), p99: q(0.99), max: +s[s.length - 1].toFixed(2),
        over25: s.filter((v) => v > 25).length,
        over45: s.filter((v) => v > 45).length,
        worst: t.map((v, i) => [i, +v.toFixed(1)]).filter((x) => x[1] > 40).slice(0, 40),
      });
    }
  }
  requestAnimationFrame(tick);
})`;
const res = await ev(send, probe, true);
await key("keyUp");
console.log("frames:", JSON.stringify(res.result.value, null, 1));

// 服务端 diag 尾部
try {
  const txt = await (await fetch(`http://127.0.0.1:${httpPort}/api/diag?limit=400`)).text();
  const rows = txt.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const stalls = rows.filter((r) => r.k === "stall");
  console.log("diag rows:", rows.length, "stalls:", stalls.length);
  console.log("boot:", JSON.stringify(rows.find((r) => r.k === "boot")));
  const top = stalls.sort((a, b) => b.ms - a.ms).slice(0, 15);
  for (const r of top) console.log("  stall", JSON.stringify(r));
} catch (e) {
  console.log("diag fetch failed:", e.message);
}

ws.close();
process.exit(0);
