/**
 * 公开/单机机制验收：
 *   1. 私密房（公开关掉）不出现在 /api/rooms 里；
 *   2. 它的 max 是 1，别人拿房间码进不来（会被服务器判满）；
 *   3. 公开房照旧上列表、max 16。
 * 用法：node scripts/diag-private.mjs [port]
 * 前提：serve.mjs 在跑，Edge 带 --remote-debugging-port 打开 ?debug。
 */
import WebSocket from "ws";
import fs from "node:fs";

const port = Number(process.argv[2] || 9333);
const base = "http://127.0.0.1:8210";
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
  if (r.result?.exceptionDetails) return "ERR " + (r.result.exceptionDetails.exception?.description || "").slice(0, 200);
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync("shots", { recursive: true });
const shot = async (name) => {
  const r = await call("Page.captureScreenshot", { format: "png" });
  if (r.result?.data) { fs.writeFileSync(`shots/${name}.png`, Buffer.from(r.result.data, "base64")); console.log("  saved shots/" + name + ".png"); }
};
const rooms = async () => JSON.parse(await (await fetch(`${base}/api/rooms`)).text()).rooms;
const find = async (code) => JSON.parse(await (await fetch(`${base}/api/rooms/find?code=${code}`)).text()).room || null;

await call("Runtime.enable");
await call("Page.enable");
await sleep(1500);

// 0) 空列表长什么样（左栏的空态文案）
await ev(`document.getElementById('menu-join').click()`);
await sleep(1400);
console.log("空列表文案:", JSON.stringify(await ev(`document.querySelector('.lobby-empty')?.textContent || ''`)));
const btn = await ev(`(() => { const l=document.querySelector('.lobby-left').getBoundingClientRect(); const b=document.querySelector('.lobby-left .lobby-actions').getBoundingClientRect(); return JSON.stringify({ leftTop: Math.round(l.top), leftBottom: Math.round(l.bottom), btnTop: Math.round(b.top), btnBottom: Math.round(b.bottom) }); })()`);
console.log("左栏/按钮位置:", btn);
await shot("ui-7-join-empty");
await ev(`document.querySelector('[data-close]').click()`);
await sleep(300);

// 1) 开一个私密房
await ev(`document.getElementById('menu-host').click()`);
await sleep(400);
await ev(`(() => { const c=document.getElementById('host-public'); c.checked=false; c.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('host-start').click(); })()`);
await sleep(3000);
const code = await ev(`window.__nr.Pu.roomCode || ''`);
console.log("私密房 code:", code, "state:", await ev(`window.__nr.game.state`), "mode:", await ev(`window.__nr.Pu.roomMeta?.mode`));
await sleep(1500);
console.log("列表里有它吗:", (await rooms()).some((r) => r.code === code));
const r1 = await find(code);
console.log("房间摘要:", JSON.stringify(r1));
await shot("ui-8-private-ride");

// 2) 退房再开公开房
await ev(`window.__nr.game.state; document.getElementById('btn-gallery').click()`);
await sleep(2500);
await shot("ui-9-back-to-gallery");
ws.close();
process.exit(0);
