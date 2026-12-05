/**
 * 「单机房不能被第二个人进来」验收：
 *   A 用公开=关开一间房（max 1、不上列表）；
 *   B 在加入面板里手输房间码 → 应该被挡在门口，提示服务器已满，且不进房。
 * 用法：node scripts/diag-full.mjs 9333 9334
 */
import WebSocket from "ws";

const pa = Number(process.argv[2] || 9333);
const pb = Number(process.argv[3] || 9334);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function attach(port) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1")) || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
  let seq = 1;
  const w = new Map();
  ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
  await new Promise((r) => ws.on("open", r));
  const call = (m, p) => new Promise((res) => { const id = seq++; w.set(id, res); ws.send(JSON.stringify({ id, method: m, params: p })); });
  const ev = async (expr) => {
    const r = await call("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) return "ERR " + (r.result.exceptionDetails.exception?.description || "").slice(0, 160);
    return r.result?.result?.value;
  };
  return { ws, ev, call };
}

const A = await attach(pa);
const B = await attach(pb);
for (const w of [A, B]) { await w.call("Page.enable"); await w.call("Page.reload", { ignoreCache: true }); }
await sleep(9000);

// A：关掉公开再开
await A.ev(`document.getElementById('menu-host').click()`);
await sleep(400);
await A.ev(`(() => { const c=document.getElementById('host-public'); c.checked=false; c.dispatchEvent(new Event('change',{bubbles:true})); document.getElementById('host-start').click(); })()`);
let code = "";
for (let i = 0; i < 40; i++) { code = await A.ev(`window.__nr?.Pu?.roomCode || ''`); if (code) break; await sleep(150); }
console.log("A 私密房 code:", code, "state:", await A.ev(`window.__nr.game.state`));

// B：加入面板里手输这个码
await B.ev(`document.getElementById('menu-join').click()`);
await sleep(1500);
const fill = `(() => { const set=(s,v)=>{const e=document.querySelector(s); if(e){e.value=v; e.dispatchEvent(new Event('input',{bubbles:true}));}}; set('input[data-code]', ${JSON.stringify("")}); return 1; })()`;
await B.ev(fill);
await B.ev(`(() => { const e=document.querySelector('input[data-code]'); if(e){e.value=${JSON.stringify(code)}; e.dispatchEvent(new Event('input',{bubbles:true}));} return 1; })()`);
await sleep(900);
await B.ev(`(() => { const e=document.querySelector('input[data-code]'); if(e){e.value=${JSON.stringify(code)}; e.dispatchEvent(new Event('input',{bubbles:true}));} return 1; })()`);
await sleep(400);
console.log("B 剩余颜色数:", await B.ev(`document.querySelectorAll('[data-swatches] .swatch').length`));
console.log("B 加入按钮:", await B.ev(`document.querySelector('[data-join-code]').disabled ? 'disabled' : 'enabled'`));
console.log("B 提示:", await B.ev(`document.querySelector('[data-status]')?.textContent`));
await B.ev(`document.querySelector('[data-join-code]')?.click()`);
await sleep(1500);
console.log("B 点完后状态:", await B.ev(`window.__nr.game.state`), "me:", await B.ev(`JSON.stringify(window.__nr.Pu.me)`));
console.log("B 面板提示:", await B.ev(`document.querySelector('[data-status]')?.textContent`));
A.ws.close(); B.ws.close();
process.exit(0);
