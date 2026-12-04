/**
 * 房主离房回归：房主关窗口 = 这一局结束。
 *   1) 房主断开后，客机的连接必须被服务器关掉（客户端据此自动退回主界面）；
 *   2) 房间随即销毁，/api/rooms 里不再有它。
 * 用法：node scripts/test-host-leave.mjs [port]
 */
import { Client } from "@colyseus/sdk";

const PORT = Number(process.argv[2] || 8080);
const url = `http://127.0.0.1:${PORT}`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const fails = [];
const check = (ok, msg) => {
  console.log(`${ok ? "PASS" : "FAIL"} ${msg}`);
  if (!ok) fails.push(msg);
};

const host = await new Client(url).create("nightrider", { name: "host", slot: 3 });
await wait(600);
const guest = await new Client(url).joinById(host.roomId, { name: "guest" });
await wait(600);
console.log("房间", host.roomId, "人数", guest.state?.players?.size ?? "?");

let guestClosed = 0;
let hostLeftMsg = false;
guest.onMessage("hostLeft", () => { hostLeftMsg = true; });
guest.onLeave(() => { guestClosed = Date.now(); });

const roomsBefore = (await (await fetch(`${url}/api/rooms`)).json()).rooms.length;
await host.leave();
await wait(1800);

check(hostLeftMsg, "客机收到 hostLeft 通知");
check(guestClosed > 0, "房主离开后客机连接被关闭（客户端会自己退回主界面）");
const roomsAfter = (await (await fetch(`${url}/api/rooms`)).json()).rooms;
check(roomsBefore >= 1 && roomsAfter.length === 0, `房间已销毁（之前 ${roomsBefore} 个，现在 ${roomsAfter.length} 个）`);

try { await guest.leave(); } catch {}
if (fails.length) {
  console.log(`\n${fails.length} 项失败`);
  process.exit(1);
}
console.log("\n全部通过");
