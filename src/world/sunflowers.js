/**
 * world/sunflowers —— 白天路上长的向日葵。
 *
 * 为什么单独一个材质：光球是**加色发光**的方片（shaders/brush.js 的 glow 材质），
 * 向日葵是**不透明**的实体——花瓣要有厚度、要有背光的暗面，加色混合做不到。
 *
 * 画法沿用原作的厚涂：每株两个方片，
 *   · 茎：一个绕 Y 轴朝向相机的竖条，片元里用噪声刷出短促的纵向笔触；
 *   · 花盘：一个朝向相机的方片，片元里按 17 瓣算出一圈花瓣 + 中间的籽盘，
 *     花瓣上再叠一层顺着花瓣方向的笔触噪声，边缘用噪声咬掉一点，像没干透的颜料。
 * 几何是每帧重写的（位置跟着玩家走的 5×5 格），所以花盘永远正对镜头。
 *
 * 光照只接共享 uniforms（天光 / 主光 / 雾），不自己造一套：
 * 白天亮、夜里暗、黄昏偏暖，跟房子和地面是同一套光。
 */

import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, ShaderMaterial } from "../../vendor/three.module.js";

const VERT = `
attribute vec2 aCorner;
attribute vec4 aInfo;      // halfW, halfH, kind (0 茎 / 1 花盘), seed
uniform float uBend;
uniform vec3 uBendCenter;
uniform vec2 uFogRange;
uniform float uTime;
varying vec2 vCorner;
varying vec3 vInfo;        // kind, seed, dist
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vec2 dxz = wp.xz - uBendCenter.xz;
  wp.y += uBend * dot(dxz, dxz);
  vec3 toCam = cameraPosition - wp.xyz;
  // 绕 Y 轴朝向相机：茎永远是竖的，花盘永远正对镜头。
  vec3 right = normalize(vec3(toCam.z, 0.0, -toCam.x) + vec3(1e-5, 0.0, 0.0));
  float kind = aInfo.z;
  float sway = sin(uTime * 1.3 + aInfo.w * 21.0) * 0.05 + sin(uTime * 2.1 + aInfo.w * 7.0) * 0.02;
  float weight = kind > 0.5 ? 1.0 : (aCorner.y * 0.5 + 0.5);
  vec3 p = wp.xyz + right * (aCorner.x * aInfo.x) + vec3(0.0, aCorner.y * aInfo.y, 0.0);
  p.x += sway * weight;
  p.z += sway * 0.6 * weight;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vCorner = aCorner;
  vInfo = vec3(kind, aInfo.w, max(-mv.z, 0.0));
  gl_Position = projectionMatrix * mv;
}
`;

const FRAG = `
precision highp float;
uniform float uTime;
uniform float uAlive;
uniform vec3 uFogColor;
uniform vec2 uFogRange;
uniform vec3 uAmbSky;
uniform vec3 uAmbGround;
uniform vec3 uMoonCol;
uniform vec3 uWarmCol;
varying vec2 vCorner;
varying vec3 vInfo;

float hash21(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
             mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  float kind = vInfo.x;
  float seed = vInfo.y;
  float dist = vInfo.z;
  vec3 col;
  if (kind < 0.5) {
    // —— 茎：微微弯的一根绿杆，短促的纵向笔触 ——
    float y = vCorner.y * 0.5 + 0.5;
    float bend = sin(y * 2.4 + seed * 12.0) * 0.20;
    float w = 0.26 + 0.22 * y;
    float d = abs(vCorner.x - bend) / w;
    if (d > 1.0) discard;
    float n = vnoise(vec2(vCorner.x * 9.0 + seed * 31.0, y * 24.0));
    col = mix(vec3(0.085, 0.215, 0.070), vec3(0.250, 0.470, 0.150), n);
    col *= 0.80 + 0.40 * smoothstep(1.0, 0.15, d);
  } else {
    // —— 花盘：17 瓣一圈 + 中间籽盘，花瓣上叠顺着花瓣走的笔触 ——
    vec2 p = vCorner;
    float r = length(p);
    float th = atan(p.y, p.x);
    float petals = 17.0;
    float wob = vnoise(vec2(th * 3.0 + seed * 9.0, 1.7)) * 0.16;
    float a = (th / 6.28318531 + 0.5) * petals + seed * 5.0;
    float blade = 1.0 - abs(fract(a) - 0.5) * 2.0;        // 0 在瓣缝，1 在瓣脊
    float reach = mix(0.50, 1.0, pow(blade, 0.75)) - wob;   // 花瓣尖的半径
    if (r > reach) discard;
    vec3 petal = mix(vec3(1.00, 0.60, 0.05), vec3(1.05, 0.86, 0.17), smoothstep(0.35, 0.95, r));
    petal = mix(petal, vec3(0.84, 0.33, 0.03), smoothstep(0.55, 0.0, blade) * 0.55);
    petal *= 0.82 + 0.30 * vnoise(vec2(th * 9.0, r * 14.0 + seed * 3.0));
    float disc = 0.42;
    if (r < disc) {
      float rr = r / disc;
      vec3 seedC = mix(vec3(0.220, 0.110, 0.035), vec3(0.540, 0.290, 0.075), smoothstep(0.2, 1.0, rr));
      float dots = vnoise(p * 16.0 + seed * 7.0);
      seedC = mix(seedC, vec3(0.090, 0.045, 0.020), smoothstep(0.62, 0.9, dots) * 0.6);
      petal = mix(seedC, petal, smoothstep(disc - 0.03, disc + 0.02, r));
    }
    col = petal;
  }
  // 光：天光 + 主光（白天是太阳，夜里是月亮），黄昏会被 applyTod 染暖。
  vec3 light = uAmbSky * 1.05 + uAmbGround * 0.45 + uMoonCol * 0.55 + uWarmCol * 0.10;
  col *= light * mix(0.55, 1.0, uAlive);
  float fog = pow(smoothstep(uFogRange.x, uFogRange.y, dist), 1.5);
  col = mix(col, uFogColor, fog * 0.97);
  gl_FragColor = vec4(col, 1.0);
}
`;

