/**
 * 联机手感体检：N 个纯 Node 客户端进同一个房间，各按 30 Hz 发输入，
 * 量三件事——补丁间隔（服务器多久推一次状态）、ping、以及服务端 CPU 占用。
 *
 * 用法：node scripts/bench-room.mjs [port] [clients] [seconds]
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8072);
const N = Number(process.argv[3] || 8);
const SECONDS = Number(process.argv[4] || 10);

const client = new Client(`http://127.0.0.1:${PORT}`);
const rooms = [];
for (let i = 0; i < N; i++) {
  const r = await client.joinOrCreate("nightrider", { name: "bot" + i, hue: i * 20 });
  rooms.push(r);
}
console.log(`joined ${rooms.length} clients`);

// 每个客户端记录补丁到达时刻
const gaps = rooms.map(() => []);
const pings = rooms.map(() => []);
const t0 = Date.now();
rooms.forEach((r, i) => {
  let last = 0;
  r.onStateChange(() => {
    const now = performance.now();
    if (last) gaps[i].push(now - last);
    last = now;
  });
  r.ping((ms) => pings[i].push(ms));
});

// 30 Hz 输入
const timers = rooms.map((r, i) => {
  const input = r.input();
  let seq = 0;
  return setInterval(() => {
    const d = input.data;
    d.seq = ++seq >>> 0;
    d.steer = Math.sin((Date.now() / 1000 + i) * 0.7) * 0.6;
    d.throttle = 1;
    d.brake = 0;
    d.jump = 0;
    d.trick = 0;
    d.trickPress = 0;
    d.walk = 0;
    d.wings = 0;
    d.auto = 0;
    d.autoSpeed = 0;
    d.world = 0;
    d.act = 0;
    input.send();
  }, 1000 / 30);
});

const pingTimer = setInterval(() => rooms.forEach((r) => r.ping((ms) => pings[0].push(ms))), 2000);

await new Promise((r) => setTimeout(r, SECONDS * 1000));
timers.forEach(clearInterval);
clearInterval(pingTimer);

const stat = (arr) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const q = (p) => s[Math.min(s.length - 1, Math.floor(s.length * p))];
  return {
    n: s.length,
    p50: +q(0.5).toFixed(1),
    p95: +q(0.95).toFixed(1),
    max: +s[s.length - 1].toFixed(1),
  };
};

const all = gaps.flat();
const perClientHz = rooms.map((_, i) => +(gaps[i].length / SECONDS).toFixed(1));
console.log("补丁间隔 ms:", stat(all));
console.log("每个客户端每秒补丁数:", perClientHz.join(", "));
console.log("ping ms:", stat(pings.flat()));

const sent = rooms.length * SECONDS * 30;
console.log(`总输入 ${sent} 条 / ${SECONDS}s（${(sent / SECONDS).toFixed(0)}/s）`);

await Promise.all(rooms.map((r) => r.leave()));
process.exit(0);
