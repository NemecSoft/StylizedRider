/** 临时：进游戏后截图（整屏 + 左下角），用来对比 UI 改动。 */
import WebSocket from "ws";
import fs from "node:fs";

const port = Number(process.argv[2] || 9333);
const tag = process.argv[3] || "shot";
const waitMs = Number(process.argv[4] || 0);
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
  if (r.result?.exceptionDetails) return "ERR " + r.result.exceptionDetails.text;
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (name, clip) => {
  const r = await call("Page.captureScreenshot", { format: "png", ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
  if (!r.result?.data) { console.log("shot fail", JSON.stringify(r).slice(0, 200)); return; }
  fs.writeFileSync(`shots/${name}.png`, Buffer.from(r.result.data, "base64"));
  console.log("saved shots/" + name + ".png");
};

await call("Page.enable");
await call("Runtime.enable");
fs.mkdirSync("shots", { recursive: true });
if (waitMs) await sleep(waitMs);
const st = await ev(`window.__nr?.game?.state || 'none'`);
console.log("state:", st);
await shot(tag);
const box = await ev(`(() => { const m = document.getElementById('map'); if (!m) return null; const r = m.getBoundingClientRect(); return JSON.stringify({ x: Math.max(0, r.x - 24), y: Math.max(0, r.y - 24), width: r.width + 48, height: r.height + 48 }); })()`);
if (box && box !== "null") {
  await shot(tag + "-mapl", JSON.parse(box));
}
ws.close();
process.exit(0);
