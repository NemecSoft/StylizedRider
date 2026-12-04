/** 临时：完整跑一遍"下坡动画"，逐帧看位置/朝向/速度有没有跳变、有没有倒着跑。 */
import WebSocket from "ws";

const port = Number(process.argv[2] || 9333);
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === "page" && t.url.includes("127.0.0.1")) || list[0];
const ws = new WebSocket(page.webSocketDebuggerUrl, { perMessageDeflate: false });
let seq = 1;
const w = new Map();
ws.on("message", (raw) => { const m = JSON.parse(raw); if (m.id && w.has(m.id)) { w.get(m.id)(m); w.delete(m.id); } });
await new Promise((r) => ws.on("open", r));
const call = (method, params) => new Promise((res) => { const id = seq++; w.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => {
  const r = await call("Runtime.evaluate", { expression: expr, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text);
  return r.result?.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await call("Page.enable");
await call("Page.reload", { ignoreCache: true });
await sleep(7000);
await ev(`window.__nr.pickSlot(0)`);
await ev(`document.querySelector('#create-room')?.click()`);

const probe = `(() => { const n = window.__nr, X = n.X, g = n.game;
  return JSON.stringify({ t: Math.round(performance.now()), st: g.state, gt: +(g.diveT||0).toFixed(2),
    gx: +X.gx.toFixed(2), gz: +X.gz.toFixed(2), y: +X.y.toFixed(2), h: +X.heading.toFixed(2),
    sp: +(X.speed||0).toFixed(2), auto: +(X.autoSpeed||0).toFixed(2), gnd: X.grounded ? 1 : 0,
    px: +n.vu?.position?.x?.toFixed?.(2) }); })()`;

const rows = [];
for (let i = 0; i < 230; i++) { const s = await ev(probe); if (s && s !== "undefined") rows.push(JSON.parse(s)); await sleep(90); }

let last = null, maxJump = 0, jumpAt = null, moved = 0, back = 0;
for (const o of rows) {
  if (last && last.st === o.st) {
    const dx = o.gx - last.gx, dz = o.gz - last.gz, d = Math.hypot(dx, dz);
    if (d > maxJump && o.st !== "title") { maxJump = d; jumpAt = o; }
    if (o.st === "dive" && o.auto > 1 && d > 0.01) {
      moved++;
      // 前进方向 = (-cos h?) 用实际位移与服务端朝向比较：先把位移转到"朝向轴"
      const fwd = dx * Math.cos(o.h) + dz * Math.sin(o.h);
      if (fwd < -0.002) back++;
    }
  }
  last = o;
}
const bySt = [];
for (const o of rows) { const p = bySt[bySt.length - 1]; if (!p || p.st !== o.st) bySt.push(o); }
console.log("state 变化:");
for (const o of bySt) console.log(`  ${o.t}ms ${o.st} gt=${o.gt} pos=(${o.gx},${o.gz}) y=${o.y} h=${o.h} sp=${o.sp} auto=${o.auto} gnd=${o.gnd}`);
const dive = rows.filter((o) => o.st === "dive");
if (dive.length) {
  const a = dive[0], b = dive[dive.length - 1];
  console.log(`\ndive 首帧: (${a.gx},${a.gz}) y=${a.y} h=${a.h} auto=${a.auto}`);
  console.log(`dive 末帧: (${b.gx},${b.gz}) y=${b.y} h=${b.h} sp=${b.sp}`);
  const ys = dive.map((o) => o.y);
  console.log(`dive y 范围: ${Math.min(...ys).toFixed(2)} .. ${Math.max(...ys).toFixed(2)}`);
  console.log(`\n下坡段前进/后退计数: 前进 ${moved - back} 帧, 后退 ${back} 帧`);
  console.log(`最大单次位移: ${maxJump.toFixed(2)} @ ${jumpAt ? jumpAt.st + ' ' + jumpAt.t + 'ms pos=(' + jumpAt.gx + ',' + jumpAt.gz + ')' : '-'}`);
}
const rideStart = rows.findIndex((o) => o.st === "ride");
if (rideStart > 0) {
  console.log(`\nride 起始: pos=(${rows[rideStart].gx},${rows[rideStart].gz}) y=${rows[rideStart].y}；前一帧 (${rows[rideStart - 1].gx},${rows[rideStart - 1].gz})`);
  for (const o of rows.slice(rideStart, rideStart + 6)) console.log(`  ${o.t}ms (${o.gx},${o.gz}) y=${o.y} h=${o.h} sp=${o.sp}`);
}
console.log("entry:", await ev(`JSON.stringify(window.__nr?.Pu?.debug?.entry)`));
ws.close();
process.exit(0);
