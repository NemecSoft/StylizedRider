/**
 * 出生点回归：房主先骑出去一大段，第二个人才进房。
 * 新人必须出现在世界出生点附近，而不是被丢到房主身边。
 *
 * 用法：node scripts/test-spawn.mjs [port]
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8080);
const W = { gx: 0, gz: 60 };

const a = await new Client(`http://127.0.0.1:${PORT}`).joinOrCreate("nightrider", { name: "host", hue: 32 });
const waitState = (room) => new Promise((r) => {
  let done = false;
  room.onStateChange((s) => { if (!done && s?.players?.size) { done = true; r(); } });
  setTimeout(r, 2500);
});
await waitState(a);

// 房主踩 3 秒油门，骑出去几十米
const input = a.input();
let seq = 0;
const timer = setInterval(() => {
  const d = input.data;
  d.seq = ++seq >>> 0;
  d.steer = 0; d.throttle = 1; d.brake = 0; d.jump = 0; d.trick = 0; d.trickPress = 0;
  d.walk = 0; d.wings = 0; d.auto = 0; d.autoSpeed = 0; d.world = 0; d.act = 0;
  input.send();
}, 1000 / 64);
await new Promise((r) => setTimeout(r, 3000));
clearInterval(timer);

const host = a.state.players.get(a.sessionId);
const hostAt = { x: +host.x.toFixed(1), z: +host.z.toFixed(1) };
console.log("host 骑到", hostAt);

// 第二个人进房
const b = await new Client(`http://127.0.0.1:${PORT}`).joinOrCreate("nightrider", { name: "guest", hue: 120 });
await waitState(b);
const guest = b.state.players.get(b.sessionId);
const guestAt = { x: +guest.x.toFixed(1), z: +guest.z.toFixed(1) };
const dSpawn = Math.hypot(guestAt.x - W.gx, guestAt.z - W.gz);
const dHost = Math.hypot(guestAt.x - hostAt.x, guestAt.z - hostAt.z);
console.log("guest 出生在", guestAt, "→ 离世界出生点", dSpawn.toFixed(2), "m，离 host", dHost.toFixed(2), "m");

const nearSpawn = dSpawn < 3;
const notBesideHost = dHost > 10;
console.log(nearSpawn ? "PASS 新人在世界出生点" : "FAIL 新人没落在出生点");
console.log(notBesideHost ? "PASS 没有被拉到房主身边" : "FAIL 还在跟着房主出生");

await a.leave();
await b.leave();
process.exit(nearSpawn && notBesideHost ? 0 : 1);
