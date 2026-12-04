/**
 * 服务器里的自行车：直接复用客户端那份 src/ride/physics.js。
 *
 * 为什么要复用而不是另写一份？因为「服务端权威」成立的前提是两端算的是
 * 同一个函数、同一个固定 dt、同一份世界数据。只要写成两份实现，就一定会
 * 因为某次改动漏同步而再次出现「两个窗口位置不一样」。
 *
 * 加载顺序有讲究：physics.js 会经 world/kitlib.js 走到 boot/env.js，
 * 那里会碰 location / window，所以必须先装 DOM 垫片再动态 import。
 */
import { installDomShim } from "../shared/domShim.mjs";

let BikeClass = null;
let spawn = null;

export const bikeReady = (async () => {
  installDomShim();
  const mod = await import("../src/ride/physics.js");
  BikeClass = mod.Ls;
  const world = await import("../src/world/kitlib.js");
  const b = world.Z?.bike || { gx: 0, gz: 60, heading: -Math.PI / 2 };
  spawn = { gx: Number(b.gx) || 0, gz: Number(b.gz) || 0, heading: Number(b.heading) || 0 };
  return true;
})().catch((err) => {
  console.error("[bikeHost] 物理模块加载失败，服务器将退化为只同步状态：", err);
  return false;
});

export function getSpawn() {
  return spawn || { gx: 0, gz: 60, heading: -Math.PI / 2 };
}

/** 在指定位置造一辆车。位置永远由服务器决定，客户端无权指定。 */
export function makeBike(x, z, heading) {
  if (!BikeClass) return null;
  const bike = new BikeClass();
  bike.gx = x;
  bike.gz = z;
  bike.heading = heading;
  bike.y = bike.groundAt(x, z);
  bike.speed = 0;
  bike.vy = 0;
  bike.grounded = true;
  bike.syncWorld();
  return bike;
}

export function hasBike() {
  return !!BikeClass;
}
