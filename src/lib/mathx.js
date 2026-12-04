/**
 * mathx —— 纯数学工具。
 *
 * 这些函数在压缩产物里散落在 kit 的 `Ea/Da/Oa/ka/Aa/ja` 与 `xa/Sa` 两簇里，
 * 原作没有单独成文件，我按用途归拢到这里。数值一个都没改。
 *
 * 依赖：无（不许 import 任何东西）。这是最底层。
 */

export const TAU = Math.PI * 2;

/** 夹紧。原作 `Ea`。 */
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

/** 线性插值。原作 `Da`。 */
export const lerp = (a, b, t) => a + (b - a) * t;

/** 三次平滑（smoothstep）。原作 `Oa`，参数顺序是 (边0, 边1, x)，注意和 GLSL 一致。 */
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

/** 五次平滑（smootherstep）。原作 `ka`。相机和雾用得多。 */
export const smootherstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

/**
 * 帧率无关的指数趋近。原作 `Aa`。
 *
 * 为什么不用 `cur += (target-cur)*0.1`：那样在不同帧率下速度不一样，
 * 60fps 和 144fps 手感会变。这里用 1-e^(-rate·dt)，才是正确的阻尼。
 * rate 的物理意义是「每秒衰减到 1/e 的次数」。
 */
export const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt));

/**
 * 两角之差，取最短路径，结果落在 (-π, π]。
 * 原作 `ja`。转向、相机跟随都要它，否则从 179° 到 -179° 会绕一整圈。
 */
export const angleDiff = (from, to) => {
  let d = (to - from) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};

/** 把角度折到 (-π, π]。 */
export const wrapAngle = (a) => angleDiff(0, a);

/**
 * 确定性 3D 哈希 → uint32。原作 `xa`。
 *
 * 世界生成全靠它：同一个 (x,y,z) 走到哪里都得到同一个值，
 * 不需要存表，也不会因为加载顺序不同而变样。（这是「无 seed 也能稳定」的办法。）
 */
export const hash3 = (x, y = 0, z = 0) => {
  let h = Math.imul(x | 0, 668265261) ^ Math.imul(y | 0, 374761393) ^ Math.imul(z | 0, 2654435761);
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
};

/** 确定性哈希 → [0,1)。原作 `Sa`。 */
export const hash01 = (x, y = 0, z = 0) => hash3(x, y, z) / 4294967296;

/**
 * 由整数种子造一个可复现的随机序列。原作 `Ca`。
 * 同一个种子每次跑出同样的房子、同样的树，这样 chunk 重建也不会跳。
 */
export const seededRandom = (seed) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 1831565813) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
