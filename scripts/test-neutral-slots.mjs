/**
 * 纯白/纯黑色槽位回归：
 *  1) 开局点名要槽位 9（纯白），服务器必须发白槽位（tone=2）；
 *  2) 第二个人点名要同样的 9，被占后必须换到别的槽位（互斥），且不能也是白；
 *  3) 第三个人点名要槽位 1（纯黑），拿到 tone=3。
 * 用法：node scripts/test-neutral-slots.mjs [port]
 */
import { Client } from "@colyseus/sdk";
import { SLOTS, slotFor } from "../shared/riderPalette.mjs";

const PORT = Number(process.argv[2] || 8080);
const url = `http://127.0.0.1:${PORT}`;
const waitState = (room) =>
  new Promise((r) => {
    let done = false;
    room.onStateChange((s) => {
      if (!done && s?.players?.size) {
        done = true;
        setTimeout(r, 120);
      }
    });
    setTimeout(r, 3000);
  });

const fails = [];
const check = (ok, msg) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) fails.push(msg);
};

const a = await new Client(url).joinOrCreate("nightrider", { name: "white-hunter", slot: 9 });
await waitState(a);
const pa = a.state.players.get(a.sessionId);
console.log("A 拿到", { slot: pa.slot, hue: pa.hue, tone: pa.tone });
check(pa.slot === 9 && pa.tone === 2, "点白色（槽位 9）就拿到纯白");

const b = await new Client(url).joinOrCreate("nightrider", { name: "copycat", slot: 9 });
await waitState(b);
const pb = b.state.players.get(b.sessionId);
console.log("B 也要白色，服务器给到", { slot: pb.slot, hue: pb.hue, tone: pb.tone });
check(pb.slot !== 9, "白已被占，第二个人拿不到同一个槽位");
check(pb.tone !== 2, "全房间只有一个纯白");

const c = await new Client(url).joinOrCreate("nightrider", { name: "shadow", slot: 1 });
await waitState(c);
const pc = c.state.players.get(c.sessionId);
console.log("C 拿到", { slot: pc.slot, hue: pc.hue, tone: pc.tone });
check(pc.slot === 1 && pc.tone === 3, "点黑色（槽位 1）就拿到纯黑");

// 只传 hue/tone、不传 slot 的老客户端：靠 slotFor 反查，hue 0 这种“灰阶”不能串成红色
check(slotFor(0, 2) === 9, `hue/tone 反查：纯白 → 槽位 9（实际 ${slotFor(0, 2)}）`);
check(slotFor(0, 3) === 1, `hue/tone 反查：纯黑 → 槽位 1（实际 ${slotFor(0, 3)}）`);
check(slotFor(0, 0) === 0, `hue/tone 反查：hue 0 深档仍归红色（实际 ${slotFor(0, 0)}）`);

// 色板本身：16 个槽位，恰好一白一黑
check(SLOTS.length === 16, `色板 16 个槽位（实际 ${SLOTS.length}）`);
check(SLOTS.filter((s) => s.tone === 2).length === 1, "纯白只有一个");
check(SLOTS.filter((s) => s.tone === 3).length === 1, "纯黑只有一个");

await a.leave();
await b.leave();
await c.leave();
if (fails.length) {
  console.log(`\n${fails.length} 项失败`);
  process.exit(1);
}
console.log("\n全部通过");
