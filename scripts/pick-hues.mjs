/** 一次性脚本：挑 16 个在 Lab 空间里彼此距离最大的色相（骑手主色用 HSL 固定 S/L，只改 H）。 */
function hsl2rgb(h, s, l) {
  h = ((h % 360) + 360) % 360 / 360;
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
const S = 0.58, L = 0.44;
const cand = [];
for (let h = 0; h < 360; h += 1) cand.push({ h, l: lab(hsl2rgb(h, S, L)) });
const dist = (a, b) => Math.hypot(a.l[0] - b.l[0], a.l[1] - b.l[1], a.l[2] - b.l[2]);
// 起始点：最红的那一个（h=0），然后用最远点采样补满 16 个
const picked = [cand[0]];
while (picked.length < 16) {
  let best = null, bestD = -1;
  for (const c of cand) {
    let minD = Infinity;
    for (const p of picked) minD = Math.min(minD, dist(c, p));
    if (minD > bestD) { bestD = minD; best = c; }
  }
  picked.push(best);
}
const hues = picked.map((p) => p.h).sort((a, b) => a - b);
// 报告最小间距
let minPair = Infinity, pair = null;
for (let i = 0; i < picked.length; i++)
  for (let j = i + 1; j < picked.length; j++) {
    const d = dist(picked[i], picked[j]);
    if (d < minPair) { minPair = d; pair = [picked[i].h, picked[j].h]; }
  }
console.log(JSON.stringify({ hues, minDeltaE: +minPair.toFixed(1), pair }));
