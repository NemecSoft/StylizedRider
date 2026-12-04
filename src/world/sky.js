/**
 * world/sky —— 天空：半球 + 远山山脊 + 星星 + 云，全是笔触，没有一张贴图。
 *
 * 两个同心半球（layer 0/1），每个顶点带一个"山脊高度"和一个"方位角"，
 * 片元着色器按这两个值画漩涡和远山的轮廓线。山脊高度来自 lib/core 的 Ia()，
 * 那条函数依赖 Ka.camY（相机高度）——camY 缺了整片天空就是 NaN。
 *
 * 星星是有周期闪烁的亮点，云是额外的半透明层（远处才显）。
 * 天空跟相机走，永远不落在地平线后面。
 *
 * 底部那句 Jl() 是 Vercel 埋点，已注释停用（见 util/misc.js 的说明）。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 21505–21589 行（已把 three 的压缩名还原）。
 */


import { BufferGeometry, Float32BufferAttribute, Mesh, ShaderMaterial } from "../../vendor/three.module.js";
import { damp } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { nt as mt } from "../world/kitlib.js";
import { Xs } from "../game/landmarks.js";
import { au, iu, nu, ou, ru } from "../ui/board.js";
import { Jl } from "../util/misc.js";

function su(e) {
  let t = [],
    n = [],
    r = [],
    i = [],
    a = [];
  for (let e = 0; e <= 40; e++) {
    let a = (e / 40) * Math.PI * 2,
      o = Math.cos(a),
      s = Math.sin(a);
    t.push(o * nu, 0.02, s * nu, o * nu * 0.82, ru, s * nu * 0.82),
      n.push(o, 0, s, o, 0, s),
      r.push(e / 40, 0, e / 40, 1),
      i.push(0, 0);
  }
  for (let e = 0; e < 40; e++) {
    let t = e * 2;
    a.push(t, t + 1, t + 2, t + 2, t + 1, t + 3);
  }
  let o = t.length / 3;
  for (let [e, a] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ])
    t.push(e * iu, 0.05, a * iu), n.push(0, 1, 0), r.push(e, a), i.push(1);
  a.push(o, o + 1, o + 2, o, o + 2, o + 3);
  let s = new BufferGeometry();
  s.setAttribute(`position`, new Float32BufferAttribute(t, 3)),
    s.setAttribute(`normal`, new Float32BufferAttribute(n, 3)),
    s.setAttribute(`uv`, new Float32BufferAttribute(r, 2)),
    s.setAttribute(`aPart`, new Float32BufferAttribute(i, 1)),
    s.setIndex(a);
  let c = { value: 1 },
    l = new ShaderMaterial({
      vertexShader: au,
      fragmentShader: ou,
      uniforms: { uTime: e.uTime, uBend: e.uBend, uBendCenter: e.uBendCenter, uAlive: e.uAlive, uGain: c },
      blending: 5,
      blendEquation: 100,
      blendSrc: 201,
      blendDst: 205,
      depthWrite: !1,
      transparent: !0,
      side: 2,
    }),
    u = new Mesh(s, l);
  (u.frustumCulled = !1), (u.renderOrder = 61), (u.visible = !1);
  let d = null,
    f = 0,
    p = 0,
    m = !1,
    h = 0,
    g = [],
    _ = { at: null, entered: !1, near: !1 };
  return {
    group: u,
    update(e, t) {
      if (((p -= e), p <= 0)) {
        (p = 0.4), (g.length = 0), Xs(t.gx, t.gz, 3, g);
        let e = null,
          n = 1e9;
        for (let r of g) {
          if (r.type !== `steeple`) continue;
          let i = Math.hypot(r.gx - t.gx, r.gz - t.gz);
          i < n && ((n = i), (e = r));
        }
        e && (!d || e.key !== d.key)
          ? ((d = e), (f = mt(d.sx, d.sz)), u.position.set(warpX(d.sx, d.sz), f, warpZ(d.sx, d.sz)), (m = !1))
          : e || (d = null),
          (u.visible = !!d);
      }
      if (((_.at = d), (_.entered = !1), (_.near = !1), d)) {
        let n = t.gx - d.sx,
          r = t.gz - d.sz,
          i = t.y < f + 3.5,
          a = n * n + r * r < 6.25 && i;
        (_.entered = a && !m), (m = a), (_.near = i && n * n + r * r < 49), (h = damp(h, +!!a, a ? 12 : 1.6, e));
      }
      return (c.value = 1 + 1.3 * h), _;
    },
  };
}

// 原作在这里调用 Jl()，即 @vercel/analytics 的 inject()：往 <head> 里塞一个
// /_vercel/insights/script.js，由 Vercel 边缘在线上替换成真正的统计脚本。
// 重写版是纯静态站点（play.bat 双击、或任意静态服务器），这个路径永远 404，
// 只会在控制台刷一行失败日志，没有任何功能价值。
// 埋点代码本身完整保留在 src/util/misc.js 里，要用的话改回 Jl(); 即可。
// Jl();

export { su };