const CAP = 512;

export function createSunflowers(shared) {
  const geo = new BufferGeometry();
  const pos = new Float32Array(CAP * 8 * 3);
  const corner = new Float32Array(CAP * 8 * 2);
  const info = new Float32Array(CAP * 8 * 4);
  const idx = new Uint16Array(CAP * 12);
  for (let i = 0; i < CAP; i++) {
    for (let q = 0; q < 2; q++) {
      const v = i * 8 + q * 4;
      for (let c = 0; c < 4; c++) {
        const k = v + c;
        corner[k * 2] = c === 0 || c === 3 ? -1 : 1;
        corner[k * 2 + 1] = c < 2 ? -1 : 1;
      }
      const o = i * 12 + q * 6;
      idx[o] = v;
      idx[o + 1] = v + 1;
      idx[o + 2] = v + 2;
      idx[o + 3] = v;
      idx[o + 4] = v + 2;
      idx[o + 5] = v + 3;
    }
  }
  const aPos = new BufferAttribute(pos, 3);
  const aInfo = new BufferAttribute(info, 4);
  aPos.setUsage(DynamicDrawUsage);
  aInfo.setUsage(DynamicDrawUsage);
  geo.setAttribute("position", aPos);
  geo.setAttribute("aCorner", new BufferAttribute(corner, 2));
  geo.setAttribute("aInfo", aInfo);
  geo.setIndex(new BufferAttribute(idx, 1));

  const mat = new ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      uTime: shared.uTime,
      uBend: shared.uBend,
      uBendCenter: shared.uBendCenter,
      uAlive: shared.uAlive,
      uFogColor: shared.uFogColor,
      uFogRange: shared.uFogRange,
      uAmbSky: shared.uAmbSky,
      uAmbGround: shared.uAmbGround,
      uMoonCol: shared.uMoonCol,
      uWarmCol: shared.uWarmCol,
    },
  });

  const mesh = new Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 61;

  let n = 0;

  return {
    mesh,
    /** 每帧开始：原点放在骑手脚下，和光球场一样用相对坐标。 */
    begin(wx, wz) {
      n = 0;
      mesh.position.set(wx, 0, wz);
    },
    /**
     * 放一株。x/z 是相对原点的坐标，y 是**花盘中心**的高度，ground 是根部高度。
     * 大小由 phase 派生一点，每株不完全一样。
     */
    add(x, y, z, ground, phase) {
      if (n >= CAP) return;
      const i = n++;
      const s = 0.9 + 0.25 * ((phase * 7.31) % 1);
      const stemH = (y - ground) * 0.5;
      for (let q = 0; q < 2; q++) {
        const stem = q === 0;
        const py = stem ? ground + stemH : y;
        const hw = stem ? 0.20 * s : 0.46 * s;
        const hh = stem ? stemH : 0.46 * s;
        const kind = stem ? 0 : 1;
        for (let c = 0; c < 4; c++) {
          const v = i * 8 + q * 4 + c;
          pos[v * 3] = x;
          pos[v * 3 + 1] = py;
          pos[v * 3 + 2] = z;
          info[v * 4] = hw;
          info[v * 4 + 1] = hh;
          info[v * 4 + 2] = kind;
          info[v * 4 + 3] = phase;
        }
      }
    },
    end() {
      geo.setDrawRange(0, n * 12);
      // 只传"这一帧真正用到的顶点"，别把 512 株的容量整块推上显存：
      // 整块上传每帧都是一次驱动同步，正是那种"JS 没花时间但帧还是长了"的来源。
      const nv = n * 8;
      if (nv > 0) {
        if (aPos.clearUpdateRanges) aPos.clearUpdateRanges();
        if (aInfo.clearUpdateRanges) aInfo.clearUpdateRanges();
        aPos.addUpdateRange(0, nv * 3);
        aInfo.addUpdateRange(0, nv * 4);
        aPos.needsUpdate = true;
        aInfo.needsUpdate = true;
      }
    },
    get count() {
      return n;
    },
  };
}
