/**
 * Colyseus state schema —— 服务器权威的房间里的一切。
 *
 * 只用 schema()/t.* 构建（v5 里 defineTypes 已弃用且不生效）。
 * 数值字段都带 default(0)，这样客户端一进房就能读到数字而不是 undefined。
 */
import { schema, t } from "@colyseus/schema";

export const Player = schema({
  name: t.string().default("rider"),
  // 服装色板槽位 0..15：服务器分配且同房互斥，hue/tone 只是从槽位展开出来的显示值。
  slot: t.uint8().default(0),
  tone: t.uint8().default(0),
  hue: t.uint16().default(0),
  x: t.number().default(0),
  z: t.number().default(0),
  y: t.number().default(0),
  heading: t.number().default(0),
  speed: t.number().default(0),
  steer: t.number().default(0),
  lean: t.number().default(0),
  flags: t.uint16().default(0),
  spin: t.number().default(0),
  flip: t.number().default(0),
  pose: t.uint8().default(0),
  act: t.uint8().default(0),
  flap: t.number().default(0),
  carried: t.uint32().default(0),
  total: t.uint32().default(0),
  world: t.uint16().default(0),
  at: t.number().default(0),
  // 客户端采样 pose 时的本地 performance 时间（秒）。服务器只透传，
  // 远端用它做时间轴，避免“补丁到达时间”把匀速移动打成忽快忽慢。
  pt: t.number().default(0),
}, "Player");

export const NightState = schema({
  players: t.map(Player),
  orbs: t.map("string"),
  tick: t.uint32().default(0),
  startedAt: t.number().default(0),
  code: t.string().default(""),
  mode: t.string().default("multi"),
  roomName: t.string().default(""),
  host: t.string().default(""),
  // 房主 sessionId：只有房主能手动拨太阳；客人收到同一份 tod 后自动跟。
  hostId: t.string().default(""),
  // 一天中的小时（0..24），服务器权威。**不再按真实时间自动走**：
  // 天时由全房间共享的向日葵 / 光球池推进（见 shared/cycle.mjs）。
  tod: t.number().default(11),
  todAt: t.number().default(0),
  dayLength: t.number().default(900),
  // 现在路上长的是哪种作物："sun" 向日葵（白天）/ "orb" 光球（夜晚）。
  crop: t.string().default("sun"),
  // 本轮已经攒下的向日葵 / 光球（跨过 1000 清零）。
  sun: t.uint32().default(0),
  orb: t.uint32().default(0),
  // 房间总数量：所有人采到的向日葵 + 光球，只增不减。
  pool: t.uint32().default(0),
  // 房主手动拨过时间：true 时天时停在手动位置，直到下一次换季。
  manual: t.boolean().default(false),
}, "NightState");
