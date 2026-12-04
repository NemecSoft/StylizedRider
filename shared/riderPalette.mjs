/**
 * 骑手配色板 —— 服务器和客户端共用同一份，保证“第 7 个颜色”在两边是同一个颜色。
 *
 * 16 个槽位 = 7 个色相家族 × 2 个色调（深 / 亮） + 纯白 + 纯黑。
 * 为什么不是 16 个均匀色相：色相环上 22.5° 一步，蓝青段挤在一起根本分不清；
 * 换成“拉开的色相 + 深浅两档”，蓝衣服和亮蓝衣服一眼就能分开。
 *
 * 纯白 / 纯黑占掉的是原来“橙色（hue 32）深、亮两档”的位置：
 * 在 Lab 里实测橙色 32 和金色 52 是最难分的一对（ΔE 18.4 / 19.2，全表最接近），
 * 两档一起换掉，剩下的 14 个彩色槽位一个都不用挪，老存档只有“原来是橙色”的人会变成黑白。
 *
 * 槽位顺序就是服务器分配顺序：先进房的人拿 0，后面依次往后。
 * tone：0 深色、1 亮色、2 纯白、3 纯黑。黑白不看 hue，只看 tone。
 */

/** 深色调 / 亮色调：只改明度，饱和度共用，保证同色相的两件衣服像同一套裁缝做的。 */
export const TONES = [
  { smock: 0.38, light: 0.54, dark: 0.22, scarf: 0.52, hat: 0.58, hatShade: 0.40 },
  { smock: 0.63, light: 0.77, dark: 0.46, scarf: 0.71, hat: 0.78, hatShade: 0.60 },
];

/** 8 个色相家族：红 / 橙 / 金 / 草绿 / 青绿 / 天蓝 / 紫 / 品红 */
export const FAMILIES = [4, 32, 52, 104, 168, 208, 258, 316];

/** 两个灰阶槽位：纯白、纯黑。sat=0 就是真灰（不带任何色相），为了好玩。 */
export const NEUTRALS = {
  white: { hue: 0, tone: 2, sat: 0, lit: 0.96 },
  black: { hue: 0, tone: 3, sat: 0, lit: 0.06 },
};

export const SLOTS = [];
for (const tone of [0, 1]) {
  for (const hue of FAMILIES) SLOTS.push({ hue, tone });
}

/** 用纯黑顶掉橙色深档（槽位 1），用纯白顶掉橙色亮档（槽位 9）。 */
SLOTS[1] = { ...NEUTRALS.black };
SLOTS[9] = { ...NEUTRALS.white };

export const SLOT_COUNT = SLOTS.length;

/** tone 2/3 = 纯白/纯黑，这两种不看 hue。 */
export function isNeutral(tone) {
  const t = Number(tone);
  return t === 2 || t === 3;
}

/** 把任意输入归一成合法槽位号；不合法返回 -1。 */
export function slotOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return -1;
  const i = Math.round(n);
  return i >= 0 && i < SLOT_COUNT ? i : -1;
}

/** 由 (hue, tone) 反查槽位；老存档只存了 hue 时用它迁移。 */
export function slotFor(hue, tone = 0) {
  const t = Number(tone) || 0;
  if (isNeutral(t)) return t === 2 ? SLOTS.findIndex((s) => s.tone === 2) : SLOTS.findIndex((s) => s.tone === 3);
  const h = ((Math.round(Number(hue) || 0) % 360) + 360) % 360;
  let best = 0,
    bestD = Infinity;
  for (let i = 0; i < SLOT_COUNT; i++) {
    const s = SLOTS[i];
    if (isNeutral(s.tone)) continue;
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

/**
 * 主界面色板、排行榜色块、名字牌都用 CSS 变量画颜色：
 * 普通色只给 --hue，纯白/纯黑额外把 --sat 压到 0、--lit 拉满/压暗。
 * 这样同一套 CSS 既能画彩色也能画黑白，不用给每个圆点写分支。
 */
export function neutralVars(tone) {
  if (!isNeutral(tone)) return null;
  return { "--sat": "0%", "--lit": tone === 2 ? "94%" : "10%" };
}

/** 直接把灰阶变量写到元素上（彩色槽位什么也不做，CSS 走默认饱和度）。 */
export function paintNeutral(el, tone) {
  const vars = neutralVars(tone);
  if (!vars || !el?.style) return;
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  // 给 UI 留个钩子：纯黑圆点在深色面板上几乎看不见，靠 CSS 补一圈描边
  if (el.dataset) el.dataset.neutral = tone === 2 ? "white" : "black";
}

/** 内联 style 片段，给拼字符串的地方用（比如排行榜头像、档案行的小圆点）。 */
export function neutralStyle(tone) {
  const vars = neutralVars(tone);
  if (!vars) return "";
  return Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";");
}

/** 单个槽位的 CSS 颜色，给小地图圆点这种要直接写颜色的地方用。 */
export function cssOf(hue, tone, s = 80, l = 62) {
  if (isNeutral(tone)) return `hsl(0, 0%, ${tone === 2 ? 94 : 12}%)`;
  return `hsl(${hue}, ${s}%, ${l}%)`;
}
