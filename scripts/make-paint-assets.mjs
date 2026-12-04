/**
 * 生成 HUD 用的"油画颜料"贴图（纯 SVG，无外部依赖，可重复生成）。
 *
 * 为什么要生成而不是找一张贴图：
 *   1. 边框必须能跟着面板拉伸，固定尺寸的 PNG 撑不开；
 *   2. 牌子里那些短促的笔触是随机撒的（带种子，可复现），换颜色就是另一块颜料；
 *   3. 生成脚本进仓库，别人 clone 下来能看出贴图是怎么来的，不是黑盒素材。
 *
 * 视觉依据：《星月夜》《夜晚的咖啡馆》——底色压深，笔触顺着一个方向短促地叠，
 * 边缘不是线，是一圈更厚的颜料；亮部是铬黄，暗部是群青。
 *
 * 输出：assets/paint/*.svg
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const OUT = path.join(ROOT, "assets", "paint");
fs.mkdirSync(OUT, { recursive: true });

/** 可复现的伪随机（mulberry32）。 */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一片短笔触：顺着 angle 方向拉的细长小弧，颜色轮着用。 */
function strokeField({ w, h, pad, seed, count, colors, angle = -0.35, len = [10, 26], wide = [2.2, 5.2], alpha = [0.14, 0.4] }) {
  const rnd = rng(seed);
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = pad + rnd() * (w - pad * 2);
    const y = pad + rnd() * (h - pad * 2);
    const a = angle + (rnd() - 0.5) * 0.9;
    const l = len[0] + rnd() * (len[1] - len[0]);
    const sw = wide[0] + rnd() * (wide[1] - wide[0]);
    const op = alpha[0] + rnd() * (alpha[1] - alpha[0]);
    const c = colors[Math.floor(rnd() * colors.length)];
    const dx = Math.cos(a) * l;
    const dy = Math.sin(a) * l;
    const bow = (rnd() - 0.5) * l * 0.5;
    out.push(
      `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q${(dx / 2).toFixed(1)} ${(dy / 2 + bow).toFixed(1)} ${dx.toFixed(1)} ${dy.toFixed(1)}" stroke="${c}" stroke-width="${sw.toFixed(2)}" fill="none" stroke-linecap="round" opacity="${op.toFixed(2)}"/>`
    );
  }
  return out.join("");
}

function defs(id, seed, rough, freq = "0.02 0.05") {
  return `<defs>
    <filter id="${id}-wob" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="${rough}" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="${id}-grain" x="0" y="0" width="100%" height="100%">
      <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" seed="${seed + 17}"/>
      <feColorMatrix type="saturate" values="0"/>
      <feComponentTransfer><feFuncA type="linear" slope="0.20"/></feComponentTransfer>
    </filter>
    <radialGradient id="${id}-light" cx="0.34" cy="0.22" r="0.85">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.13"/>
      <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
    </radialGradient>
  </defs>`;
}

