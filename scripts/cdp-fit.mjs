// 临时验证脚本：把视口设成指定尺寸 → 打开主界面 → 量铭牌是否被裁 → 截图。
// 用法：node scripts/cdp-fit.mjs <out.png> [w] [h] [url]
import fs from "node:fs";
import WS from "ws";

const port = Number(process.env.CDP_PORT || 9355);
const out = process.argv[2] || "D:/AI/aigames/StylizedRider/shot.png";
const w = Number(process.argv[3] || 1000);
const h = Number(process.argv[4] || 600);
const url = process.argv[5] || "http://127.0.0.1:8071/?debug";

const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const page = pages.find((p) => p.type === "page") || pages[0];
const ws = new WS(page.webSocketDebuggerUrl, { maxPayload: 256 * 1024 * 1024 });
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const call = (method, params = {}) => new Promise((res) => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});

await call("Page.enable");
await call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
await call("Page.navigate", { url });
await new Promise((r) => setTimeout(r, 6000));

const probe = `(() => {
  const p = document.getElementById('plaque');
  const r = p.getBoundingClientRect();
  const rows = [...p.querySelectorAll('.menu-row button, .menu-links button')].map(b => {
    const q = b.getBoundingClientRect();
    return { id: b.id, bottom: Math.round(q.bottom), right: Math.round(q.right) };
  });
  return {
    vw: innerWidth, vh: innerHeight,
    plaque: { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), nat: p.offsetHeight, tf: p.style.transform },
    buttons: rows,
    overflow: Math.round(r.bottom - innerHeight),
  };
})()`;
const r = await call("Runtime.evaluate", { expression: probe, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value ?? r, null, 2));

const shot = await call("Page.captureScreenshot", { format: "png" });
fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
console.log("saved", out);
ws.close();
process.exit(0);
