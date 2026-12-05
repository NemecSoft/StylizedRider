/**
 * 主界面/面板/进场的一次性验收脚本。
 * 用法：node scripts/ui-flow.mjs [port]
 * 前提：serve.mjs 在跑，Edge 带 --remote-debugging-port 打开 ?debug。
 */
import WebSocket from "ws";
import fs from "node:fs";

const port = Number(process.argv[2] || 9333);
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1")) || list[0];
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false, maxPayload: 64 * 1024 * 1024 });
let seq = 1;
const w = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
await new Promise((r) => ws.on("open", r));
const call = (method, params) => new Promise((res) => { const id = seq++; w.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => {
  const r = await call("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return "ERR " + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text).slice(0, 200);
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync("shots", { recursive: true });
const shot = async (name) => {
  const r = await call("Page.captureScreenshot", { format: "png" });
  if (!r.result?.data) { console.log("shot fail", name); return; }
  fs.writeFileSync(`shots/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log("  saved shots/" + name + ".png");
};

await call("Page.enable");
await call("Runtime.enable");
await sleep(1500);

console.log("state:", await ev(`window.__nr?.game?.state`));
console.log("menu rows:", await ev(`Array.from(document.querySelectorAll('#main-menu .mm-item')).map(b=>b.querySelector('.mm-main')?.textContent).join(' | ')`));
await shot("ui-1-title");

// 创建主机面板
await ev(`document.getElementById('menu-host').click()`);
await sleep(500);
console.log("host open:", await ev(`!document.getElementById('host-panel').classList.contains('hidden')`));
console.log("room name:", await ev(`document.getElementById('host-title').value`));
console.log("public default:", await ev(`document.getElementById('host-public').checked`));
console.log("note:", await ev(`document.getElementById('host-public-note').textContent`));
await shot("ui-2-host");

// 关掉公开 = 单机
await ev(`(() => { const c=document.getElementById('host-public'); c.checked=false; c.dispatchEvent(new Event('change',{bubbles:true})); return c.checked; })()`);
await sleep(300);
console.log("private note:", await ev(`document.getElementById('host-public-note').textContent`));
await shot("ui-3-host-private");
await ev(`document.getElementById('host-public').checked = true; document.getElementById('host-public').dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('host-cancel').click()`);
await sleep(300);

// 加入游戏面板（两栏）
await ev(`document.getElementById('menu-join').click()`);
await sleep(1200);
console.log("join open:", await ev(`!!document.querySelector('#lobby.on')`));
console.log("columns:", await ev(`JSON.stringify({ left: !!document.querySelector('.lobby-left'), right: !!document.querySelector('.lobby-right'), free: document.querySelectorAll('[data-swatches] .swatch').length })`));
await shot("ui-4-join");
await ev(`document.querySelector('[data-close]')?.click()`);
await sleep(300);

// 进场：点开始 → 采样 3 秒，看第一帧是不是终态
await ev(`document.getElementById('menu-host').click()`);
await sleep(400);
await ev(`document.getElementById('host-start').click()`);
const rows = [];
for (let i = 0; i < 34; i++) {
  const s = await ev(`(() => { const n=window.__nr; return JSON.stringify({ t: Math.round(performance.now()), st:n.game.state, vis:n.Mu?.root?.visible, slot:n.Q.slot, hue:n.Q.hue, gx:+n.X.gx.toFixed(2), gz:+n.X.gz.toFixed(2) }); })()`);
  if (s && s.startsWith("{")) rows.push(JSON.parse(s));
  if (i === 6) await shot("ui-5-dive");
  await sleep(100);
}
console.log("进场采样（state/可见/槽位/坐标 变化点）：");
let prev = null;
for (const o of rows) {
  if (!prev || prev.st !== o.st || prev.vis !== o.vis || prev.slot !== o.slot || prev.gx !== o.gx) {
    console.log(`  ${o.t}ms st=${o.st} vis=${o.vis} slot=${o.slot} hue=${o.hue} pos=(${o.gx},${o.gz})`);
  }
  prev = o;
}
const visRows = rows.filter((o) => o.vis);
console.log("车出现后坐标集合:", [...new Set(visRows.map((o) => `${o.gx},${o.gz}`))].slice(0, 6).join(" | "));
console.log("entry:", await ev(`JSON.stringify(window.__nr.Pu.debug.entry)`));
await sleep(2200);
await shot("ui-6-ride");
ws.close();
process.exit(0);
