// README 截图：主界面 + 骑行中（用 ?debug 页读内部状态，截图前把调试面板摘掉）
// 用法：node scripts/shot-readme.mjs [cdpPort]
import { writeFileSync } from "node:fs";
import WS from "ws";

const CDP = Number(process.argv[2] || 9361);
const pages = await (await fetch(`http://127.0.0.1:${CDP}/json`)).json();
const page = pages.find((p) => p.url.includes("?debug"));
if (!page) { console.error("没有 ?debug 页面"); process.exit(1); }

const ws = new WS(page.webSocketDebuggerUrl, { maxPayload: 512 * 1024 * 1024 });
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const call = (method, params = {}) =>
  new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expression) => {
  const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) return { error: r.result.exceptionDetails.exception?.description };
  return r.result?.result?.value;
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (file, quality = 90) => {
  const r = await call("Page.captureScreenshot", { format: "jpeg", quality });
  writeFileSync(file, Buffer.from(r.result.data, "base64"));
  console.log("saved", file);
};

await call("Runtime.enable");
await call("Page.enable");
await wait(2000);

// 1) 主界面（调试面板与坐标读数不能进截图）
const hideDebug = `(() => {
  document.getElementById('net-debug')?.remove();
  document.getElementById('coords')?.remove();
  document.getElementById('daily')?.remove();
})()`;
await evalJs(`(async () => {
  document.querySelector('[data-lang="zh-CN"]')?.click();
  ${hideDebug};
  await new Promise(r => setTimeout(r, 500));
})()`);
await wait(1200);
await shot("docs/screenshot-menu.jpg");

// 2) 开骑，等状态真的到 ride（dive 过场要几百帧，别抢拍）
await evalJs(`document.getElementById('enter')?.click()`);
let st = "";
for (let i = 1; i <= 45; i++) {
  await wait(1000);
  st = await evalJs(`window.__nr?.game?.state`);
  if (i % 5 === 0 || st === "ride") console.log(i + "s", st);
  if (st === "ride") break;
}
await evalJs(hideDebug);
await wait(2500);
await shot("docs/screenshot-ride.jpg");
console.log("final", await evalJs(`({ state: window.__nr?.game?.state, speed: window.__nr?.X?.speed })`));
ws.close();
