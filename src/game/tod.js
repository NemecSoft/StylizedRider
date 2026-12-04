/**
 * 昼夜时间轴（客户端只读视图）。
 *
 * 权威时间在服务器（NightState.tod / todAt / dayLength）。客户端拿到
 * 最近一次服务端时间戳后，用本地时间外推到当前太阳高度，这样 20 Hz 的
 * schema 补丁之间天空不会一顿一顿。
 *
 * 昼夜是连续量，不做 0/1 二值切换：
 *   dayFactor 0 = 深夜，1 = 正午；黎明/黄昏落在 0..1 的中间。
 *   twilight   黎明/黄昏的暖色权重，只用于雾和太阳的暖调。
 */
export const DAY_SECONDS = 900; // 一个完整 24 小时 = 15 分钟真实时间

const clamp01 = (v) => Math.min(1, Math.max(0, v));

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
}

/** 太阳高度系数：0 夜，1 日。 */
export function dayFactor(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  const dawn = smoothstep(5.2, 7.15, h);
  const dusk = 1 - smoothstep(17.85, 20.1, h);
  return clamp01(dawn * dusk);
}

/** 黎明/黄昏暖光权重（0..1）。 */
export function twilightFactor(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  const dawn = Math.exp(-Math.pow((h - 6.25) / 1.05, 2));
  const dusk = Math.exp(-Math.pow((h - 18.85) / 1.2, 2));
  return clamp01(Math.max(dawn, dusk));
}

/** 把小时格式化成 24 小时制 HH:MM。 */
export function formatHour(hour) {
  let h = Number(hour);
  if (!Number.isFinite(h)) h = 10.5;
  h = ((h % 24) + 24) % 24;
  let hh = Math.floor(h);
  let mm = Math.floor((h - hh) * 60);
  if (mm >= 60) { mm = 0; hh = (hh + 1) % 24; }
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/** 给界面用的一句话时段名。 */
export function phaseName(hour) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h < 5.2) return "night";
  if (h < 7.15) return "dawn";
  if (h < 17.0) return "day";
  if (h < 20.1) return "dusk";
  return "night";
}
