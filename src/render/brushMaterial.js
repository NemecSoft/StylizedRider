/**
 * render/brushMaterial —— 把几何变成"油画笔触"的那一层材质。
 *
 * 游戏的画面不是贴图，是每帧算出来的笔触：顶点带着 surface kind（墙面/屋顶/石板/麦田…），
 * 片元着色器按 kind 决定笔触的长短、方向、堆叠层次和受光方式。
 *
 * 这里负责组装 ShaderMaterial：注入 surface 表、光照 uniform、雾、调色板，
 * 以及把几何的 aData / aLamp 属性接上。真正的 GLSL 在 shaders/brush.js。
 *
 * 颜色进管线前就转成线性（srgbToLinear），否则笔触层次会糊成一片——这是最容易忽略的一步。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 15182–15236 行（已把 three 的压缩名还原）。
 */


import { ShaderMaterial, Vector4 } from "../../vendor/three.module.js";
import { co, lo } from "../lib/core.js";

function uo(e, { dynamic: t = !1, walker: n = !1 } = {}) {
  let r = {
      uTime: e.uTime,
      uBend: e.uBend,
      uBendCenter: e.uBendCenter,
      uStrokeDist: e.uStrokeDist,
      uGlow: e.uGlow,
      uLamp: e.uLamp,
      uAlive: e.uAlive,
      uDay: e.uDay,
      uDusk: e.uDusk,
      uFogColor: e.uFogColor,
      uFogRange: e.uFogRange,
      uMoonDir: e.uMoonDir,
      uMoonCol: e.uMoonCol,
      uAmbSky: e.uAmbSky,
      uAmbGround: e.uAmbGround,
      uWarmCol: e.uWarmCol,
      uHeadPos: e.uHeadPos,
      uHeadDir: e.uHeadDir,
      uHeadPower: e.uHeadPower,
      // 风格管理器：所有风格 uniform 共享 STYLE 单例的引用（e 就是 pu）。
      uStyle: e.uStyle, uStyleMix: e.uStyleMix, uCel: e.uCel, uInk: e.uInk, uInkMode: e.uInkMode,
      uInkPaper: e.uInkPaper, uInkCinnabar: e.uInkCinnabar, uInkLevels: e.uInkLevels,
      uInkSkyWarm: e.uInkSkyWarm, uInkSkyCool: e.uInkSkyCool, uInkStone: e.uInkStone, uInkFoliage: e.uInkFoliage,
      uInkGold: e.uInkGold, uInkGlow: e.uInkGlow,
      uInkGrain: e.uInkGrain, uInkBleed: e.uInkBleed,
      tCanvas: e.tCanvas,
    },
    i = {};
  return (
    t && ((r.uDynLamp = { value: new Vector4(0, -999, 0, 0) }), (i.DYNAMIC = 1)),
    n && ((i.WALKER = 1), (r.uHold = { value: new Vector4(0, 0, 0, 0) })),
    new ShaderMaterial({ vertexShader: co, fragmentShader: lo, uniforms: r, defines: i, side: 2 })
  );
}

function fo(e) {
  return new ShaderMaterial({
    vertexShader: `
      uniform float uBend;
      uniform vec3 uBendCenter;
      varying float vDist;
      invariant gl_Position;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 dxz = wp.xz - uBendCenter.xz;
        wp.y += uBend * dot(dxz, dxz);
        vec4 mv = viewMatrix * wp;
        vDist = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec2 uFogRange;
      varying float vDist;
      void main() {
        if (vDist > uFogRange.y + 4.0) discard;
        gl_FragColor = vec4(0.0);
      }`,
    uniforms: { uBend: e.uBend, uBendCenter: e.uBendCenter, uFogRange: e.uFogRange },
    side: 2,
    colorWrite: !1,
  });
}

export { uo, fo };
