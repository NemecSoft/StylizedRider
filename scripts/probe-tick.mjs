/**
 * 搞清楚 21 Hz 是「服务端模拟只有 21 Hz」还是「补丁丢了」：
 * 对比 (a) 补丁到达间隔 (b) 玩家 p.at（服务器每 tick 写的时间戳）的间隔。
 * 用法：node scripts/probe-tick.mjs [port] [seconds]
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8074);
const SECONDS = Number(process.argv[3] || 8);
const client = new Client(`http://127.0.0.1:${PORT}`);
const room = await client.joinOrCreate("nightrider", { name: "tickprobe", hue: 120 });

await new Promise((r) => {
  let done = false;
  room.onStateChange((s) => { if (!done && s?.players?.size) { done = true; r(); } });
  setTimeout(r, 2500);
});

const arrive = [];
const atDeltas = [];
const ticks = [];
let lastArrive = 0;
let lastAt = 0;
let lastTick = null;

room.onStateChange((s) => {
  const now = performance.now();
  if (lastArrive) arrive.push(now - lastArrive);
  lastArrive = now;
  const p = s.players.get(room.sessionId);
  if (p) {
    const at = Number(p.at);
    if (lastAt && at > lastAt) atDeltas.push(at - lastAt);
    if (at > lastAt) lastAt = at;
  }
  if (lastTick !== null && s.tick !== lastTick) ticks.push(1);
  lastTick = s.tick;
});

const input = room.input();
let seq = 0;
const timer = setInterval(() => {
  const d = input.data;
  d.seq = ++seq >>> 0;
  d.steer = 0; d.throttle = 1; d.brake = 0; d.jump = 0; d.trick = 0; d.trickPress = 0;
  d.walk = 0; d.wings = 0; d.auto = 0; d.autoSpeed = 0; d.world = 0; d.act = 0;
  input.send();
}, 1000 / 30);

await new Promise((r) => setTimeout(r, SECONDS * 1000));
clearInterval(timer);

const stat = (a) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  const q = (p) => +s[Math.floor(s.length * p)].toFixed(1);
  return { n: s.length, p50: q(0.5), p95: q(0.95), min: +s[0].toFixed(1), max: +s[s.length - 1].toFixed(1) };
};
console.log("补丁到达间隔 ms:", stat(arrive), "→", (arrive.length / SECONDS).toFixed(1), "Hz");
console.log("p.at 间隔 ms:", stat(atDeltas), "→", (atDeltas.length / SECONDS).toFixed(1), "tick/s");
await room.leave();
process.exit(0);
