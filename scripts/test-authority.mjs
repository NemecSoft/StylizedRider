/**
 * 服务端权威冒烟测试：一个纯 Node 客户端（没有客户端物理），
 * 只发输入，看服务器会不会自己把车骑出去。
 *
 * 这一段就是"服务器知道每个人位置"的证明：客户端从头到尾没有发过一个坐标。
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8070);
const SECONDS = Number(process.argv[3] || 3);
const client = new Client(`http://127.0.0.1:${PORT}`);

const room = await client.joinOrCreate("nightrider", { name: "probe", hue: 32 });
console.log("joined", room.roomId, room.sessionId);

// 等第一份状态补丁到（join 返回时 state 还没到）
await new Promise((resolve) => {
  let done = false;
  room.onStateChange((s) => {
    if (!done && s?.players) { done = true; resolve(); }
  });
  setTimeout(resolve, 2000);
});

const input = room.input();
const step = 1000 / 30;
let seq = 1;
let sent = 0;

const readState = () => {
  const p = room.state.players.get(room.sessionId);
  return p ? { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y: +p.y.toFixed(2), speed: +p.speed.toFixed(2), flags: p.flags } : null;
};

console.log("t=0", readState());

const timer = setInterval(() => {
  const d = input.data;
  d.seq = seq = (seq + 1) >>> 0;
  d.steer = 0;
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
  sent++;
}, step);

await new Promise((r) => setTimeout(r, SECONDS * 1000));
clearInterval(timer);

const p = readState();
console.log(`t=${SECONDS}s`, p, "sent inputs:", sent);
const moved = p ? Math.hypot(p.x - 0, p.z - 60) : 0;
console.log("displacement from spawn:", moved.toFixed(2), "m");
console.log(moved > 1 ? "PASS 服务器自己算出位移" : "FAIL 服务器没有推进模拟");

await room.leave();
process.exit(moved > 1 ? 0 : 1);
