// 共享池昼夜规则的离线自检：node scripts/check-cycle.mjs
import {
  CYCLE, CROP_SUN, CROP_ORB, cropPrefix, cropOfKey, hourFor, stageOf, newCycle, addCrop, countOf, targetHour, easeTod,
} from "../shared/cycle.mjs";

let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log("  FAIL", m); } else console.log("  ok  ", m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

console.log("thresholds", CYCLE);
ok(CYCLE.step === 500 && CYCLE.full === 1000, "阈值 500 / 1000");
ok(cropPrefix(CROP_SUN) === "s:" && cropPrefix(CROP_ORB) === "o:", "作物前缀 s: / o:");
ok(cropOfKey("s:12,7") === CROP_SUN && cropOfKey("o:12,7") === CROP_ORB, "key 前缀 → 作物");
ok(cropOfKey("12,7") === null && cropOfKey(null) === null, "散星/棱镜/室内 key 不算作物");

console.log("时段映射");
const c = newCycle();
ok(c.crop === CROP_SUN && c.sun === 0 && c.orb === 0 && c.pool === 0 && c.tod === 11, "开局：白天、向日葵、池为 0、11:00");
ok(near(hourFor(CROP_SUN, 0), 11) && near(hourFor(CROP_SUN, 500), 15.5) && near(hourFor(CROP_SUN, 1000), 19.6), "向日葵 0/500/1000 → 11:00 / 15:30 / 19:36");
ok(stageOf(CROP_SUN, 499) === "day" && stageOf(CROP_SUN, 500) === "dusk" && stageOf(CROP_SUN, 999) === "dusk", "向日葵阶段 day/dusk");
ok(near(hourFor(CROP_ORB, 0), 22.5) && near(hourFor(CROP_ORB, 500), 28.5) && near(hourFor(CROP_ORB, 1000), 7.4), "光球 0/500/1000 → 22:30 / 04:30 / 07:24");
ok(stageOf(CROP_ORB, 499) === "night" && stageOf(CROP_ORB, 500) === "dawn" && stageOf(CROP_ORB, 999) === "dawn", "光球阶段 night/dawn");
ok(near(targetHour(c), 11), "targetHour 开局 11");
ok(hourFor(CROP_SUN, 5000) === hourFor(CROP_SUN, 1000) && hourFor(CROP_SUN, -5) === hourFor(CROP_SUN, 0), "超出范围被夹住");

console.log("加池与换季");
ok(addCrop(c, CROP_SUN, 1).accepted === 1 && c.sun === 1 && c.pool === 1 && c.crop === CROP_SUN, "捡 1 朵向日葵");
ok(addCrop(c, CROP_ORB, 1).accepted === 0 && c.orb === 0 && c.pool === 1, "白天捡光球：服务器不认");
ok(addCrop(c, CROP_SUN, 499).accepted === 499 && c.sun === 500 && stageOf(c.crop, countOf(c)) === "dusk", "500 → 黄昏");
ok(addCrop(c, CROP_SUN, 499).changed === false, "999 不换季");
const sw = addCrop(c, CROP_SUN, 1);
ok(sw.changed === true && c.crop === CROP_ORB && c.sun === 0 && c.orb === 0, "1000 → 换季到光球，本轮计数归零");
ok(c.pool === 1000, "房间总数量只增不减 = 1000");
ok(addCrop(c, CROP_ORB, 3).accepted === 3 && c.orb === 3 && c.pool === 1003, "换季后捡光球计入新池");
ok(addCrop(c, CROP_SUN, 9).accepted === 0 && c.sun === 0 && c.pool === 1003, "夜里捡向日葵：服务器不认");
ok(addCrop(c, CROP_ORB, 997).changed === true && c.crop === CROP_SUN && c.orb === 0, "光球 1000 → 天亮换回向日葵");
ok(c.pool === 2000, "总数量累计到 2000");
ok(addCrop(c, CROP_SUN, 0).accepted === 0 && addCrop(c, CROP_SUN, -4).accepted === 0 && addCrop(c, null, 5).accepted === 0, "0/负数/空作物被拒");

console.log("换季时房主手动时间交还");
const m = newCycle();
m.manual = true; m.tod = 3;
addCrop(m, CROP_SUN, 1000);
ok(m.manual === false && m.crop === CROP_ORB, "跨 1000 → manual 归 false");

console.log("匀速滑动");
const s = newCycle();
s.tod = 11; s.sun = 500; // 目标 15:30
for (let i = 0; i < 30; i++) easeTod(s, 1 / 30);
ok(near(s.tod, 11 + CYCLE.rate, 1e-6), `1 秒滑动 ${(s.tod - 11).toFixed(3)} 小时 = rate`);
const h = newCycle();
h.manual = true; h.tod = 3;
easeTod(h, 1);
ok(h.tod === 3, "manual=true 时房主拨的时间不被共享池拉走");
const w = newCycle();
w.crop = CROP_ORB; w.orb = 1000; w.tod = 23.9; // 目标 07:24
for (let i = 0; i < 600; i++) easeTod(w, 1 / 30);
ok(near(w.tod, 7.4, 0.01), `跨午夜滑到目标 ${w.tod.toFixed(2)}`);
const at = newCycle();
at.crop = CROP_ORB; at.orb = 0; at.tod = 22.5;
easeTod(at, 1);
ok(near(at.tod, 22.5), "已经到位不乱绕圈");

console.log(bad ? `\n${bad} 项失败` : "\n全部通过");
process.exit(bad ? 1 : 0);
