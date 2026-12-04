/**
 * 临时探针 2：用 Long Animation Frame（LoAF）把每次 >40ms 的帧拆开——
 * 到底是脚本、样式/布局、还是渲染器自己，一眼能看到。
 * 用法：node scripts/tmp-loaf.mjs <cdpPort> <httpPort> <秒>
 */
import WebSocket from "ws";

const cdpPort = Number(process.argv[2] || 9221);
const httpPort = Number(process.argv[3] || 8200);
const seconds = Number(process.argv[4] || 30);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const list = await (await fetch(`http://127.0.0.1:${cdpPort}/json`)).json();
const page = list.find((t) => t.type === "page" && /^http:\/\/127\.0\.0\.1/.test(t.url));
if (!page) throw new Error("no page");
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 1 << 26 });
await new Promise((r, j) => (ws.once("open", r), ws.once("error", j)));
let id = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) {
    const { res, rej } = pending.get(m.id);
    pending.delete(m.id);
    m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
  }
});
const send = (method, params = {}) =>
  new Promise((res, rej) => {
    const n = ++id;
    pending.set(n, { res, rej });
    ws.send(JSON.stringify({ id: n, method, params }));
  });
const ev = (expression) => send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
await send("Runtime.enable");
await send("Page.enable");

if (!(await ev(`!!window.__nr`)).result?.value) {
  await send("Page.navigate", { url: `http://127.0.0.1:${httpPort}/?debug` });
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    if ((await ev(`!!window.__nr`)).result?.value) break;
  }
}

console.log("state:", (await ev(`window.__nr?.Z?.state`)).result?.value);
if ((await ev(`!!document.querySelector('#create-room')`)).result?.value) {
  await ev(`document.querySelector('#create-room').click()`);
}
for (let i = 0; i < 60; i++) {
  if ((await ev(`window.__nr?.Z?.state`)).result?.value === "ride") break;
  await sleep(400);
}
console.log("state:", (await ev(`window.__nr?.Z?.state`)).result?.value);

const key = (type) =>
  send("Input.dispatchKeyEvent", { type, key: "w", code: "KeyW", windowsVirtualKeyCode: 87, nativeVirtualKeyCode: 87 });
await key("keyDown");

const script = `
new Promise((resolve) => {
  const rows = [];
  const t0 = performance.now();
  const po = new PerformanceObserver((l) => {
    for (const e of l.getEntries()) {
      rows.push({
        start: +e.startTime.toFixed(0),
        dur: +e.duration.toFixed(1),
        block: +e.renderStart.toFixed?.(0) ?? 0,
        layout: +Number(e.styleAndLayoutStart || 0).toFixed(0),
        scripts: (e.scripts || []).map((s) => ({
          inv: s.invoker,
          src: (s.sourceURL || '').split('/').pop() || s.sourceFunctionName || '',
          dur: +s.duration.toFixed(1),
          fn: +(s.forcedStyleAndLayoutDuration || 0).toFixed(1),
        })).sort((a, b) => b.dur - a.dur).slice(0, 4),
      });
    }
  });
  try { po.observe({ type: 'long-animation-frame', buffered: true }); } catch (err) { resolve({ err: String(err) }); return; }
  setTimeout(() => {
    po.disconnect();
    resolve({
      total: rows.length,
      frames: +((performance.now() - t0) / 1000).toFixed(1),
      rows: rows.filter((r) => r.start > t0 - 1000).slice(0, 60),
    });
  }, ${seconds * 1000});
})`;
const res = await ev(script);
await key("keyUp");
const v = res.result?.value || {};
if (v.err) console.log("LoAF unsupported:", v.err);
else {
  console.log("long frames:", v.total, "over", v.frames, "s");
  for (const r of v.rows) {
    console.log(`  +${r.start}ms dur=${r.dur} layoutStart=${r.layout} | ` +
      r.scripts.map((s) => `${s.dur}ms ${s.inv} ${s.src}${s.fn ? ` (forcedLayout ${s.fn}ms)` : ""}`).join(" + "));
  }
}

// 服务端 diag 尾部，只看超过 40ms 的
try {
  const txt = await (await fetch(`http://127.0.0.1:${httpPort}/api/diag?limit=800`)).text();
  const rows = txt.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const st = rows.filter((r) => r.k === "stall" && r.ms > 40);
  console.log("diag stalls>40ms:", st.length);
  for (const r of st.slice(-20)) console.log("  ", JSON.stringify(r));
} catch (e) {
  console.log("diag:", e.message);
}
ws.close();
process.exit(0);
