/**
 * lib/core —— 全站最底层：世界常量、噪声、山脊线、天空与远景的 shader、画作解析。
 *
 * 这一块在原 bundle 里藏在 index 的前 13k 行（three 之后、游戏逻辑之前），
 * 一开始被误判成 three 的一部分，差点整块丢掉。它其实是"世界长什么样"的定义：
 *
 *   - 世界常量（pitch / bend / hillRadius / viewRadius）：地面曲率与可视半径
 *   - 噪声：地形起伏、地表斑驳，全部是确定性的哈希噪声（同种子同结果）
 *   - 山脊函数 Ia()：把方位角映射成远山的高度，天空半球和远山共用这一条线
 *   - 天空/远山的 GLSL：笔触式渐变，不用任何贴图
 *   - MeshBuilder 与 GlowQuads 的本地副本（另一份在 lib/mesh.js，两份必须保持行为一致）
 *   - 画作解析：从 webp 里取色，喂给地面和天空的调色板
 *
 * **坑**：这里的常量在模块求值时就参与计算。kit 里有一批裸块语句
 * （`{ ... Ka.camY = t + Ka.drop ... }`）负责把 camY 算出来，
 * 漏掉它这条链会全部变 NaN —— 山脊高度 NaN → 天空半球顶点 NaN → three 报半径 NaN。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 12611–15181 行（已把 three 的压缩名还原）。
 */


import { BufferAttribute, BufferGeometry, Color, DepthTexture, Group, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType, Vector3, Vector4, WebGLRenderTarget } from "../../vendor/three.module.js";
import { seededRandom } from "../lib/mathx.js";
import { STYLE_SIGNAL } from "../lib/style-signal.js";
import { Ct as c, Z as Ne, bt as V, jr as G, vt as Rt, yt as Gt } from "../world/kitlib.js";

// ============================================================================
// 风格管理器（Style Manager）—— 所有画法分支的单一真相源
// ----------------------------------------------------------------------------
// 为什么要它：以前赛璐璐靠一个 uCel 布尔散在 18 处 mix，合成器还自己 new 了一个
// 副本（原 1725 行），glow / Kitlib post 根本没接。加第二种风格（水墨）时这些裂缝
// 会全暴露。所以把风格状态集中成一个单例 STYLE：每个字段都是 {value} 对象，
// 由所有材质、合成器、glow 共用同一个引用——改一次全场同步，不再有脱钩副本。
//
// 铁律：uStyle=0（原作）时，所有风格分支都不执行，画面逐像素不变。
// 兼容：uCel 保留为赛璐璐别名（uStyle==1 ? 1 : 0），旧的 18 处赛璐璐分支一行不改。
// 机制全集与覆盖矩阵见 docs/design/style-manager.md / ink-style.md。
// ============================================================================
// 【风格 id 约定】0 原作 / 1 赛璐璐 / 2 彩墨写意(ink1) / 3 卷轴淡墨(ink2) / 4 千里江山(ink3)。
// uInkMode 是水墨内部的画法编号：0 无 / 1 彩墨 / 2 卷轴 / 3 青绿。三套水墨共用绘制逻辑，
// 靠这张参数表区分颜色、雾、辉光、描金——加新水墨只要加一行 palette，不用复制 shader。
var STYLE = {
  uStyle: { value: 0 }, // int: 见上方约定
  uStyleMix: { value: 0 }, // float: 0 = 原作, >0 = 非原作, 供 mix(原式, 风格式, uStyleMix) 收口
  uCel: { value: 0 }, // 赛璐璐别名，兼容既有分支
  uInk: { value: 0 }, // 水墨总开关（uStyle>=2 ? 1 : 0）
  uInkMode: { value: 0 }, // int 水墨画法：0 无 / 1 彩墨写意 / 2 卷轴淡墨 / 3 千里江山青绿

  // ---- 水墨参数表（默认取 ink1，applyStyle 按风格整体重填；uInk=0 时全部不生效）----
  uInkPaper: { value: new Color(0.93, 0.91, 0.85) }, // 纸/雾/留白色
  uInkCinnabar: { value: new Color(0.72, 0.16, 0.11) }, // 朱砂（灯笼/窗光/导向星）
  uInkSkyWarm: { value: new Color(0.95, 0.55, 0.22) }, // 天空地平线暖色
  uInkSkyCool: { value: new Color(0.22, 0.48, 0.72) }, // 天空天顶冷色
  uInkStone: { value: new Color(0.55, 0.40, 0.26) }, // 岩石/山体主色
  uInkFoliage: { value: new Color(0.88, 0.44, 0.52) }, // 树冠/植被主色
  uInkGold: { value: 1 }, // 描金边强度（0 无 → 1 强）
  uInkGlow: { value: 0.8 }, // 辉光强度（卷轴近 0）
  uInkLevels: { value: 5 }, // 墨阶数：焦浓重淡清
  uInkGrain: { value: 0.5 }, // 宣纸纤维强度
  uInkBleed: { value: 0.35 }, // 洇墨（边缘晕开）量
};

// 三套水墨调色板。全部用线性空间的 [r,g,b]（与 INK_FUNCS 的计算空间一致）。
var INK_PALETTES = {
  1: { // ink1 彩墨写意：暖橙青蓝 / 粉红树冠 / 赭石 / 金边 / 柔辉
    paper: [0.93, 0.91, 0.85], warm: [0.95, 0.55, 0.22], cool: [0.22, 0.48, 0.72],
    stone: [0.55, 0.40, 0.26], foliage: [0.88, 0.44, 0.52], cinnabar: [0.78, 0.14, 0.08],
    gold: 1, glow: 0.8, levels: 5, grain: 0.5, bleed: 0.4,
  },
  2: { // ink2 卷轴淡墨：米黄宣纸 / 淡墨皴擦 / 无金边无辉光 / 古朴
    paper: [0.90, 0.86, 0.72], warm: [0.86, 0.82, 0.70], cool: [0.55, 0.58, 0.58],
    stone: [0.34, 0.35, 0.33], foliage: [0.30, 0.36, 0.31], cinnabar: [0.58, 0.20, 0.15],
    gold: 0, glow: 0.05, levels: 4, grain: 0.7, bleed: 0.5,
  },
  3: { // ink3 千里江山：金色夕阳 / 石青石绿群峰 / 金线 / 柔辉
    paper: [0.98, 0.90, 0.70], warm: [1.00, 0.68, 0.28], cool: [0.18, 0.42, 0.72],
    stone: [0.30, 0.50, 0.42], foliage: [0.22, 0.50, 0.38], cinnabar: [0.80, 0.20, 0.10],
    gold: 0.9, glow: 0.7, levels: 5, grain: 0.4, bleed: 0.3,
  },
};

function fillInkPalette(mode) {
  var p = INK_PALETTES[mode];
  STYLE.uInkPaper.value.setRGB(p.paper[0], p.paper[1], p.paper[2]);
  STYLE.uInkSkyWarm.value.setRGB(p.warm[0], p.warm[1], p.warm[2]);
  STYLE.uInkSkyCool.value.setRGB(p.cool[0], p.cool[1], p.cool[2]);
  STYLE.uInkStone.value.setRGB(p.stone[0], p.stone[1], p.stone[2]);
  STYLE.uInkFoliage.value.setRGB(p.foliage[0], p.foliage[1], p.foliage[2]);
  STYLE.uInkCinnabar.value.setRGB(p.cinnabar[0], p.cinnabar[1], p.cinnabar[2]);
  STYLE.uInkGold.value = p.gold;
  STYLE.uInkGlow.value = p.glow;
  STYLE.uInkLevels.value = p.levels;
  STYLE.uInkGrain.value = p.grain;
  STYLE.uInkBleed.value = p.bleed;
}

// URL 风格名 → 风格 ID + 参数。未知/缺省一律当原作，不报错。
function applyStyle(name) {
  var s = String(name || "").toLowerCase();
  var id = s === "cel" ? 1 : s === "ink1" ? 2 : s === "ink2" ? 3 : s === "ink3" ? 4 : 0;
  var mode = id === 2 ? 1 : id === 3 ? 2 : id === 4 ? 3 : 0;
  STYLE.uStyle.value = id;
  STYLE.uStyleMix.value = id === 0 ? 0 : 1;
  STYLE.uCel.value = id === 1 ? 1 : 0; // 兼容既有赛璐璐分支
  STYLE.uInk.value = mode > 0 ? 1 : 0; // 水墨总开关
  STYLE.uInkMode.value = mode; // 水墨画法编号
  // 同步给模型/材质生成管理器的纯数据信号（避环：kitlib 不能反向 import core）
  STYLE_SIGNAL.styleId = id;
  STYLE_SIGNAL.inkMode = mode;
  if (mode > 0) fillInkPalette(mode); // 按风格重填调色板
  return id;
}

// 把 STYLE 的字段拷进一张 uniforms 表（各材质工厂调用），关键是**共享同一个 {value} 对象**。
function withStyle(dst) {
  dst.uStyle = STYLE.uStyle;
  dst.uStyleMix = STYLE.uStyleMix;
  dst.uCel = STYLE.uCel;
  dst.uInk = STYLE.uInk;
  dst.uInkMode = STYLE.uInkMode;
  dst.uInkPaper = STYLE.uInkPaper;
  dst.uInkCinnabar = STYLE.uInkCinnabar;
  dst.uInkSkyWarm = STYLE.uInkSkyWarm;
  dst.uInkSkyCool = STYLE.uInkSkyCool;
  dst.uInkStone = STYLE.uInkStone;
  dst.uInkFoliage = STYLE.uInkFoliage;
  dst.uInkGold = STYLE.uInkGold;
  dst.uInkGlow = STYLE.uInkGlow;
  dst.uInkLevels = STYLE.uInkLevels;
  dst.uInkGrain = STYLE.uInkGrain;
  dst.uInkBleed = STYLE.uInkBleed;
  return dst;
}

// 水墨 GLSL：纯函数库，零全局依赖（所有 uniform 值当参数传），可安全注入任意 shader。
// 各 shader 自己声明 uInk/uInkPaper/uInkCinnabar/uInkLevels 等（uCel 已有声明的别重复）。
var INK_FUNCS = `
float stylLuma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// 墨分五色：把 0..1 的墨量(0=焦墨,1=纸白)量化成 n 档，保留极轻微冷暖倾向避免死灰
vec3 inkRamp(float t, vec3 paper, float n) {
  n = max(n, 2.0);
  float q = floor(clamp(t, 0.0, 1.0) * (n - 1.0) + 0.5) / (n - 1.0);
  vec3 cold = vec3(0.86, 0.92, 1.06);   // 焦墨偏冷
  vec3 warm = vec3(1.06, 0.99, 0.88);   // 淡墨偏暖
  return mix(vec3(0.045), paper, q) * mix(cold, warm, q);
}
// 彩色 → 水墨：亮度映射到墨阶；mask>0 处染朱砂（灯笼/窗光/导向星）
vec3 toInk(vec3 col, float mask, vec3 paper, vec3 cinnabar, float levels) {
  float t = pow(clamp(stylLuma(col), 0.0, 1.0), 0.82);
  return mix(inkRamp(t, paper, levels), cinnabar, clamp(mask, 0.0, 1.0));
}
// 宣纸纤维颗粒（uInkGrain 强度由调用处乘）
float paperGrain(vec2 px, float seed) {
  return fract(sin(dot(px, vec2(12.9898, 78.233)) + seed) * 43758.5453) - 0.5;
}
`;

function la() {
  var base = {
    uTime: { value: 0 },
    uBend: { value: 0 },
    uBendCenter: { value: new Vector3() },
    uSkyLift: { value: 0 },
    uAlive: { value: 0 },
    uHillReveal: { value: 0 },
    // 白天模式：天空/远山/主光全部走日光色表。设为 0 可回到原来的夜景。
    uDay: { value: 1 },
    // 黄昏/黎明权重：0 = 没有，1 = 太阳贴着地平线。天空换一套粉紫→橙金的色表，
    // 远山被染成暖赭，地面反照率往金色偏一点。
    uDusk: { value: 0 },
    uFogColor: { value: new Color(0.30, 0.44, 0.60) },
    uFogRange: { value: new G(220, c.hillRadius - 8) },
    uMoonDir: { value: new Vector3(0.4, 0.72, -0.5).normalize() },
    uMoonCol: { value: new Color(0.92, 0.84, 0.68) },
    uAmbSky: { value: new Color(0.26, 0.34, 0.48) },
    uAmbGround: { value: new Color(0.12, 0.12, 0.10) },
    uWarmCol: { value: new Color(0.68, 0.60, 0.46) },
    uHeadPos: { value: new Vector3(0, -999, 0) },
    uHeadDir: { value: new Vector3(0, 0, -1) },
    uHeadPower: { value: 0 },
    uStrokeDist: { value: 7 },
    tCanvas: { value: null },
    uPixel: { value: 0.001 },
    uGlow: { value: 0.40 },
    // 房屋的灯：路灯、窗玻璃、窗光洒在街上的那一层。夜里 1，白天接近 0（灯熄灭）。
    // uGlow 只管「发光的东西」（光球、散星、棱镜），白天不能跟着灯一起灭。
    uLamp: { value: 1 },
  };
  // 风格 uniform 全部来自单例 STYLE（共享引用）。uCel 也在其中，兼容老接口 e.uCel。
  return withStyle(base);
}

var ua = `
float hash11(float p) {
  p = fract(p * 0.1031);
  p *= p + 33.33;
  p *= p + p;
  return fract(p);
}
float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float hash31(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(hash31(i), hash31(i + vec3(1.0, 0.0, 0.0)), f.x);
  float b = mix(hash31(i + vec3(0.0, 1.0, 0.0)), hash31(i + vec3(1.0, 1.0, 0.0)), f.x);
  float c = mix(hash31(i + vec3(0.0, 0.0, 1.0)), hash31(i + vec3(1.0, 0.0, 1.0)), f.x);
  float d = mix(hash31(i + vec3(0.0, 1.0, 1.0)), hash31(i + vec3(1.0, 1.0, 1.0)), f.x);
  return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
}
`,
  da = `
struct Dab {
  float id;      // random 0..1 per stroke
  float id2;     // second random per stroke
  float mask;    // 1 inside the stroke, 0 in the gap between strokes
  float across;  // -1..1 across the stroke width
  float along;   // 0..1 along the stroke
  vec2 center;   // stroke centre in p-space
};

Dab dab(vec2 p, vec2 size, float seed) {
  vec2 q = p / size;
  float row = floor(q.y);
  float ro = hash11(row * 1.37 + seed * 17.0) * 19.0;
  float x = q.x + ro;
  float col = floor(x);
  vec2 f = vec2(x - col, q.y - row);
  vec2 cid = vec2(col, row);
  Dab d;
  d.id = hash21(cid + seed * 7.13);
  d.id2 = hash21(cid * 1.7 + 3.1 + seed * 3.7);
  float len = mix(0.66, 1.0, d.id2);
  float ax = abs(f.x - 0.5) * 2.0 / len;
  float ay = abs(f.y - 0.5) * 2.0;
  // a loaded brush: full in the middle, tapering as it lifts off
  float taper = 1.0 - 0.42 * smoothstep(0.25, 1.0, ax);
  d.mask = smoothstep(1.0, 0.74, ax) * smoothstep(taper, taper - 0.40, ay);
  d.across = (f.y - 0.5) * 2.0;
  d.along = f.x;
  d.center = vec2((col + 0.5 - ro) * size.x, (row + 0.5) * size.y);
  return d;
}

// Rotate a colour's hue around the grey axis (cheap, good enough for jitter).
vec3 hueShift(vec3 c, float a) {
  const vec3 k = vec3(0.57735);
  float ca = cos(a), sa = sin(a);
  return c * ca + cross(k, c) * sa + k * dot(k, c) * (1.0 - ca);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 saturate3(vec3 c, float s) { float l = luma(c); return max(vec3(0.0), mix(vec3(l), c, s)); }
`,
  fa = 0,
  pa = 1,
  ma = 2,
  ha = 3,
  ga = 4,
  _a = 5,
  va = 56,
  ya = [
    [1362, 212, 176, ma, 1, 1],
    [532, 626, 100, pa, 1, -1],
    [150, 52, 62, fa, 0.95, 1],
    [346, 40, 36, _a, 0.85, -1],
    [516, 46, 50, fa, 0.9, 1],
    [617, 75, 36, _a, 0.85, -1],
    [355, 207, 55, fa, 0.95, 1],
    [912, 97, 62, fa, 0.9, -1],
    [1055, 266, 58, fa, 0.95, 1],
    [489, 386, 40, _a, 0.8, -1],
    [68, 536, 34, pa, 0.7, 1],
    [196, 566, 45, fa, 0.85, -1],
    [610, 520, 240, ha, 1, -1],
    [1035, 560, 96, ga, 0.9, 1],
  ];

function ba(e, t, n = new Vector3()) {
  let r = (2 * e - 1) * V.tanH,
    i = (2 * t - 1) * V.tanV,
    a = Math.cos(V.pitch),
    o = Math.sin(V.pitch);
  return n.set(r, i * a + o, i * o - a).normalize();
}

function xa() {
  let e = [];
  for (let [t, n, r, i, a, o] of ya) {
    let s = t / V.width,
      c = 1 - n / V.height,
      l = ba(s, c),
      u = l.angleTo(ba(s + r / V.width, c));
    e.push({ dir: l, R: u, type: i, bright: a, spin: o });
  }
  let t = seededRandom(1889),
    n = (t, n) => e.some((e) => e.dir.angleTo(t) < (e.R + n) * 1.05 + 0.02),
    r = (r, i, a, o, s, c = -Math.PI, l = Math.PI) => {
      for (let u = 0; u < 400; u++) {
        let u = c + (l - c) * t(),
          d = Math.asin(Math.sin(o) + (Math.sin(s) - Math.sin(o)) * t());
        if (Math.abs(u) < 42 * Gt && d < 46 * Gt) continue;
        let f = new Vector3(Math.sin(u) * Math.cos(d), Math.sin(d), -Math.cos(u) * Math.cos(d));
        if (!n(f, r)) return e.push({ dir: f, R: r, type: i, bright: a }), !0;
      }
      return !1;
    };
  r(0.15, ga, 1, 16 * Gt, 30 * Gt, 150 * Gt, 210 * Gt),
    r(0.125, ha, 1, 14 * Gt, 28 * Gt, 70 * Gt, 110 * Gt),
    r(0.125, ga, 1, 14 * Gt, 28 * Gt, -110 * Gt, -70 * Gt),
    r(0.11, ha, 0.9, 50 * Gt, 66 * Gt),
    r(0.085, ga, 0.9, 30 * Gt, 50 * Gt, 110 * Gt, 160 * Gt),
    r(0.085, ha, 0.9, 30 * Gt, 50 * Gt, -160 * Gt, -110 * Gt);
  let i = 0;
  for (; e.length < va && i++ < 200; ) {
    let e = t(),
      n = e < 0.55 ? fa : e < 0.8 ? pa : _a;
    r(0.03 + 0.034 * t() * t() + (t() < 0.12 ? 0.02 : 0), n, 0.7 + 0.3 * t(), 7 * Gt, 80 * Gt);
  }
  return e;
}

