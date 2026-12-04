/**
 * 服务端权威的输入协议（唯一一条客户端 → 服务器的链路）。
 *
 * 这里只有「意图」，绝不含坐标：
 *   steer/throttle/brake/jump/trick   骑行动作
 *   walk/wings/auto/autoSpeed         模式开关（走路、翅膀、画廊自动骑）
 *   world                             场景编号（传送门切换）
 *   act                               纯表演位（欢呼/摔倒/抓取/爬墙）
 *
 * 位置、朝向、速度、腾空、侧倾、旋转全部由服务器用同一份
 * src/ride/physics.js 算出来，客户端连上报的机会都没有。
 */
import { schema, t } from "@colyseus/schema";

export { TICK_RATE, TICK_STEP, PATCH_MS } from "./tick.mjs";

export const BikeInput = schema({
  seq: t.uint32().default(0),
  steer: t.number().default(0),
  throttle: t.uint8().default(0),
  brake: t.uint8().default(0),
  /** bit0 = 按住跳跃，bit1 = 本帧按下（边沿由客户端给出，服务器只照做） */
  jump: t.uint8().default(0),
  /** 花式动作编号（0..7） */
  trick: t.uint8().default(0),
  /** 本帧按下花式 */
  trickPress: t.uint8().default(0),
  walk: t.uint8().default(0),
  wings: t.uint8().default(0),
  auto: t.uint8().default(0),
  autoSpeed: t.number().default(0),
  world: t.uint8().default(0),
  act: t.uint8().default(0),
}, "BikeInput");

/** 从输入 schema 还原成 physics 认识的命令对象。 */
export function commandOf(inp) {
  return {
    steer: Number(inp.steer) || 0,
    throttle: Number(inp.throttle) > 0 ? 1 : 0,
    brake: Number(inp.brake) > 0 ? 1 : 0,
    jump: (Number(inp.jump) & 1) === 1,
    jumpPressed: (Number(inp.jump) & 2) === 2,
    trick: Number(inp.trick) || 0,
    trickPressed: Number(inp.trickPress) > 0,
  };
}

/**
 * 模式开关也走服务器：客户端按了走路/翅膀，服务器这份 bike 必须跟着变，
 * 否则两边算出的轨迹会不一样。返回 true 表示这一帧刚切到走路。
 */
export function applyModes(bike, inp) {
  const auto = Number(inp.auto) > 0;
  if (bike.auto !== auto) bike.auto = auto;
  const speed = Number(inp.autoSpeed);
  bike.autoSpeed = Number.isFinite(speed) ? speed : 0;
  const walk = Number(inp.walk) > 0;
  if (walk !== !!bike.walking) bike.setWalking(walk);
  const wings = Number(inp.wings) > 0;
  if (wings !== !!bike.wings) bike.wings = wings;
}
