/**
 * 检查 16 色在 Lab 空间里的最小间距：太小说明两个颜色玩家分不出来。
 * 纯白 / 纯黑是灰阶（饱和度 0），按 hsl(h, 0, l) 计算，和游戏里 riderColors 的口径一致。
 * 注意：同一色相家族的“深/亮两档”本来就该像，不算冲突，只在跨家族之间比。
 */
import { SLOTS, TONES, isNeutral } from "../shared/riderPalette.mjs";

function hsl2rgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360;
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
function lab(rgb) {
  const [r, g, b] = rgb.map(lin);
  const X = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  const Y = r * 0.2126 + g * 0.7152 + b * 0.0722;
  const Z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const hex = (rgb) => "#" + rgb.map((c) => Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, "0")).join("");
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

const MIN_D = 15; // ΔE 低于这个值，远处两个骑手就分不清了

const cols = SLOTS.map((s, i) => {
  const neutral = isNeutral(s.tone);
  const rgb = neutral ? hsl2rgb(0, 0, s.lit) : hsl2rgb(s.hue, 0.58, TONES[s.tone].smock);
  return { i, hue: s.hue, tone: s.tone, neutral, hex: hex(rgb), lab: lab(rgb) };
});

console.log(cols.map((c) => `${String(c.i).padStart(2)} ${c.neutral ? "灰阶" : `h${String(c.hue).padStart(3)}`} t${c.tone} ${c.hex}`).join("\n"));

const cross = [];
for (let i = 0; i < cols.length; i++)
  for (let j = i + 1; j < cols.length; j++) {
    if (!cols[i].neutral && !cols[j].neutral && cols[i].hue === cols[j].hue) continue; // 同家族两档是故意的
    cross.push({ a: cols[i], b: cols[j], d: d(cols[i].lab, cols[j].lab) });
  }
cross.sort((x, y) => x.d - y.d);
console.log("\n最接近的 6 对（跨家族）：");
for (const r of cross.slice(0, 6)) console.log(`  #${r.a.i} vs #${r.b.i}  ΔE=${r.d.toFixed(1)}`);

const fails = [];
if (cols.length !== 16) fails.push(`槽位数 ${cols.length}，应为 16`);
const whites = cols.filter((c) => c.tone === 2).length;
const blacks = cols.filter((c) => c.tone === 3).length;
if (whites !== 1) fails.push(`纯白槽位 ${whites} 个，应为 1`);
if (blacks !== 1) fails.push(`纯黑槽位 ${blacks} 个，应为 1`);
if (cross[0].d < MIN_D) fails.push(`最近一对 ΔE=${cross[0].d.toFixed(1)} < ${MIN_D}（#${cross[0].a.i} vs #${cross[0].b.i}）`);

if (fails.length) {
  for (const f of fails) console.log(`FAIL ${f}`);
  process.exit(1);
}
console.log(`\nPASS 16 槽位互斥色板，最接近的一对 ΔE=${cross[0].d.toFixed(1)} ≥ ${MIN_D}`);
