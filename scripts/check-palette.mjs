/** 检查 16 色在 Lab 空间里的最小间距：太小说明两个颜色玩家分不出来。 */
import { SLOTS, TONES } from "../shared/riderPalette.mjs";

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

const cols = SLOTS.map((s, i) => {
  const r = hsl2rgb(s.hue, 0.58, TONES[s.tone].smock);
  return { i, hue: s.hue, tone: s.tone, hex: hex(r), lab: lab(r) };
});
const rows = [];
for (let i = 0; i < cols.length; i++)
  for (let j = i + 1; j < cols.length; j++) rows.push({ a: i, b: j, d: d(cols[i].lab, cols[j].lab) });
rows.sort((x, y) => x.d - y.d);
console.log(cols.map((c) => `${String(c.i).padStart(2)} h${String(c.hue).padStart(3)} t${c.tone} ${c.hex}`).join("\n"));
console.log("\n最接近的 6 对：");
for (const r of rows.slice(0, 6)) console.log(`  #${r.a} vs #${r.b}  ΔE=${r.d.toFixed(1)}`);
