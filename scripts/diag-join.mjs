/**
 * 两个窗口选同一个颜色，验证后进的人第一帧就是服务器裁决的颜色（不再落地换色）。
 * 用法：node scripts\diag-join.mjs 9333 9334
 * 前提：两个 Edge 各自带 --remote-debugging-port 与 ?debug 打开本游戏。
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
    const r = await call("Runtime.evaluate", { expression: expr, returnByValue: true });
    if (r.result?.exceptionDetails) return "ERR " + r.result.exceptionDetails.text;
    return r.result?.result?.value;
  };
  return { ws, ev, call };
}

const probe = `(() => { const n = window.__nr; if (!n) return '0'; const X = n.X, Q = n.Q, g = n.game;
  return JSON.stringify({ t: Math.round(performance.now()), st: g.state, gx: +X.gx.toFixed(2), gz: +X.gz.toFixed(2),
    hue: Q.hue, tone: Q.tone, slot: Q.slot, me: n.Pu.me ? n.Pu.me.slot : -1, meHue: n.Pu.me ? n.Pu.me.hue : -1 }); })()`;

const fillCode = (code) => `(() => { const set=(s,v)=>{const e=document.querySelector(s); if(e){e.value=v; e.dispatchEvent(new Event('input',{bubbles:true}));}}; set('input[data-code]', ${JSON.stringify(code)}); set('[data-name]','guest'); return 1; })()`;

const A = await attach(pa);
const B = await attach(pb);
for (const w of [A, B]) { await w.call("Page.enable"); await w.call("Page.reload", { ignoreCache: true }); }
await sleep(8000);
console.log("boot:", await A.ev(`!!window.__nr`), await B.ev(`!!window.__nr`));

// 两边都选 0 号颜色，制造"抢同一个颜色"
await A.ev(`window.__nr.pickSlot(0)`);
await B.ev(`window.__nr.pickSlot(0)`);

await A.ev(`document.getElementById('menu-host').click()`);
await sleep(500);
await A.ev(`document.getElementById('host-start').click()`);
let code = "";
for (let i = 0; i < 40; i++) { code = await A.ev(`window.__nr?.Pu?.roomCode || ''`); if (code) break; await sleep(150); }
console.log("code:", code);

// B 走真实 UI 进房
await B.ev(`document.querySelector('#join-room')?.click()`);
await sleep(700);
console.log("panel:", await B.ev(`document.querySelector('input[data-code]') ? 'open' : 'none'`));
await B.ev(fillCode(code));
await sleep(1500);
// probe 会重绘面板，填过的房间码可能被清掉，点加入前再补一次
await B.ev(fillCode(code));
await sleep(400);
console.log("join enabled:", await B.ev(`(() => { const b = document.querySelector('[data-join-code]'); return b ? (b.disabled ? 'disabled' : 'ok') : 'missing'; })()`));
await B.ev(`document.querySelector('[data-join-code]')?.click()`);

const rowsB = [];
for (let i = 0; i < 120; i++) { const s = await B.ev(probe); if (s && s !== "0") rowsB.push(JSON.parse(s)); await sleep(80); }

console.log("\nB 第一帧与颜色变化：");
let prev = null;
for (const o of rowsB) {
  if (!prev || prev.st !== o.st || prev.hue !== o.hue || prev.slot !== o.slot || prev.me !== o.me) {
    console.log(`  ${o.t}ms st=${o.st} pos=(${o.gx},${o.gz}) 显示=${o.hue}/${o.tone}#${o.slot} 服务器槽=${o.me} 服务器色=${o.meHue}`);
  }
  prev = o;
}
// 加入前那几帧（title）本地选择器里还是"想坐的槽位"，车根本没出现在画里，
// 所以判据只看车出现之后的帧：dive / ride。
const rode = rowsB.filter((o) => o.st === "dive" || o.st === "ride");
const combos = [...new Set(rode.map((o) => `${o.slot}/${o.hue}/${o.tone}`))];
console.log("B 车出现后的显示组合:", combos.join(" | "), combos.length === 1 ? "（首帧即终态 ✓）" : "（发生过变化 ✗）");
console.log("A me:", await A.ev(`JSON.stringify(window.__nr.Pu.me)`));
console.log("B me:", await B.ev(`JSON.stringify(window.__nr.Pu.me)`));
console.log("B entry:", await B.ev(`JSON.stringify(window.__nr.Pu.debug.entry)`));
A.ws.close(); B.ws.close();
process.exit(0);


