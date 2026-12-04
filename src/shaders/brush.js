/**
 * shaders/brush —— 笔触的 GLSL。画面的灵魂在这里，不在几何里。
 *
 * 顶点着色器：把每个顶点连同它的 surface kind、随机种子、受光信息一起送下去，
 *   并按到相机的距离做三档 LOD（近处笔触长、远处合并成一笔）。
 * 片元着色器：按 kind 决定笔触的方向场（屋顶顺着坡、麦田竖着长、石板沿街铺），
 *   在笔触空间里画出一根一根的堆叠，再用噪声切出梵高那种断续的边缘。
 *
 * 光照是逐笔算的：每根笔触有自己的脊法线，所以能看出厚涂的立体感。
 * 雾不是混一个颜色，是按距离往地平线的调色板上靠。
 *
 * **改这里的风险**：一个数字动错，整幅画的质感就塌了，而报错是没有的——
 * 只能靠截图对比（cmp.mjs）确认。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 15237–15361 行（已把 three 的压缩名还原）。
 */


import { ShaderMaterial } from "../../vendor/three.module.js";
import { ua, STYLE } from "../lib/core.js";

var po = `
attribute vec2 aCorner;
attribute vec4 aGlow;      // size (m), seed, kind, intensity
attribute vec3 color;
uniform float uBend;
uniform vec3 uBendCenter;
uniform float uPixel;      // world size of one pixel at unit distance
uniform vec2 uFogRange;
uniform float uTime;
varying vec2 vCorner;
varying vec3 vColor;
varying vec3 vInfo;        // seed, kind, intensity
void main() {
  vec3 pos = position;
  float size = aGlow.x;
  float kind = aGlow.z;
  float life = 1.0;
  if (kind > 5.5) {
    // smoke: each puff rises from its chimney, leans with the wind, swells and thins
    float t = fract(uTime * 0.085 + aGlow.y);
    pos.y += t * 9.0;
    pos.x += t * t * 4.0 + sin(t * 9.0 + aGlow.y * 20.0) * 0.5;
    pos.z += sin(t * 6.0 + aGlow.y * 9.0) * 0.6;
    size *= 0.5 + t * 1.8;
    life = sin(t * 3.14159) * (1.0 - t * 0.4);
  }
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  vec2 dxz = wp.xz - uBendCenter.xz;
  wp.y += uBend * dot(dxz, dxz);
  vec4 mv = viewMatrix * wp;
  float dist = max(-mv.z, 0.1);
  // never smaller than a couple of pixels: far lights stay steady points
  float minSize = uPixel * dist * 2.2;
  float k = max(size, minSize);
  float dim = (size * size) / (k * k);
  mv.xy += aCorner * k;
  float fogF = pow(smoothstep(uFogRange.x, uFogRange.y, dist), 1.5);
  float inten = aGlow.w * mix(1.0, 0.30, fogF) * mix(dim, 1.0, 0.35) * step(dist, uFogRange.y + 4.0) * life;
  // far-window lights only take over once the painted panes are too small to read
  if (kind > 0.5 && kind < 1.5) inten *= smoothstep(110.0, 240.0, dist);
  // the guiding star is never dimmed by distance
  if (kind > 3.5 && kind < 4.5) inten = aGlow.w;
  vCorner = aCorner;
  vColor = color;
  vInfo = vec3(aGlow.y, kind, inten);
  gl_Position = projectionMatrix * mv;
}
`,
  mo = `
precision highp float;
uniform float uTime;
uniform float uGlow;
uniform float uLamp;
uniform float uAlive;
// 风格管理器：glow 第一次接入风格（赛璐璐盲区）。水墨下暖光源转朱砂、炊烟转淡墨。
uniform float uInk;
uniform int uInkMode;
uniform vec3 uInkCinnabar;
uniform vec3 uInkPaper;
varying vec2 vCorner;
varying vec3 vColor;
varying vec3 vInfo;
${ua}
const float TAU = 6.28318531;
void main() {
  float r = length(vCorner);
  if (r > 1.0) discard;
  float seed = vInfo.x, kind = vInfo.y;
  float a = 0.0;
  if (kind < 0.5) {
    // a lantern: hot heart, then a little star-halo of dashes, like the ones overhead
    float core = exp(-r * r * 26.0) * 1.6;
    float th = atan(vCorner.y, vCorner.x);
    float ring = floor(r * 5.0);
    float n = max(5.0, floor((ring + 0.5) * 4.4));
    float x = (th / TAU + 0.5) * n + hash11(ring + seed * 7.0) * 5.0 + uTime * 0.05 * (1.0 + ring * 0.3) * (seed > 0.5 ? 1.0 : -1.0);
    float fx = fract(x), fy = fract(r * 5.0);
    float dash = smoothstep(0.5, 0.30, abs(fx - 0.5)) * smoothstep(0.5, 0.22, abs(fy - 0.5));
    float fall = pow(max(1.0 - r, 0.0), 2.2);
    a = core + dash * fall * 0.55 * step(0.5, ring) + fall * 0.10;
  } else if (kind < 1.5 || (kind > 2.5 && kind < 3.5)) {
    // a far window, a festive bulb, a spark: just a soft point
    a = exp(-r * r * 5.0) - 0.0067;
  } else if (kind < 2.5) {
    // a stray star: pulsing, with turning rays
    float th = atan(vCorner.y, vCorner.x);
    float rays = pow(abs(cos(th * 2.0 + uTime * 0.6 + seed * 6.0)), 14.0);
    float pulse = 0.8 + 0.2 * sin(uTime * 3.0 + seed * 20.0);
    a = (exp(-r * r * 30.0) * 2.0 + rays * pow(max(1.0 - r, 0.0), 3.0) * 0.8 + pow(max(1.0 - r, 0.0), 3.0) * 0.25) * pulse;
  } else if (kind < 4.5) {
    // the guiding star over the steeple: a hot heart, four long rays, four
    // short ones, and haloes breathing outward like the stars on the canvas
    float th = atan(vCorner.y, vCorner.x);
    float fall = max(1.0 - r, 0.0);
    float rays = pow(abs(cos(th * 2.0)), 70.0) * pow(fall, 1.4);
    float rays2 = pow(abs(cos(th * 2.0 + 1.5708)), 110.0) * pow(max(1.0 - r * 1.9, 0.0), 2.0) * 0.6;
    rays2 += pow(abs(cos(th * 2.0 + 0.7854)), 90.0) * pow(max(1.0 - r * 2.4, 0.0), 2.0) * 0.5;
    float core = exp(-r * r * 120.0) * 3.0 + exp(-r * r * 16.0) * 0.55;
    float ring = smoothstep(0.5, 0.15, abs(fract(r * 5.0 - uTime * 0.22) - 0.5)) * pow(fall, 2.6) * 0.30;
    a = core + rays + rays2 + ring;
  } else if (kind < 5.5) {
    // a trail orb: a small sun with a breathing ring
    float ring = smoothstep(0.09, 0.0, abs(r - 0.60 - 0.06 * sin(uTime * 3.0 + seed * 9.0))) * 0.30;
    a = exp(-r * r * 20.0) * 1.7 + exp(-r * r * 4.0) * 0.30 + ring;
  } else {
    // smoke: a curl of pale strokes
    float th = atan(vCorner.y, vCorner.x);
    float curl = 0.5 + 0.5 * sin(th * 2.0 + r * 9.0 - uTime * 0.7 + seed * 30.0);
    a = pow(max(1.0 - r, 0.0), 1.6) * (0.35 + 0.65 * curl);
  }
  vec3 tint = vColor;
  if (uInk > 0.001) {
    // 暖光源（灯笼0/远窗1/导向星4）是点睛色；游星2/火花3/拖尾5 是冷点；炊烟6 是淡墨。
    bool warmLight = kind < 1.5 || (kind > 3.5 && kind < 4.5);
    vec3 accent;
    if (uInkMode == 2) accent = mix(vec3(0.42), uInkCinnabar, 0.15);       // ink2 卷轴：几乎纯淡墨，朱砂极淡
    else if (uInkMode == 3) accent = vec3(1.0, 0.72, 0.28) * 0.72;         // ink3 千里江山：金色光点
    else accent = uInkCinnabar;                                            // ink1 彩墨：朱砂点睛
    if (warmLight) tint = accent;
    else if (kind > 5.5) tint = uInkPaper * 0.62;                          // 炊烟：淡墨
    else tint = mix(vec3(0.55), uInkPaper, uInkMode == 2 ? 0.30 : 0.5);    // 冷点：淡墨白点
  }
  // 灯笼(0)/远窗(1) 跟房屋的灯一起灭；游星、导向星、火花、拖尾、炊烟不受影响。
  float lampK = kind < 1.5 ? uLamp : uGlow;
  gl_FragColor = vec4(tint * a * vInfo.z * lampK * mix(0.25, 1.0, uAlive), 1.0);
}
`;

function ho(e) {
  return new ShaderMaterial({
    vertexShader: po,
    fragmentShader: mo,
    uniforms: {
      uTime: e.uTime,
      uBend: e.uBend,
      uBendCenter: e.uBendCenter,
      uPixel: e.uPixel,
      uFogRange: e.uFogRange,
      uGlow: e.uGlow,
      uLamp: e.uLamp,
      uAlive: e.uAlive,
      // 风格管理器：共享 STYLE 单例引用，水墨让灯笼/星变朱砂（G 行覆盖）。
      uInk: STYLE.uInk,
      uInkMode: STYLE.uInkMode,
      uInkCinnabar: STYLE.uInkCinnabar,
      uInkPaper: STYLE.uInkPaper,
    },
    blending: 2,
    depthWrite: !1,
    transparent: !0,
  });
}

export { po, mo, ho };
