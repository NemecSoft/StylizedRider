/**
 * 骑手配色板 —— 服务器和客户端共用同一份，保证“第 7 个颜色”在两边是同一个颜色。
 *
 * 16 个槽位 = 8 个色相家族 × 2 个色调（深 / 亮）。
 * 为什么不是 16 个均匀色相：色相环上 22.5° 一步，蓝青段挤在一起根本分不清；
 * 换成“8 个拉开的色相 + 深浅两档”，蓝衣服和亮蓝衣服一眼就能分开。
 * 槽位顺序就是服务器分配顺序：先进房的人拿 0，后面依次往后。
 */

/** 深色调 / 亮色调：只改明度，饱和度共用，保证同色相的两件衣服像同一套裁缝做的。 */
export const TONES = [
  { smock: 0.38, light: 0.54, dark: 0.22, scarf: 0.52, hat: 0.58, hatShade: 0.40 },
  { smock: 0.63, light: 0.77, dark: 0.46, scarf: 0.71, hat: 0.78, hatShade: 0.60 },
];

/** 8 个色相家族：红 / 橙 / 金 / 草绿 / 青绿 / 天蓝 / 紫 / 品红 */
export const FAMILIES = [4, 32, 52, 104, 168, 208, 258, 316];

export const SLOTS = [];
for (const tone of [0, 1]) {
  for (const hue of FAMILIES) SLOTS.push({ hue, tone });
}

export const SLOT_COUNT = SLOTS.length;

/** 把任意输入归一成合法槽位号；不合法返回 -1。 */
export function slotOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return -1;
  const i = Math.round(n);
  return i >= 0 && i < SLOT_COUNT ? i : -1;
}

/** 由 (hue, tone) 反查槽位；老存档只存了 hue 时用它迁移。 */
export function slotFor(hue, tone = 0) {
  const h = ((Math.round(Number(hue) || 0) % 360) + 360) % 360;
  const t = Number(tone) ? 1 : 0;
  let best = 0,
    bestD = Infinity;
  for (let i = 0; i < SLOT_COUNT; i++) {
    const s = SLOTS[i];
    const dh = Math.min(Math.abs(s.hue - h), 360 - Math.abs(s.hue - h));
    const d = dh + (s.tone === t ? 0 : 12);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

export function slotInfo(i) {
  const s = SLOTS[slotOf(i) < 0 ? 0 : slotOf(i)];
  return { slot: slotOf(i) < 0 ? 0 : slotOf(i), hue: s.hue, tone: s.tone };
}
