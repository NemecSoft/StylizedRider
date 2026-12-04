// 临时验证脚本：两个 GUI 窗口（各自 WebView2 调试端口）→ 窗口 1 创建房间 → 窗口 2 加入 → 查服务器房间人数。
// 用法：node scripts/cdp-two.mjs <port1> <port2> [serverPort]
import WS from "ws";

const [, , p1 = "9401", p2 = "9402", sp = "8070"] = process.argv;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect(port) {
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
  const js = async (expression) => {
    const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) return "EXC " + JSON.stringify(r.result.exceptionDetails).slice(0, 300);
    return r.result?.result?.value;
  };
  return { js, close: () => ws.close(), url: page.url };
}

const rooms = async () => (await (await fetch(`http://127.0.0.1:${sp}/api/rooms`)).json()).rooms || [];

const a = await connect(p1);
const b = await connect(p2);
console.log("A:", a.url, " B:", b.url);

const before = new Set((await rooms()).map((r) => r.code));
await a.js(`document.getElementById('create-room').click()`);

let code = "";
for (let i = 0; i < 40 && !code; i++) {
  await wait(500);
  const fresh = (await rooms()).find((r) => !before.has(r.code));
  if (fresh) code = fresh.code;
}
console.log("room code created by A:", code || "(none)");
if (!code) { a.close(); b.close(); process.exit(1); }

await b.js(`document.getElementById('join-room').click()`);
await wait(1500);
await b.js(`(() => {
  const p = document.getElementById('lobby');
  const c = p.querySelector('[data-code]');
  c.value = '${code}';
  c.dispatchEvent(new Event('input', { bubbles: true }));
  c.dispatchEvent(new Event('change', { bubbles: true }));
  const n = p.querySelector('[data-name]');
  if (n) { n.value = 'Tester2'; n.dispatchEvent(new Event('input', { bubbles: true })); }
  return 'filled';
})()`);
await wait(2500);
console.log("B free colours:", await b.js(`document.querySelector('#lobby [data-colors-count]')?.textContent`));
console.log("B note:", await b.js(`document.querySelector('#lobby [data-colors-note]')?.textContent`));

await b.js(`document.querySelector('#lobby [data-join]').click()`);
let players = 0;
for (let i = 0; i < 30 && players < 2; i++) {
  await wait(500);
  const room = (await rooms()).find((r) => r.code === code);
  players = Number(room?.players || 0);
}
console.log("players in room", code, "=", players);
console.log("room:", JSON.stringify((await rooms()).find((r) => r.code === code), null, 2));
console.log("B hud class:", await b.js(`document.getElementById('hud')?.className`));
console.log("A hud class:", await a.js(`document.getElementById('hud')?.className`));

a.close();
b.close();
process.exit(0);