/** 一块"颜料牌"：底色 + 笔触 + 厚边 + 亮部。 */
function plate({ id, w, h, pad, base, strokes, edge, edge2, edgeWidth = 3, seed, rough = 8, angle = -0.35 }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  ${defs(id, seed, rough)}
  <g filter="url(#${id}-wob)">
    <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" rx="10" fill="${base}"/>
  </g>
  <g filter="url(#${id}-wob)">
    ${strokeField({ w, h, pad: pad + 2, seed: seed + 1, count: Math.round((w * h) / 430), colors: strokes, angle })}
  </g>
  <g filter="url(#${id}-wob)">
    <rect x="${pad + 1}" y="${pad + 1}" width="${w - pad * 2 - 2}" height="${h - pad * 2 - 2}" rx="10" fill="none" stroke="${edge}" stroke-width="${edgeWidth}" stroke-opacity="0.95"/>
    <rect x="${pad + 5}" y="${pad + 5}" width="${w - pad * 2 - 10}" height="${h - pad * 2 - 10}" rx="7" fill="none" stroke="${edge2}" stroke-width="1.4" stroke-opacity="0.32"/>
  </g>
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" rx="10" fill="url(#${id}-light)"/>
  <rect x="${pad}" y="${pad}" width="${w - pad * 2}" height="${h - pad * 2}" rx="10" filter="url(#${id}-grain)" opacity="0.45"/>
</svg>
`;
}

/** 小地图的画框：米色卡纸 + 一圈厚钴蓝 + 铬黄擦痕（像美术馆墙上的小画）。 */
function mapFrame({ id, size, seed }) {
  const s = size;
  const k = s / 240;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${s}" height="${s}" viewBox="0 0 ${s} ${s}">
  ${defs(id, seed, 6 * k, "0.018 0.045")}
  <g filter="url(#${id}-wob)">
    <rect x="${3 * k}" y="${3 * k}" width="${s - 6 * k}" height="${s - 6 * k}" rx="${16 * k}" fill="#e9d8b0"/>
  </g>
  <g filter="url(#${id}-wob)">
    ${strokeField({ w: s, h: s, pad: 5 * k, seed: seed + 2, count: Math.round(220 * k), colors: ["#f3e6c8", "#ddc79c", "#c9ad78", "#f0c33c"], angle: -0.5, len: [8 * k, 22 * k], wide: [2 * k, 6 * k], alpha: [0.08, 0.26] })}
  </g>
  <g filter="url(#${id}-wob)">
    <rect x="${5 * k}" y="${5 * k}" width="${s - 10 * k}" height="${s - 10 * k}" rx="${14 * k}" fill="none" stroke="#1d3a6b" stroke-width="${7 * k}" stroke-opacity="0.95"/>
    <rect x="${11 * k}" y="${11 * k}" width="${s - 22 * k}" height="${s - 22 * k}" rx="${9 * k}" fill="none" stroke="#0f1f3f" stroke-width="${1.6 * k}" stroke-opacity="0.65"/>
  </g>
  <g filter="url(#${id}-wob)" opacity="0.9">
    <path d="M ${22 * k} ${13 * k} Q ${s * 0.42} ${6 * k} ${s * 0.74} ${12 * k}" fill="none" stroke="#f0c33c" stroke-width="${3.2 * k}" stroke-linecap="round"/>
    <path d="M ${12 * k} ${s * 0.62} Q ${9 * k} ${s * 0.78} ${14 * k} ${s - 18 * k}" fill="none" stroke="#f0c33c" stroke-width="${2.2 * k}" stroke-linecap="round" opacity="0.7"/>
  </g>
  <rect x="${3 * k}" y="${3 * k}" width="${s - 6 * k}" height="${s - 6 * k}" rx="${16 * k}" filter="url(#${id}-grain)" opacity="0.4"/>
</svg>
`;
}

/** 一笔刷子：标题下面那条手写横线。 */
function underline({ id, w, h, color, seed }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <filter id="${id}-wob" x="-10%" y="-40%" width="120%" height="180%" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="0.05 0.6" numOctaves="2" seed="${seed}" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="2.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </defs>
  <g filter="url(#${id}-wob)">
    <path d="M4 ${h * 0.58} C ${w * 0.22} ${h * 0.2}, ${w * 0.4} ${h * 0.9}, ${w * 0.6} ${h * 0.52} S ${w * 0.84} ${h * 0.24}, ${w - 4} ${h * 0.52}"
      fill="none" stroke="${color}" stroke-width="${h * 0.42}" stroke-linecap="round" opacity="0.92"/>
  </g>
</svg>
`;
}

function grain({ size }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
  <filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="4" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>
  <rect width="${size}" height="${size}" filter="url(#g)" opacity="0.42"/>
</svg>
`;
}

const night = ["#1b2c56", "#25406e", "#2f5488", "#12213f", "#f0c33c"];
const cream = ["#f3e3ba", "#e0c286", "#cfa963", "#fbf2da", "#e9b93c", "#b8843a"];

const files = {
  // 米色画布牌：左下角"亮点"、主菜单的纸
  "plate-cream.svg": plate({ id: "pc", w: 320, h: 260, pad: 8, base: "#e8cb92", strokes: cream, edge: "#1d3a66", edge2: "#a8792b", edgeWidth: 4.2, seed: 11, angle: -0.42 }),
  // 深蓝夜空牌：左上角的状态条、右上的榜
  "plate-night.svg": plate({ id: "pn", w: 320, h: 200, pad: 7, base: "#16234a", strokes: night, edge: "#e9b93c", edge2: "#7fa5d8", edgeWidth: 2.6, seed: 23, angle: -0.3 }),
  "frame-map.svg": mapFrame({ id: "fm", size: 240, seed: 5 }),
  "brush-yellow.svg": underline({ id: "by", w: 220, h: 14, color: "#e9b93c", seed: 4 }),
  "brush-blue.svg": underline({ id: "bb", w: 220, h: 14, color: "#2f5c9e", seed: 9 }),
  "grain.svg": grain({ size: 200 }),
};

for (const [name, svg] of Object.entries(files)) fs.writeFileSync(path.join(OUT, name), svg, "utf8");
console.log(`写了 ${Object.keys(files).length} 个贴图 → assets/paint/`);