var Sa = `
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
varying vec3 vDir;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec4 v = uInvProj * vec4(position.xy, 1.0, 1.0);
  vDir = mat3(uCamWorld) * (v.xyz / v.w);
}
`,
  Ca = `
precision highp float;
#define NS ${va}
#define NPAINTED ${ya.length}
uniform float uTime;
uniform float uStarGain;
uniform float uFlow;
uniform float uDay;      // 1 = daylight: sun, blue sky, no night stars
uniform float uDusk;     // 1 = sunrise / sunset: the sky turns rose-violet to gold
uniform float uCel;      // cel variant: flat posterized sky instead of flowing oil brushwork
// 三水墨：绘制逻辑重写——天通用参数表重画天空（非油画漩涡抽色）。uInkMode 0 时分支不执行。
uniform float uInk;
uniform int uInkMode;
uniform vec3 uInkPaper, uInkSkyWarm, uInkSkyCool, uInkStone, uInkFoliage, uInkCinnabar;
uniform float uInkGold, uInkGlow, uInkLevels, uInkBleed;
uniform float uLift;
uniform int uStarCount;
uniform vec4 uStarA[NS];   // xyz direction, w angular radius
uniform vec4 uStarB[NS];   // type, seed, brightness, spin
uniform vec4 uStarC[NS];   // cos(3.05 R)
uniform sampler2D tPainting;   // the scan with the cypress painted out (raw sRGB)
uniform sampler2D tFlow;       // stroke direction (double angle) + coherence
uniform sampler2D tFill;       // the sky with the cypress painted out, blurred: colour for stand-in strokes
uniform vec2 uPaintCS;         // cos / sin of the viewpoint pitch
uniform vec2 uPaintTan;        // tan of half the canvas field, x / y
uniform float uPatch;          // 1 when the scan is loaded
uniform float uAlive;          // 0 = the still canvas, 1 = flowing, burning sky
uniform float uPaintExposure;
uniform float uScan;           // how much of the scan itself shows in the middle of the canvas' part of the sky (0 = none: painted like the rest)
varying vec3 vDir;

${ua}

const float PI = 3.14159265;
const float TAU = 6.28318531;
const float ASPECT = ${V.aspect.toFixed(6)};

vec3 srgb2lin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}

// Colours measured on the scan itself (linear RGB), dark stroke → pale stroke.
// Everything procedural is painted in the canvas' own palette and then goes
// through the same "come alive" grade as the canvas.
vec3 blueRamp(float v) {
  // (the blues of the scan's sky, by brightness: its darkest twelfth, then its next fifth, third, quarter and
  // palest sixth. His darks keep their blue; his pales lose it.)
  const vec3 c0 = vec3(0.015, 0.026, 0.116);
  const vec3 c1 = vec3(0.033, 0.065, 0.213);
  const vec3 c2 = vec3(0.067, 0.130, 0.288);
  const vec3 c3 = vec3(0.112, 0.200, 0.347);
  const vec3 c4 = vec3(0.203, 0.300, 0.413);
  v = clamp(v, 0.0, 1.0) * 4.0;
  if (v < 1.0) return mix(c0, c1, v);
  if (v < 2.0) return mix(c1, c2, v - 1.0);
  if (v < 3.0) return mix(c2, c3, v - 2.0);
  return mix(c3, c4, v - 3.0);
}

// How one of his strokes stands to the colour of the canvas round it: t = 0 his darkest … 1 his palest,
// as a factor on the mean (the same five bands, each divided by the mean of them all — so that strokes
// toned this way are, taken together, the colour they started from). A stroke merely turned up or down
// in brightness is not one of his: pale, it is electric where his are milky; dark, it is black where
// his are ultramarine.
vec3 strokeTone(float t) {
  const vec3 d0 = vec3(0.172, 0.173, 0.399), d1 = vec3(0.380, 0.432, 0.732), m0 = vec3(0.770, 0.864, 0.989), l1 = vec3(1.287, 1.328, 1.192), l2 = vec3(2.333, 1.995, 1.418);
  if (t < 0.04) return d0;
  if (t < 0.19) return mix(d0, d1, (t - 0.04) / 0.15);
  if (t < 0.45) return mix(d1, m0, (t - 0.19) / 0.26);
  if (t < 0.725) return mix(m0, l1, (t - 0.45) / 0.275);
  return mix(l1, l2, min((t - 0.725) / 0.2, 1.0));
}

// 日光版的天空色阶：保留梵高的厚涂笔触和漩涡走向，但把钴蓝夜色换成
// 正午偏后的天蓝，地平线一带更淡更暖。线性空间，交给合成器做 ACES。
vec3 dayBlueRamp(float v) {
  const vec3 c0 = vec3(0.022, 0.075, 0.205);
  const vec3 c1 = vec3(0.038, 0.145, 0.355);
  const vec3 c2 = vec3(0.068, 0.235, 0.485);
  const vec3 c3 = vec3(0.145, 0.365, 0.625);
  const vec3 c4 = vec3(0.355, 0.560, 0.750);
  v = clamp(v, 0.0, 1.0) * 4.0;
  if (v < 1.0) return mix(c0, c1, v);
  if (v < 2.0) return mix(c1, c2, v - 1.0);
  if (v < 3.0) return mix(c2, c3, v - 2.0);
  return mix(c3, c4, v - 3.0);
}

// 黄昏/黎明的天空色阶（线性空间）。取自参考图：整片天是「淡」的——
// 最暗的笔触也只是薰衣草灰，中段是淡玫瑰与桃粉，亮处被低角度的太阳染成奶金。
// 天空在这里是「换了一张调色盘」，而不是把白天的蓝压暗；笔触走向完全沿用原作。
vec3 duskBlueRamp(float v) {
  const vec3 c0 = vec3(0.170, 0.120, 0.260);   // 薰衣草灰（最暗的笔触）
  const vec3 c1 = vec3(0.310, 0.200, 0.340);   // 淡紫
  const vec3 c2 = vec3(0.480, 0.320, 0.390);   // 淡玫瑰
  const vec3 c3 = vec3(0.700, 0.500, 0.470);   // 桃粉白
  const vec3 c4 = vec3(0.950, 0.720, 0.520);   // 奶金（最亮的笔触）
  v = clamp(v, 0.0, 1.0) * 4.0;
  if (v < 1.0) return mix(c0, c1, v);
  if (v < 2.0) return mix(c1, c2, v - 1.0);
  if (v < 3.0) return mix(c2, c3, v - 2.0);
  return mix(c3, c4, v - 3.0);
}

vec3 skyRamp(float v) {
  vec3 day = mix(blueRamp(v), dayBlueRamp(v), clamp(uDay, 0.0, 1.0));
  // 黄昏/黎明：整片天空换成玫瑰紫→桃粉→淡金的色阶，笔触走向完全沿用原作。
  return mix(day, duskBlueRamp(v), clamp(uDusk, 0.0, 1.0));
}

vec3 dayStrokeTone(float t) {
  // 日间的笔触明暗差要小：天光很亮，暗笔触只压一点，不把天空拉回夜色。
  return mix(vec3(0.68, 0.78, 0.90), vec3(1.04, 1.03, 0.98), clamp(t, 0.0, 1.0));
}

// 黄昏的笔触明暗差比白天大、比夜晚小：暗笔触压成冷紫灰，亮笔触烧成暖金，
// 这样漩涡的立体感还在，但整片天不会掉回蓝色。
vec3 duskStrokeTone(float t) {
  return mix(vec3(0.66, 0.62, 0.78), vec3(1.18, 1.07, 0.93), clamp(t, 0.0, 1.0));
}

vec3 haloRamp(float t, float type) {
  vec3 core, c1, c2, c3;
  if (type < 0.5)      { core = vec3(0.66, 0.50, 0.060); c1 = vec3(0.50, 0.44, 0.100); c2 = vec3(0.36, 0.42, 0.270); c3 = vec3(0.24, 0.33, 0.430); }
  else if (type < 1.5) { core = vec3(0.64, 0.56, 0.130); c1 = vec3(0.56, 0.60, 0.520); c2 = vec3(0.40, 0.46, 0.420); c3 = vec3(0.22, 0.30, 0.380); }
  else if (type < 2.5) { core = vec3(0.74, 0.42, 0.016); c1 = vec3(0.56, 0.56, 0.230); c2 = vec3(0.36, 0.46, 0.330); c3 = vec3(0.16, 0.26, 0.370); }
  else                 { core = vec3(0.66, 0.34, 0.030); c1 = vec3(0.46, 0.40, 0.110); c2 = vec3(0.30, 0.38, 0.300); c3 = vec3(0.20, 0.28, 0.400); }
  float u = clamp(t, 0.0, 1.0) * 3.0;
  if (u < 1.0) return mix(core, c1, u);
  if (u < 2.0) return mix(c1, c2, u - 1.0);
  return mix(c2, c3, u - 2.0);
}

// The moment the painting comes alive: blues deepen and every yellow burns.
vec3 comeAlive(vec3 lin, float flick) {
  vec3 e = sqrt(max(lin, vec3(0.0)));
  float yel = clamp((e.r + e.g) * 0.5 - e.b, 0.0, 1.0);
  float hot = smoothstep(0.16, 0.50, yel) * smoothstep(0.34, 0.66, e.r) * (0.55 + 1.8 * clamp(e.r - e.g, 0.0, 0.25));
  float l = dot(lin, vec3(0.2126, 0.7152, 0.0722));
  vec3 dayC = max(vec3(0.0), mix(vec3(l), lin, 1.06 + 0.10 * uAlive));
  dayC *= 1.0 + 0.18 * uAlive * smoothstep(0.55, 0.85, yel) * flick;
  // blues deepen; yellows keep their pallor so the crescent still reads against its halo
  vec3 nightC = max(vec3(0.0), mix(vec3(l), lin, 1.0 + 0.45 * uAlive * (1.0 - 0.85 * smoothstep(0.04, 0.26, yel))));
  nightC *= 1.0 + uAlive * uStarGain * 2.0 * hot * flick;
  // 昼与夜连续过渡：不要二值跳变，否则主机把太阳推到黄昏时画面会整块闪。
  vec3 base = mix(nightC, dayC, clamp(uDay, 0.0, 1.0));
  // 黄昏：饱和度再拉一点，金色笔触额外点亮（低角度太阳把它们点着）。
  vec3 duskC = max(vec3(0.0), mix(vec3(l), lin, 1.10 + 0.14 * uAlive));
  duskC *= 1.0 + 0.34 * uAlive * smoothstep(0.42, 0.86, yel) * flick;
  return mix(base, duskC, clamp(uDusk, 0.0, 1.0));
}

// One brush stroke of wind. Two interleaved layers of these are laid over one
// another so the sky reads as overlapping wet paint, not as tidy brickwork.
struct Stroke { vec3 col; float fx; float fy; float id; float lenv; float solid; };

// Where on the canvas the direction being shaded falls; how much a stroke there takes the canvas' own colour
// (1 on the canvas, falling away beside it); and how far outside the canvas it is, in canvas widths.
vec2 gUv = vec2(0.5);
float gIn = 0.0;
float gFar = 0.0;

Stroke windStroke(float psi, float az, float lumBase, float band, float layer, vec3 fillCol, float fillW) {
  float W = mix(0.0105, 0.0135, layer);      // broader rows: the town-sky brush, not the fine margin hand
  float L = mix(0.095, 0.075, layer);        // longer dabs, so the sky reads as flowing paint instead of a stitch pattern
  float rowf = psi / W + layer * 0.37;
  float row = floor(rowf);
  Stroke s;
  s.fy = rowf - row;
  float elRow = clamp((row + 0.5) * W, 0.0, 1.45);
  float nDash = max(6.0, floor(TAU * cos(elRow) / L));
  float rh = hash11(row * 3.71 + 11.0 + layer * 57.0);
  float xx = (az / TAU + 0.5) * nDash + rh * 37.0
           - uTime * uFlow * (0.4 + 0.9 * hash11(row + 5.5 + layer * 13.0));
  float colI = floor(xx);
  s.fx = xx - colI;
  float idx = mod(colI, nDash);
  s.id = hash21(vec2(idx, row + layer * 211.0));
  float id2 = hash21(vec2(idx + 17.0, row * 1.3 + 3.0 + layer * 97.0));
  float streak = hash11(row * 0.731 + 2.0 + layer * 5.0);
  float lum = lumBase + 0.22 * (streak - 0.5) + 0.26 * (s.id - 0.5);
  vec3 c = skyRamp(lum);
  // 黄昏：天顶一侧往淡蓝灰退（参考图右上角那一带），地平线一侧保持暖粉。
  c = mix(c, c * vec3(0.84, 0.96, 1.18), smoothstep(0.50, 1.30, elRow) * 0.55 * clamp(uDusk, 0.0, 1.0));
  if (id2 > 0.86) c = mix(c, mix(mix(vec3(0.126, 0.191, 0.255), vec3(0.38, 0.52, 0.66), uDay), vec3(0.55, 0.52, 0.62), uDusk), 0.7);          // grey-teal
  if (id2 < 0.06) c = mix(c, mix(mix(vec3(0.060, 0.050, 0.200), vec3(0.30, 0.42, 0.64), uDay), vec3(0.34, 0.26, 0.40), uDusk), 0.5);          // violet shadow
  c = mix(c, mix(mix(vec3(0.433, 0.490, 0.396), vec3(0.72, 0.78, 0.64), uDay), vec3(0.95, 0.74, 0.56), uDusk), band * smoothstep(0.50, 0.95, id2 * 0.7 + s.id * 0.5) * 0.9);
  // near the canvas, take the canvas' own colour and just break it into strokes
  // (…toned as his are; and as bright, taken together, as the canvas they stand in for — the 1.07 is measured,
  // strokes alone against canvas alone in the margin where the one thins into the other: darker, they made a
  // dark border round the canvas)
  float tsel = clamp(s.id + 0.3 * (streak - 0.5), 0.0, 1.0);
  vec3 tone = mix(mix(strokeTone(tsel), dayStrokeTone(tsel), uDay), duskStrokeTone(tsel), uDusk);
  vec3 f = mix(fillCol * tone * 1.03, c * (0.90 + 0.18 * tone.g), max(clamp(uDay, 0.0, 1.0), clamp(uDusk, 0.0, 1.0)));
  // On the canvas itself a stroke is the colour of the canvas under its middle: the picture, painted
  // again in the hand of the rest of the sky. (The scan shown as it is — however its edge was softened,
  // however the sky round it was tuned to it — stayed a photograph of one painting let into another.)
  // Beside the canvas it is the colour of the canvas' edge at that place, carried on outward — read ever more
  // broadly, and toned ever more freely, with distance. (Past the edge the strokes used to take a ready-blurred
  // copy of the canvas instead: greyer, and the change of colour drew the edge.)
  if (gIn > 0.0) {
    vec2 mid = gUv - vec2((s.fx - 0.5) * TAU / nDash * cos(elRow) / (2.0 * uPaintTan.x), (s.fy - 0.5) * W / (2.0 * uPaintTan.y)) * (1.0 + pow((clamp(gUv, 0.0, 1.0) * 2.0 - 1.0) * uPaintTan, vec2(2.0)));
    vec3 own = srgb2lin(textureLod(tPainting, clamp(mid, 0.012, 0.988), 3.5 + 4.0 * smoothstep(0.0, 0.16, gFar)).rgb) * mix(vec3(1.0), tone, mix(0.3, 1.0, smoothstep(0.0, 0.15, gFar))) * 1.02;
    f = mix(f, own, gIn * (1.0 - max(clamp(uDay, 0.0, 1.0), clamp(uDusk, 0.0, 1.0))));
  }
  s.col = mix(c, f, fillW);
  s.lenv = mix(0.66, 1.0, id2);
  s.solid = 0.0;
  return s;
}

// Shade a stroke: bristle streaks, a lit upper edge (impasto), tapered ends.
vec4 lay(Stroke s, float solid) {
  float ax = abs(s.fx - 0.5) * 2.0 / s.lenv;
  float ay = abs(s.fy - 0.5) * 2.0;
  float taper = 1.0 - 0.38 * smoothstep(0.25, 1.0, ax);
  // (crisp-edged: soft-edged they looked out of focus beside the canvas)
  float mask = max(solid, smoothstep(1.0, 0.86, ax) * smoothstep(taper, taper - 0.20, ay));
  float bristle = vnoise(vec2(s.fx * 2.2 + s.id * 31.0, s.fy * 7.0 + s.id * 17.0));
  vec3 c = s.col * mix(0.84 + 0.30 * bristle, 1.0, s.solid);
  c *= 1.0 + 0.22 * (s.fy - 0.5) * 2.0 * (1.0 - solid);
  return vec4(c, mask);
}

void main() {
  vec3 d0 = normalize(vDir);
  float az = atan(d0.x, -d0.z);
  // When the town folds up into a bowl the horizon rises; the whole sky is
  // lifted with it so the low stars and the great curl are never swallowed.
  float el = (asin(clamp(d0.y, -1.0, 1.0)) - uLift) / (1.0 - uLift / 1.5708);
  el = max(el, -1.4);
  vec3 d = vec3(sin(az) * cos(el), sin(el), -cos(az) * cos(el));

  // Stream function: its level sets are the lines the wind is painted along.
  float psi = el
    + 0.045 * sin(az * 4.0 + el * 5.0 + 0.7)
    + 0.024 * sin(az * 9.0 - el * 9.0 + 2.1)
    + 0.011 * sin(az * 17.0 + el * 13.0 + uTime * 0.05);      // (half as much roll again: his sky is never level)

  int best = -1;
  float bestK = 1.2;
  vec2 bxy = vec2(0.0);
  vec2 va = vec2(0.0);     // which way the paint travels (wind + vortices)
  float vw = 0.0;
  for (int i = 0; i < NS; i++) {
    if (i >= uStarCount) break;
    vec4 A = uStarA[i];
    float c = dot(d, A.xyz);
    if (c < uStarC[i].x) continue;
    vec3 e = normalize(cross(A.xyz, vec3(0.0, 1.0, 0.0)));
    vec3 n = cross(e, A.xyz);
    vec2 xy = vec2(dot(d, e), dot(d, n));
    float r = length(xy);
    float R = A.w;
    // (the town sky's broad rows: stars only sit in the wind, they do not comb it into rings)
    // psi -= xy.y * a * a / max(r * r, a * a * 0.45) * fall;
    float k = r / R;
    if (k < bestK) { bestK = k; best = i; bxy = xy; }
    float wv = 1.0 - smoothstep(R * 1.05, R * 2.1, r);
    va += wv * uStarB[i].w * vec2(-xy.y, xy.x) / max(r, R * 0.15);
    vw += wv;
  }
  va += vec2(1.0, 0.12) * max(0.0, 1.0 - vw);

  // where this direction falls on the canvas (it is the centre of the sky)
  float zc = d.y * uPaintCS.y - d.z * uPaintCS.x;
  vec2 cuv = vec2(-9.0);
  float fillW = 0.0;
  vec3 fillCol = vec3(0.0);
  if (uPatch > 0.5 && zc > 0.05) {
    cuv = vec2(d.x, d.y * uPaintCS.x + d.z * uPaintCS.y) / zc / uPaintTan * 0.5 + 0.5;
    // distance outside the canvas (the painted part of it: the scan's last hundredth is trimmed), in canvas widths
    const vec2 lo0 = vec2(0.010, 0.008), hi0 = vec2(0.990, 0.992);
    vec2 o = max(max(lo0 - cuv, cuv - hi0), 0.0) * vec2(1.0, 1.0 / ASPECT);
    // (a wide hand-over: within a tenth of a canvas-width the palette changing read as an edge)
    float od = length(o);
    gFar = od;
    gIn = 1.0 - smoothstep(0.0, 0.30, od);
    fillW = 1.0 - smoothstep(0.0, 0.42, od);
    fillW *= fillW;
    if (fillW > 0.0) {
      // (the fill has a grey stripe 1.2-1.8% in from each side, left by its blur: sampled there it drew a pale
      // bar down the edge of the canvas)
      vec2 lo = vec2(0.032, 0.014), hi = vec2(0.968, 0.986);
      // (This ready-blurred copy now only colours the strokes well away from the canvas: held outward from the
      // edge and quickly blurred. Mirrored, every star near the frame had a yellow ghost of itself beyond it.)
      fillCol = srgb2lin(textureLod(tFill, clamp(cuv, lo, hi), 5.0 * smoothstep(0.0, 0.035, od)).rgb);
    }
  }

  // (taken here, outside any branch, so the scan is filtered correctly everywhere)
  vec2 cgx = dFdx(cuv), cgy = dFdy(cuv);

  // deep inside the canvas the scan is all there is: skip the strokes
  bool inCanvas = cuv.x > 0.0 && cuv.x < 1.0 && cuv.y > 0.0 && cuv.y < 1.0;
  float edge = inCanvas ? min(min(cuv.x - 0.010, 0.990 - cuv.x), (0.992 - cuv.y) / ASPECT) : -1.0;
  // How much of the scan itself shows here. The canvas' part of the sky is painted twice over: in the hand
  // of the rest of the sky (each stroke the colour of the canvas under it), and, over that, the scan — most
  // of all in the middle, thinning to nothing over a wide margin of uneven depth. So there is his own paint
  // to look at, and no place where it stops. (The scan alone, to its edge: a picture let into another. The
  // strokes alone: too far toward the plain sky, and none of his paint left.)
  float wScan = inCanvas ? uScan * smoothstep(0.0, 0.05 + 0.11 * vnoise3(d * 6.0 + 2.0), edge) : 0.0;
  bool needStrokes = wScan < 0.999;
  float starReal = 0.0, starFoot = 0.0;      // a star of the canvas' own: is it the painted one that shows (decided at its middle, for all of it), and are we on it
  gUv = cuv;
  vec3 col = vec3(0.0);
  if (needStrokes) {
  // ---------------------------------------------------------------- wind
  float big = vnoise3(d * 1.7 + 4.0);
  float band = exp(-pow((el - 0.115) / 0.085, 2.0)) * (0.40 + 0.60 * vnoise3(d * 1.9 + 9.0)) * (1.0 - fillW);
  float lumBase = mix(mix(0.46, 0.54, uDay), 0.61, uDusk) - 0.08 * smoothstep(0.15, 1.2, el) + 0.46 * (big - 0.5) + band * 0.30;
  Stroke sa = windStroke(psi, az, lumBase, band, 0.0, fillCol, fillW);
  Stroke sb = windStroke(psi, az, lumBase, band, 1.0, fillCol, fillW);
  vec4 la = lay(sa, sa.solid);
  vec4 lb = lay(sb, sb.solid);
  // The ground that shows between strokes: dark, out in the plain sky; on the canvas and beside it nearly the
  // strokes' own colour. (Dark there, every stroke had a hard dark edge and his paint has none: where the
  // two met, the edges were what showed.)
  float soft = max(gIn, fillW);
  vec3 underCol = mix(mix(vec3(0.010, 0.017, 0.052), vec3(0.12, 0.235, 0.40), clamp(uDay, 0.0, 1.0)), vec3(0.300, 0.220, 0.300), clamp(uDusk, 0.0, 1.0));
  col = mix(mix(underCol, sa.col * 0.55, 0.6), sa.col * 0.90, soft);
  col = mix(col, la.rgb, la.a);
  col = mix(col, lb.rgb, lb.a * step(0.46, sb.id));

  bool take = false;
  float fx = 0.5, fy = 0.5, sid = 0.0, lenv = 1.0, gain = 1.0, solid = 0.0;
  vec3 strokeCol = vec3(0.0);

  // ------------------------------------------------------- stars, moon, curls
  if (best >= 0) {
    vec4 A = uStarA[best];
    vec4 B = uStarB[best];
    float R = A.w, type = B.x, seed = B.y, bright = B.z, spin = B.w;
    float r = length(bxy);
    if (type > 2.5 && type < 4.5) {
      // Archimedean spiral of six interleaved bands: dark trough … pale crest.
      float hand = type < 3.5 ? 1.0 : -1.0;
      const float M = 6.0;
      float w = R * 0.60;
      float th = atan(bxy.y, bxy.x);
      float ro = clamp(r / R, 0.0, 1.4);
      float warp = vnoise(vec2(th * 3.1 + seed * 9.0, ro * 5.0 + seed)) - 0.5;
      float thp = mod(hand * th + PI + uTime * 0.045 * spin + warp * 0.50, TAU);
      float rw = r + warp * R * 0.09;
      float um = M * (rw / w - thp / TAU);
      float srow = floor(um);
      float sfy = um - srow;
      float j = mod(srow, M);
      float turn = floor(srow / M);
      float rc = rw - (sfy - 0.5) * w / M;
      float Th = thp + TAU * turn;
      float s = w * Th * Th / (2.0 * TAU) + (j + 0.5) * (w / M) * Th;
      float sx = s / 0.090 + hash11(j * 5.0 + seed * 3.0) * 7.0 - uTime * uFlow * 1.6;
      float sc = floor(sx);
      float fid = hash21(vec2(sc, j * 7.0) + seed * 5.0);
      float fid2 = hash21(vec2(sc + 9.0, j * 3.0) + seed * 2.0);
      if (rc < R * (0.70 + 0.38 * fid) && rc > R * 0.015 && vnoise(vec2(sc * 0.41 + j, seed * 7.0)) > 0.16) {
        take = true;
        fx = sx - sc; fy = sfy; sid = fid; lenv = mix(0.7, 1.0, fid2);
        float crest = j < 0.5 ? 0.16 : j < 1.5 ? 0.36 : j < 2.5 ? 0.62 : j < 3.5 ? 1.0 : j < 4.5 ? 0.70 : 0.30;
        float inner = 1.0 - smoothstep(0.0, 1.0, rc / R);
        float v = crest * 0.78 + inner * 0.20 + 0.20 * (fid - 0.5);
        strokeCol = skyRamp(v);
        if (j > 2.5 && j < 3.5) strokeCol = mix(strokeCol, mix(mix(vec3(0.50, 0.55, 0.44), vec3(0.95, 0.80, 0.48), uDay), vec3(0.86, 0.52, 0.32), uDusk), 0.45 + 0.45 * fid2);
        if (fid2 > 0.90) strokeCol = mix(strokeCol, mix(mix(vec3(0.46, 0.44, 0.20), vec3(0.90, 0.66, 0.22), uDay), vec3(0.96, 0.58, 0.26), uDusk), 0.6);
        // The great golden whirl: at night it burns; by day it is the sun's own
        // wheel, gold and cream against the blue; at dusk it turns orange, low
        // and burning. 全程用 mix 连续过渡，不做二值切换。
        if (type > 2.5 && type < 3.5) {
          float g = clamp(crest * 0.84 + inner * 0.22 + 0.16 * (fid - 0.5), 0.0, 1.0);
          vec3 nDeep = vec3(0.17, 0.13, 0.018);
          vec3 nMid  = vec3(0.93, 0.55, 0.025);
          vec3 nPale = vec3(1.00, 0.80, 0.13);
          vec3 dDeep = vec3(0.50, 0.28, 0.030);
          vec3 dMid  = vec3(0.98, 0.66, 0.090);
          vec3 dPale = vec3(1.25, 0.98, 0.400);
          vec3 kDeep = vec3(0.45, 0.16, 0.030);
          vec3 kMid  = vec3(1.05, 0.52, 0.060);
          vec3 kPale = vec3(1.35, 0.86, 0.240);
          vec3 nCol = g < 0.5 ? mix(nDeep, nMid, g * 2.0) : mix(nMid, nPale, (g - 0.5) * 2.0);
          vec3 dCol = g < 0.5 ? mix(dDeep, dMid, g * 2.0) : mix(dMid, dPale, (g - 0.5) * 2.0);
          vec3 kCol = g < 0.5 ? mix(kDeep, kMid, g * 2.0) : mix(kMid, kPale, (g - 0.5) * 2.0);
          strokeCol = mix(mix(nCol, dCol, uDay), kCol, uDusk);
          if (j < 0.5 || j > 4.6) strokeCol = mix(strokeCol, mix(mix(blueRamp(0.34), skyRamp(0.38), uDay), duskBlueRamp(0.34), uDusk), mix(0.40, 0.36, uDay));
          strokeCol = mix(strokeCol, mix(mix(vec3(1.00, 0.84, 0.28), vec3(1.30, 1.05, 0.46), uDay), vec3(1.30, 0.88, 0.30), uDusk), smoothstep(0.88, 1.0, inner) * mix(0.34, 0.30, uDay));
          if (fid2 > 0.78) strokeCol = mix(strokeCol, mix(mix(blueRamp(0.40), skyRamp(0.44), uDay), duskBlueRamp(0.40), uDusk), mix(0.22, 0.20, uDay));
          if (j > 3.5 && j < 4.5) strokeCol = mix(strokeCol, mix(mix(blueRamp(0.42), skyRamp(0.48), uDay), duskBlueRamp(0.42), uDusk), 0.18);
          gain = mix(mix(1.12, 1.22, uDay), 1.42, uDusk);
        } else if (type > 3.5 && type < 4.5) {
          float g = clamp(crest * 0.55 + inner * 0.20 + 0.12 * (fid - 0.5), 0.0, 1.0);
          strokeCol = mix(strokeCol, mix(
            mix(mix(vec3(0.66, 0.54, 0.12), vec3(0.94, 0.86, 0.48), g),
                mix(vec3(0.56, 0.38, 0.06), vec3(1.02, 0.88, 0.46), g), uDay),
            mix(vec3(0.62, 0.30, 0.24), vec3(1.06, 0.76, 0.54), g), uDusk), 0.55);
        }
      }
    } else {
      bool moon = type > 1.5 && type < 2.5;
      float rings = clamp(floor(R / 0.014), 3.0, 9.0);
      float Wr = R / rings;
      float k = floor(r / Wr);
      float rk = (k + 0.5) * Wr;
      float nk = max(5.0, floor(TAU * rk / 0.065 + 0.5));
      float th = atan(bxy.y, bxy.x);
      float sx = (th / TAU + 0.5) * nk + hash11(k * 7.0 + seed * 13.0) * 9.0
               + spin * uTime * 0.030 * nk / (1.0 + k * 0.7);
      float sc = floor(sx);
      float six = mod(sc, nk);
      float fid = hash21(vec2(six, k * 3.0) + seed * 5.0);
      float fid2 = hash21(vec2(six + 5.0, k * 9.0) + seed * 7.0);
      float coreK = moon ? floor(rings * 0.44) : max(1.0, floor(rings * 0.25));
      float twinkle = 0.86 + 0.14 * sin(uTime * (1.1 + seed * 2.3) + seed * 40.0);
      if (k < coreK) {
        // the burning centre: solid paint, no gaps
        take = true; solid = 1.0; sid = fid;
        float rc = r / (Wr * coreK);
        strokeCol = haloRamp(0.0, type) * (1.0 - 0.25 * rc * rc);
        gain = mix(0.9, 1.1, bright) * twinkle;
        if (moon) {
          vec2 q = bxy / (Wr * coreK);
          float cut = length(q - vec2(0.34, 0.26));
          float cres = smoothstep(0.98, 0.92, length(q)) * smoothstep(0.72, 0.80, cut);
          vec3 glow = vec3(0.74, 0.70, 0.30);
          vec3 horn = vec3(0.74, 0.42, 0.016);
          vec3 nMoon = mix(glow, horn, cres);
          vec3 dSun = mix(vec3(1.00, 0.91, 0.64), vec3(1.00, 0.78, 0.36), smoothstep(0.82, 1.0, length(q)));
          // 黄昏：低角度的太阳，橙红盘面 + 更亮的边缘。
          vec3 kSun = mix(vec3(1.25, 0.70, 0.24), vec3(1.15, 0.46, 0.12), smoothstep(0.80, 1.0, length(q)));
          strokeCol = mix(mix(nMoon, dSun, uDay), kSun, uDusk);
          gain = mix(mix(1.0, 1.75, uDay), 2.05, uDusk);
        }
      } else if (false && rk < R * (0.76 + 0.40 * fid)) {
        take = true;
        fx = sx - sc; fy = r / Wr - k; sid = fid; lenv = mix(0.62, 1.0, fid2);
        float t = (k - coreK + 0.5) / (rings - coreK);
        strokeCol = haloRamp(t, type);
        strokeCol = mix(strokeCol, strokeCol.grb, (fid2 - 0.5) * 0.16);
        gain = mix(1.0, bright * twinkle, 0.5);
      }
    }
  }
  // 小星星随日光连续淡出：黎明/黄昏有过渡，不会在 uDay 跨过 0.5 时整片消失。
  // 黄昏额外再压一档：太阳贴着地平线时小星星本来就被天光盖住。
  if (best >= 0 && uStarB[best].x < 1.5) {
    gain *= (1.0 - smoothstep(0.06, 0.82, clamp(uDay, 0.0, 1.0))) * (1.0 - 0.80 * clamp(uDusk, 0.0, 1.0));
  }

  // One of the canvas' own stars is the painted one or the drawn one, whole: which, is settled at its middle.
  // (Settled point by point, a star near the margin was the drawn one above and the painted one below, with
  // the drawn one's dark rings cutting across it.)
  if (best >= 0 && best < NPAINTED && uPatch > 0.5 && uScan > 0.0) {
    vec3 A3 = uStarA[best].xyz;
    float zs = A3.y * uPaintCS.y - A3.z * uPaintCS.x;
    vec2 cs = vec2(A3.x, A3.y * uPaintCS.x + A3.z * uPaintCS.y) / zs / uPaintTan * 0.5 + 0.5;
    float es = min(min(cs.x - 0.010, 0.990 - cs.x), (0.992 - cs.y) / ASPECT);
    starReal = smoothstep(0.30, 0.55, smoothstep(0.0, 0.05 + 0.11 * vnoise3(A3 * 6.0 + 2.0), es));
    starFoot = 1.0 - smoothstep(0.95, 1.2, bestK);
  }
  if (take && gain > 0.001) {
    Stroke sf;
    sf.col = strokeCol; sf.fx = fx; sf.fy = fy; sf.id = sid; sf.lenv = lenv; sf.solid = 0.0;
    vec4 lf = lay(sf, solid);
    vec3 under = mix(mix(vec3(0.010, 0.017, 0.052), strokeCol * 0.50, 0.6), strokeCol * 0.85, soft);
    // gain 很低时（白天星星淡出）不要把整块混到黑：直接跳过，否则天空会出现黑斑。
    float show = clamp(gain * 4.0, 0.0, 1.0);
    col = mix(col, mix(under, lf.rgb, lf.a) * gain, (1.0 - starReal) * show);
  }
  }   // needStrokes

  // ------------------------------------------------- the canvas itself
  // Looking north, the dome is the real painting: projected from the opening
  // viewpoint, its strokes creeping along their own direction once "alive".
  float paintW = 0.0;
  {
    vec2 uv = cuv;
    if (inCanvas) {
      // Toward its edge the canvas thins away into the strokes of the rest of the sky: evenly, as a wash, over
      // a margin of uneven depth. (Tried and thrown out: the strokes let in one at a time, which showed as
      // patches on the canvas; the canvas folded out over its own edge like a mirror, which showed the fold
      // as a crease and its stars twice; that fold let in stroke by stroke, a litter of scraps.)
      // (…a star of its own is painted or drawn, whole — but the painted one still thins away at the very edge of
      // the canvas: the moon's halo reaches it, and held at full strength there it ended in two ruled lines)
      float w = mix(wScan, uScan * starReal * smoothstep(0.0, 0.06, edge), starFoot);
      if (w > 0.001) {
        vec3 f = texture2D(tFlow, uv).rgb;
        float th = 0.5 * atan(f.g * 2.0 - 1.0, f.r * 2.0 - 1.0);
        vec2 t = vec2(cos(th), sin(th));
        t *= sign(dot(t, va) + 1e-4);
        vec2 fl = t * vec2(1.0, ASPECT) * (0.011 * uAlive) * (0.45 + 0.75 * f.b) * (1.0 + 0.5 * min(vw, 1.0));
        float ph = uTime * 0.17 + vnoise(uv * vec2(9.0, 7.0));
        float p0 = fract(ph), p1 = fract(ph + 0.5);
        vec3 c0 = textureGrad(tPainting, clamp(uv - fl * (p0 - 0.5), 0.002, 0.998), cgx, cgy).rgb;
        vec3 c1 = textureGrad(tPainting, clamp(uv - fl * (p1 - 0.5), 0.002, 0.998), cgx, cgy).rgb;
        vec3 pc = mix(c1, c0, 1.0 - abs(2.0 * p0 - 1.0));
        col = mix(col, srgb2lin(pc), w);
        paintW = w;
      }
    }
  }

  float flick = 0.88 + 0.12 * sin(uTime * 1.7 + az * 23.0 + el * 31.0);
  col = comeAlive(col, flick) * uPaintExposure;

  // horizon haze, and something dark below it (hills normally cover this)
  float haze = smoothstep(0.10, -0.03, el) * (1.0 - paintW);
  vec3 hazeCol = mix(mix(vec3(0.040, 0.085, 0.230), vec3(0.38, 0.54, 0.70), clamp(uDay, 0.0, 1.0)), vec3(0.72, 0.52, 0.42), clamp(uDusk, 0.0, 1.0));
  vec3 belowCol = mix(mix(vec3(0.010, 0.022, 0.060), vec3(0.18, 0.26, 0.33), clamp(uDay, 0.0, 1.0)), vec3(0.28, 0.20, 0.22), clamp(uDusk, 0.0, 1.0));
  col = mix(col, hazeCol, haze * 0.75);
  col = mix(col, belowCol, smoothstep(-0.02, -0.25, el) * (1.0 - paintW));

  // ===== 三种中国水墨：天空是"重画"的，不是在油画漩涡上抽色 =================
  // 原天空（漩涡笔触+星月）已画进 col。这里用纵向渐变 + 横向拉长的云气重画天空，
  // 星月从原油画的孤立亮点里抠出来当点景。画布区(paintW)保留原画作不覆盖。
  if (uInk > 0.001) {
    float srcL = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float starMask = smoothstep(0.40, 0.88, srcL);          // 孤立亮点 = 星/月
    float skyT = smoothstep(-0.05, 0.78, el);               // 0 地平线 → 1 天顶
    vec3 grad = mix(uInkSkyWarm, uInkSkyCool, skyT);
    // 横向云气：方位低频（横向铺开）+ 仰角高频（纵向层叠），极慢流动，非漩涡。
    float cloud = vnoise3(vec3(az * 1.5, el * 6.0 - uTime * 0.010, 3.7));
    cloud = cloud * 0.7 + 0.3 * vnoise3(vec3(az * 3.2, el * 12.0, 8.1));
    float wash = smoothstep(0.44, 0.74, cloud);            // 云带/墨带
    vec3 sky;
    if (uInkMode == 1) {
      // ink1 彩墨写意：暖橙地平线→青蓝天顶，暖白云气留白，星月=纸白/淡朱砂点。
      sky = grad;
      sky = mix(sky, uInkPaper, wash * 0.40 * (1.0 - 0.45 * skyT));
      sky = mix(sky, mix(uInkPaper, uInkCinnabar, 0.30), starMask * 0.92);
    } else if (uInkMode == 2) {
      // ink2 卷轴淡墨：米黄宣纸底，极淡墨横扫，星月淡化成淡淡墨点（古朴无辉光）。
      sky = uInkPaper * (0.97 - 0.10 * wash);
      sky = mix(sky, mix(uInkSkyCool, uInkPaper, 0.5), wash * 0.16);
      sky = mix(sky, uInkPaper * 0.80, starMask * 0.28);
    } else {
      // ink3 千里江山：金色夕阳（地平线金霞）向上转石青，横向金云带，白日无星月。
      float goldBand = exp(-pow((el - 0.10) / 0.30, 2.0));
      sky = mix(uInkSkyCool, uInkSkyWarm, goldBand);
      sky = mix(sky, uInkPaper * vec3(1.0, 0.95, 0.72), wash * 0.28 * goldBand);
    }
    // 三种水墨连画布区(头顶原画)一起重画——否则卷轴/青绿里会露出梵高漩涡，穿帮。
    col = mix(col, sky, uInk);
  }

  // cel variant of the sky: posterize the finished colour into flat bands so
  // the flowing brushwork and cloud noise become clean tiered fills. Stars keep
  // their positions/shapes (they are already drawn above) but lose the haze.
  if (uCel > 0.001) {
    float skyL = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float qs = floor(clamp(skyL, 0.0, 1.0) * 5.0 + 0.5) / 5.0;
    qs = max(qs, 0.05);
    vec3 flatSky = col * (qs / max(skyL, 1e-4));
    col = mix(col, flatSky, uCel);
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

function wa(e) {
  let t = xa(),
    n = [],
    r = [],
    i = [],
    a = seededRandom(77);
  for (let e = 0; e < va; e++) {
    let o = t[e];
    if (o) {
      n.push(new Vector4(o.dir.x, o.dir.y, o.dir.z, o.R));
      let e = (o.spin || (a() < 0.5 ? -1 : 1)) * (0.6 + 0.8 * a());
      r.push(new Vector4(o.type, a() * 10, o.bright, e)),
        i.push(new Vector4(Math.cos(Math.min(o.R * 3.05, Math.PI)), 0, 0, 0));
    } else n.push(new Vector4(0, -1, 0, 0.01)), r.push(new Vector4(0, 0, 0, 0)), i.push(new Vector4(2, 0, 0, 0));
  }
  let o = new BufferGeometry();
  o.setAttribute(`position`, new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  let s = new ShaderMaterial({
      vertexShader: Sa,
      fragmentShader: Ca,
      uniforms: {
        uTime: e.uTime,
        uStyle: e.uStyle, uStyleMix: e.uStyleMix, uCel: e.uCel, uInk: e.uInk, uInkMode: e.uInkMode,
        uInkPaper: e.uInkPaper, uInkCinnabar: e.uInkCinnabar, uInkLevels: e.uInkLevels,
        uInkSkyWarm: e.uInkSkyWarm, uInkSkyCool: e.uInkSkyCool, uInkStone: e.uInkStone, uInkFoliage: e.uInkFoliage,
        uInkGold: e.uInkGold, uInkGlow: e.uInkGlow,
        uInkGrain: e.uInkGrain, uInkBleed: e.uInkBleed,
        uDay: e.uDay,
        uDusk: e.uDusk,
        uStarGain: { value: 1 },
        uFlow: { value: 0.11 },
        uLift: e.uSkyLift,
        uStarCount: { value: t.length },
        uStarA: { value: n },
        uStarB: { value: r },
        uStarC: { value: i },
        uInvProj: { value: new Matrix4() },
        uCamWorld: { value: new Matrix4() },
        tPainting: { value: null },
        tFlow: { value: null },
        tFill: { value: null },
        uPaintCS: { value: new G(Math.cos(V.pitch), Math.sin(V.pitch)) },
        uPaintTan: { value: new G(V.tanH, V.tanV) },
        uPatch: { value: 0 },
        uAlive: e.uAlive,
        uPaintExposure: { value: 1 },
        uScan: { value: 0.8 * (1 - Math.min(1, Math.max(0, Number(e.uDay) || 0))) },
      },
      depthWrite: !1,
      depthFunc: 3,
    }),
    c = new Mesh(o, s);
  return (
    (c.frustumCulled = !1),
    (c.renderOrder = 50),
    {
      mesh: c,
      material: s,
      features: t,
      moonDir: t[0].dir.clone(),
      setCanvas(e, t, n) {
        (s.uniforms.tPainting.value = e),
          (s.uniforms.tFlow.value = t),
          (s.uniforms.tFill.value = n),
          (s.uniforms.uPatch.value = 1);
      },
      update(e) {
        s.uniforms.uInvProj.value.copy(e.projectionMatrixInverse),
          s.uniforms.uCamWorld.value.copy(e.matrixWorld);
      },
    }
  );
}

var Ta = [
    [0, 873],
    [90, 880],
    [180, 888],
    [300, 892],
    [420, 890],
    [540, 885],
    [590, 858],
    [630, 835],
    [700, 818],
    [745, 832],
    [790, 852],
    [840, 872],
    [866, 848],
    [900, 800],
    [990, 770],
    [1100, 752],
    [1200, 728],
    [1275, 700],
    [1335, 660],
    [1372, 612],
    [1440, 600],
    [1500, 598],
  ],
  Ea = Ne.camY,
  Da = (e, t) => Math.exp(-(e * e) / (t * t)),
  Oa = (e) => ((e = (e + Math.PI) % (Math.PI * 2)), e < 0 && (e += Math.PI * 2), e - Math.PI),
  ka = (e, t, n) => {
    let r = Math.min(1, Math.max(0, (n - e) / (t - e)));
    return r * r * (3 - 2 * r);
  },
  Aa = null;

function ja(e, t) {
  Aa ||= Ta.map(([e, t]) => {
    let n = ba(e / V.width, 1 - t / V.height);
    return [Math.atan2(n.x, -n.z), n.y / Math.hypot(n.x, n.z)];
  });
  let n = Aa,
    r;
  if (e <= n[0][0]) r = n[0][1];
  else if (e >= n[n.length - 1][0]) r = n[n.length - 1][1];
  else {
    let t = 1;
    for (; n[t][0] < e; ) t++;
    let i = (e - n[t - 1][0]) / (n[t][0] - n[t - 1][0]),
      a = i * i * (3 - 2 * i);
    r = n[t - 1][1] + (n[t][1] - n[t - 1][1]) * a;
  }
  return Ea + t * r;
}

function Ma(e, t) {
  return t === 0
    ? 52 +
        14 * Math.sin(e * 3 + 2) +
        9 * Math.sin(e * 5 + 4) +
        6 * Math.sin(e * 11 + 0.9) +
        3 * Math.sin(e * 23 + 4.1) +
        30 * Da(e - 2.4, 0.3) +
        24 * Da(e + 2, 0.25)
    : 30 +
        9 * Math.sin(e * 4 + 0.4) +
        6 * Math.sin(e * 7 + 3.1) +
        4 * Math.sin(e * 13 + 1.7) +
        2 * Math.sin(e * 29 + 0.3);
}

var Na = (e) => Math.sqrt(Math.sin(e) ** 2 + 0.09) - 0.3,
  Pa = (e, t) =>
    14 * Na(e * 8.3 + 0.6 + t * 1.7) + 8.5 * Na(e * 13.7 + 2 + t * 0.9) + 2.5 * Math.sin(e * 29 + 1 + t),
  Fa = (e, t) =>
    Pa(e, t) -
    0.5 * (Pa(Math.PI, t) - Pa(-Math.PI, t)) * (e / Math.PI) * ka(Math.PI - 0.6, Math.PI, Math.abs(e));

function Ia(e, t, n) {
  let r = Oa(e),
    i = ka(0.86, 0.5, Math.abs(r)),
    a = ja(r, n),
    o = ka(ja(-0.4, n), ja(0.5, n), a),
    s =
      t === 0
        ? Math.max(a, 22) + (1 - 0.65 * o) * (2 + 1.15 * Pa(r, 0))
        : Math.max(a * 0.5 - 2, 12) + 0.9 * Pa(r, 1);
  return (Ma(r, t) + 0.45 * Fa(r, t + 2)) * (1 - i) + s * i;
}

var La = `
attribute float aRidge;
attribute float aAz;
uniform vec3 uCenter;
uniform float uBend;
varying float vRidge;
varying float vY;
varying float vAz;
varying float vR;
void main() {
  float R = length(position.xz);
  vec3 wp = vec3(uCenter.x + position.x, position.y + uBend * R * R, uCenter.z + position.z);
  vRidge = aRidge;
  vY = position.y;
  vAz = aAz;
  vR = R;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`,
  Ra = `
precision highp float;
uniform float uLayer;
uniform float uTime;
uniform float uReveal;
uniform float uAlive;
uniform float uDay;
uniform float uDusk;     // 黎明/黄昏权重：远山换成逆光的紫褐剪影 + 暖色受光边
uniform float uCel;      // cel variant: hills become 2-3 flat silhouette layers
// 三水墨：远山色表按画法重选（淡墨/焦墨/石青石绿），脊线描金或焦墨。
uniform float uInk, uInkGold, uInkLevels;
uniform int uInkMode;
uniform vec3 uInkPaper, uInkStone, uInkSkyCool;
uniform vec3 uFogColor;
varying float vRidge;
varying float vY;
varying float vAz;
varying float vR;
${ua}
const float TAU = 6.28318531;
const vec3 DARK = vec3(0.013, 0.019, 0.048);
// palette measured on the painted hills
vec3 ramp(float v) {
  vec3 deep = mix(vec3(0.030, 0.049, 0.139), vec3(0.018, 0.030, 0.085), uLayer);
  vec3 mid  = mix(vec3(0.048, 0.086, 0.240), vec3(0.030, 0.056, 0.150), uLayer);
  vec3 lite = mix(vec3(0.090, 0.150, 0.360), vec3(0.050, 0.095, 0.230), uLayer);
  // 白天：远山从近黑的钴蓝变成阳光下的灰绿/青绿，远层更淡更蓝；连续插值。
  vec3 dDeep = mix(vec3(0.105, 0.185, 0.195), vec3(0.085, 0.150, 0.175), uLayer);
  vec3 dMid  = mix(vec3(0.205, 0.325, 0.305), vec3(0.165, 0.265, 0.285), uLayer);
  vec3 dLite = mix(vec3(0.435, 0.545, 0.435), vec3(0.340, 0.455, 0.435), uLayer);
  deep = mix(deep, dDeep, uDay);
  mid  = mix(mid, dMid, uDay);
  lite = mix(lite, dLite, uDay);
  // 黄昏/黎明：太阳在地平线上，山是逆光的紫褐剪影，只有脊线附近烧出一点桃粉。
  vec3 kDeep = mix(vec3(0.070, 0.042, 0.100), vec3(0.058, 0.038, 0.090), uLayer);
  vec3 kMid  = mix(vec3(0.150, 0.088, 0.150), vec3(0.125, 0.078, 0.142), uLayer);
  vec3 kLite = mix(vec3(0.340, 0.205, 0.240), vec3(0.285, 0.180, 0.235), uLayer);
  deep = mix(deep, kDeep, uDusk);
  mid  = mix(mid, kMid, uDusk);
  lite = mix(lite, kLite, uDusk);
  // 水墨：按画法换色表。远层(uLayer=1)往纸色靠 = 近浓远淡/留白。
  if (uInk > 0.001) {
    if (uInkMode == 1) {
      // ink1 淡墨：焦墨→淡墨→纸白（暖灰墨阶）
      deep = vec3(0.10, 0.10, 0.11); mid = vec3(0.34, 0.34, 0.35); lite = uInkPaper;
    } else if (uInkMode == 2) {
      // ink2 卷轴：深墨→中墨→淡纸，古朴低对比
      deep = vec3(0.16, 0.17, 0.16); mid = vec3(0.40, 0.42, 0.40); lite = mix(uInkStone, uInkPaper, 0.55);
    } else {
      // ink3 千里江山：石青深→石绿中→嫩绿/金，青绿层叠群峰
      deep = mix(uInkSkyCool * 0.7, uInkStone * 0.5, 0.4);
      mid = uInkStone; lite = mix(uInkStone, uInkPaper, 0.55);
    }
    deep = mix(deep, uInkPaper, uLayer * 0.42);   // 远山褪向纸色 = 层叠留白
    mid  = mix(mid, uInkPaper, uLayer * 0.42);
    lite = mix(lite, uInkPaper, uLayer * 0.30);
  }
  v = clamp(v, 0.0, 1.0);
  return v < 0.5 ? mix(deep, mid, v * 2.0) : mix(mid, lite, v * 2.0 - 1.0);
}
// One coat of strokes: long, thin, running with the slope, as the sky's run with the wind (they are
// the same size on screen). k = 0 is the first coat, 1 a second laid over it at another lean: one coat
// alone, with the dark ground showing round every stroke, read as brickwork next to the canvas.
vec4 coat(float k, float depth, float a01, float circ, float d01) {
  float SL = 0.24 + 0.13 * k;
  float Wh = mix(3.3, 3.9, k);
  float Lh = mix(40.0, 29.0, k);
  float nT = floor(circ * sin(SL) / Wh + 0.5);
  float nS = floor(circ * cos(SL) / Lh + 0.5);
  float wave = 3.2 * sin(vAz * 23.0 + depth * 0.07 + k * 2.0) + 1.7 * sin(vAz * 61.0 - depth * 0.05 + 2.0 + k);
  float t = (depth + wave) * cos(SL) / Wh + a01 * nT + k * 0.5;
  float row = floor(t);
  float fy = t - row;
  float rh = hash11(row * 2.31 + uLayer * 19.0 + k * 7.0);
  float xx = a01 * nS - depth * sin(SL) / Lh + rh * 23.0;
  float c = floor(xx);
  float fx = xx - c;
  float id = hash21(vec2(c, row + uLayer * 50.0 + k * 91.0));
  float id2 = hash21(vec2(c + 7.0, row * 1.9 + 4.0 + uLayer * 50.0 + k * 13.0));
  float v = 0.50 - 0.20 * d01 + 0.62 * (id - 0.5) + 0.24 * (vnoise3(vec3(cos(vAz) * 9.0, sin(vAz) * 9.0, depth * 0.03)) - 0.5);
  vec3 col = ramp(v);
  if (id2 > 0.88) col = mix(col, mix(vec3(0.056, 0.093, 0.109), vec3(0.120, 0.062, 0.092), uDusk), 0.6);       // grey-green / dusk plum
  if (id2 < 0.12) col = mix(col, mix(vec3(0.168, 0.245, 0.393), vec3(0.480, 0.250, 0.210), uDusk), 0.6);       // pale highlight / dusk ember
  float lenv = mix(0.7, 1.0, id2);
  float ax = abs(fx - 0.5) * 2.0 / lenv, ay = abs(fy - 0.5) * 2.0;
  float taper = 1.0 - 0.4 * smoothstep(0.2, 1.0, ax);
  float mask = smoothstep(1.0, 0.86, ax) * smoothstep(taper, taper - 0.3, ay);
  float bristle = vnoise(vec2(fx * 2.2 + id * 31.0, fy * 7.0 + id * 17.0));
  col *= 0.84 + 0.30 * bristle;
  col *= 1.0 - 0.16 * (fy - 0.5) * 2.0;
  return vec4(col, mask * step(0.40 * k, id));
}
void main() {
  float depth = vRidge - vY;
  float circ = TAU * vR;
  float a01 = fract(vAz / TAU + 0.5);          // the one seam sits due south, behind the start
  float d01 = clamp(depth / 60.0, 0.0, 1.0);

  // A slow, cloud-soft cross-fade over the painted hills. (Dark strokes switching on one by one over
  // the canvas looked like an attack on it.)
  // (The ring of hills closes due north, in the middle of the opening view, where vAz jumps from 2 pi to 0.
  // Whatever is read off the azimuth has to come round to the same value there: the noise is taken on a
  // circle, the waves have whole or half-whole counts. Noise read straight off vAz faded the two sides of
  // north in at different rates: a ruled vertical line down the hills for as long as they were coming in.)
  float born = vnoise3(vec3(cos(vAz) * 7.0 + uLayer * 3.0, sin(vAz) * 7.0, depth * 0.035));
  float shown = smoothstep(born * 0.25, born * 0.25 + 0.75, uReveal);
  if (shown < 0.004) discard;

  vec4 A = coat(0.0, depth, a01, circ, d01);
  vec4 B = coat(1.0, depth, a01, circ, d01);
  vec3 darkBase = mix(mix(DARK, vec3(0.135, 0.205, 0.195), uDay), vec3(0.075, 0.030, 0.055), uDusk);
  vec3 col = mix(darkBase, ramp(0.34 - 0.18 * d01), 0.75);      // the underpainting that shows between strokes
  col = mix(col, A.rgb, A.a);
  col = mix(col, B.rgb, B.a);

  // drawn in outline, as he drew them: the ridge, and the brows of the nearer hills inside it
  float crest = smoothstep(5.2, 1.0, depth + 1.6 * sin(vAz * 37.0));
  float h1 = 34.0 - 15.0 * abs(sin(vAz * 5.5 + 1.1 + uLayer * 2.0)) + 4.0 * sin(vAz * 12.0 + 0.4);
  float h2 = 66.0 - 20.0 * abs(sin(vAz * 3.5 + 2.6 + uLayer)) + 5.0 * sin(vAz * 9.0 + 1.9);
  float brow = max(smoothstep(2.4, 0.7, abs(depth - h1)), 0.8 * smoothstep(2.8, 0.8, abs(depth - h2)));
  // (just under each brow the slope catches the light)
  float lit = max(smoothstep(11.0, 2.5, depth - h1) * step(h1, depth), smoothstep(13.0, 3.0, depth - h2) * step(h2, depth));
  col *= 1.0 + 0.35 * lit * smoothstep(0.55, 1.0, uReveal);
  // (the outlines are inked in last: drawn from the start, they were dark bands arriving on the canvas ahead of the hills)
  // 水墨：ink1/ink3 描金边（名画金线），ink2 焦墨勾线；原作为深蓝墨线。
  vec3 ridgeInk = mix(mix(DARK, vec3(0.045, 0.105, 0.115), uDay), vec3(0.052, 0.018, 0.046), uDusk);
  if (uInk > 0.001) {
    ridgeInk = uInkMode == 1 ? mix(vec3(0.12, 0.11, 0.10), vec3(0.95, 0.72, 0.30), uInkGold)
             : uInkMode == 2 ? vec3(0.13, 0.14, 0.13)
             : mix(vec3(0.16, 0.22, 0.20), vec3(0.90, 0.70, 0.28), uInkGold);
  }
  col = mix(col, ridgeInk, max(crest * 0.85, brow * 0.7) * smoothstep(0.55, 1.0, uReveal));

  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(vec3(0.0), mix(vec3(l), col, 1.0 + mix(mix(0.45, 0.22, uDay), 0.34, uDusk) * uAlive));

  // the foot of the hills dissolves into the valley haze
  // 水墨：山脚雾褪向纸色（计白当黑），不是深蓝雾。
  col = mix(col, uFogColor, smoothstep(30.0, 110.0, depth) * 0.9);
  if (uInk > 0.001) col = mix(col, uInkPaper, smoothstep(24.0, 100.0, depth) * 0.82);
  // cel variant: snap the hill shading into flat tiers — a paper-cut silhouette,
  // keeping the ridge shape and the ink outline drawn above.
  if (uCel > 0.001) {
    float hl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float qh = floor(clamp(hl, 0.0, 1.0) * 3.0 + 0.5) / 3.0;
    qh = max(qh, 0.06);
    col = mix(col, col * (qh / max(hl, 1e-4)), uCel);
  }
  gl_FragColor = vec4(col, shown);
}
`;

function za(e) {
  let t = new Group(),
    n = [];
  for (let r = 0; r < 2; r++) {
    let i = c.hillRadius + (r === 0 ? 26 : 0),
      a = new Float32Array(4326),
      o = new Float32Array(1442),
      s = new Float32Array(1442),
      l = [];
    for (let e = 0; e <= 720; e++) {
      let t = (e / 720) * Math.PI * 2,
        n = Ia(t, r, i),
        c = Math.sin(t) * i,
        u = -Math.cos(t) * i;
      if (
        (a.set([c, n, u, c, -300, u], e * 6),
        (o[e * 2] = o[e * 2 + 1] = n),
        (s[e * 2] = s[e * 2 + 1] = t),
        e < 720)
      ) {
        let t = e * 2,
          n = t + 1,
          r = t + 2,
          i = t + 3;
        l.push(t, r, n, n, r, i);
      }
    }
    let u = new BufferGeometry();
    u.setAttribute(`position`, new BufferAttribute(a, 3)),
      u.setAttribute(`aRidge`, new BufferAttribute(o, 1)),
      u.setAttribute(`aAz`, new BufferAttribute(s, 1)),
      u.setIndex(l);
    let f = new ShaderMaterial({
        vertexShader: La,
        fragmentShader: Ra,
        uniforms: {
          uLayer: { value: r },
          uTime: e.uTime,
          uBend: e.uBend,
          uCenter: e.uBendCenter,
          uReveal: e.uHillReveal,
          uAlive: e.uAlive,
          uDay: e.uDay,
          uDusk: e.uDusk,
          uStyle: e.uStyle, uStyleMix: e.uStyleMix, uCel: e.uCel, uInk: e.uInk, uInkMode: e.uInkMode,
          uInkPaper: e.uInkPaper, uInkCinnabar: e.uInkCinnabar, uInkLevels: e.uInkLevels,
          uInkSkyWarm: e.uInkSkyWarm, uInkSkyCool: e.uInkSkyCool, uInkStone: e.uInkStone, uInkFoliage: e.uInkFoliage,
          uInkGold: e.uInkGold, uInkGlow: e.uInkGlow,
          uInkGrain: e.uInkGrain, uInkBleed: e.uInkBleed,
          uFogColor: e.uFogColor,
        },
        side: 2,
      }),
      p = new Mesh(u, f);
    (p.frustumCulled = !1), (p.renderOrder = 40 - r), t.add(p), n.push(p);
  }
  let r = !1;
  return {
    group: t,
    layers: n,
    setReveal: (e) => {
      let t = e < 0.999;
      t !== r &&
        ((r = t),
        n.forEach((e, n) => {
          (e.material.transparent = t),
            (e.material.depthWrite = !t),
            (e.renderOrder = t ? 39 + n : 40 - n),
            (e.material.needsUpdate = !0);
        }));
    },
  };
}

var Ba = `
uniform float uBend;
uniform vec3 uBendCenter;
varying vec3 vCam;
void main() {
  vCam = position;                      // geometry is authored in viewpoint space
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 dxz = wp.xz - uBendCenter.xz;
  wp.y += uBend * dot(dxz, dxz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`,
  Va = { x: 186, y: 1016, lean: 0.22, bush: 270, inner: 560 },
  Ha = (e, t, n) => {
    let r = Math.min(1, Math.max(0, (n - e) / (t - e)));
    return r * r * (3 - 2 * r);
  },
  Ua = (e) => {
    let t = e - Va.y;
    return Va.x - Va.lean * t + Ha(0, 44, t) * (7 * Math.sin(t / 31 + 0.6) + 4 * Math.sin(t / 13 + 2.1));
  },
  Wa = `
precision highp float;
#define CW ${V.width.toFixed(1)}
#define CH ${V.height.toFixed(1)}
#define FOOT_X ${Va.x.toFixed(1)}
#define FOOT_Y ${Va.y.toFixed(1)}
#define FOOT_LEAN ${Va.lean.toFixed(3)}
#define FOOT_BUSH ${Va.bush.toFixed(1)}
#define FOOT_IN ${Va.inner.toFixed(1)}
uniform sampler2D tPainting;
uniform sampler2D tCypress;
uniform vec2 uPaintTan;
uniform float uPaintExposure;
uniform float uAlive;
uniform float uCel;      // cel variant of the opening canvas
varying vec3 vCam;
vec3 srgb2lin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
// the left edge of the tree's foot in canvas pixels, f pixels below FOOT_Y (as footEdge() above)
float footEdge(float f) {
  return FOOT_X - FOOT_LEAN * f + smoothstep(0.0, 44.0, f) * (7.0 * sin(f / 31.0 + 0.6) + 4.0 * sin(f / 13.0 + 2.1));
}
void main() {
  vec2 uv = vCam.xy / -vCam.z / uPaintTan * 0.5 + 0.5;
  // Below the canvas edge the paint is mirrored, and sinks into shadow.
  // (The mirror stands a little above the very edge: the last few rows of the scan
  // are bare canvas and the scratches of the frame, pale horizontal dashes that would
  // otherwise run across the tree's foot. The mirrored paint is drawn out to twice
  // its length: at its own size the foot of the tree was plainly its own reflection.)
  float dv = uv.y - 0.040;
  vec2 uvc = vec2(uv.x, clamp(0.040 + (dv < 0.0 ? -0.5 * dv : dv), 0.040, 0.999));
  float f = (1.0 - uv.y) * CH - FOOT_Y;
  if (f > 0.0) {
    float xp = uv.x * CW, xc = footEdge(f);
    if (xp < xc) discard;
    // (the bushes are painted over the foot out to FOOT_BUSH: the tree's own paint is drawn out to its edge instead)
    float xb = max(xc, mix(FOOT_X, FOOT_BUSH, smoothstep(4.0, 46.0, (1.0 - uvc.y) * CH - FOOT_Y)));
    if (xp < FOOT_IN) uvc.x = (FOOT_IN - (FOOT_IN - xp) * (FOOT_IN - xb) / (FOOT_IN - xc)) / CW;
  }
  if (texture2D(tCypress, uvc).r < 0.5) discard;
  vec3 c = srgb2lin(texture2D(tPainting, uvc).rgb);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(vec3(0.0), mix(vec3(l), c, 1.0 + 0.3 * uAlive));
  if (uCel > 0.001) {                       // cel: flat-band the opening canvas too
    float qw = floor(clamp(l, 0.0, 1.0) * 4.0 + 0.5) / 4.0;
    qw = max(qw, 0.06);
    c = mix(c, c * (qw / max(l, 1e-4)), uCel);
  }
  c *= mix(1.0, 0.28, smoothstep(0.075, -0.05, uv.y));
  gl_FragColor = vec4(c * uPaintExposure, 1.0);
}
`,
  Ga = [
    [47, 1125, 38, 42],
    [130, 1105, 40, 48],
    [186, 1108, 24, 40],
    [218, 1150, 55, 50],
    [141, 1160, 131, 50],
  ],
  Ka = { depth: 16.2, base: 1160, left: 10, right: 272, lean: 0.15, inL: 120, inR: 200 },
  qa = (e) => Ka.left - Ka.lean * e - Ha(0, 40, e) * (5 * Math.sin(e / 27 + 1) + 3 * Math.sin(e / 11 + 0.4)),
  Ja = (e) =>
    Ka.right + Ka.lean * e + Ha(0, 40, e) * (5 * Math.sin(e / 24 + 2.2) + 3 * Math.sin(e / 12 + 1.1)),
  Ya = (e, t) => {
    let n = t - Ka.base;
    if (n > 0) return e > qa(n) && e < Ja(n);
    for (let [n, r, i, a] of Ga) {
      let o = (e - n) / i,
        s = (t - r) / a;
      if (o * o + s * s < 1) return !0;
    }
    return !1;
  },
  Xa = `
precision highp float;
#define CW ${V.width.toFixed(1)}
#define CH ${V.height.toFixed(1)}
#define BUSH_BASE ${Ka.base.toFixed(1)}
#define BUSH_LEFT ${Ka.left.toFixed(1)}
#define BUSH_RIGHT ${Ka.right.toFixed(1)}
#define BUSH_LEAN ${Ka.lean.toFixed(3)}
#define BUSH_INL ${Ka.inL.toFixed(1)}
#define BUSH_INR ${Ka.inR.toFixed(1)}
uniform sampler2D tPainting;
uniform vec2 uPaintTan;
uniform float uPaintExposure;
uniform float uAlive;
uniform float uCel;      // cel variant of this opening canvas
varying vec3 vCam;
vec3 srgb2lin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
// (as bushLeft(), bushRight() and bushIn() above)
float bushL(float f) { return BUSH_LEFT - BUSH_LEAN * f - smoothstep(0.0, 40.0, f) * (5.0 * sin(f / 27.0 + 1.0) + 3.0 * sin(f / 11.0 + 0.4)); }
float bushR(float f) { return BUSH_RIGHT + BUSH_LEAN * f + smoothstep(0.0, 40.0, f) * (5.0 * sin(f / 24.0 + 2.2) + 3.0 * sin(f / 12.0 + 1.1)); }
bool bushIn(vec2 p) {
  float f = p.y - BUSH_BASE;
  if (f > 0.0) return p.x > bushL(f) && p.x < bushR(f);
${Ga.map(
  (e) =>
    `  if (length((p - vec2(${e[0].toFixed(1)}, ${e[1].toFixed(1)})) / vec2(${e[2].toFixed(1)}, ${e[3].toFixed(1)})) < 1.0) return true;`,
).join(`
`)}
  return false;
}
void main() {
  vec2 uv = vCam.xy / -vCam.z / uPaintTan * 0.5 + 0.5;
  vec2 p = vec2(uv.x * CW, (1.0 - uv.y) * CH);
  if (!bushIn(p)) discard;
  // below the canvas edge the paint is mirrored, drawn out to twice its length, and sinks into shadow
  // (the mirror stands just above the strip of bare canvas along the edge)
  float dv = uv.y - 0.014;
  vec2 uvc = vec2(uv.x, clamp(0.014 + (dv < 0.0 ? -0.5 * dv : dv), 0.014, 0.999));
  // (where the sides lean out past the painted bank, its paint is drawn out to them)
  float f = p.y - BUSH_BASE;
  if (f > 0.0) {
    if (p.x < BUSH_INL) uvc.x = (BUSH_INL - (BUSH_INL - p.x) * (BUSH_INL - BUSH_LEFT) / (BUSH_INL - bushL(f))) / CW;
    else if (p.x > BUSH_INR) uvc.x = (BUSH_INR + (p.x - BUSH_INR) * (BUSH_RIGHT - BUSH_INR) / (bushR(f) - BUSH_INR)) / CW;
  }
  vec3 c = srgb2lin(texture2D(tPainting, uvc).rgb);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(vec3(0.0), mix(vec3(l), c, 1.0 + 0.3 * uAlive));
  if (uCel > 0.001) {                       // cel: flat-band this canvas too
    float qx = floor(clamp(l, 0.0, 1.0) * 4.0 + 0.5) / 4.0;
    qx = max(qx, 0.06);
    c = mix(c, c * (qx / max(l, 1e-4)), uCel);
  }
  c *= mix(1.0, 0.3, smoothstep(0.012, -0.07, uv.y));
  gl_FragColor = vec4(c * uPaintExposure, 1.0);
}
`;

function Za(e, t) {
  let n = V.width,
    r = V.height,
    i = Ka.depth,
    a = 1044,
    o = r + 150,
    s = Math.ceil((o - a) / 6),
    c = (i * 2 * V.tanH) / n,
    l = Math.ceil((o - a) / 2) + 1,
    u = new Float32Array(202 * l);
  for (let e = 0; e < l; e++)
    for (let t = 0; t < 202; t++) u[e * 202 + t] = Ya(-66 + t * 2, a + e * 2) ? 1e6 : 0;
  let f = (e, t, n, r, i, a) => {
    let o = t + r,
      s = n + i;
    o >= 0 && s >= 0 && s < 202 && (u[e] = Math.min(u[e], u[o * 202 + s] + a));
  };
  for (let e = 0; e < l; e++)
    for (let t = 0; t < 202; t++) {
      let n = e * 202 + t;
      f(n, e, t, 0, -1, 1), f(n, e, t, -1, 0, 1), f(n, e, t, -1, -1, 1.414), f(n, e, t, -1, 1, 1.414);
    }
  for (let e = l - 1; e >= 0; e--)
    for (let t = 201; t >= 0; t--) {
      let n = e * 202 + t;
      t + 1 < 202 && (u[n] = Math.min(u[n], u[n + 1] + 1)),
        e + 1 < l &&
          ((u[n] = Math.min(u[n], u[n + 202] + 1)),
          t + 1 < 202 && (u[n] = Math.min(u[n], u[n + 202 + 1] + 1.414)),
          t > 0 && (u[n] = Math.min(u[n], u[n + 202 - 1] + 1.414)));
    }
  let p = (e, t) =>
      u[Math.min(l - 1, Math.round((t - a) / 2)) * 202 + Math.min(201, Math.round((e - -66) / 2))] * 2,
    m = 68 * (s + 1),
    h = new Float32Array(m * 2 * 3);
  for (let e = 0; e <= s; e++)
    for (let t = 0; t <= 67; t++) {
      let o = -66 + t * 6,
        s = a + e * 6,
        l = 0.5 * (Math.min(p(o, s), 60) * c) ** 0.6,
        u = ((2 * o) / n - 1) * V.tanH,
        d = (1 - (2 * s) / r) * V.tanV,
        f = e * 68 + t,
        g = i - l,
        _ = i + l * 1.15;
      h.set([u * g, d * g, -g], f * 3), h.set([u * _, d * _, -_], (m + f) * 3);
    }
  let g = [];
  for (let e = 0; e < s; e++)
    for (let t = 0; t < 67; t++) {
      let n = !1;
      for (let r = 0; r <= 3 && !n; r++)
        for (let i = 0; i <= 3; i++)
          if (Ya(-66 + (t + i / 3) * 6, a + (e + r / 3) * 6)) {
            n = !0;
            break;
          }
      if (!n) continue;
      let r = e * 68 + t,
        i = r + 1,
        o = r + 67 + 1,
        s = o + 1;
      g.push(r, o, i, i, o, s), g.push(m + r, m + i, m + o, m + i, m + s, m + o);
    }
  let _ = new BufferGeometry();
  _.setAttribute(`position`, new BufferAttribute(h, 3)), _.setIndex(g), _.computeBoundingSphere();
  let v = new ShaderMaterial({
      vertexShader: Ba,
      fragmentShader: Xa,
      uniforms: {
        tPainting: { value: t },
        uPaintTan: { value: new G(V.tanH, V.tanV) },
        uPaintExposure: { value: 1 },
        uAlive: e.uAlive,
        uStyle: e.uStyle, uStyleMix: e.uStyleMix, uCel: e.uCel, uInk: e.uInk, uInkMode: e.uInkMode,
        uInkPaper: e.uInkPaper, uInkCinnabar: e.uInkCinnabar, uInkLevels: e.uInkLevels,
        uInkSkyWarm: e.uInkSkyWarm, uInkSkyCool: e.uInkSkyCool, uInkStone: e.uInkStone, uInkFoliage: e.uInkFoliage,
        uInkGold: e.uInkGold, uInkGlow: e.uInkGlow,
        uInkGrain: e.uInkGrain, uInkBleed: e.uInkBleed,
        uBend: e.uBend,
        uBendCenter: e.uBendCenter,
      },
      side: 2,
    }),
    y = new Mesh(_, v);
  return (y.frustumCulled = !1), (y.renderOrder = 5), y;
}

function Qa(e, t, n) {
  let r = V.width,
    i = V.height,
    a = Rt.cypressDepth,
    o = document.createElement(`canvas`);
  (o.width = r), (o.height = i);
  let s = o.getContext(`2d`, { willReadFrequently: !0 });
  s.drawImage(n.image, 0, 0, r, i);
  let c = s.getImageData(0, 0, r, i).data,
    l = (e, t, n) => {
      let a = t < i ? t : 2 * i - 2 - t;
      return c[(Math.min(i - 1, Math.max(0, a)) * r + Math.min(r - 1, Math.max(0, e))) * 4 + n];
    },
    u = (e, t) => (t > Va.y && e < Ua(t) ? 0 : l(e, t, 0) / 255),
    f = (e, t) => Math.min((l(e, t, 1) / 255) * 160, t > Va.y ? Math.max(0, e - Ua(t)) : 1 / 0),
    p = i + 150,
    m = Math.ceil((p - 24) / 8),
    h = (a * 2 * V.tanH) / r,
    g = new Uint8Array(91 * m);
  for (let e = 0; e < m; e++)
    for (let t = 0; t < 91; t++) {
      let n = 0,
        r = 0 + t * 8 - 1,
        i = 24 + e * 8 - 1;
      for (let e = i; e <= i + 8 + 2 && !n; e += 2)
        for (let t = r; t <= r + 8 + 2; t += 2)
          if (u(t, e) > 0.02) {
            n = 1;
            break;
          }
      g[e * 91 + t] = n;
    }
  let _ = 92 * (m + 1),
    v = new Float32Array(_ * 2 * 3);
  for (let e = 0; e <= m; e++)
    for (let t = 0; t <= 91; t++) {
      let n = 0 + t * 8,
        o = 24 + e * 8,
        s = f(n, o) * h,
        c = u(n, o) > 0.3 ? 0.7 * s ** 0.6 : 0,
        l = ((2 * n) / r - 1) * V.tanH,
        d = (1 - (2 * o) / i) * V.tanV,
        p = e * 92 + t,
        m = a - c,
        g = a + c * 1.15;
      v.set([l * m, d * m, -m], p * 3), v.set([l * g, d * g, -g], (_ + p) * 3);
    }
  let y = [];
  for (let e = 0; e < m; e++)
    for (let t = 0; t < 91; t++) {
      if (!g[e * 91 + t]) continue;
      let n = e * 92 + t,
        r = n + 1,
        i = n + 91 + 1,
        a = i + 1;
      y.push(n, i, r, r, i, a), y.push(_ + n, _ + r, _ + i, _ + r, _ + a, _ + i);
    }
  let b = new BufferGeometry();
  b.setAttribute(`position`, new BufferAttribute(v, 3)), b.setIndex(y), b.computeBoundingSphere();
  let x = new ShaderMaterial({
      vertexShader: Ba,
      fragmentShader: Wa,
      uniforms: {
        tPainting: { value: t },
        tCypress: { value: n },
        uPaintTan: { value: new G(V.tanH, V.tanV) },
        uPaintExposure: { value: 1 },
        uAlive: e.uAlive,
        uStyle: e.uStyle, uStyleMix: e.uStyleMix, uCel: e.uCel, uInk: e.uInk, uInkMode: e.uInkMode,
        uInkPaper: e.uInkPaper, uInkCinnabar: e.uInkCinnabar, uInkLevels: e.uInkLevels,
        uInkSkyWarm: e.uInkSkyWarm, uInkSkyCool: e.uInkSkyCool, uInkStone: e.uInkStone, uInkFoliage: e.uInkFoliage,
        uInkGold: e.uInkGold, uInkGlow: e.uInkGlow,
        uInkGrain: e.uInkGrain, uInkBleed: e.uInkBleed,
        uBend: e.uBend,
        uBendCenter: e.uBendCenter,
      },
      side: 2,
    }),
    S = new Mesh(b, x);
  return (S.frustumCulled = !1), (S.renderOrder = 5), S.add(Za(e, t)), S;
}

var $a = `
varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`,
  eo = `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;      // source texel
uniform float uThreshold;
uniform float uKnee;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 pre(vec3 c) {
  c = min(c, vec3(48.0));
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = soft * soft / (4.0 * uKnee + 1e-4);
  float contrib = max(soft, br - uThreshold) / max(br, 1e-4);
  return c * contrib;
}
void main() {
  // 4 bilinear taps, Karis-weighted so single hot pixels do not flicker
  vec3 a = pre(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
  vec3 b = pre(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb);
  vec3 c = pre(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb);
  vec3 d = pre(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
  float wa = 1.0 / (1.0 + luma(a)), wb = 1.0 / (1.0 + luma(b));
  float wc = 1.0 / (1.0 + luma(c)), wd = 1.0 / (1.0 + luma(d));
  gl_FragColor = vec4((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), 1.0);
}
`,
  to = `
precision highp float;
uniform sampler2D tSrc;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec2 h = uTexel * 0.5;
  vec3 s = texture2D(tSrc, vUv).rgb * 4.0;
  s += texture2D(tSrc, vUv - h).rgb;
  s += texture2D(tSrc, vUv + h).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb;
  s += texture2D(tSrc, vUv - vec2(h.x, -h.y)).rgb;
  gl_FragColor = vec4(s / 8.0, 1.0);
}
`,
  no = `
precision highp float;
uniform sampler2D tSrc;     // smaller mip being upsampled
uniform sampler2D tAdd;     // this level's own content
uniform vec2 uTexel;        // texel of tSrc
uniform float uSpread;
uniform float uMix;         // how much of the wider glow to keep at this level
varying vec2 vUv;
void main() {
  vec2 h = uTexel * uSpread;
  vec3 s = texture2D(tSrc, vUv + vec2(-h.x * 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(-h.x, h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, h.y * 2.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(h.x * 2.0, 0.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(h.x, -h.y)).rgb * 2.0;
  s += texture2D(tSrc, vUv + vec2(0.0, -h.y * 2.0)).rgb;
  s += texture2D(tSrc, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
  gl_FragColor = vec4(mix(texture2D(tAdd, vUv).rgb, s / 12.0, uMix), 1.0);
}
`,
  ro = `
precision highp float;
uniform sampler2D tDepth;
uniform mat4 uInvProj;
uniform vec2 uProjScale;
uniform vec2 uTexel;
uniform vec2 uFull;         // size of the depth buffer, in texels
uniform float uRadius;
uniform float uIntensity;
varying vec2 vUv;
// The position seen at uv. This pass runs at half resolution, so its pixel
// centres fall exactly on the seams between depth texels; left alone, each
// lookup rounds to one side or the other at random, and on ground seen at a
// shallow angle that put alternate rows a whole texel of depth apart — stripes
// of false shadow. So every lookup is moved to the centre of the texel it
// actually reads.
vec3 viewPos(vec2 uv) {
  uv = (floor(uv * uFull) + 0.5) / uFull;
  float d = texture2D(tDepth, uv).x;
  vec4 p = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d > 0.99995) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 Pr = viewPos(vUv + vec2(uTexel.x, 0.0)), Pl = viewPos(vUv - vec2(uTexel.x, 0.0));
  vec3 Pu = viewPos(vUv + vec2(0.0, uTexel.y)), Pd = viewPos(vUv - vec2(0.0, uTexel.y));
  vec3 dx = abs(Pr.z - P.z) < abs(P.z - Pl.z) ? Pr - P : P - Pl;
  vec3 dy = abs(Pu.z - P.z) < abs(P.z - Pd.z) ? Pu - P : P - Pd;
  vec3 N = normalize(cross(dx, dy));
  // face the eye (not simply +z: seen from a camera tilted upward, the ground's
  // normal leans away from the viewer, and flipping it buried the bottom of the
  // frame in shadow)
  if (dot(N, P) > 0.0) N = -N;
  float z = -P.z;
  float R = uRadius * (1.0 + z * 0.018);
  vec2 rUv = min(R * uProjScale / z, vec2(0.11));
  float rot = ign(gl_FragCoord.xy) * 6.2831853;
  const int NS = 11;
  float R2 = R * R;
  float occ = 0.0;
  for (int i = 0; i < NS; i++) {
    float a = (float(i) + 0.5) / float(NS);
    float ang = a * 6.2831853 * 2.6 + rot;
    vec2 suv = vUv + vec2(cos(ang), sin(ang)) * a * rUv;
    // nothing is known about what lies beyond the edge of the frame
    if (suv.x < 0.0 || suv.x > 1.0 || suv.y < 0.0 || suv.y > 1.0) continue;
    vec3 S = viewPos(suv);
    vec3 v = S - P;
    float vv = dot(v, v), vn = dot(v, N);
    float f = max(R2 - vv, 0.0);
    occ += f * f * f * max((vn - 0.012 * z - 0.03) / (vv + 0.01), 0.0);
  }
  float ao = max(0.0, 1.0 - occ * 5.0 / (R2 * R2 * R2 * float(NS)) * uIntensity);
  gl_FragColor = vec4(ao, ao, ao, 1.0);
}
`,
  io = `
precision highp float;
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform vec2 uDir;          // one texel along the blur axis
uniform float uNear;
uniform float uFar;
varying vec2 vUv;
float lin(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return 2.0 * uNear * uFar / (uFar + uNear - (2.0 * d - 1.0) * (uFar - uNear));
}
void main() {
  float zc = lin(vUv);
  float sum = texture2D(tAO, vUv).r * 0.22, wsum = 0.22;
  for (int i = 1; i <= 3; i++) {
    float w = 0.20 - 0.045 * float(i);
    for (int s = -1; s <= 1; s += 2) {
      vec2 uv = vUv + uDir * float(i * s) * 1.5;
      float k = w * max(0.0, 1.0 - abs(lin(uv) - zc) / (0.06 * zc + 0.15));
      sum += texture2D(tAO, uv).r * k; wsum += k;
    }
  }
  gl_FragColor = vec4(vec3(sum / wsum), 1.0);
}
`,
  ao = `
precision highp float;
uniform sampler2D tScene;
uniform sampler2D tDepth;
uniform sampler2D tBloom;
uniform sampler2D tAO;
uniform float uAO;
uniform vec2 uRes;
uniform float uNear;
uniform float uFar;
uniform float uExposure;
uniform float uBloom;
uniform float uPaint;       // edge break-up, in 1080p pixels
uniform float uOutline;
uniform float uCel;         // 0 = original painting, 1 = cel shading (flat bands + hard ink). Added 2026-11-17, default 0 keeps every pixel of the original.
uniform vec2 uReach;        // nothing further off than the second of these is given a contour or a contact shade; within the first, all of it is
uniform float uSaturation;
uniform float uContrast;
uniform float uVignette;
uniform float uTime;
uniform float uHdrPeak;     // 1 = SDR; >1 lets highlights exceed display white
uniform sampler2D tPainting; // the untouched scan, for the opening frame
uniform vec4 uHole;         // where the framed canvas sits on screen (uv: x0, y0, x1, y1)
uniform float uTitleMix;    // 1 = show the scan exactly, 0 = the living scene
uniform float uRush;        // hyper mode: the edges of the picture streak toward the eye
// 风格管理器：水墨参数（uCel 已在上方声明；uStyle/uStyleMix 合成器不用，水重用 uInk）
uniform float uInk;
uniform int uInkMode;
uniform vec3 uInkPaper, uInkCinnabar, uInkSkyWarm, uInkSkyCool;
uniform float uInkLevels, uInkGrain, uInkBleed, uInkGold;
varying vec2 vUv;

${ua}
${INK_FUNCS}

// 1/z, which is linear across the screen for any flat surface
float invZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return (uFar + uNear - (2.0 * d - 1.0) * (uFar - uNear)) / (2.0 * uFar * uNear);
}

vec3 aces(vec3 x) {
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}
float aces1(float x) {
  return (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14);
}

void main() {
  float sc = uRes.y / 1080.0;
  vec2 frag = gl_FragCoord.xy / sc;

  // Every on-screen dab of the brush nudges the picture by a constant amount,
  // so silhouettes break into stroke-shaped steps instead of ruler lines.
  const float ang = 0.42;
  mat2 R = mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  vec2 q = (R * frag) / vec2(30.0, 10.0);
  float row = floor(q.y);
  q.x += hash11(row * 1.7) * 11.0;
  vec2 cell = vec2(floor(q.x), row);
  vec2 jit = hash22(cell) - 0.5;
  vec2 q2 = (R * frag.yx) / vec2(17.0, 6.0);
  float row2 = floor(q2.y);
  q2.x += hash11(row2 * 2.3 + 5.0) * 7.0;
  vec2 jit2 = hash22(vec2(floor(q2.x), row2) + 31.0) - 0.5;
  vec2 off = (jit * 2.0 + jit2 * 1.2) * uPaint * sc / uRes;
  // Only what is far off is broken up like this. Anything near slides quickly
  // across the screen as he rides by, and edges stepping about under a fixed
  // pattern read as the houses warping — so they keep a clean line.
  float zHere = 1.0 / max(invZ(vUv), 1e-6);
  off *= mix(0.1, 1.0, smoothstep(12.0, 75.0, zHere));
  // …and the sky is not broken up at all. It is all brushwork already; and its stars and whorls
  // swimming under a pattern fixed to the screen, every time he turns, read as the heavens warping.
  // Nor are the hills: their ridge stepping about under the same fixed pattern as he turns read as the hills warping.
  off *= 1.0 - smoothstep(170.0, 300.0, zHere);
  vec2 uv = vUv + off;

  vec3 col = texture2D(tScene, uv).rgb;
  // cel: average a small neighbourhood first, so the thick brush strokes melt
  // into flat fill. Posterizing the raw strokes only steps their brightness —
  // their hue/saturation texture still reads as oil paint. A 3x3 box blur kills
  // the per-stroke grain without losing the silhouette (depth edges are redrawn
  // below as ink). uCel=0 takes none of these extra samples.
  if (uCel > 0.001) {
    vec2 px = 2.6 * sc / uRes;
    vec3 acc = col * 4.0;
    acc += texture2D(tScene, uv + vec2(px.x, 0.0)).rgb * 2.0;
    acc += texture2D(tScene, uv + vec2(-px.x, 0.0)).rgb * 2.0;
    acc += texture2D(tScene, uv + vec2(0.0, px.y)).rgb * 2.0;
    acc += texture2D(tScene, uv + vec2(0.0, -px.y)).rgb * 2.0;
    acc += texture2D(tScene, uv + px).rgb;
    acc += texture2D(tScene, uv - px).rgb;
    acc += texture2D(tScene, uv + vec2(px.x, -px.y)).rgb;
    acc += texture2D(tScene, uv + vec2(-px.x, px.y)).rgb;
    col = acc / 16.0;
  }
  if (uRush > 0.002) {
    // everything but the middle of the frame smears outward along its line of flight
    vec2 dv = uv - vec2(0.5, 0.54);
    float k = uRush * 0.11 * smoothstep(0.015, 0.30, dot(dv, dv));
    float wsum = 1.0;
    for (int i = 1; i <= 6; i++) {
      float t = float(i) / 6.0, w = 1.0 - 0.13 * float(i);
      col += texture2D(tScene, uv - dv * k * t).rgb * w; wsum += w;
    }
    col /= wsum;
  }
  // contact shade — but never on things that are themselves alight
  float ao = texture2D(tAO, uv).r;
  float lumHere = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col *= mix(1.0, ao, uAO * (1.0 - smoothstep(uReach.x, uReach.y, zHere)) * (1.0 - smoothstep(0.9, 2.6, lumHere)));

  // Dark, wobbling contour lines wherever depth breaks — Vincent outlined
  // his roofs, hills and cypress in prussian blue.
  float wob = 0.55 + 0.9 * vnoise(frag / 26.0);
  vec2 o = (1.15 * wob * sc) / uRes;
  float wc = invZ(uv);
  float w1 = invZ(uv + vec2(o.x, 0.0)), w2 = invZ(uv - vec2(o.x, 0.0));
  float w3 = invZ(uv + vec2(0.0, o.y)), w4 = invZ(uv - vec2(0.0, o.y));
  float lap = abs(w1 + w2 - 2.0 * wc) + abs(w3 + w4 - 2.0 * wc);
  float wmax = max(max(max(w1, w2), max(w3, w4)), wc);
  float e = lap / max(wmax, 1e-6);
  float edge = smoothstep(0.012, 0.06, e);
  float nearZ = 1.0 / max(wmax, 1e-6);
  edge *= mix(1.0, 0.45, smoothstep(60.0, 380.0, nearZ)) * (1.0 - smoothstep(uReach.x, uReach.y, nearZ));
  edge *= 0.55 + 0.45 * vnoise(frag / 7.0 + 3.0);
  // cel: ink-black, harder outline. uCel=0 -> exactly the original prussian-blue contour.
  vec3 inkTint = mix(vec3(0.05, 0.07, 0.20), vec3(0.02, 0.03, 0.05), uCel);
  vec3 inkBias = mix(vec3(0.002, 0.004, 0.016), vec3(0.0), uCel);
  float inkAmt = mix(uOutline, 1.55, uCel);
  col = mix(col, col * inkTint + inkBias, edge * inkAmt);

  vec3 bloom = texture2D(tBloom, vUv).rgb;
  col += bloom * uBloom;

  col *= uExposure;

  // filmic curve: half hue-preserving, half per-channel so that the hottest
  // lamps and stars burn through to yellow-white
  float m = max(col.r, max(col.g, col.b));
  vec3 hp = col * (aces1(m) / max(m, 1e-5));
  vec3 pc = aces(col);
  vec3 tm = mix(hp, pc, 0.55);
  if (uHdrPeak > 1.0) {
    // extended range: let what the curve compressed come back above white
    vec3 over = max(col - vec3(1.0), vec3(0.0));
    tm += (uHdrPeak - 1.0) * (1.0 - exp(-over * 0.35));
  }
  col = tm;

  // ---- cel shading (only when uCel > 0) -----------------------------------
  // Posterize luminance into 4 hard bands, then rescale RGB by q/lum so hue
  // survives. Quantizing channels directly turns colours muddy; scaling by the
  // luminance ratio keeps the original hue while snapping light/dark to steps.
  if (uCel > 0.001) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float bands = 4.0;
    float scaled = clamp(lum, 0.0, 1.0) * bands + 0.5;
    float q = floor(scaled) / bands;
    q = max(q, 0.12);                       // keep the darkest band from going pure black
    // band boundary -> thin dark contour, the flat-colour edge of cel animation
    float frac = scaled - floor(scaled);
    float bandEdge = 1.0 - smoothstep(0.0, 0.10, min(frac, 1.0 - frac));
    col *= q / max(lum, 1e-4);
    col *= 1.0 - bandEdge * 0.20;
    col = min(col, vec3(1.0));
  }

  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  // cel pins saturation so the rush effect in main.js can't wash the flat colours out
  float sat = mix(uSaturation, 1.32, uCel);
  col = max(vec3(0.0), mix(vec3(l), col, sat));
  col = mix(col, col * col * (3.0 - 2.0 * col), uContrast * step(uHdrPeak, 1.0));

  // ---- 三种水墨后处理（退位版）：材质层已按画法上色，这里只做"统一色调+描边+留白" -----
  // 关键：绝不全屏 toInk 抽色——那样会把天空/远山/笔触在材质层重画的颜色又抹成灰度油画。
  // ink1/ink3 保色（统一到水墨柔调），ink2 卷轴才接近去色。描边按画法选暖墨/焦墨/金线。
  if (uInk > 0.001) {
    float inkl = stylLuma(col);
    // 朱砂/金色点睛遮罩：极亮暖色孤立点。ink2 不点睛（卷轴古朴），ink3 用金色。
    float warmth = clamp((col.r - col.b) / max(col.r, 1e-4), 0.0, 1.0);
    float cinnMask = smoothstep(0.40, 0.78, inkl) * smoothstep(0.05, 0.28, warmth);
    vec3 tone;
    if (uInkMode == 1) {
      // ink1 彩墨写意：保 72% 色相，压向水墨柔调（低饱和、暖纸底），亮面留白。
      vec3 softened = mix(vec3(inkl), col, 0.72);
      tone = mix(softened, softened * mix(vec3(1.04, 0.98, 0.90), vec3(1.0), 0.4), 0.5);
      tone = mix(tone, uInkCinnabar, cinnMask * 0.55 * uInk);   // 灯笼/窗光朱砂点睛
    } else if (uInkMode == 2) {
      // ink2 卷轴淡墨：去色到近灰（宣纸暖调），只留 8% 色相，复古长卷。
      vec3 gray = mix(vec3(inkl), uInkPaper * clamp(inkl + 0.08, 0.0, 1.0), 0.55);
      tone = mix(gray, col, 0.08);
      tone = mix(tone, uInkCinnabar, cinnMask * 0.12 * uInk);   // 朱砂极淡
    } else {
      // ink3 千里江山：保 85% 色相（青绿鲜艳），压向金调，亮处染金霞。
      vec3 softened = mix(vec3(inkl), col, 0.85);
      tone = mix(softened, softened * vec3(1.05, 1.0, 0.90), 0.45);
      tone = mix(tone, uInkSkyWarm, smoothstep(0.80, 1.0, inkl) * 0.22); // 金霞高光
    }
    // 墨线描边：ink1 暖墨、ink2 焦墨、ink3 金线；越近越实。
    vec3 edgeInk = uInkMode == 1 ? vec3(0.10, 0.09, 0.08)
                 : uInkMode == 2 ? vec3(0.11, 0.12, 0.11)
                 : mix(vec3(0.20, 0.16, 0.10), uInkSkyWarm, uInkGold * 0.55);
    tone = mix(tone, edgeInk, clamp(edge, 0.0, 1.0) * (uInkMode == 2 ? 0.72 : 0.55));
    // 计白当黑：极亮处褪向纸色留白（点睛点除外）。
    tone = mix(tone, uInkPaper, smoothstep(0.94, 1.0, inkl) * 0.16 * (1.0 - cinnMask));
    col = mix(col, tone, uInk);
  }

  // canvas tooth + grain (also dithers the deep blues). Cel = clean flat fill.
  // 水墨下齿纹改成宣纸纤维（更细、随机），颗粒改成纸的纤维噪点。
  float tooth = vnoise(gl_FragCoord.xy * 0.55) - 0.5;
  float grain = hash21(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5;
  col *= 1.0 + tooth * 0.045 * (1.0 - uCel) * (1.0 - uInk);
  if (uInk > 0.001) col += paperGrain(gl_FragCoord.xy, 3.0) * uInkGrain * 0.035 * uInk;
  vec2 vv = vUv - 0.5;
  float vig = uVignette * mix(1.0, 0.6, uCel);
  // 水墨暗角 = 旧纸四角泛黄（往宣纸色靠，不是压黑）
  if (uInk > 0.001) col = mix(col, uInkPaper * 0.9, vig * dot(vv, vv) * 1.6 * uInk);
  col *= 1.0 - vig * dot(vv, vv) * 1.6 * (1.0 - uInk);

  col = max(col, vec3(0.0));
  vec3 enc = mix(col * 12.92, 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, col));
  enc += grain * (1.5 / 255.0) * (1.0 - uCel) * (1.0 - uInk);

  // The opening frame IS the painting. It then gives way to the living scene
  // one brush-dab at a time.
  if (uTitleMix > 0.001) {
    vec2 huv = (vUv - uHole.xy) / (uHole.zw - uHole.xy);
    if (huv.x > 0.0 && huv.x < 1.0 && huv.y > 0.0 && huv.y < 1.0) {
      float n = hash21(cell * 1.7 + 4.0) * 0.18 + vnoise(frag / 150.0) * 0.82;      // (cloud-soft: hardly dab by dab)
      float a = smoothstep(n * 0.5, n * 0.5 + 0.5, uTitleMix);      // (a wide, soft front: the scan melts into the scene rather than flaking off it)
      // …and its rectangle melts from the edges inward, so no hard-edged picture is left hanging in the scene
      float rim = min(min(huv.x, 1.0 - huv.x), min(huv.y, 1.0 - huv.y) * (uHole.w - uHole.y) / (uHole.z - uHole.x) * uRes.y / uRes.x);
      a *= smoothstep(0.0, 0.0005 + 0.30 * (1.0 - uTitleMix), rim);
      enc = mix(enc, texture2D(tPainting, huv).rgb, a);
    }
  }
  gl_FragColor = vec4(enc, 1.0);
}
`,
  oo = 6,
  so = class {
    constructor(e) {
      (this.renderer = e), (this.width = 4), (this.height = 4);
      let t = new DepthTexture(4, 4);
      (t.type = UnsignedIntType),
        (t.minFilter = t.magFilter = NearestFilter),
        (this.sceneRT = new WebGLRenderTarget(4, 4, {
          type: HalfFloatType,
          format: RGBAFormat,
          minFilter: LinearFilter,
          magFilter: LinearFilter,
          depthBuffer: !0,
          stencilBuffer: !1,
          depthTexture: t,
        })),
        (this.sceneRT.texture.generateMipmaps = !1);
      let n = () => {
          let e = new WebGLRenderTarget(2, 2, {
            type: HalfFloatType,
            format: RGBAFormat,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            depthBuffer: !1,
            stencilBuffer: !1,
          });
          return (e.texture.generateMipmaps = !1), e;
        },
        r = () => {
          let e = new WebGLRenderTarget(2, 2, {
            type: UnsignedByteType,
            format: RGBAFormat,
            minFilter: LinearFilter,
            magFilter: LinearFilter,
            depthBuffer: !1,
            stencilBuffer: !1,
          });
          return (e.texture.generateMipmaps = !1), e;
        };
      (this.aoA = r()), (this.aoB = r()), (this.down = []), (this.up = []);
      for (let e = 0; e < oo; e++) this.down.push(n()), this.up.push(n());
      let i = (e, t) =>
        new ShaderMaterial({ vertexShader: $a, fragmentShader: e, uniforms: t, depthTest: !1, depthWrite: !1 });
      (this.prefilter = i(eo, {
        tSrc: { value: null },
        uTexel: { value: new G() },
        uThreshold: { value: 1 },
        uKnee: { value: 0.6 },
      })),
        (this.downMat = i(to, { tSrc: { value: null }, uTexel: { value: new G() } })),
        (this.upMat = i(no, {
          tSrc: { value: null },
          tAdd: { value: null },
          uTexel: { value: new G() },
          uSpread: { value: 1 },
          uMix: { value: 0.62 },
        })),
        (this.bloomRadius = 0.62),
        (this.depthMaterial = null),
        // 建块那一帧临时关掉 AO（见 render()）
        (this.skipAO = !1),
        (this.aoMat = i(ro, {
          tDepth: { value: t },
          uInvProj: { value: new Matrix4() },
          uProjScale: { value: new G() },
          uTexel: { value: new G() },
          uFull: { value: new G(4, 4) },
          uRadius: { value: 1.5 },
          uIntensity: { value: 1.25 },
        })),
        (this.aoBlur = i(io, {
          tAO: { value: null },
          tDepth: { value: t },
          uDir: { value: new G() },
          uNear: { value: 0.1 },
          uFar: { value: 2e3 },
        })),
        (this.composite = i(ao, withStyle({
          tScene: { value: this.sceneRT.texture },
          tDepth: { value: t },
          tBloom: { value: null },
          tAO: { value: this.aoA.texture },
          uAO: { value: 0.85 },
          uRes: { value: new G(4, 4) },
          uNear: { value: 0.1 },
          uFar: { value: 2e3 },
          uExposure: { value: 1 },
          uBloom: { value: 0.7 },
          uPaint: { value: 0 },
          uOutline: { value: 0.85 },
          // 原来这里独立 new 了一个 uCel 读 URL，与 pu.uCel 脱钩；现改为共享 STYLE.uCel。
          uReach: { value: new G(1e8, 2e8) },
          uSaturation: { value: 1.18 },
          uContrast: { value: 0.22 },
          uVignette: { value: 0.35 },
          uTime: { value: 0 },
          uHdrPeak: { value: 1 },
          tPainting: { value: null },
          uHole: { value: new Vector4(0, 0, 1, 1) },
          uTitleMix: { value: 0 },
          uRush: { value: 0 },
        })));
      let a = new BufferGeometry();
      a.setAttribute(`position`, new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)),
        (this.quad = new Mesh(a, this.composite)),
        (this.quad.frustumCulled = !1),
        (this.fsScene = new Scene()),
        this.fsScene.add(this.quad),
        (this.fsCam = new OrthographicCamera(-1, 1, 1, -1, 0, 1));
    }
    setSize(e, t) {
      if (
        ((e = Math.max(4, Math.floor(e))),
        (t = Math.max(4, Math.floor(t))),
        e === this.width && t === this.height)
      )
        return;
      (this.width = e),
        (this.height = t);
      // three.js 的 WebGLRenderTarget.setSize 只同步颜色附件，depthTexture 仍停留在
      // 构造时的 4×4。窗口从小改大（尤其切全屏/无边框）后，颜色附件的尺寸是
      // 1920×1025、深度附件还是 4×4，帧缓冲变成 INCOMPLETE_DIMENSIONS(36057)，
      // 之后所有 draw 都返回 INVALID_FRAMEBUFFER_OPERATION(1286)，画面就整片黑。
      // 这里在 resize 时把深度附件一起改成同一尺寸并强制重建。
      let dt = this.sceneRT.depthTexture;
      if (dt) {
        dt.image.width = e;
        dt.image.height = t;
        dt.dispose();
      }
      this.sceneRT.setSize(e, t),
        // AO 是低频的软阴影，1/4 分辨率再模糊回来肉眼分辨不出，
        // 但它省掉的是三趟半屏像素着色 —— 掉帧时这段最值钱。
        this.aoA.setSize(Math.max(2, e >> 2), Math.max(2, t >> 2)),
        this.aoB.setSize(Math.max(2, e >> 2), Math.max(2, t >> 2));
      let n = e,
        r = t;
      for (let e = 0; e < oo; e++)
        (n = Math.max(2, Math.floor(n / 2))),
          (r = Math.max(2, Math.floor(r / 2))),
          this.down[e].setSize(n, r),
          this.up[e].setSize(n, r);
      this.composite.uniforms.uRes.value.set(e, t);
    }
    pass(e, t) {
      (this.quad.material = e),
        this.renderer.setRenderTarget(t),
        this.renderer.render(this.fsScene, this.fsCam);
    }
    render(e, t, n, r = !1) {
      let i = this.renderer;
      if (r) {
        let e = this.composite.uniforms;
        (e.uTime.value = n), this.pass(this.composite, null);
        return;
      }
      i.setRenderTarget(this.sceneRT),
        i.clear(!0, !0, !1),
        this.depthMaterial &&
          !this.skipDepth &&
          (t.layers.set(1),
          (e.overrideMaterial = this.depthMaterial),
          i.render(e, t),
          (e.overrideMaterial = null),
          t.layers.set(0));
      // 分段计量：深度预通道、主绘制、后处理各花多少 CPU，以及主绘制到底提交了多少次
      let _t0 = performance.now();
      i.render(e, t);
      let _t1 = performance.now();
      this.split = this.split || {};
      this.split.main = +(_t1 - _t0).toFixed(1);
      this.split.calls = i.info.render.calls;
      this.split.tris = i.info.render.triangles;
      // 建块帧（显存里刚塞进 12~25 MB 几何）会让这一帧特别重：
      // 这时候跳过 AO 三趟，把 GPU 的时间让给上传和主绘制；
      // 上一帧的 AO 还留在 aoA 里，画面差不出零点几个百分点。
      if (!this.skipAO) {
        let a = this.aoMat.uniforms;
        a.uInvProj.value.copy(t.projectionMatrixInverse),
          a.uProjScale.value.set(t.projectionMatrix.elements[0] * 0.5, t.projectionMatrix.elements[5] * 0.5),
          a.uTexel.value.set(1 / this.aoA.width, 1 / this.aoA.height),
          a.uFull.value.set(this.width, this.height),
          this.pass(this.aoMat, this.aoA);
        let o = this.aoBlur.uniforms;
        (o.uNear.value = t.near),
          (o.uFar.value = t.far),
          (o.tAO.value = this.aoA.texture),
          o.uDir.value.set(1 / this.aoA.width, 0),
          this.pass(this.aoBlur, this.aoB),
          (o.tAO.value = this.aoB.texture),
          o.uDir.value.set(0, 1 / this.aoA.height),
          this.pass(this.aoBlur, this.aoA);
      }
      (this.prefilter.uniforms.tSrc.value = this.sceneRT.texture),
        
        this.prefilter.uniforms.uTexel.value.set(0.5 / this.width, 0.5 / this.height),
        this.pass(this.prefilter, this.down[0]);
      for (let e = 1; e < oo; e++) {
        let t = this.down[e - 1];
        (this.downMat.uniforms.tSrc.value = t.texture),
          this.downMat.uniforms.uTexel.value.set(1 / t.width, 1 / t.height),
          this.pass(this.downMat, this.down[e]);
      }
      let s = this.down[5];
      for (let e = 4; e >= 0; e--)
        (this.upMat.uniforms.tSrc.value = s.texture),
          (this.upMat.uniforms.tAdd.value = this.down[e].texture),
          this.upMat.uniforms.uTexel.value.set(1 / s.width, 1 / s.height),
          (this.upMat.uniforms.uMix.value = this.bloomRadius),
          this.pass(this.upMat, this.up[e]),
          (s = this.up[e]);
      this.split && (this.split.post = +(performance.now() - _t1).toFixed(1));
      let c = this.composite.uniforms;
      (c.tBloom.value = this.up[0].texture),
        (c.uNear.value = t.near),
        (c.uFar.value = t.far),
        (c.uTime.value = n),
        this.pass(this.composite, null);
    }
  },
  co = `
attribute vec3 color;
attribute vec4 aData;
attribute vec4 aLamp;
attribute vec4 aLamp2;
uniform float uBend;
uniform vec3 uBendCenter;
uniform float uTime;
#ifdef DYNAMIC
uniform vec4 uDynLamp;
#endif
#ifdef WALKER
// Townsfolk are posed entirely here: what each one is doing (aAct) drives a
// small skeleton — hips, knees, shoulders, elbows, head — and every vertex
// knows which bone it hangs from (aPart) and where that bone's joints are.
attribute vec4 aWalkA;     // xyz: where they stand, or one end of their walk (chunk-local); w: speed, m/s
attribute vec4 aWalkB;     // xyz: what they face, or the other end; w: phase 0..1
attribute vec4 aAct;       // x: what they are doing; y, z: its parameters; w: the figure's sideways offset
attribute vec4 aPart;      // x: bone + scale/2; y, z: its joint; w: height of the joint above it
uniform vec3 uHeadPos;     // the bicycle: people look round at it, and step out of its way
uniform vec4 uHold;        // someone being spoken to stops and turns to the rider: xy where their walk begins (world x, z), z the moment they stopped, w how far into it they are (0…1)
void rotX(inout vec3 p, inout vec3 n, float py, float pz, float a) {
  float c = cos(a), s = sin(a);
  float vy = p.y - py, vz = p.z - pz;
  p.y = py + vy * c + vz * s;
  p.z = pz - vy * s + vz * c;
  n.yz = vec2(n.y * c + n.z * s, -n.y * s + n.z * c);
}
void rotY(inout vec3 p, inout vec3 n, float a) {
  float c = cos(a), s = sin(a);
  p.xz = vec2(p.x * c + p.z * s, -p.x * s + p.z * c);
  n.xz = vec2(n.x * c + n.z * s, -n.x * s + n.z * c);
}
#endif
varying vec3 vColor;
varying vec2 vUv;
varying vec4 vData;
varying vec4 vLamp;
varying vec4 vLamp2;
varying vec3 vPos;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;
invariant gl_Position;
void main() {
  vec3 pos = position;
  vec3 nrm = normal;
#ifdef WALKER
  float pid = floor(aPart.x + 0.001);
  float sc = fract(aPart.x) * 2.0;                  // the figure's size (1 = a grown man)
  float mode = floor(aAct.x + 0.001);
  vec3 A = aWalkA.xyz, Bq = aWalkB.xyz;
  vec2 dAB = Bq.xz - A.xz;
  float len = max(length(dAB), 0.001);
  vec2 dir = dAB / len;
  float speed = aWalkA.w, ph = aWalkB.w;
  float tt = uTime + ph * 97.0;                     // everyone keeps their own time
  vec3 origin = A;
  float yawT = 0.0;                                 // turned this far (to the left) from the line A-B
  float g = 0.0, phi = ph * 6.2832;                 // the gait: how much, and where in the stride
  float hipL = 0.0, hipR = 0.0, kneeL = 0.0, kneeR = 0.0;
  float shL = 0.0, shR = 0.0, elL = 0.2, elR = 0.2;
  float lean = 0.02, twist = 0.0, bob = 0.0, hYaw = 0.0, hPitch = 0.0, swayX = 0.0;
  float hipY = 0.92 * sc;
  float notice = 1.0, dodge = 1.0;                  // how much they mind the bicycle
  bool held = uHold.w > 0.01 && distance((modelMatrix * vec4(A, 1.0)).xz, uHold.xy) < 0.08;      // (the one being spoken to)
  if (mode < 0.5) {
    // standing about: weight shifting from foot to foot, looking round
    swayX = 0.012 * sin(tt * 0.7);
    hYaw = 0.5 * aAct.y * sin(tt * 0.31) * sin(tt * 0.13 + 1.0);
    elL = 0.25; elR = 0.3;
  } else if (mode < 1.5) {
    // walking somewhere: there, a pause (turned to a shop window, a doorway), and back
    float tw = len / max(speed, 0.05);
    float dB = aAct.y, dA2 = abs(aAct.z), tau = 1.5708 * sign(aAct.z);
    float T = 2.0 * tw + dB + dA2;
    // (stopped to talk: their own clock stands still, so they stay where they were)
    float tWalk = held ? uHold.z : uTime;
    float u = fract(tWalk / T + ph) * T;
    float s = 0.0, ramp = 0.0, idle = 0.0;
    if (u < tw) { s = u / tw; ramp = min(u, tw - u); }
    else if (u < tw + dB) { float v = u - tw; s = 1.0; idle = 1.0; yawT = tau * (smoothstep(0.0, 0.7, v) + smoothstep(dB - 0.7, dB, v)); }
    else if (u < 2.0 * tw + dB) { float v = u - tw - dB; s = 1.0 - v / tw; ramp = min(v, tw - v); yawT = 2.0 * tau; }
    else { float v = u - 2.0 * tw - dB; idle = 1.0; yawT = tau * (2.0 - smoothstep(0.0, 0.7, v) - smoothstep(dA2 - 0.7, dA2, v)); }
    origin = mix(A, Bq, s);
    g = smoothstep(0.0, 0.5, ramp);
    if (held) g *= 1.0 - uHold.w;                     // (…and stands, rather than being caught in mid-stride)
    phi += 3.14159 * s * len / (0.78 * sc);          // (feet are planted by distance, so they never slide)
    hYaw = idle * 0.3 * sin(tt * 0.9);
    swayX = idle * 0.01 * sin(tt * 0.7);
  } else if (mode < 2.5) {
    // in conversation: one talks with his hands while the other listens and nods, turn about
    float turn = fract(uTime * 0.085 + ph);
    float speak = smoothstep(0.0, 0.06, turn) * (1.0 - smoothstep(0.5, 0.56, turn));
    shR = speak * (0.55 + 0.25 * sin(tt * 2.3));
    elR = 0.45 + speak * (1.0 + 0.45 * sin(tt * 3.1) * sin(tt * 1.3));
    elL = 0.3 + 0.35 * speak * max(sin(tt * 1.7), 0.0);
    hPitch = (1.0 - speak) * 0.11 * max(sin(tt * 2.6), 0.0) * step(0.3, sin(tt * 0.37));
    hYaw = 0.12 * sin(tt * 0.5);
    swayX = 0.014 * sin(tt * 0.6);
    lean = 0.03 + 0.03 * speak;
  } else if (mode < 3.5) {
    // seated at a table: now and then the glass comes up
    hipY = 0.50 * sc;
    float cyc = fract(uTime * (0.06 + 0.05 * fract(ph * 7.0)) + ph);
    float sip = aAct.y * smoothstep(0.0, 0.07, cyc) * (1.0 - smoothstep(0.17, 0.24, cyc));
    elL = 0.0; elR = sip * 1.3; shR = sip * 0.55;
    hPitch = -0.2 * sip + 0.05 * sin(tt * 0.4);
    hYaw = 0.25 * sin(tt * 0.23) * (1.0 - sip);
    lean = (0.06 + 0.04 * sin(tt * 0.31)) * (1.0 - aAct.z);      // (aAct.z: his hands are laid on the table — he does not rock over it, or they would go down into it)
    notice = 0.5; dodge = 0.0;
  } else if (mode < 4.5) {
    // going round: a couple waltzing (they face each other), or children chasing round the fountain
    float th = uTime * aAct.y;
    float c = cos(th), s = sin(th);
    vec2 rad = vec2(dir.x * c + dir.y * s, -dir.x * s + dir.y * c);
    origin = A + vec3(rad.x, 0.0, rad.y) * len;
    if (aAct.z < 0.5) {
      origin.xz += 1.1 * vec2(cos(uTime * 0.31 + A.x), sin(uTime * 0.31 + A.x));
      yawT = th + 3.14159;
      g = 0.42; phi = uTime * 5.2;
      shL = 1.25; elL = 0.3; shR = 1.0; elR = 1.15; lean = -0.03;
      notice = 0.0;
    } else {
      yawT = th + 1.5708 * sign(aAct.y);
      g = 1.0; phi += 3.14159 * abs(th) * len / (0.78 * sc);
      lean = 0.12; elL = 0.9; elR = 0.9;
      notice = 0.3;
    }
    dodge = 0.0;
  } else if (mode < 5.5) {
    // at work
    float w = aAct.y;
    if (w < 0.5) {            // sweeping the step
      twist = 0.32 * sin(tt * 2.4); shL = 0.5; shR = 0.62; elL = 0.6 + 0.2 * sin(tt * 2.4); elR = 0.5; lean = 0.2; hPitch = 0.25;
    } else if (w < 1.5) {     // the fiddler
      shL = 1.2; elL = 1.9; shR = 0.85 + 0.1 * sin(tt * 5.1); elR = 1.15 + 0.5 * sin(tt * 5.1); hYaw = 0.35; swayX = 0.02 * sin(tt * 1.3); twist = 0.06 * sin(tt * 1.3);
    } else if (w < 2.5) {     // the painter at his easel
      float dab = step(0.35, fract(tt * 0.11));
      shR = dab * (1.15 + 0.12 * sin(tt * 1.7)); elR = 0.3 + dab * (0.3 + 0.25 * sin(tt * 2.9)); shL = 0.25; elL = 1.2;
      hPitch = (1.0 - dab) * -0.12; lean = 0.03 - 0.05 * (1.0 - dab);
    } else if (w < 3.5) {     // crying his wares
      float up = smoothstep(0.55, 0.7, sin(tt * 0.5));
      shR = up * 2.2; elR = 0.4 + up * 0.5 * sin(tt * 6.0); elL = 0.9; shL = 0.25; hYaw = 0.4 * sin(tt * 0.27);
    } else if (w < 4.5) {     // bent over the billiard table, lining up the shot
      float strike = smoothstep(0.86, 0.9, fract(tt * 0.13)) * (1.0 - smoothstep(0.9, 0.98, fract(tt * 0.13)));
      lean = 0.85; shL = 1.5; elL = 0.2; shR = -0.45 + 0.5 * strike; elR = 1.5 - 0.5 * strike; hPitch = -0.55;
    } else {                  // the lamplighter, reaching up with his pole
      shL = 2.35 + 0.05 * sin(tt * 0.9); shR = 2.1; elL = 0.25; elR = 0.5; hPitch = -0.5; lean = -0.04;
    }
    notice = 0.35;
  } else {
    // a thing, not a person: it only stands where it was put
    lean = 0.0; notice = 0.0; dodge = 0.0;
  }
  if (g > 0.001) {
    hipL = 0.47 * g * sin(phi); hipR = -hipL;
    kneeL = g * (0.10 + 0.95 * pow(max(cos(phi - 0.55), 0.0), 2.0));
    kneeR = g * (0.10 + 0.95 * pow(max(-cos(phi - 0.55), 0.0), 2.0));
    shL -= 0.72 * hipL; shR -= 0.72 * hipR;         // arms swing against the legs
    elL += 0.2 * g; elR += 0.2 * g;
    bob = -0.04 * sc * g * sin(phi) * sin(phi);
    twist += 0.09 * g * sin(phi);
    lean += 0.035 * g;
  }
  // spoken to, they turn to face whoever is speaking (unless they are sitting down, or bent over a billiard table)
  if (held && (mode < 2.5 || (mode > 4.5 && mode < 5.5 && (aAct.y < 3.5 || aAct.y > 4.5)))) {
    vec2 toR = uHeadPos.xz - (modelMatrix * vec4(origin, 1.0)).xz;
    float lr = length(toR);
    if (lr > 0.3) {
      toR /= lr;
      float turn = atan(dir.y * toR.x - dir.x * toR.y, dot(dir, toR)) - yawT;
      yawT += atan(sin(turn), cos(turn)) * smoothstep(0.0, 1.0, uHold.w);
      dodge = 0.0;
    }
  }
  // which way they face; then the bicycle: heads turn to it, and nobody stands in its way
  float cyw = cos(yawT), syw = sin(yawT);
  vec2 f2 = vec2(dir.x * cyw + dir.y * syw, -dir.x * syw + dir.y * cyw);
  vec3 wo = (modelMatrix * vec4(origin, 1.0)).xyz;
  vec2 away = wo.xz - uHeadPos.xz;
  float dR = length(away);
  vec2 awayN = away / max(dR, 0.01);
  float level = step(abs(wo.y - uHeadPos.y + 0.85), 2.5);
  origin.xz += awayN * (0.85 * smoothstep(2.5, 0.8, dR) * dodge * level);
  float rel = atan(dot(-awayN, vec2(f2.y, -f2.x)), dot(-awayN, f2));
  hYaw = mix(hYaw, clamp(rel, -1.2, 1.2), notice * level * smoothstep(12.0, 6.0, dR) * step(abs(rel), 2.1));

  // ── the skeleton
  pos.x -= aAct.w;
  float pvY = aPart.y, pvZ = aPart.z, ppY = aPart.w;
  if (pid > 0.5 && pid < 4.5) {
    bool first = pid < 1.5 || (pid > 2.5 && pid < 3.5);
    float hipA = first ? hipL : hipR, kneeA = first ? kneeL : kneeR;
    if (pid > 2.5) { rotX(pos, nrm, pvY, pvZ, -kneeA); rotX(pos, nrm, ppY, 0.0, hipA); }
    else rotX(pos, nrm, pvY, pvZ, hipA);
  } else if (pid > 4.5 && pid < 8.5) {
    bool first = pid < 5.5 || (pid > 6.5 && pid < 7.5);
    float shA = first ? shL : shR, elA = first ? elL : elR;
    if (pid > 6.5) { rotX(pos, nrm, pvY, pvZ, elA); rotX(pos, nrm, ppY, 0.0, shA); }
    else rotX(pos, nrm, pvY, 0.0, shA);
  } else if (pid > 8.5 && pid < 9.5) {
    rotX(pos, nrm, pvY, 0.0, -hPitch);
    rotY(pos, nrm, hYaw);
  } else if (pid > 9.5 && pid < 10.5) {
    // a skirt or coat-tail swings with the leg behind each half of it
    rotX(pos, nrm, pvY, 0.0, (pos.x < 0.0 ? hipL : hipR) * 0.6 * clamp(abs(pos.x) / (0.14 * sc), 0.0, 1.0));
  } else if (pid > 10.5 && pid < 11.5) {
    // an apron: one piece, carried out by whichever leg is forward (so a knee never comes through it)
    rotX(pos, nrm, pvY, 0.0, 1.0 * max(abs(hipL), abs(hipR)));
  }
  if (pid < 0.5 || (pid > 4.5 && !(pid > 9.5 && pid < 11.5))) {
    // everything above the hips leans and turns with the trunk
    rotX(pos, nrm, hipY, 0.0, -lean);
    rotY(pos, nrm, twist * smoothstep(hipY, hipY + 0.5 * sc, pos.y));
  }
  pos.y += bob;
  pos.x += swayX + aAct.w;
  vec3 fw = vec3(f2.x, 0.0, f2.y);
  vec3 rt = vec3(f2.y, 0.0, -f2.x);
  pos = origin + rt * pos.x + vec3(0.0, pos.y, 0.0) + fw * pos.z;
  nrm = rt * nrm.x + vec3(0.0, nrm.y, 0.0) + fw * nrm.z;
#endif
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vWorld = wp.xyz;
#ifdef DYNAMIC
  vPos = wp.xyz;
  vLamp = uDynLamp;
  vLamp2 = vec4(0.0, -999.0, 0.0, 0.0);
#else
  vPos = pos;
  vLamp = aLamp;
  vLamp2 = aLamp2;
#endif
  vNormal = normalize(mat3(modelMatrix) * nrm);
  vec2 dxz = wp.xz - uBendCenter.xz;
  wp.y += uBend * dot(dxz, dxz);
  vec4 mv = viewMatrix * wp;
  vDist = length(mv.xyz);
  vColor = color;
  vUv = uv;
  vData = aData;
  gl_Position = projectionMatrix * mv;
}
`,
  lo = `
precision highp float;
uniform float uTime;
uniform float uStrokeDist;
uniform float uGlow;
uniform float uLamp;
uniform float uAlive;
uniform float uDay;
uniform float uDusk;     // 黎明/黄昏权重：地表反照率往暖色低角度光偏一档
uniform vec3 uFogColor;
uniform vec2 uFogRange;
uniform vec3 uMoonDir;
uniform vec3 uMoonCol;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uWarmCol;
uniform vec3 uHeadPos;
uniform vec3 uHeadDir;
uniform float uHeadPower;
uniform float uCel;              // cel shading switch, 0 = the original painting
// 风格管理器：水墨参数（笔触层的干湿/飞白）。uInk=0 时全部不执行。
uniform float uInk;
uniform int uInkMode;
uniform vec3 uInkPaper, uInkCinnabar, uInkSkyWarm, uInkSkyCool, uInkStone, uInkFoliage;
uniform float uInkLevels, uInkGrain, uInkBleed, uInkGold, uInkGlow;
uniform sampler2D tCanvas;       // the painting itself, for the pictures hung in the gallery
varying vec3 vColor;
varying vec2 vUv;
varying vec4 vData;
varying vec4 vLamp;
varying vec4 vLamp2;
varying vec3 vPos;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vDist;

${ua}
${da}
${INK_FUNCS}

float gIndoor = 0.0;     // 1 under a roof: no moon, no sky; the warm dusk of a lamplit room

// One street lamp. Its pool is fully gone by 17 m, so the two lamps a surface
// carries are all the lamps that can reach it (no seams between surfaces).
void lampTerm(vec4 lamp, vec3 P, vec3 Nd, vec3 Nb, vec3 V, float shin, inout vec3 diff, inout vec3 spec) {
  vec3 toL = lamp.xyz - P;
  float d2 = dot(toL, toL);
  float att = lamp.w / (1.0 + d2 * 0.085) * smoothstep(289.0, 40.0, d2);
  if (att <= 0.0) return;
  vec3 Ld = toL * inversesqrt(d2 + 1e-3);
  float k = att * uLamp * mix(0.3, 1.0, uAlive);
  diff += uWarmCol * (k * (0.22 + 0.78 * max(dot(Nd, Ld), 0.0)) * 5.6);
  spec += uWarmCol * (k * pow(max(dot(Nb, normalize(Ld + V)), 0.0), shin) * 6.5);
}

// Light arriving at P. Ng is the true surface normal, Nb the normal of the
// ridge of paint at this spot; spill is window-light from nearby houses.
void shade(vec3 P, vec3 Pw, vec3 Ng, vec3 Nb, vec3 V, float shin, float spill, out vec3 diff, out vec3 spec) {
  vec3 Nd = normalize(mix(Ng, Nb, 0.5));
  float sky = 1.0 - gIndoor;
  diff = mix(mix(uAmbGround, uAmbSky, Nd.y * 0.5 + 0.5), vec3(0.24, 0.14, 0.06) * (0.75 + 0.25 * Nd.y), gIndoor);
  spec = vec3(0.0);
  // the moon
  diff += uMoonCol * (max(dot(Nd, uMoonDir), 0.0) * sky);
  spec += uMoonCol * (pow(max(dot(Nb, normalize(uMoonDir + V)), 0.0), shin) * 1.5 * step(0.02, dot(Ng, uMoonDir)) * sky);
  // street lamps
  lampTerm(vLamp, P, Nd, Nb, V, shin, diff, spec);
  lampTerm(vLamp2, P, Nd, Nb, V, shin, diff, spec);
  // lit windows spilling onto the street
  float sp = spill * uLamp * uAlive;
  diff += uWarmCol * vec3(1.0, 1.08, 1.22) * (sp * 1.05);
  // the bicycle lamp: a soft-edged cone
  vec3 toH = Pw - uHeadPos;
  float h2 = dot(toH, toH);
  vec3 dh = toH * inversesqrt(h2 + 1e-3);
  float cone = smoothstep(0.66, 0.97, dot(dh, uHeadDir));
  cone = cone * cone * uHeadPower / (1.0 + h2 * 0.011);
  vec3 headCol = uWarmCol * vec3(1.0, 1.06, 1.16);
  diff += headCol * (cone * (0.3 + 0.7 * max(dot(Nd, -dh), 0.0)));
  spec += headCol * (cone * pow(max(dot(Nb, normalize(V - dh)), 0.0), shin) * 2.6);
  // wet paint mirrors the sky (and the windows) at grazing angles
  float fr = pow(1.0 - max(dot(Nb, V), 0.0), 5.0);
  spec += (uAmbSky * 0.9 * sky + uWarmCol * (sp * 1.3 + 0.35 * gIndoor)) * fr;

  // ---- cel variant of the same six light terms ---------------------------
  // Keep every term above (nothing removed). Cel only re-shapes the result:
  // snap the continuous diffuse into 3 hard bands (light / mid / shadow) and
  // turn the soft specular into a hard-edged patch. uCel=0 -> mix returns diff/spec untouched.
  if (uCel > 0.001) {
    float dl = dot(diff, vec3(0.299, 0.587, 0.114));
    float band = dl <= 0.30 ? 0.42 : (dl <= 0.72 ? 0.82 : 1.24);
    vec3 celDiff = diff * (band / max(dl, 1e-3));
    vec3 celSpec = step(0.42, dot(spec, vec3(0.333))) * spec * 1.4;
    diff = mix(diff, celDiff, uCel);
    spec = mix(spec, celSpec, uCel);
  }
}

mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }

void main() {
  // nothing exists beyond the ring of hills
  if (vDist > uFogRange.y + 4.0) discard;
  float kind = floor(vData.x + 0.5);
  float seed = vData.y;
  gIndoor = step(1.5, seed);
  seed = fract(seed);
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 base = vColor;
  // 白天把原来为夜景画的深色反照率提亮：只抬暗部、压一点蓝，保留墙面/石板的色彩关系。
  vec3 dayBase = mix(base, pow(max(base, vec3(0.0)), vec3(0.82)), 0.24) * vec3(1.025, 1.010, 0.975);
  base = mix(base, dayBase, clamp(uDay, 0.0, 1.0));
  // 黄昏/黎明：低角度暖光把反照率往暖色带一点点——幅度必须小，
  // 草地要还是绿的、屋顶要还是红的，暖色交给主光和雾去做。
  vec3 duskBase = mix(base, pow(max(base, vec3(0.0)), vec3(0.90)), 0.07) * vec3(1.03, 0.97, 0.95);
  base = mix(base, duskBase, clamp(uDusk, 0.0, 1.0));
  vec2 uvx = dFdx(vUv), uvy = dFdy(vUv);
  vec3 pdx = dFdx(vPos), pdy = dFdy(vPos);

  if (kind == 15.0) {
    // a framed canvas in the gallery: the painting, hung inside itself
    vec3 c = textureGrad(tCanvas, vUv, uvx, uvy).rgb;
    c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
    vec3 dC, sC;
    shade(vPos, vWorld, N, N, V, 24.0, 0.5, dC, sC);
    vec3 colC = c * (dC * 1.15 + 0.22 * uAlive) + sC * 0.05;
    float fogC = pow(smoothstep(uFogRange.x, uFogRange.y, vDist), 1.5);
    gl_FragColor = vec4(mix(colC, uFogColor, fogC * 0.97), 1.0);
    return;
  }

  if (kind == 18.0) {
    // a gold prism: polished metal, each face mirroring warm lamplight below
    // and the pale sky above, with a hard glint as it turns
    vec3 gold = vec3(1.0, 0.74, 0.22);
    vec3 Rf = reflect(-V, N);
    vec3 env = mix(vec3(0.50, 0.24, 0.04), vec3(1.0, 0.93, 0.66), smoothstep(-0.35, 0.85, Rf.y));
    float facet = 0.6 + 0.4 * dot(N, normalize(vec3(0.35, 0.8, 0.25)));
    float glint = pow(max(dot(Rf, normalize(vec3(0.3, 0.75, 0.4))), 0.0), 22.0) + pow(max(dot(Rf, normalize(vec3(-0.5, 0.5, -0.6))), 0.0), 40.0);
    float rimP = pow(1.0 - max(dot(N, V), 0.0), 3.0);
    vec3 cP = gold * (0.45 * facet + 0.85 * env) + vec3(1.0, 0.95, 0.78) * (glint * 2.4 + rimP * 0.8);
    float fogP = pow(smoothstep(uFogRange.x, uFogRange.y, vDist), 1.5);
    gl_FragColor = vec4(cP * vData.z * mix(0.35, 1.0, uAlive) * uGlow * (1.0 - fogP * 0.8), 1.0);
    return;
  }

  if (kind == 10.0) {            // pure light: lantern glass, lamps
    gl_FragColor = vec4(base * vData.z * mix(0.3, 1.0, uAlive) * uLamp, 1.0);
    return;
  }

  // ───────────── stroke space for this kind of surface
  vec2 p = vUv;
  vec2 size = vec2(0.30, 0.075);
  float valVar = 0.55, hueVar = 0.35, accent = 0.0;
  float gloss = 0.2, shin = 26.0, relief = 0.8, spill = 0.0, rim = 0.0;
  float soft = 0.0;          // how nearly the ground under the strokes matches them (flesh is laid smooth)
  vec3 accentCol = vec3(0.0);
  vec3 emis = vec3(0.0);
  float halo = 0.0;

  if (kind == 1.0) {
    // ── walls: horizontal strokes; windows, shutters and doors are painted in
    float stories = vData.z;
    float flags = vData.w;
    float litP = fract(flags);
    float fl = floor(flags + 1e-4);
    bool shop = fl == 1.0;
    bool church = fl == 2.0;
    vec2 w = vUv;
    p = w * vec2(2.7, 3.0);
    p.y += 0.035 * sin(p.x * 3.1 + seed * 40.0);
    size = vec2(0.48, 0.105);
    valVar = 0.5; hueVar = 0.30;
    gloss = 0.16; shin = 18.0; relief = 0.85;
    // (a wall with real openings carries no painted ones: its p2 is the glow of the windows beside it)
    if (stories < 0.5) spill = flags;
    if (w.y > 0.0 && w.y < stories) {
      vec2 cell = floor(w);
      vec2 f = w - cell;
      bool ground = cell.y < 0.5;
      float r1 = hash21(cell * 1.31 + seed * 91.7);
      float r2 = hash21(cell * 2.17 + seed * 37.3 + 5.0);
      float r3 = hash21(cell * 3.71 + seed * 11.9 + 9.0);
      bool door = ground && !shop && !church && r2 < 0.26;
      vec2 hs = vec2(0.19, 0.27);
      vec2 ctr = vec2(0.5, 0.52);
      if (shop && ground) { hs = vec2(0.40, 0.31); ctr = vec2(0.5, 0.43); }
      if (door) { hs = vec2(0.17, 0.37); ctr = vec2(0.5, 0.37); }
      if (church) { hs = vec2(0.15, 0.36); ctr = vec2(0.5, 0.48); }
      vec2 c = (f - ctr) / hs;
      float wob = (vnoise(w * 5.0 + seed * 13.0) - 0.5) * 0.22;
      float bx = abs(c.x), by = abs(c.y);
      // doors and church windows have a round head
      if ((door || church) && c.y > 0.45) { bx = length(vec2(c.x, (c.y - 0.45) / 0.55)); by = bx; }
      float box = max(bx, by) + wob;
      float inside = smoothstep(1.0, 0.86, box);
      float trim = smoothstep(1.52, 1.38, box) * (1.0 - inside);
      float litOn = step(r1, litP * mix(0.35, 1.0, uAlive));
      if (shop && ground) litOn = step(r1, 0.92 * uAlive + 0.05);
      // shutters either side of ordinary windows
      if (!door && !shop && !church) {
        float sh = step(1.55, abs(c.x)) * step(abs(c.x), 2.42) * step(abs(c.y), 1.12 + wob);
        float sr = hash11(seed * 53.0 + 2.0);
        vec3 shCol = sr < 0.35 ? vec3(0.030, 0.150, 0.110) : sr < 0.65 ? vec3(0.030, 0.090, 0.260) : sr < 0.85 ? vec3(0.200, 0.045, 0.030) : vec3(0.020, 0.160, 0.190);
        base = mix(base, shCol, sh * step(hash11(seed * 7.0), 0.75));
      }
      vec3 trimCol = mix(base * 1.7 + 0.03, vec3(0.42, 0.38, 0.30), 0.4);
      base = mix(base, trimCol, trim * 0.85);
      if (door) {
        vec3 wood = mix(vec3(0.090, 0.040, 0.020), vec3(0.020, 0.070, 0.060), step(0.5, r3));
        base = mix(base, wood, inside);
      } else {
        // glass: dark when nobody is home, burning (and flickering a little) when someone is
        float mull = max(smoothstep(0.10, 0.03, abs(c.x)), smoothstep(0.09, 0.03, abs(c.y - 0.12)));
        if (shop && ground) mull = max(smoothstep(0.04, 0.01, abs(fract(c.x * 1.5 + 0.5) - 0.5)), smoothstep(0.06, 0.02, abs(c.y - 0.62)));
        vec3 warm = mix(vec3(1.00, 0.80, 0.32), vec3(1.00, 0.48, 0.11), r2);
        if (church) warm = mix(warm, vec3(0.55, 0.75, 1.0), 0.35 * step(0.5, r3));
        float flick = 1.0 + 0.07 * sin(uTime * (2.0 + 5.0 * r1) + r2 * 40.0) + 0.04 * sin(uTime * 11.0 * r3 + r1 * 9.0);
        float bright = (1.7 + 2.4 * r3) * (shop && ground ? 1.25 : 1.0) * flick;
        base = mix(base, vec3(0.012, 0.020, 0.050), inside);
        emis = warm * bright * inside * litOn * (1.0 - 0.72 * mull) * (0.80 + 0.35 * f.y);
        halo = litOn * (1.0 - inside) * exp(-max(box - 1.0, 0.0) * 2.3) * (shop && ground ? 1.5 : 1.0);
        gloss = mix(gloss, 0.9, inside * (1.0 - litOn));         // dark panes glint
      }
      // far away, a house is a mood of light rather than countable panes
      float farK = smoothstep(150.0, 300.0, vDist);
      emis = mix(emis, vec3(1.0, 0.62, 0.20) * (litP * 0.42) * uAlive, farK);
    }
  } else if (kind == 2.0) {
    // ── roofs: strokes run down the slope like courses of tile
    p = vec2(vUv.y + 0.06 * sin(vUv.x * 2.3 + seed * 30.0), vUv.x);
    size = vec2(0.66, 0.17);
    valVar = 0.75; hueVar = 0.40;
    accent = 0.10; accentCol = base * vec3(1.7, 1.5, 1.2) + 0.02;
    gloss = 0.5; shin = 22.0; relief = 1.0;
  } else if (kind == 3.0) {
    // ── cobbles: stubby dabs in every colour the lamps can find, slick as if after rain
    p = vData.z > 0.5 ? vUv.yx : vUv;
    p.y += 0.07 * sin(p.x * 1.9 + p.y * 0.7);
    size = vec2(0.34, 0.185);
    valVar = 0.85; hueVar = 0.9;
    accent = 0.16; accentCol = mix(vec3(0.30, 0.13, 0.26), vec3(0.10, 0.16, 0.34), step(0.5, hash21(floor(p * 3.0))));
    gloss = 0.62; shin = 40.0; relief = 0.95; spill = vData.w;
  } else if (kind == 4.0) {
    // ── a dirt road: long ochre and rose streaks
    p = vData.z > 0.5 ? vUv.yx : vUv;
    p.y += 0.22 * sin(p.x * 0.55 + p.y * 0.3);
    size = vec2(0.95, 0.15);
    valVar = 0.6; hueVar = 0.5;
    accent = 0.12; accentCol = vec3(0.32, 0.16, 0.20);
    gloss = 0.14; shin = 14.0; relief = 0.9; spill = vData.w;
  } else if (kind == 5.0 || kind == 13.0) {
    // ── grass: short curling strokes
    if (kind == 5.0 && vData.z > 0.5) {
      // (in the other canvases — portals/ — the strokes are turned this way and that by bending the page they
      // are laid on, a little, everywhere: turned about one far-off point, as the town's are, they wind into
      // rings round wherever that point happens to be)
      p = rot2(seed * 6.2832) * vUv;
      p += 1.3 * vec2(sin(p.y * 0.37 + 1.7 * sin(p.x * 0.11)), sin(p.x * 0.29 + 1.3 * sin(p.y * 0.13)));
    } else {
      float a = vnoise(vUv * 0.07 + seed) * 6.28;
      p = rot2(a) * vUv;
    }
    p.y += 0.25 * sin(p.x * 1.1);
    size = vec2(0.72, 0.125);
    valVar = 0.8; hueVar = 0.6;
    accent = 0.14; accentCol = vec3(0.16, 0.26, 0.05);
    gloss = 0.10; shin = 12.0; relief = 0.9; spill = vData.w;
  } else if (kind == 6.0) {
    // ── wheat: waves of gold
    if (vData.z > 0.0) {
      // (…laid as the grass of those canvases is: see above)
      p = rot2(0.5 + seed) * vUv;
      p += 1.6 * vec2(sin(p.y * 0.23 + 1.5 * sin(p.x * 0.07)), sin(p.x * 0.19 + 1.2 * sin(p.y * 0.09)));
    } else {
      float a = 0.5 + (vnoise(vUv * 0.03 + seed * 3.0) - 0.5) * 1.6;
      p = rot2(a) * vUv;
    }
    // (in the other canvases — portals/ — the wheat is in the wind, and vData.z says how much: the strokes run
    // along themselves and back in long gusts, and the swell they lie in travels. In the town it is 0.)
    p.x += vData.z * 0.30 * sin(uTime * 1.05 + vnoise(vUv * 0.06 + 2.0) * 9.0);
    p.y += 0.45 * sin(p.x * 0.6 + vnoise(vUv * 0.11) * 5.0 + vData.z * uTime * 0.6);
    size = vec2(1.15, 0.11);
    valVar = 0.75; hueVar = 0.45;
    accent = 0.10; accentCol = vec3(0.10, 0.20, 0.10);
    gloss = 0.16; shin = 14.0; relief = 1.0; spill = vData.w;
  } else if (kind == 7.0) {
    // ── flagstones of a square
    p = vUv;
    p.y += 0.05 * sin(p.x * 1.3);
    size = vec2(0.58, 0.30);
    valVar = 0.7; hueVar = 0.7;
    accent = 0.12; accentCol = vec3(0.26, 0.14, 0.24);
    gloss = 0.55; shin = 42.0; relief = 0.85; spill = vData.w;
  } else if (kind == 8.0) {
    // ── cypress: dark flames licking upward
    p = vec2(vUv.y + 0.6 * sin(vUv.x * 1.1 + vUv.y * 0.35), vUv.x + 0.35 * sin(vUv.y * 0.8 + seed * 20.0));
    size = vec2(1.15, 0.20);
    valVar = 1.0; hueVar = 0.5;
    accent = 0.07; accentCol = vec3(0.12, 0.07, 0.02);
    gloss = 0.14; shin = 10.0; relief = 1.2; rim = 0.35;
  } else if (kind == 9.0) {
    // ── olive and plane trees: curls, like the grove behind the village
    float a = vnoise(vUv * 0.9 + seed * 9.0) * 9.0;
    p = rot2(a) * vUv;
    size = vec2(0.52, 0.15);
    valVar = 1.0; hueVar = 0.7;
    accent = 0.20; accentCol = vec3(0.22, 0.32, 0.36);
    gloss = 0.16; shin = 10.0; relief = 1.2; rim = 0.3;
  } else if (kind == 11.0) {
    // ── dressed stone
    p = vUv;
    p.y += 0.03 * sin(p.x * 2.7);
    size = vec2(0.56, 0.15);
    valVar = 0.55; hueVar = 0.45;
    accent = 0.08; accentCol = vec3(0.30, 0.34, 0.40);
    gloss = 0.28; shin = 20.0; relief = 0.9;
  } else if (kind == 12.0) {
    // ── cloth / awnings: stripes
    p = vUv;
    size = vec2(0.40, 0.09);
    base = mix(base, vec3(0.62, 0.56, 0.42), step(0.5, fract(vUv.x * 1.6)) * 0.8);
    valVar = 0.4; hueVar = 0.2;
    gloss = 0.06; relief = 0.6;
  } else if (kind == 19.0) {
    // ── water by night (the other canvases: portals/): short level strokes laid side by side, every row of
    // them slipping along at a pace of its own — prussian blue, cobalt, and a green where the lamps get into it
    p = vUv;
    // (the rows slide past one another — some one way, some the other, never in step — and the whole lifts and
    // settles in a slow swell with a quicker chop on it)
    p.x += uTime * 0.11 + 0.75 * sin(p.y * 0.83 + uTime * 0.55) + 0.4 * sin(p.y * 2.7 - uTime * 0.8) + 0.18 * sin(p.y * 6.1 + uTime * 1.3);
    p.y += 0.10 * sin(p.x * 0.7 + uTime * 0.7) + 0.05 * sin(p.x * 2.1 - uTime * 1.15 + p.y * 0.4);
    size = vec2(0.92, 0.105);
    valVar = 1.0; hueVar = 0.5;
    accent = 0.15; accentCol = vec3(0.04, 0.26, 0.26);
    gloss = 0.85; shin = 46.0; relief = 0.9; spill = vData.w;
  } else if (kind == 20.0) {
    // ── a pale road between fields (the other canvases): long strokes of grey and lilac running with it, and
    // green and straw-yellow ones laid in among them
    p = vData.z > 0.5 ? vUv.yx : vUv;
    p.y += 0.3 * sin(p.x * 0.42 + p.y * 0.25);
    size = vec2(1.35, 0.14);
    valVar = 0.5; hueVar = 0.35;
    accent = 0.24; accentCol = mix(vec3(0.16, 0.36, 0.13), vec3(0.62, 0.50, 0.16), step(0.5, hash21(floor(p * vec2(0.8, 6.0)))));
    gloss = 0.16; shin = 14.0; relief = 0.9; spill = vData.w;
  } else if (kind == 16.0 || kind == 17.0) {
    // ── things set into a wall. uv runs 0..1 across the opening; its true size
    // in metres comes from how fast the surface moves under it.
    vec2 g = vUv;
    vec3 gpx = pdx, gpy = pdy;
    float gdet = uvx.x * uvy.y - uvy.x * uvx.y;
    float ginv = abs(gdet) > 1e-12 ? 1.0 / gdet : 0.0;
    vec3 gT = (gpx * uvy.y - gpy * uvx.y) * ginv;          // one opening-width, in space
    vec3 gB = (gpy * uvx.x - gpx * uvy.x) * ginv;          // one opening-height
    float gw = clamp(length(gT), 0.05, 12.0), gh = clamp(length(gB), 0.05, 12.0);
    float type = floor(vData.z + 0.5);
    if (kind == 17.0) {
      // ── joinery: louvred shutters, panelled doors, boarded doors
      vec2 q = g * vec2(gw, gh);                            // metres across the leaf
      float edge = min(min(q.x, gw - q.x), min(q.y, gh - q.y));
      float stile = smoothstep(0.075, 0.06, edge);          // the frame round the leaf
      if (type < 0.5) {
        float sl = fract(q.y / 0.058);
        float slat = mix(0.42, 1.12, smoothstep(0.0, 0.75, sl)) * (1.0 - 0.5 * smoothstep(0.86, 1.0, sl));
        float midRail = smoothstep(0.055, 0.04, abs(q.y - gh * 0.5));
        base *= mix(slat, 1.0, max(stile, midRail));
        p = vec2(q.x, q.y); size = vec2(0.22, 0.045);
      } else if (type < 1.5) {
        vec2 pg = vec2(q.x / gw * 2.0, q.y / gh * 3.0);
        vec2 pf = abs(fract(pg) - 0.5);
        float inset = smoothstep(0.40, 0.36, max(pf.x, pf.y * 1.0));
        float bevel = smoothstep(0.30, 0.36, max(pf.x, pf.y)) * inset;
        base *= mix(1.0, 0.80, inset) * (1.0 - 0.35 * bevel);
        base = mix(base, base * 1.18, stile * 0.5);
        // a brass knob
        base = mix(base, vec3(0.75, 0.52, 0.16), smoothstep(0.045, 0.03, length(q - vec2(gw - 0.13, gh * 0.46))));
        p = vec2(q.y, q.x); size = vec2(0.26, 0.05);
      } else {
        float bd = fract(q.x / 0.17);
        base *= 1.0 - 0.45 * smoothstep(0.10, 0.0, min(bd, 1.0 - bd));
        base *= 0.9 + 0.2 * hash11(floor(q.x / 0.17) + seed * 31.0);
        // ledges and strap hinges
        float ledge = max(smoothstep(0.07, 0.05, abs(q.y - gh * 0.2)), smoothstep(0.07, 0.05, abs(q.y - gh * 0.82)));
        base = mix(base, vec3(0.020, 0.020, 0.026), ledge * 0.85);
        p = vec2(q.y, q.x); size = vec2(0.30, 0.05);
      }
      valVar = 0.34; hueVar = 0.2;
      gloss = 0.30; shin = 20.0; relief = 0.6;
    } else {
      // ── a window: sash and glazing bars, curtains, and — when somebody is
      // home — the lit room itself, found by sending the view ray into a box
      float r1 = fract(vData.w);
      float r2 = hash11(r1 * 91.7 + seed * 13.0), r3 = hash11(r1 * 37.3 + seed * 71.0 + 3.0);
      float on = step(0.5, vData.w) * step(r1 * 0.97, mix(0.35, 1.0, uAlive));
      vec2 q = g * vec2(gw, gh);
      // which part of the quad is glass at all
      float hole = 1.0;
      vec2 panes = vec2(2.0, 3.0);
      float fr = 0.055;
      if (type > 0.5 && type < 1.5) { panes = vec2(max(1.0, floor(gw / 0.95)), 1.0); fr = 0.07; }
      else if (type < 2.5) panes = vec2(2.0, 4.0);
      else if (type < 3.5) {
        // a lancet: a pointed head
        panes = vec2(2.0, floor(gh / 0.55));
        float hy = max(q.y - (gh - gw * 0.95), 0.0) / (gw * 0.95);
        hole = step(abs(g.x - 0.5) * 2.0, 1.0 - hy * hy * 0.95);
        fr = 0.07;
      } else if (type < 4.5) panes = vec2(2.0, 2.0);
      else if (type < 5.5) {
        // a fanlight: half a wheel over the door
        vec2 c = vec2(q.x - gw * 0.5, q.y);
        float rr = min(gw * 0.5, gh * 1.02);
        hole = step(length(c), rr);
        float ang = atan(c.y, c.x);
        panes = vec2(1.0);
        float spoke = smoothstep(0.03, 0.02, abs(fract(ang / 0.5236 + 0.5) - 0.5) * 0.5236 * max(length(c), 0.05));
        hole *= 1.0 - max(spoke, smoothstep(0.035, 0.02, abs(length(c) - rr * 0.38)));
        fr = 0.045;
      } else {
        // a round window: a wheel of eight lights (a rose, a clock face)
        vec2 c = (g - 0.5) * vec2(gw, gh);
        float rr = min(gw, gh) * 0.5;
        float ang = atan(c.y, c.x);
        hole = step(length(c), rr * 0.97);
        float spoke = smoothstep(0.035, 0.022, abs(fract(ang / 0.7854 + 0.5) - 0.5) * 0.7854 * max(length(c), 0.05));
        hole *= 1.0 - max(spoke * step(rr * 0.25, length(c)), smoothstep(0.04, 0.025, abs(length(c) - rr * 0.25)));
        panes = vec2(1.0); fr = 0.0;
      }
      float edge = min(min(q.x, gw - q.x), min(q.y, gh - q.y));
      float frameM = 1.0 - smoothstep(fr * 0.8, fr, edge);
      vec2 pg = (q - fr) / (vec2(gw, gh) - 2.0 * fr) * panes;
      vec2 pd = (0.5 - abs(fract(pg) - 0.5)) * (vec2(gw, gh) - 2.0 * fr) / panes;   // metres to the nearest bar
      float bar = 1.0 - smoothstep(0.016, 0.024, min(pd.x + step(panes.x, 1.5) * 9.0, pd.y + step(panes.y, 1.5) * 9.0));
      // the two leaves of a casement meet in a thicker stile
      if (type < 0.5 || (type > 1.5 && type < 2.5)) bar = max(bar, 1.0 - smoothstep(0.028, 0.038, abs(q.x - gw * 0.5)));
      float wood = max(max(frameM, bar), 1.0 - hole);

      // the room
      vec3 Tn = gT / gw, Bn = gB / gh;
      vec3 rd = -V;
      vec3 dir = vec3(dot(rd, Tn), dot(rd, Bn), max(-dot(rd, N), 0.04));
      vec3 ro = vec3(q.x, q.y, 0.0);
      bool shopW = type > 0.5 && type < 1.5;
      bool tall = type > 1.5 && type < 2.5;
      float sideM = shopW ? 0.25 : 0.7 + 1.9 * r2;
      float xl = -sideM, xr = gw + sideM * (0.5 + r3);
      float yfl = shopW ? -0.5 : tall ? -0.03 : -0.95;
      float yc = gh + (shopW ? 0.25 : 0.55);
      float zb = shopW ? 1.5 + 0.9 * r3 : 2.6 + 2.4 * r3;
      float tx = dir.x > 0.0 ? (xr - ro.x) / dir.x : (xl - ro.x) / min(dir.x, -1e-4);
      float ty = dir.y > 0.0 ? (yc - ro.y) / dir.y : (yfl - ro.y) / min(dir.y, -1e-4);
      float tz = zb / dir.z;
      float tHit = min(tx, min(ty, tz));
      vec3 hp = ro + dir * tHit;
      vec3 paper = r2 < 0.3 ? vec3(0.66, 0.44, 0.18) : r2 < 0.55 ? vec3(0.58, 0.26, 0.20) : r2 < 0.8 ? vec3(0.38, 0.46, 0.30) : vec3(0.30, 0.40, 0.56);
      vec3 roomC;
      vec2 bwall = vec2((hp.x - xl) / (xr - xl), (hp.y - yfl) / (yc - yfl));
      if (tHit == ty) roomC = dir.y > 0.0 ? vec3(0.80, 0.70, 0.52) : vec3(0.30, 0.17, 0.08) * (0.8 + 0.4 * step(0.5, fract(hp.x * 3.0)));
      else if (tHit == tx) roomC = paper * 0.82 * (bwall.y < 0.3 ? 0.6 : 1.0);
      else {
        roomC = paper * (bwall.y < 0.3 ? 0.6 : 1.0);
        if (shopW) {
          // shelves of wares
          vec2 sc = bwall * vec2(floor(2.0 + (xr - xl) * 3.0), 4.0);
          float item = hash21(floor(sc) + seed * 91.0);
          vec2 sf = fract(sc);
          vec3 ware = item < 0.3 ? vec3(0.85, 0.30, 0.12) : item < 0.55 ? vec3(0.90, 0.75, 0.25) : item < 0.8 ? vec3(0.25, 0.50, 0.30) : vec3(0.30, 0.40, 0.75);
          float it = step(0.12, sf.x) * step(sf.x, 0.88) * step(0.06, sf.y) * step(sf.y, 0.45 + 0.4 * hash21(floor(sc) + 7.0));
          roomC = mix(roomC * 0.8, ware, it);
          roomC = mix(roomC, vec3(0.20, 0.11, 0.05), step(sf.y, 0.06));
        } else {
          // something on the far wall: a picture, a doorway
          float pic = step(abs(bwall.x - (0.28 + 0.44 * r1)), 0.10) * step(abs(bwall.y - 0.64), 0.11);
          roomC = mix(roomC, mix(vec3(0.10, 0.18, 0.40), vec3(0.85, 0.68, 0.22), step(0.5, fract(bwall.y * 11.0 + bwall.x * 7.0))), pic);
          float dr = step(abs(bwall.x - (0.80 - 0.56 * r3)), 0.085) * step(bwall.y, 0.74) * step(0.45, r1);
          roomC = mix(roomC, vec3(0.14, 0.08, 0.04), dr);
        }
      }
      // its lamp: hung from the ceiling, lighting the room from within
      vec3 lampP = vec3(mix(xl, xr, 0.32 + 0.36 * r1), yc - 0.6, zb * 0.5);
      float ld = length(hp - lampP);
      vec3 room = roomC * (0.30 + 2.6 / (1.0 + ld * ld * 0.6));
      float tl = clamp(dot(lampP - ro, dir) / dot(dir, dir), 0.0, tHit);
      float dl = length(ro + dir * tl - lampP);
      room += vec3(1.0, 0.86, 0.52) * exp(-dl * dl * 22.0) * 3.2;
      // somebody at home, crossing the room now and then
      if (r3 > 0.72 && !shopW) {
        float zs = zb * (0.28 + 0.35 * r2);
        vec3 sp = ro + dir * (zs / dir.z);
        float px = mix(xl + 0.4, xr - 0.4, 0.5 + 0.46 * sin(uTime * (0.07 + 0.08 * r1) + r1 * 40.0));
        vec2 f = vec2(sp.x - px, sp.y - yfl);
        float fig = step(length((f - vec2(0.0, 1.57)) / vec2(0.105, 0.125)), 1.0);
        fig = max(fig, step(abs(f.x), mix(0.16, 0.235, smoothstep(0.95, 1.38, f.y))) * step(f.y, 1.45));
        if (zs / dir.z < tHit) room = mix(room, vec3(0.05, 0.03, 0.025), fig);
      }
      // curtains, in the plane of the glass
      float cw = shopW ? 0.0 : r2 < 0.2 ? 0.52 : 0.08 + 0.24 * r3;
      float cur = (1.0 - smoothstep(cw - 0.012, cw, g.x)) + smoothstep(1.0 - cw, 1.0 - cw + 0.012, g.x);
      cur = min(cur, 1.0) * step(0.0005, cw);
      float fold = 0.70 + 0.30 * sin(q.x * 44.0 + sin(q.y * 4.0 + r1 * 9.0) * 1.6 + r1 * 30.0);
      vec3 curC = r1 < 0.4 ? vec3(0.95, 0.84, 0.62) : r1 < 0.7 ? vec3(0.82, 0.34, 0.20) : vec3(0.50, 0.64, 0.42);
      vec3 lightCol = mix(vec3(1.00, 0.78, 0.40), vec3(1.00, 0.58, 0.22), r2);
      if (type > 2.5 && type < 3.5) {
        // stained glass: lozenges of colour, lit from the nave
        vec2 lz = vec2(q.x + q.y, q.x - q.y) * 5.5;
        float hsh = hash21(floor(lz) + seed * 40.0);
        room = (hsh < 0.3 ? vec3(0.85, 0.20, 0.12) : hsh < 0.55 ? vec3(0.15, 0.35, 0.90) : hsh < 0.8 ? vec3(0.95, 0.75, 0.20) : vec3(0.20, 0.65, 0.40)) * 1.5;
        cur = 0.0; lightCol = vec3(1.0, 0.86, 0.62);
      } else if (type > 5.5 && r1 > 0.9) {
        // the clock face
        vec2 c = (g - 0.5) * 2.0;
        float ang = atan(c.x, c.y);
        float tick = smoothstep(0.035, 0.02, abs(fract(ang / 0.5236 + 0.5) - 0.5)) * step(0.72, length(c)) * step(length(c), 0.9);
        float h1 = smoothstep(0.05, 0.03, abs(c.x * 0.7071 + c.y * 0.7071)) * step(0.0, c.y - c.x) * step(length(c), 0.52);
        float h2 = smoothstep(0.04, 0.025, abs(c.x)) * step(0.0, c.y) * step(length(c), 0.74);
        room = mix(vec3(1.0, 0.94, 0.78) * 0.9, vec3(0.03), max(tick, max(h1, h2)));
        cur = 0.0; lightCol = vec3(1.0, 0.92, 0.74); wood = 1.0 - hole;
      }
      vec3 lit = mix(room, curC * fold * 1.15, cur * 0.93);
      float bright = (1.25 + 0.9 * r3) * (shopW ? 1.5 : 1.0) * (1.0 + 0.05 * sin(uTime * (2.0 + 5.0 * r1) + r2 * 40.0));
      // far off, the room melts back into a plain warm pane
      float farK = smoothstep(60.0, 150.0, vDist);
      lit = mix(lit, vec3(0.62, 0.52, 0.40) * (0.9 + 0.8 * r3), farK);
      emis = lit * lightCol * bright * on * (1.0 - wood);
      // dark glass keeps a ghost of its curtains and glints with the sky
      vec3 glass = mix(vec3(0.012, 0.020, 0.050), curC * 0.05, cur * 0.8);
      base = mix(glass, base, wood);
      gloss = mix(0.9, 0.25, wood); shin = mix(60.0, 20.0, wood);
      p = vec2(q.y, q.x); size = vec2(0.20, 0.045);
      valVar = 0.3; hueVar = 0.2; relief = mix(0.25, 0.6, wood);
      halo = 0.0;
    }
  } else if (kind == 14.0) {
    // ── figures (the rider, townsfolk): fine strokes that follow the form,
    // clean enough to read as a person, with the moon catching every edge
    p = vUv;
    size = vec2(0.105, 0.026) * clamp(vData.z, 0.3, 4.0);
    valVar = 0.26; hueVar = 0.14;
    gloss = 0.16; shin = 16.0; relief = 0.5; rim = 1.0;
#ifdef WALKER
    // townsfolk are met face to face: flesh and small things (fine strokes) are laid smooth and even,
    // and their cloth a little closer than a wall's — or a face reads as scales
    float skinK = smoothstep(0.9, 0.55, vData.z);
    valVar = mix(0.22, 0.10, skinK); hueVar = mix(0.12, 0.05, skinK);
    soft = mix(0.35, 0.9, skinK);
#endif
  } else {
    // small hard things (ironwork, the bicycle): finer strokes, quieter colour
    p = vUv;
    size = vec2(0.20, 0.05) * clamp(vData.z, 0.3, 4.0);
    valVar = 0.36; hueVar = 0.22;
    gloss = 0.45; shin = 30.0; relief = 0.5; rim = 0.4;
  }

  // ───────────── lay the dabs: three scales, overlapping, each a little askew
  // (a hand never lays two strokes parallel, and it is what stops walls reading as brickwork)
  p += (vec2(vnoise(p * (0.55 / size.x) + seed * 3.0), vnoise(p * (0.55 / size.x) + 7.3 + seed)) - 0.5) * size * vec2(0.9, 1.5);
  float lod = log2(max(vDist / uStrokeDist, 0.5));
  float l0 = floor(lod), lf = lod - l0;
  float cov1 = mix(0.34, 1.0, lf), cov2 = mix(0.0, 0.34, lf);
  relief *= mix(1.0, 0.45, smoothstep(50.0, 220.0, vDist));

  // The surface directions a step along / across the stroke corresponds to:
  // lets each dab be lit at its own centre and carry its own relief.
  vec2 jx = dFdx(p), jy = dFdy(p);
  float det = jx.x * jy.y - jy.x * jx.y;
  float inv = abs(det) > 1e-10 ? 1.0 / det : 0.0;
  vec3 Tu = (pdx * jy.y - pdy * jx.y) * inv;
  vec3 Tv = (pdy * jx.x - pdx * jy.x) * inv;
  float tl = dot(Tu, Tu) * dot(Tv, Tv);
  bool frame = tl > 1e-12 && tl < 1e12;

  vec3 dPix, sPix;
  shade(vPos, vWorld, N, N, V, shin, spill, dPix, sPix);
  vec3 under = mix(hueShift(base, -0.25) * 0.60, base * 0.94, soft) * dPix;

  // top-most strokes first; stop as soon as the surface is covered
  vec3 col = vec3(0.0);
  float alpha = 0.0;
  for (int k = 2; k >= 0; k--) {
    // every stroke scale ("level") has one fixed pattern in the world, so a
    // surface keeps its strokes as it moves through the distance bands
    float lev = l0 + float(k);
    float sc = exp2(lev);
    mat2 R = rot2((mod(lev, 3.0) - 1.0) * 0.19);
    vec2 pk = R * p + size * sc * 0.37 * mod(lev, 2.0);
    Dab d = dab(pk, size * sc, seed + lev * 0.37);
    float wgt = d.mask;
    if (k == 0) wgt *= 1.0 - smoothstep(0.72, 1.0, lf);                  // the finest scale bows out as the next takes over
    else wgt *= smoothstep(d.id2 - 0.04, d.id2 + 0.04, k == 1 ? cov1 : cov2);
    if (wgt < 0.003) continue;

    // where this dab's centre lies on the surface
    vec2 dp = (d.center - pk) * R;
    vec2 sxy = vec2(jy.y * dp.x - jy.x * dp.y, -jx.y * dp.x + jx.x * dp.y) * inv;
    vec3 dP = pdx * sxy.x + pdy * sxy.y;
    float lim = size.x * sc * 1.5;
    float dl = length(dP);
    if (dl > lim) dP *= lim / dl;

    // the ridge of paint: rounded across, falling away at the ends, furrowed by the bristles
    vec3 Nb = N;
    if (frame) {
      vec3 along = normalize(Tu * R[0][0] + Tv * R[1][0]);
      vec3 across = normalize(Tu * R[0][1] + Tv * R[1][1]);
      float furrow = sin(d.across * 7.0 + d.id * 40.0);
      Nb = normalize(N + (across * (d.across * 0.62 + furrow * 0.20) + along * ((d.along - 0.5) * 0.55)) * relief);
    }

    vec3 dDab, sDab;
    shade(vPos + dP, vWorld + dP, N, Nb, V, shin, spill, dDab, sDab);
    // partly its own light (pools break into strokes), partly the spot's (they still fall off smoothly)
    float own = k == 0 ? 0.50 : k == 1 ? 0.36 : 0.24;
    vec3 L = mix(dPix, dDab, own);

    vec3 a = base * (1.0 + (d.id - 0.5) * valVar);
    a = hueShift(a, (d.id2 - 0.5) * hueVar);
    if (d.id2 < accent) a = mix(a, accentCol, 0.65);
    // cel: collapse each stroke's random value/hue wobble toward the surface's
    // own colour. The direction field and every kind above stay intact — only
    // the paint loses its oil-paint scatter and reads as a flat cel fill.
    if (uCel > 0.001) {
      a = mix(a, base, uCel * 0.85);
      if (d.id2 < accent) a = mix(a, accentCol, 0.65 * uCel);
    }
    // in lamplight colours run hot; in shadow they run to violet and blue
    float warmth = clamp(dot(L, vec3(0.5, 0.2, -0.6)), 0.0, 1.0);
    a = mix(a, a * vec3(1.22, 1.03, 0.78) + vec3(0.02, 0.0, 0.0), warmth * (0.4 + 0.6 * d.id));
    a = max(a, vec3(0.0));
    float bristle = vnoise(vec2(d.along * 3.0 + d.id * 17.0, d.across * 3.2 + d.id * 5.0));
    vec3 c = a * L * (0.88 + 0.22 * bristle) + sDab * gloss * (0.35 + 0.9 * d.id) * (0.35 + a * 2.2);
    // cel: drop the bristle grain and the random per-stroke glint -> a clean fill
    if (uCel > 0.001) {
      vec3 flatC = a * L + sDab * gloss * 0.35;
      c = mix(c, flatC, uCel);
    }
    // ===== 三种水墨：每笔在材质层就上色（不是在油画上抽色）=================
    // 方向场/三尺度/光照 L 全保留，只把每笔的"颜色"按画法重映射；鬃毛噪声当干湿，
    // 干笔飞白露纸色。后处理 ao 此时只做统一色调+纸纹，不再抹掉这里画的颜色。
    if (uInk > 0.001) {
      // 关键：水墨材质是"渲染"不是"擦除"——笔触要连成片，靠色相和浓淡区分，不能白底黑斑。
      // 所以笔触色 = 原色 a 朝水墨调色板靠拢，保留明暗 L（不压成黑白档），飞白只留极个别。
      float wet = 0.94 + 0.12 * bristle;                 // 干湿极轻微，只做笔意不做黑白碎斑
      float dry = smoothstep(0.86, 0.98, bristle);       // 飞白：极少数笔锋
      float aL = dot(a, vec3(0.2126, 0.7152, 0.0722));
      vec3 inkStroke;
      if (uInkMode == 1) {
        // ink1 彩墨写意：原色为主(72%)，朝暖纸调靠 28%，保留粉树/红顶/蓝墙色相。
        vec3 warmTint = mix(a, uInkPaper, 0.28);
        inkStroke = warmTint * L * wet;
      } else if (uInkMode == 2) {
        // ink2 卷轴淡墨：去色到宣纸暖墨，低对比古朴；按亮度铺色，连成片。
        vec3 tonal = mix(vec3(0.22), uInkPaper, clamp(aL * 0.9 + 0.08, 0.0, 1.0));
        inkStroke = mix(tonal, a, 0.08) * L * wet;
      } else {
        // ink3 千里江山：把原色按亮度重映射到石青/石绿/金，仍是连续的渲染不是分档。
        vec3 mineral = aL < 0.45 ? mix(uInkSkyCool, uInkStone, smoothstep(0.0, 0.45, aL))
                     : mix(uInkStone, mix(uInkFoliage, uInkPaper, 0.45), smoothstep(0.45, 1.0, aL));
        inkStroke = mix(a, mineral, 0.72) * L * wet;
      }
      inkStroke = mix(inkStroke, uInkPaper * 0.92, dry * 0.12);  // 飞白极克制
      c = mix(c, inkStroke, uInk);
    }

    col += (1.0 - alpha) * wgt * c;
    alpha += (1.0 - alpha) * wgt;
    if (alpha > 0.985) break;
  }
  // 水墨：笔触缝隙要用物体本色(base)的水墨版填，和笔触连成一片渲染，
  // 不能露油画暗底也不能露纯纸白——否则就是白底黑斑的"擦除画"。留白交给天空/雾/远山。
  if (uInk > 0.001) {
    vec3 baseWash = uInkMode == 1 ? mix(base, uInkPaper, 0.24)
                  : uInkMode == 2 ? mix(vec3(0.26), uInkPaper, dot(base, vec3(0.2126, 0.7152, 0.0722)) * 0.8)
                  : mix(base, mix(uInkStone, uInkFoliage, 0.5), 0.5);
    under = mix(under, baseWash * 0.92, 0.85);
  }
  col += (1.0 - alpha) * under;

  // the moon finds the edge of every rounded thing
  if (rim > 0.0) {
    float r = pow(1.0 - max(dot(N, V), 0.0), 2.6);
    col += (uMoonCol * (0.35 + 0.65 * max(dot(N, uMoonDir) * 0.5 + 0.5, 0.0)) + uAmbSky) * (r * rim * 0.9) * (base + 0.08);
  }

  // lit windows spill onto the wall around them and burn through the paint
  col += base * uWarmCol * halo * 1.6 * uLamp;
  vec3 e = emis * uLamp;

  // the village of the opening frame wakes with the painting
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = max(vec3(0.0), mix(vec3(l), col, mix(0.78, 1.06, uAlive)));

  // cel: THIS is what turns thick paint into a flat cel fill. Quantize the
  // finished per-pixel colour into 3 hard bands and pull every stroke toward
  // one flat tone per band. The direction field / surface kind still decide
  // where the strokes lie, but their oil-paint colour scatter is gone.
  if (uCel > 0.001) {
    float cl = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float qc = floor(clamp(cl, 0.0, 1.0) * 3.0 + 0.5) / 3.0;
    qc = max(qc, 0.10);
    // keep the surface's own hue/saturation, snap only its brightness to the band.
    // (mixing toward grey vec3(qc) here is what made the whole town look washed-out.)
    vec3 celFlat = col * (qc / max(cl, 1e-4));
    col = mix(col, celFlat, uCel);
  }

  float fogF = pow(smoothstep(uFogRange.x, uFogRange.y, vDist), 1.5);
  // cel: 3-step depth haze instead of a continuous wash (distant things fade in flat tiers)
  float fogC = fogF;
  if (uCel > 0.001) {
    float stepF = floor(clamp(fogF, 0.0, 1.0) * 3.0 + 0.5) / 3.0;
    fogC = mix(fogF, stepF, uCel);
  }
  // 水墨：主体雾褪向纸色（计白当黑），远处一片留白——三种水墨留白的主来源。
  if (uInk > 0.001) {
    vec3 mist = uInkMode == 1 ? uInkPaper : uInkMode == 2 ? uInkPaper * 0.96 : uInkSkyWarm * 0.92;
    col = mix(col, mist, fogC * 0.95);
  } else {
    col = mix(col, uFogColor, fogC * 0.97);
  }
  col += e * (1.0 - fogF * 0.86);
  gl_FragColor = vec4(col, 1.0);
}
`;

export { STYLE, applyStyle, withStyle, INK_FUNCS, la, ua, da, fa, pa, ma, ha, ga, _a, va, ya, ba, xa, Sa, Ca, wa, Ta, Ea, Da, Oa, ka, Aa, ja, Ma, Na, Pa, Fa, Ia, La, Ra, za, Ba, Va, Ha, Ua, Wa, Ga, Ka, qa, Ja, Ya, Xa, Za, Qa, $a, eo, to, no, ro, io, ao, oo, so, co, lo };



