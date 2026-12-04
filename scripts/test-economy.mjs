/**
 * 经济权威冒烟测试：作物认领与抢星的距离校验。
 *
 * 三件事：
 *   1. 站在出生点，认领**远处**格子的作物 → 必须被 orbDenied；
 *   2. 认领**脚边**（出生格 ±1）的作物 → 必须 orbTaken；
 *   3. 对着空无一人的方向发 hit → 服务器必须忽略（没有 bump 广播）。
 *
 * 用法：node scripts/test-economy.mjs [port]
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8070);
const client = new Client(`http://127.0.0.1:${PORT}`);
const room = await client.joinOrCreate("nightrider", { name: "econ-probe", hue: 90 });
console.log("joined", room.roomId, room.sessionId);

await new Promise((resolve) => {
  let done = false;
  room.onStateChange((s) => {
    if (!done && s?.players?.size) { done = true; resolve(); }
  });
  setTimeout(resolve, 2500);
});

const denied = [];
const taken = [];
const bumps = [];
room.onMessage("orbDenied", (m) => denied.push(m.key));
room.onMessage("orbTaken", (m) => taken.push(m.key));
room.onMessage("bump", () => bumps.push(1));

const p = room.state.players.get(room.sessionId);
console.log("spawn", { x: +p.x.toFixed(1), z: +p.z.toFixed(1) });

// 1) 远处（第 6 格之外）——必须被拒
room.send("orb", { key: "s:6:6:s:0", gx: 408, gz: 408, y: 1 });
// 2) 出生格附近——必须被接受
room.send("orb", { key: "s:0:0:s:0", gx: 14.7, gz: -0.2, y: 1 });
// 3) 对着不存在的玩家抢星——必须被忽略
room.send("hit", { id: "nobody-here" });

await new Promise((r) => setTimeout(r, 1200));

const farDenied = denied.includes("s:6:6:s:0");
const nearTaken = taken.includes("s:0:0:s:0");
const hitIgnored = bumps.length === 0;

console.log({ denied, taken, bumps: bumps.length });
console.log(farDenied ? "PASS 远处作物被拒绝" : "FAIL 远处作物居然被接受");
console.log(nearTaken ? "PASS 脚边作物被接受" : "FAIL 脚边作物被误杀");
console.log(hitIgnored ? "PASS 空目标抢星被忽略" : "FAIL 空目标也能抢星");

await room.leave();
process.exit(farDenied && nearTaken && hitIgnored ? 0 : 1);
