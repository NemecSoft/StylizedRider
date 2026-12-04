/**
 * levels/cafe —— Café Terrace at Night / 「A Table on the Terrace」
 *
 * 玩法：这一关不骑车。你坐在黄墙下的一张桌子旁，拖拽转头看街景，Space 举杯。
 * 街上有人走过、有马车驶过、有侍者端盘子，都是布景，不互动。
 *
 * 它是四关里唯一的「落座型」（loader 里 `place: true`），
 * 所以 UI 换一套文案（按钮写 "Take a seat"），相机不做跟随只允许转头，
 * 也没有计分与生命——只有"看"。
 *
 * 结构最重的一关（62 KB）：整个露台是手摆的——桌椅、酒瓶、酒杯、灯笼、招牌、
 * 黄墙上的门框描边，全是一组组坐标。想改布局就改那些数组，别动渲染。
 *
 * 来源：dump/assets/cafe-*.js（Vite 的按需加载 chunk），已还原 three 的符号名。
 */


import { Group, Mesh, Vector3, Vector4 } from "../../vendor/three.module.js";
import { clamp, damp, seededRandom, smoothstep } from "../lib/mathx.js";
import { GlowQuads, Surface } from "../lib/mesh.js";
import { A as e, O as r, a as c, c as l, d, h as p, l as m, n as ee, o as g, p as _, r as te, s as ne, t as re, u as ie, v as ae, w as oe, x as y } from "../world/kitlib.js";
import { a as se, n as ce, r as le, t as ue } from "../audio/hails.js";

var de = 0.489,
  b = [
    [0.385, 0.993, 0.014],
    [0.415, 0.965, 0.01],
    [0.47, 0.965, 0.01],
    [0.535, 0.93, 0.014],
    [0.635, 0.99, 0.012],
    [0.76, 0.98, 0.019],
    [0.725, 0.89, 0.013],
    [0.6, 0.87, 0.01],
    [0.665, 0.81, 0.017],
    [0.795, 0.84, 0.008],
    [0.725, 0.775, 0.008],
    [0.57, 0.76, 0.009],
    [0.625, 0.735, 0.011],
    [0.61, 0.68, 0.008],
    [0.845, 0.92, 0.008],
  ],
  fe = [
    [0.837, 0.775],
    [0.862, 0.775],
    [0.808, 0.645],
    [0.86, 0.635],
    [0.745, 0.615],
    [0.768, 0.615],
    [0.677, 0.64],
    [0.695, 0.63],
    [0.625, 0.505],
    [0.72, 0.49],
    [0.565, 0.47],
  ],
  pe = Math.PI / 180,
  x = 2.3,
  S = 0.15,
  me = 64 * pe,
  he = [0.02, 0.035, 0.1],
  ge = {
    ramp: [
      [0.039, 0.066, 0.096],
      [0.049, 0.129, 0.322],
      [0.061, 0.157, 0.392],
      [0.076, 0.193, 0.45],
      [0.203, 0.326, 0.517],
    ],
    mean: [0.08, 0.175, 0.385],
    scan: 0.9,
    level: 0.3,
    wander: 0.22,
    row: 0.0058,
    long: 0.022,
    flow: 0.006,
    foot: 0.765,
    top: 0.985,
    lot: [0.575, 0.735],
    margin: [0.03, 0.06],
    feats: {
      seed: 1888,
      own: b
        .map(([e, t, n], r) => ({
          at: [e, t],
          reach: n * 2.1,
          fan: [205, 335],
          warm: !0,
          spin: r % 2 ? 0.5 : -0.5,
        }))
        .slice(0, 6),
      more: [
        [5, 0.022, 0.04, 14, 8, 70],
        [3, 0.018, 0.03, 12, 10, 80],
        [0, 0.03, 0.05, 5, 14, 60],
      ],
    },
  },
  _e = [
    [0.3, 0.02, 0.95, 0.16],
    [0.74, 0.165, 0.92, 0.255],
    [0.86, 0.64, 0.99, 0.86],
    [0.585, 0.385, 0.64, 0.405],
    [0.506, 0.03, 0.516, 0.17],
  ],
  ve = [
    [0.2, 0.236, 0.225, 0.256],
    [0.17, 0.2075, 0.4, 0.2215],
    [0.43, 0.258, 0.505, 0.268],
    [0.558, 0.226, 0.598, 0.244],
  ],
  ye = [
    [0.155, 0.27, 0.235, 0.43],
    [0.3, 0.5, 0.37, 0.555],
    [0.33, 0.62, 0.5, 0.685],
    [0.43, 0.425, 0.475, 0.468],
    [0.02, 0.79, 0.075, 0.9],
    [0.4, 0.566, 0.445, 0.582],
    [0.004, 0.235, 0.03, 0.355],
    [0.877, 0.445, 0.903, 0.54],
  ],
  be = [
    [0.25, 0.93, 0.34, 0.995],
    [0.455, 0.745, 0.52, 0.78],
    [0.098, 0.2, 0.128, 0.56],
    [0.03, 0.71, 0.1, 0.735],
    [0.045, 0.25, 0.08, 0.55],
    [0.005, 0.1, 0.035, 0.2],
    [0.165, 0.9, 0.235, 0.985],
  ],
  xe = [
    [0.6, 0.5, 0.7, 0.6],
    [0.77, 0.5, 0.82, 0.6],
    [0.88, 0.553, 0.99, 0.572],
    [0.86, 0.395, 0.99, 0.42],
  ],
  Se = (e) =>
    e < 0.335
      ? 1.3
      : e < 0.545
        ? 0.945 - ((e - 0.335) / 0.21) * 0.075
        : e < 0.585
          ? 0.7
          : e < 0.645
            ? 0.64
            : e < 0.655
              ? 0.655
              : e < 0.675
                ? 0.735
                : e < 0.7
                  ? 0.66 + ((e - 0.655) / 0.045) * 0.045
                  : e < 0.74
                    ? 0.745
                    : e < 0.8
                      ? 0.775
                      : e < 0.855
                        ? 0.84 + ((e - 0.8) / 0.055) * 0.045
                        : 1.3,
  Ce = [
    { wx: -0.8, wy: 2.55, wz: -9, power: 1.25 },
    { wx: -1.3, wy: 2.9, wz: -13.5, power: 0.9 },
    { wx: -1.5, wy: 2.9, wz: -17.5, power: 0.85 },
    { wx: 7.4, wy: 3, wz: -19.4, power: 0.8 },
    { wx: -1.2, wy: 2, wz: -3.4, power: 0.4 },
    { wx: 2.6, wy: 3.2, wz: -36, power: 0.6 },
    { wx: 11.6, wy: 3.2, wz: -4, power: 0.6 },
    { wx: 4.6, wy: 3.2, wz: 14.6, power: 0.55 },
    { wx: 0.4, wy: 3.2, wz: 9.5, power: 0.55 },
  ],
  we = {
    lily: [0, 2, 8, 9, 11],
    matilda: [5, 7, 9, 10],
    jessica: [2, 6, 8, 9, 11],
    laura: [2, 5, 6, 9, 10],
    george: [0, 1, 10, 11],
    bill: [1, 3, 4, 6, 9, 11],
    chris: [2, 7, 11],
    brian: [0, 1, 3, 5, 9, 10],
  },
  Te = [
    [`chris`, 7],
    [`brian`, 1],
    [`george`, 11],
  ],
  Ee = [
    `Santé!`,
    `À la vôtre!`,
    `To the stars.`,
    `To Theo.`,
    `To the yellow house.`,
    `Bonsoir, bonsoir.`,
    `To the night, which is more alive than the day.`,
  ],
  De = [0.012, 0.014, 0.02],
  Oe = g(11026463),
  ke = g(12872220),
  Ae = g(11545116);
function je(e, t, n, r) {
  let i = e.pos,
    a = e.nrm,
    o = i[n * 3] - i[t * 3],
    s = i[n * 3 + 1] - i[t * 3 + 1],
    c = i[n * 3 + 2] - i[t * 3 + 2],
    l = i[r * 3] - i[t * 3],
    u = i[r * 3 + 1] - i[t * 3 + 1],
    d = i[r * 3 + 2] - i[t * 3 + 2],
    f = s * d - c * u,
    p = c * l - o * d,
    m = o * u - s * l;
  f * (a[t * 3] + a[n * 3] + a[r * 3]) +
    p * (a[t * 3 + 1] + a[n * 3 + 1] + a[r * 3 + 1]) +
    m * (a[t * 3 + 2] + a[n * 3 + 2] + a[r * 3 + 2]) >=
  0
    ? e.tri3(t, n, r)
    : e.tri3(t, r, n);
}
function Me(b) {
  let { def: Me, bike: Ne, audio: Pe, hud: C, shared: Fe, device: Ie, camera: Le } = b,
    Re = new Group(),
    w = seededRandom(1888),
    ze = Math.tan(me / 2),
    Be = ze * Me.aspect,
    Ve = Math.atan((0.5 - de) * 2 * ze),
    He = Math.cos(Ve),
    Ue = Math.sin(Ve),
    We = { pos: [0, x, 0], yaw: 0, pitch: Ve, vfov: me },
    Ge = (e, t) => {
      let n = (e - 0.5) * 2 * Be,
        r = (t - 0.5) * 2 * ze;
      return [n, Ue + r * He, -He + r * Ue];
    },
    T = (e, t, n) => {
      let r = Ge(e, t),
        i = n / r[2];
      return [i * r[0], x + i * r[1], n];
    },
    Ke = (e, t, n) => {
      let r = Ge(e, t),
        i = (n - x) / r[1];
      return [i * r[0], n, i * r[2]];
    },
    qe = (e, t, n) => {
      let r = (t - x) * Ue - n * He;
      return [0.5 + e / r / (2 * Be), 0.5 + ((t - x) * He + n * Ue) / r / (2 * ze)];
    },
    Je = (e, t) => 0.5 + e / (-t * He) / (2 * Be),
    Ye = (e) => (t, n) => {
      let r = Se(Je(t, n));
      if (r > 1.2) return e;
      let i = (r + 0.004 - 0.5) * 2 * ze;
      return clamp(x - (n * (Ue + i * He)) / (He - i * Ue), 3, e);
    },
    Xe = (e, t) => {
      let n = Math.hypot(t[0] - e[0], t[1] - e[1]),
        r = (t[0] - e[0]) / n,
        i = (t[1] - e[1]) / n,
        a = -i,
        o = r;
      return {
        len: n,
        a: e,
        b: t,
        dx: r,
        dz: i,
        nx: a,
        nz: o,
        at: (t, n, s = 0) => [e[0] + r * t + a * s, n, e[1] + i * t + o * s],
        see: (t, n) => {
          let a = Ge(t, n),
            o = (e[0] * i - e[1] * r) / (a[0] * i - a[2] * r);
          return [(o * a[0] - e[0]) * r + (o * a[2] - e[1]) * i, x + o * a[1]];
        },
      };
    },
    Ze = ee(b.patch.plate, {
      pitch: Ve,
      vfov: me,
      aspect: Me.aspect,
      haze: he,
      hazeLow: he,
      tone: b.tone,
      inset: [0.004, 0.004],
      win: [0.375, 0.6, 0.8, 1e3],
      feather: [0.025, 0.04],
      horizon: [-0.02, 0.03],
      flow: b.flow,
      flowAmp: 0.006,
      flowGate: [0.03, 0.22],
      wind: [1, 0.3],
      strokes: ge,
    }),
    Qe = {
      cast: !0,
      pose: We,
      aspect: Me.aspect,
      tone: b.tone,
      scan: b.patch.plate,
      lit: 0,
      slant: 0,
      tight: !0,
      sheen: 0.15,
    },
    $e = p(b.paintMat, { ...Qe, picks: _e, vary: 0.85, soft: 0.22, fine: 2.7, size: [0.6, 0.6], gain: 1.1 }),
    et = p(b.paintMat, { ...Qe, picks: ve, vary: 0.3, soft: 0.85, fine: 1.3, size: [0.7, 0.8], gain: 1.05 }),
    tt = p(b.paintMat, {
      ...Qe,
      cast: !1,
      picks: ve,
      vary: 0.3,
      soft: 0.85,
      fine: 1.3,
      size: [0.7, 0.8],
      gain: 1.05,
    }),
    nt = new re(32768),
    rt = p(b.paintMat, { ...Qe, picks: be, vary: 0.3, soft: 0.85, fine: 1.2, size: [1, 1], gain: 1.1 }),
    it = p(b.paintMat, { ...Qe, picks: ye, vary: 0.3, soft: 0.9, fine: 1.3, size: [0.55, 0.9], gain: 1.1 }),
    at = p(b.paintMat, { ...Qe, picks: be, vary: 0.3, soft: 0.88, fine: 1.2, size: [0.55, 0.9] }),
    ot = p(b.paintMat, { ...Qe, picks: xe, vary: 0.3, soft: 0.85, fine: 0.2, size: [0.55, 0.9] }),
    st = new re(65536),
    ct = new re(32768),
    lt = new re(32768),
    ut = new re(32768),
    dt = new re(8192),
    ft = new re(8192),
    pt = new GlowQuads(128);
  for (let e of [st, ct, lt, ut, dt, ft]) e.reset(0, 0, 0, 0), e.setLamps(Ce);
  pt.reset(0, 0);
  let E = st,
    D = (e, t, n, r = 0.4, i = 0, a = 0, o = 1) => (E.noLamp(), E.rgb(-o, e, t).data(n, r, i, a)),
    O = (e, t = Surface.PLAIN, n = 0.4, r = 1, a = 1) => E.color(e, a).data(t, n, r, 0),
    k = (e, t, n, r = 0) => {
      let i = e.at(t, n, r);
      return E.p(i[0], i[1], i[2]);
    },
    mt = (e, t, n = [0, 1, 0]) => {
      let r = e.map((e, r) => E.vert(e[0], e[1], e[2], n[0], n[1], n[2], t[r][0], t[r][1]));
      je(E, r[0], r[1], r[2]), je(E, r[0], r[2], r[3]);
    },
    A = (e, t, n, r, i, a, o) => {
      E.quad(k(e, t, r, o), k(e, n, r, o), k(e, n, i, o), k(e, t, i, o), 0, 0, n - t, i - r),
        E.quad(k(e, t, i, o), k(e, n, i, o), k(e, n, i, a), k(e, t, i, a), 0, 0, n - t, o - a),
        E.quad(k(e, t, r, a), k(e, n, r, a), k(e, n, r, o), k(e, t, r, o), 0, 0, n - t, o - a),
        E.quad(k(e, t, r, a), k(e, t, r, o), k(e, t, i, o), k(e, t, i, a), 0, 0, o - a, i - r),
        E.quad(k(e, n, r, o), k(e, n, r, a), k(e, n, i, a), k(e, n, i, o), 0, 0, o - a, i - r);
    },
    ht = (e, t, n, r) => {
      let i = [e, ...n.filter((n) => n > e + 0.001 && n < t - 0.001), t].sort((e, t) => e - t),
        a = [];
      for (let e = 0; e < i.length - 1; e++) {
        let t = Math.max(1, Math.round((i[e + 1] - i[e]) / r));
        for (let n = 0; n < t; n++) a.push(i[e] + ((i[e + 1] - i[e]) * n) / t);
      }
      return a.push(t), a;
    },
    j = (e, t, n, r, i, a = [], o = 1.2, s = 0, c = [1, 1]) => {
      let l = typeof r == `function` ? r : () => r,
        u = typeof i == `function` ? i : () => i,
        d = ht(
          t,
          n,
          a.flatMap((e) => [e.s0, e.s1]),
          o,
        ),
        f = [],
        p = 1 / 0,
        m = -1 / 0;
      for (let e = 0; e < d.length - 1; e++) {
        let t = (d[e] + d[e + 1]) / 2,
          n = l(t),
          r = Math.max(u(t), n + 0.05);
        f.push([n, r]), (p = Math.min(p, n)), (m = Math.max(m, r));
      }
      let h = ht(
        p,
        m,
        a.flatMap((e) => [e.y0, e.y1]),
        o * 1.5,
      );
      for (let t = 0; t < f.length; t++) {
        let n = d[t],
          r = d[t + 1],
          i = (n + r) / 2,
          [o, l] = f[t],
          u = [o, ...h.filter((e) => e > o + 0.001 && e < l - 0.001), l];
        for (let t = 0; t < u.length - 1; t++) {
          let o = (u[t] + u[t + 1]) / 2;
          a.some((e) => i > e.s0 && i < e.s1 && o > e.y0 && o < e.y1) ||
            E.quad(
              k(e, n, u[t], s),
              k(e, r, u[t], s),
              k(e, r, u[t + 1], s),
              k(e, n, u[t + 1], s),
              n * c[0],
              u[t] * c[1],
              r * c[0],
              u[t + 1] * c[1],
            );
        }
      }
    },
    M = (e, t, n = 0.4, r = 1) => D(e, t, Surface.DIRT, n, 1, 0, r),
    gt = (e, t, n) => {
      let { s0: r, y0: i, s1: a, y1: o } = t,
        s = -n;
      E.quad(k(e, r, i, 0), k(e, r, i, s), k(e, r, o, s), k(e, r, o, 0), 0, i / 3, n / 2.7, o / 3),
        E.quad(k(e, a, i, s), k(e, a, i, 0), k(e, a, o, 0), k(e, a, o, s), 0, i / 3, n / 2.7, o / 3),
        E.quad(k(e, r, o, s), k(e, a, o, s), k(e, a, o, 0), k(e, r, o, 0), r / 2.7, 0, a / 2.7, n / 3);
    },
    _t = (e, t, n, r, i, a = 0.4, o = !0, s = 0.2) => {
      E.noLamp(),
        E.color(i).data(16, a, r, +!!o + s * 0.97),
        E.quad(
          k(e, t.s0, t.y0, -n),
          k(e, t.s1, t.y0, -n),
          k(e, t.s1, t.y1, -n),
          k(e, t.s0, t.y1, -n),
          0,
          0,
          1,
          1,
        );
    },
    vt = (e, t, n, r, a = 1.2, o = null, s = 2) => {
      D(s, r, Surface.DIRT, 0.5, 1, 0, a);
      let c = Math.max(1, Math.round((t.s1 - t.s0) / 0.9));
      for (let r = 0; r < c; r++) {
        let i = t.s0 + ((t.s1 - t.s0) * r) / c,
          a = t.s0 + ((t.s1 - t.s0) * (r + 1)) / c;
        E.quad(k(e, i, t.y0, -n), k(e, a, t.y0, -n), k(e, a, t.y1, -n), k(e, i, t.y1, -n), i, t.y0, a, t.y1);
      }
      if (o) {
        let n = e.at((t.s0 + t.s1) / 2, (t.y0 + t.y1) / 2, 0.1);
        pt.addLocal(n[0], n[1], n[2], Math.min(t.s1 - t.s0, t.y1 - t.y0), o, 0.05, 3, (t.s0 * 0.37) % 1);
      }
    },
    yt = (e, t, n, r = 0.05) => {
      A(e, t.s0 - n, t.s0, t.y0, t.y1 + n, 0, r),
        A(e, t.s1, t.s1 + n, t.y0, t.y1 + n, 0, r),
        A(e, t.s0, t.s1, t.y1, t.y1 + n, 0, r);
    },
    bt = (e, t, n) => {
      let r = (t.s1 - t.s0) / 2,
        a = E;
      E = lt;
      for (let [a, o, s] of [
        [t.s0 - r, t.s0, n],
        [t.s1, t.s1 + r, n + 0.31],
      ])
        D(2, 6, Surface.DIRT, s, 0, 0, 1.05), A(e, a + 0.02, o - 0.02, t.y0, t.y1, 0, 0.05);
      E = a;
    },
    xt = (e, t, n, r, i, a, o = [0, x, 0]) => {
      let s = (i, a) =>
          [0, 1, 2].map((o) => (e[o] + (t[o] - e[o]) * i) * (1 - a) + (r[o] + (n[o] - r[o]) * i) * a),
        c = [t[0] - e[0], t[1] - e[1], t[2] - e[2]],
        l = [r[0] - e[0], r[1] - e[1], r[2] - e[2]],
        u = [c[1] * l[2] - c[2] * l[1], c[2] * l[0] - c[0] * l[2], c[0] * l[1] - c[1] * l[0]],
        d = Math.hypot(...u) || 1;
      (u = u.map((e) => e / d)),
        u[0] * (o[0] - e[0]) + u[1] * (o[1] - e[1]) + u[2] * (o[2] - e[2]) < 0 && (u = u.map((e) => -e));
      let f = Math.hypot(...c),
        p = Math.hypot(...l);
      for (let e = 0; e < i; e++)
        for (let t = 0; t < a; t++) {
          let n = e / i,
            r = (e + 1) / i,
            o = t / a,
            c = (t + 1) / a;
          mt(
            [s(n, o), s(r, o), s(r, c), s(n, c)],
            [
              [n * f, o * p],
              [r * f, o * p],
              [r * f, c * p],
              [n * f, c * p],
            ],
            u,
          );
        }
    },
    St = (e, t, n, r, i, a = 14) => {
      let o = [],
        s = [];
      for (let c = 0; c < a; c++) {
        let l = (c / a) * Math.PI * 2;
        o.push(E.p(e + Math.cos(l) * i, r, t + Math.sin(l) * i)),
          s.push(E.p(e + Math.cos(l) * i, n, t + Math.sin(l) * i));
      }
      let c = E.p(e, r, t);
      for (let e = 0; e < a; e++) {
        let t = (e + 1) % a;
        E.tri(c, o[t], o[e], 0.5, 0.5, 1, 0.4, 1, 0.6),
          E.quad(s[e], s[t], o[t], o[e], e * 0.3, 0, e * 0.3 + 0.3, 0.2);
      }
    },
    Ct = (e, t, n, r, i = 16) => {
      let a = ([r, a]) => {
          let o = [];
          for (let s = 0; s < i; s++) {
            let c = (s / i) * Math.PI * 2;
            o.push(E.p(e + Math.cos(c) * a, n + r, t + Math.sin(c) * a));
          }
          return o;
        },
        o = a(r[0]);
      for (let e = 1; e < r.length; e++) {
        let t = a(r[e]);
        for (let n = 0; n < i; n++) {
          let a = (n + 1) % i;
          E.quad(o[n], o[a], t[a], t[n], n * 0.3, r[e - 1][0] * 4, n * 0.3 + 0.3, r[e][0] * 4);
        }
        o = t;
      }
      let s = E.p(e, n + r[r.length - 1][0], t);
      for (let e = 0; e < i; e++) {
        let t = (e + 1) % i;
        E.tri(s, o[t], o[e], 0.5, 0.5, 1, 0.4, 1, 0.6);
      }
    },
    wt = (e, t, n) => {
      O(g(1522212), Surface.PLAIN, 0.6, 0.6),
        Ct(e, t, n, [
          [0, 0.033],
          [0.006, 0.037],
          [0.165, 0.037],
          [0.188, 0.034],
          [0.207, 0.025],
          [0.222, 0.016],
          [0.232, 0.0125],
          [0.284, 0.0125],
          [0.286, 0.0165],
          [0.298, 0.0165],
          [0.3, 0.012],
        ]),
        O(g(15129792), Surface.PLAIN, 0.3, 0.4),
        Ct(e, t, n + 0.05, [
          [0, 0.0378],
          [0.075, 0.0378],
        ]);
    },
    Tt = g(14674146),
    Et = (e, t, n, r = null) => {
      O(Tt, Surface.PLAIN, 0.2, 0.4, 1.1),
        Ct(
          e,
          t,
          n,
          [
            [0, 0.031],
            [0.004, 0.031],
            [0.009, 0.007],
            [0.016, 0.0045],
            [0.07, 0.0045],
            [0.076, 0.012],
          ],
          12,
        ),
        r
          ? (Ct(e, t, n + 0.15, [
              [0, 0.0368],
              [0.013, 0.0352],
            ]),
            O(r, Surface.PLAIN, 0.6, 0.5),
            Ct(e, t, n + 0.076, [
              [0, 0.012],
              [0.008, 0.024],
              [0.022, 0.033],
              [0.04, 0.0362],
              [0.06, 0.036],
              [0.075, 0.0348],
              [0.088, 0.0335],
            ]))
          : Ct(e, t, n + 0.076, [
              [0, 0.012],
              [0.008, 0.024],
              [0.022, 0.033],
              [0.04, 0.0375],
              [0.052, 0.0378],
              [0.072, 0.036],
              [0.088, 0.0325],
            ]);
    },
    Dt = [-1.67, -4.86],
    Ot = [Dt[0] - 0.137 * (17.4 - Dt[1]), 17.4],
    N = (e) => -2.24 + 0.0269 * (e + 6.72),
    kt = -5.3,
    At = 0.9,
    jt = (e) => -6.62 + 0.098 * (e + 2.24),
    Mt = (e) => 0.72 + 0.006 * (e + 6.4),
    P = Xe(Ot, Dt),
    F = Xe([N(kt), kt], [N(-23), -23]),
    I = Xe([N(-23), -23], [At, -23]),
    Nt = (e) => (kt - e) * (F.len / 17.7),
    L = (() => {
      let [e, t] = F.see(0.17, 0.855),
        n = F.at(e, t),
        r = T(0.585, 0.675, n[2]),
        i = T(0.554, 0.4916, -22),
        [a, o] = F.see(0.365, 0.57);
      return { a: n, b: r, c: i, p: F.at(a, o), sa: e, sp: a };
    })(),
    Pt = (e) =>
      e <= L.sa ? L.a[1] : e >= L.sp ? L.p[1] : L.a[1] + ((L.p[1] - L.a[1]) * (e - L.sa)) / (L.sp - L.sa),
    Ft = (e, t, n, r, a, o) => {
      let s = Math.max(1, Math.round((t - e) / a)),
        c = Math.max(1, Math.round((r - n) / a));
      for (let a = 0; a < s; a++)
        for (let l = 0; l < c; l++) {
          let u = e + ((t - e) * a) / s,
            d = e + ((t - e) * (a + 1)) / s,
            f = n + ((r - n) * l) / c,
            p = n + ((r - n) * (l + 1)) / c,
            [m, h] = f < -1 ? qe((u + d) / 2, o, (f + p) / 2) : [0.5, 0];
          m > 0.585 && m < 0.76 && h > 0.19 && h < 0.375
            ? D(2, 1, Surface.COBBLE, 0.3, 0, 0.25)
            : m > 0.545 && m < 0.83 && h >= 0.375 && h < 0.5
              ? D(2, 3, Surface.COBBLE, 0.3, 0, 0.25)
              : D(0, 0, Surface.COBBLE, 0.3, 0, 0.25),
            mt(
              [
                [u, o, p],
                [d, o, p],
                [d, o, f],
                [u, o, f],
              ],
              [
                [u, p],
                [d, p],
                [d, f],
                [u, f],
              ],
            );
        }
    };
  Ft(-10, 13, -30, 9, 1, 0);
  {
    let e = Ke(0.519, 0.2, 0),
      t = Ke(0.508, 0, 0),
      n = (t[0] - e[0]) / (t[2] - e[2]);
    D(2, 4, Surface.COBBLE, 0.3, 1, 0.25, 1.15);
    let r = (t) => e[0] + n * (t - e[2]);
    for (let t = e[2]; t < 8; t += 0.8)
      mt(
        [
          [r(t + 0.8) - 0.14, 0.006, t + 0.8],
          [r(t + 0.8) + 0.14, 0.006, t + 0.8],
          [r(t) + 0.14, 0.006, t],
          [r(t) - 0.14, 0.006, t],
        ],
        [
          [0, t + 0.8],
          [0.28, t + 0.8],
          [0.28, t],
          [0, t],
        ],
      );
  }
  Ft(-22, 31, -66, 30, 3, -0.02), Ft(-62, 70, -112, 72, 8, -0.04);
  {
    let e = [N(jt(-2.24)), S, jt(-2.24)],
      t = [Mt(jt(0.72)), S, jt(0.72)],
      n = [Mt(-23), S, -23],
      r = [N(-23), S, -23];
    (E = dt),
      D(2, 0, Surface.DIRT, 0.62, 1, 0, 1.06),
      xt(e, t, n, r, 5, 16),
      D(2, 1, Surface.PLAIN, 0.4, 1.2, 0),
      xt([e[0], 0, e[2]], [t[0], 0, t[2]], t, e, 5, 1, [0, x, 0]),
      xt([t[0], 0, t[2]], [n[0], 0, n[2]], n, t, 12, 1, [8, x, -14]),
      (E = st);
  }
  E = ct;
  let It = (() => {
      let [e] = F.see(0.245, 0.45),
        [t] = F.see(0.29, 0.45),
        [, n] = F.see(0.2675, 0.5775);
      return { s0: e, s1: t, y0: S, y1: n };
    })(),
    Lt = (() => {
      let [e] = F.see(0.321, 0.45),
        [t] = F.see(0.359, 0.45);
      return { s0: e, s1: Math.min(t, F.len - 0.5), y0: 0.9, y1: 2.75 };
    })(),
    Rt = (() => {
      let e = T(0.419, 0.45, -23),
        t = T(0.485, 0.45, -23);
      return { s0: e[0] - N(-23), s1: t[0] - N(-23), y0: S, y1: 2.15 };
    })(),
    zt = (() => {
      let e = T(0.49, 0.45, -23),
        t = T(0.526, 0.45, -23);
      return { s0: e[0] - N(-23), s1: t[0] - N(-23), y0: 0.75, y1: 2.5 };
    })();
  {
    let e = Nt(-8.6);
    M(2, 0, 0.42),
      j(F, 0, e, 0, (e) => Pt(e) + 0.35, [], 1.1),
      M(2, 1, 0.47),
      j(F, e, F.len, 0, (e) => Pt(e) + 0.35, [It, Lt], 1.1),
      gt(F, It, 0.32),
      gt(F, Lt, 0.32),
      M(2, 1, 0.44),
      j(I, 0, I.len, 0, () => L.p[1], [Rt, zt], 1),
      gt(I, Rt, 0.3),
      gt(I, zt, 0.3),
      M(2, 0, 0.4),
      j(Xe(Dt, [N(kt), kt]), 0, Math.hypot(N(kt) - Dt[0], kt - Dt[1]), 0, 13.2, [], 1),
      _t(F, It, 0.32, 1, g(9067042), 0.37),
      _t(F, Lt, 0.32, 1, g(9067042), 0.71),
      _t(I, Rt, 0.3, 2, g(9067042), 0.19),
      _t(I, zt, 0.3, 1, g(9067042), 0.83);
    for (let [e, t, n] of [
      [F, It, -10.7],
      [F, Lt, -16.8],
      [I, Rt, -23],
      [I, zt, -23],
    ])
      E.lampFor(e === F ? N(n) + 0.6 : N(-23) + (t.s0 + t.s1) / 2, 2.2, n + (e === F ? 0 : 0.6)),
        O(ke, Surface.PLAIN, 0.4, 1.1, 0.9),
        yt(e, t, 0.11, 0.06);
  }
  {
    let { a: e, b: t, c: n, p: a } = L;
    D(2, 2, Surface.DIRT, 0.31, 0, 0, 1.06),
      xt(e, t, n, a, 6, 16, [0.3, 0, -12]),
      D(2, 2, Surface.DIRT, 0.36, 0, 0, 0.8),
      xt([e[0], e[1] - 0.24, e[2]], [t[0], t[1] - 0.24, t[2]], t, e, 6, 1, [0, x, 0]),
      xt([t[0], t[1] - 0.34, t[2]], [n[0], n[1] - 0.34, n[2]], n, t, 16, 1, [-2, 2, -12]),
      xt([n[0], n[1] - 0.3, n[2]], [a[0], a[1] - 0.3, a[2]], a, n, 6, 1, [0, x, 0]),
      E.lampFor(t[0], t[1] - 1, t[2]),
      O(Oe, Surface.PLAIN, 0.3, 1, 0.22),
      r(E, e[0], e[1] + 0.02, e[2], t[0], t[1] + 0.02, t[2], 0.035),
      r(E, t[0], t[1] + 0.02, t[2], n[0], n[1] + 0.02, n[2], 0.035),
      E.noLamp(),
      O(De, Surface.PLAIN, 0.3, 1);
    for (let [i, a, o] of [
      [e[2] - 0.2, 8.6, 0],
      [e[2] - 1.6, 9.3, 0.16],
      [e[2] - 3.2, 9.9, 0.36],
    ])
      r(E, N(i), a, i, t[0] + (n[0] - t[0]) * o, t[1] + (n[1] - t[1]) * o, t[2] + (n[2] - t[2]) * o, 0.03);
    let o = T(0.4215, 0.579, -12),
      s = 0.62,
      c = 0.3;
    D(2, 5, Surface.PLAIN, 0.5, 1.4, 0, 0.88),
      mt(
        [
          [o[0] - s, o[1] - c, o[2]],
          [o[0] + s, o[1] - c, o[2]],
          [o[0] + s, o[1] + c, o[2]],
          [o[0] - s, o[1] + c, o[2]],
        ],
        [
          [0, 0],
          [s * 2, 0],
          [s * 2, c * 2],
          [0, c * 2],
        ],
        [0, 0, 1],
      ),
      E.lampFor(o[0], o[1], o[2] + 1),
      O(ke, Surface.PLAIN, 0.4, 1.1, 0.9),
      E.box(o[0] - s - 0.06, o[0] + s + 0.06, o[2] - 0.03, o[2] + 0.04, o[1] + c, o[1] + c + 0.06),
      E.box(o[0] - s - 0.06, o[0] + s + 0.06, o[2] - 0.03, o[2] + 0.04, o[1] - c - 0.06, o[1] - c),
      E.box(o[0] - s - 0.06, o[0] - s, o[2] - 0.03, o[2] + 0.04, o[1] - c, o[1] + c),
      E.box(o[0] + s, o[0] + s + 0.06, o[2] - 0.03, o[2] + 0.04, o[1] - c, o[1] + c),
      O(De, Surface.PLAIN, 0.3, 1);
    for (let e of [-0.4, 0.4]) r(E, o[0] + e, o[1] + c + 0.06, o[2], o[0] + e, o[1] + c + 0.75, o[2], 0.025);
  }
  let Bt = (() => {
    let [e, t] = F.see(0.165, 0.46),
      n = T(0.407, 0.511, -9);
    return {
      x: n[0],
      y: n[1],
      z: -9,
      s0: e,
      s1: Nt(-9),
      ya: t,
      yb: T(0.39, 0.462, -9)[1],
      h: T(0.407, 0.536, -9)[1] - T(0.407, 0.486, -9)[1],
    };
  })();
  {
    let { x: e, y: t, z: n, s0: a, s1: o, ya: s, yb: c, h: l } = Bt,
      u = l * 0.36,
      d = N(n) + 0.05;
    E.lampFor(e + 0.6, t, n + 1.2), O(Oe, Surface.PLAIN, 0.3, 1, 0.3);
    let f = (e, t, n, i, a) => {
        let o = F.at(e, t, 0.05),
          s = F.at(n, i, 0.05);
        r(E, o[0], o[1], o[2], s[0], s[1], s[2], a);
      },
      p = (e) => s + ((c - s) * (e - a)) / (o - a);
    f(a, s, o, c, 0.028), f(a, s - 0.55, a + (o - a) * 0.6, p(a + (o - a) * 0.6), 0.02);
    {
      let e = a + (o - a) * 0.3,
        t = p(e) - 0.22;
      for (let n = 0; n < 10; n++) {
        let r = (n / 10) * 6.2832,
          i = ((n + 1) / 10) * 6.2832;
        f(
          e + Math.cos(r) * 0.3,
          t + Math.sin(r) * 0.17,
          e + Math.cos(i) * 0.3,
          t + Math.sin(i) * 0.17,
          0.016,
        );
      }
    }
    r(E, d, c, n, e, c, n, 0.03);
    for (let [t, i] of [
      [0.45, 0.075],
      [0.72, 0.065],
    ]) {
      let a = d + (e - d) * t,
        o = c + i + 0.015;
      for (let e = 0; e < 10; e++) {
        let t = (e / 10) * 6.2832,
          s = ((e + 1) / 10) * 6.2832;
        r(E, a + Math.cos(t) * i, o + Math.sin(t) * i, n, a + Math.cos(s) * i, o + Math.sin(s) * i, n, 0.016);
      }
    }
    r(E, e, c, n, e, t - l / 2, n, 0.03), E.noLamp(), O(Oe, Surface.PLAIN, 0.3, 1, 4.5);
    let m = (t, i) => {
      for (let a = 0; a < 6; a++) {
        let o = (a / 6) * 6.2832,
          s = ((a + 1) / 6) * 6.2832;
        r(E, e + Math.cos(o) * i, t, n + Math.sin(o) * i, e + Math.cos(s) * i, t, n + Math.sin(s) * i, 0.03);
      }
    };
    m(t - l / 2, u * 0.72), m(t + l * 0.36, u);
    for (let i = 0; i < 6; i++) {
      let a = (i / 6) * 6.2832;
      r(
        E,
        e + Math.cos(a) * u * 0.72,
        t - l / 2,
        n + Math.sin(a) * u * 0.72,
        e + Math.cos(a) * u,
        t + l * 0.36,
        n + Math.sin(a) * u,
        0.022,
      ),
        r(E, e + Math.cos(a) * u, t + l * 0.36, n + Math.sin(a) * u, e, t + l * 0.56, n, 0.022);
    }
    r(E, e, t + l * 0.56, n, e, t + l * 0.68, n, 0.04), E.noLamp();
    for (let r = 0; r < 6; r++) {
      let a = (r / 6) * 6.2832,
        o = ((r + 1) / 6) * 6.2832,
        s = u * 0.68,
        c = u * 0.95;
      E.rgb(1, 0.7, 0.28).data(Surface.GLOW, 0, 0.72 + (r % 2) * 0.1, 0),
        mt(
          [
            [e + Math.cos(a) * s, t - l / 2 + 0.02, n + Math.sin(a) * s],
            [e + Math.cos(o) * s, t - l / 2 + 0.02, n + Math.sin(o) * s],
            [e + Math.cos(o) * c, t + l * 0.35, n + Math.sin(o) * c],
            [e + Math.cos(a) * c, t + l * 0.35, n + Math.sin(a) * c],
          ],
          [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
          ],
          [Math.cos((a + o) / 2), 0, Math.sin((a + o) / 2)],
        );
    }
    pt.addLocal(e, t, n, 1, [1, 0.74, 0.32], 0.3, 0, 0.31);
  }
  E = lt;
  let Vt = Ye(15.5),
    Ht = (e) => {
      let t = F.at(e, 0);
      return Vt(t[0], t[2]);
    },
    Ut = (e) => {
      let t = I.at(e, 0);
      return Ye(16.5)(t[0], t[2]);
    };
  {
    let e = [-8.15, -11.6, -15.05, -18.5].map((e) => ({
      s0: Nt(e) - 0.55,
      s1: Nt(e) + 0.55,
      y0: 6.3,
      y1: 8.2,
    }));
    M(2, 0, 0.42), j(F, 0, F.len, (e) => Pt(e) + 0.06, Ht, e, 1.3, 0.012);
    for (let t of e) gt(F, t, 0.25);
    let t = (() => {
      let e = T(0.385, 0.8, -23),
        t = T(0.445, 0.87, -23);
      return { s0: e[0] - N(-23), s1: t[0] - N(-23), y0: e[1], y1: Math.min(t[1], 12.6) };
    })();
    M(2, 1, 0.47),
      j(I, 0, I.len, () => L.p[1], Ut, [t], 1),
      gt(I, t, 0.3),
      e.forEach((e, t) => {
        _t(F, e, 0.25, 0, g(2767412), 0.2 + t * 0.17, t === 2, 0.2);
      }),
      _t(I, t, 0.3, 0, g(1845818), 0.6, !1),
      E.noLamp(),
      e.forEach((e, t) => bt(F, e, 0.3 + t * 0.2)),
      O(De, Surface.PLAIN, 0.3, 1),
      A(I, 0.3, I.len, 9, 9.1, 0, 0.7);
    for (let e of [9.18, 10]) {
      let t = I.at(0.3, e, 0.66),
        n = I.at(I.len, e, 0.66);
      r(E, t[0], e, t[2], n[0], e, n[2], 0.035);
    }
    for (let e = 0; e <= 16; e++) {
      let t = I.at(0.3 + ((I.len - 0.3) * e) / 16, 0, 0.66);
      r(E, t[0], 9.1, t[2], t[0], 10, t[2], 0.022);
    }
  }
  let R = (e) => P.len + (e + Dt[1]) / -P.dz,
    Wt = 0.97,
    Gt = 3.02,
    Kt = 3.3,
    qt = 3.6,
    Jt = [];
  E = ft;
  {
    let e = -0.06,
      t = (t, n) => {
        M(2, 2, 0.33, 1.12),
          A(P, t, n, 0.34, Gt, e, 0),
          M(2, 2, 0.36, 0.9),
          A(P, t - 0.04, n + 0.04, 0, 0.34, e, 0.05);
      },
      n = R(4.39),
      r = R(4.065),
      a = r - 0.95;
    Jt.push({ s0: a, s1: r, y0: Wt, y1: Gt });
    let o = [
      [a - 3.05, a - 0.75, Wt],
      [a - 4.75, a - 3.5, 0.12],
      [a - 7.5, a - 5.2, Wt],
    ].map(([e, t, n]) => ({ s0: e, s1: t, y0: n, y1: Gt }));
    M(2, 4, 0.4),
      j(P, a - 8.2, P.len, 0, Gt, [...Jt, ...o], 1, e),
      M(2, 2, 0.35),
      j(P, a - 8.2, P.len, Gt, 3.1999999999999997, [], 1, 0),
      D(2, 3, Surface.PLAIN, 0.38, 2.2, 0);
    for (let t = a - 8.4; t < P.len; t += 1.3) {
      let n = Math.min(t + 1.3, P.len + 0.2);
      A(P, t, n, Kt, qt, e, 0.24), A(P, t, Math.min(n, P.len + 0.08), 3.1999999999999997, Kt, e, 0.1);
    }
    t(n, P.len),
      t(a - 0.6, a - 0.2),
      t(a - 3.5, a - 3.05),
      t(a - 5.2, a - 4.75),
      t(a - 8, a - 7.5),
      E.lampFor(P.at(a - 3, 0, 2)[0], 2.2, P.at(a - 3, 0, 2)[2]);
    for (let [e, t] of o.entries()) {
      let n = e === 1 ? 2 : 3,
        r = (t.s1 - t.s0) / n;
      for (let i = 0; i < n; i++)
        E.color(g(2047860), 0.6).data(17, 0.3 + e * 0.2 + i * 0.07, 1, 0),
          E.quad(
            k(P, t.s0 + i * r, t.y0, -0.09),
            k(P, t.s0 + (i + 1) * r, t.y0, -0.09),
            k(P, t.s0 + (i + 1) * r, t.y1, -0.09),
            k(P, t.s0 + i * r, t.y1, -0.09),
            0,
            0,
            1,
            1,
          );
    }
    M(2, 5, 0.4), j(P, 0, a - 8.2, 0, qt, [], 1.6, e);
  }
  E = ct;
  {
    for (let e of Jt) {
      vt(P, e, 0.065, 6, 1.1),
        E.lampFor(P.at(e.s0, 0, 1)[0], 2, P.at(e.s0, 0, 1)[2]),
        O(Ae, Surface.PLAIN, 0.4, 1.1, 0.3);
      let t = -0.064,
        n = -0.05;
      A(P, e.s0, e.s1, 1.66, 1.72, t, n),
        A(P, e.s1 - 0.025, e.s1, e.y0, e.y1, t, n),
        A(P, e.s0, e.s0 + 0.025, e.y0, e.y1, t, n),
        A(P, e.s0, e.s1, e.y1 - 0.05, e.y1, t, n),
        A(P, e.s0, e.s1, e.y0, e.y0 + 0.05, t, n);
    }
    let e = [
      { s0: R(3.3) - 0.55, s1: R(3.3) + 0.55, y0: 4.5, y1: 6.4 },
      { s0: R(3.3) - 4.4, s1: R(3.3) - 3.3, y0: 4.5, y1: 6.4 },
      { s0: R(3.3) - 8, s1: R(3.3) - 6.9, y0: 4.5, y1: 6.4 },
    ];
    M(2, 4, 0.42), j(P, 0, P.len, qt, 13.2, e, 1.3, -0.06);
    for (let t of e) gt(P, t, 0.25);
    e.forEach((e, t) => _t(P, e, 0.25, 0, g(2767412), 0.4 + t * 0.23, !1, 0.2)),
      E.noLamp(),
      e.forEach((e, t) => bt(P, e, 0.5 + t * 0.2)),
      O(De, Surface.PLAIN, 0.3, 1);
    for (let [e, t, n] of [
      [4.39, 4, 4.56],
      [4.64, 4.2, 4.74],
    ]) {
      let i = P.at(R(e), 0, 0.06);
      r(E, i[0], t, i[2], i[0], n, i[2], 0.022);
    }
  }
  E = ut;
  let Yt = [6.56, -22],
    Xt = [3.58, -37.6],
    Zt = [2.3, -60],
    Qt = [12.5, -13.44],
    $t = Xe(Xt, Yt),
    en = Xe(Zt, Xt),
    z = Xe(Yt, Qt),
    tn = Ye(16.5),
    nn = Ye(12.6);
  {
    let e = (e, t) =>
        t
          .map(([t, n]) => {
            let [r, i] = e.see(t, n);
            return { s0: r - 0.17, s1: r + 0.17, y0: i - 0.62, y1: i + 0.62 };
          })
          .filter((t) => t.s0 > 0.2 && t.s1 < e.len - 0.2 && t.y0 > 0.3),
      t = e(
        $t,
        fe.filter(([e]) => e >= 0.6 && e < 0.813),
      ),
      n = e(
        en,
        fe.filter(([e]) => e < 0.6),
      ),
      r = e(
        z,
        fe.filter(([e]) => e >= 0.813),
      );
    M(2, 0, 0.47, 0.9);
    let a = (e, t, n, r) => {
      let i = Math.max(1, Math.round(e.len / t));
      for (let t = 0; t < i; t++) {
        let a = (e.len * t) / i,
          o = (e.len * (t + 1)) / i,
          s = e.at((a + o) / 2, 0),
          c = tn(s[0], s[2]);
        M(2, 0, 0.4 + ((t * 0.37) % 0.3), 0.84 + ((t * 0.61) % 0.16)),
          j(
            e,
            a,
            o,
            0,
            c,
            n.filter((e) => e.s0 > a && e.s1 < o && e.y1 < c - 0.3),
            r,
            ((t * 7) % 3) * 0.07,
          );
      }
    };
    a($t, 3.2, [], 1.2),
      a(en, 4.5, [], 2.5),
      M(2, 0, 0.47, 0.9),
      j(Xe([At, -23], [At, -60]), 0, 37, 0, 12, [], 4),
      j(Xe([At, -60], [Zt[0], -60]), 0, Zt[0] - At, 0, 12.1, [], 1.4);
    let o = z.see(1, 0.45)[0],
      s = [
        [0.82, 0.838, !0],
        [0.845, 0.865, !1],
        [0.875, 0.905, !1],
        [0.915, 0.966, !1],
        [0.976, 1, !1],
      ].map(([e, t, n]) => ({
        s0: z.see(e, 0.45)[0],
        s1: z.see(t, 0.45)[0],
        y0: n ? 0.15 : 0.95,
        y1: 3.7,
        door: n,
      }));
    (s[s.length - 1].s1 = o + 1.1),
      s.push(
        { s0: o + 1.5, s1: o + 2.6, y0: 0.15, y1: 3.7, door: !0 },
        { s0: o + 3, s1: Math.min(o + 5.6, z.len - 0.4), y0: 0.95, y1: 3.7, door: !1 },
      ),
      M(2, 3, 0.36),
      j(z, 0, z.len, 0, 4, s, 0.9);
    for (let e of s) gt(z, e, 0.25);
    M(2, 2, 0.33);
    for (let e = 0; e < z.len; e += 1.3) A(z, e, Math.min(e + 1.3, z.len), 4, 4.5, 0, 0.5);
    M(2, 1, 0.36, 0.95),
      j(
        z,
        0,
        z.len,
        4,
        (e) => {
          let t = z.at(e, 0);
          return nn(t[0], t[2]);
        },
        [],
        1,
      ),
      (E = ct);
    for (let [e, a] of [
      [$t, t],
      [en, n],
      [z, r],
    ])
      for (let t of a)
        D(2, 3, Surface.DIRT, 0.5, 1, 0, 1.1),
          E.quad(
            k(e, t.s0, t.y0, 0.24),
            k(e, t.s1, t.y0, 0.24),
            k(e, t.s1, t.y1, 0.24),
            k(e, t.s0, t.y1, 0.24),
            t.s0,
            t.y0,
            t.s1,
            t.y1,
          ),
          E.noLamp(),
          O(De, Surface.PLAIN, 0.3, 1),
          A(e, t.s0 - 0.06, t.s0, t.y0 - 0.06, t.y1 + 0.06, 0.16, 0.27),
          A(e, t.s1, t.s1 + 0.06, t.y0 - 0.06, t.y1 + 0.06, 0.16, 0.27),
          A(e, t.s0, t.s1, t.y1, t.y1 + 0.06, 0.16, 0.27),
          A(e, t.s0, t.s1, t.y0 - 0.06, t.y0, 0.16, 0.27);
    for (let e of s) vt(z, e, 0.25, e.door ? 3 : 7, e.door ? 1.15 : 1.4);
    E.noLamp(), O(De, Surface.PLAIN, 0.3, 1);
    for (let e of s) {
      for (let t = 1; t * 0.8 < e.s1 - e.s0 - 0.3; t++)
        A(z, e.s0 + t * 0.8 - 0.03, e.s0 + t * 0.8 + 0.03, e.y0, e.y1, -0.22, -0.15);
      e.door || A(z, e.s0, e.s1, 2.7, 2.78, -0.22, -0.15);
    }
  }
  E = st;
  let rn = (e, t) => {
    let n = 0.1;
    E.noLamp(),
      O(De, Surface.PLAIN, 0.3, 1),
      E.box(e.wx - 0.06, e.wx + 0.06, e.wz - 0.06, e.wz + 0.06, 0, e.wy - 0.14),
      E.box(e.wx - n - 0.03, e.wx + n + 0.03, e.wz - n - 0.03, e.wz + n + 0.03, e.wy + n, e.wy + n + 0.04),
      E.rgb(1, 0.78, 0.36).data(Surface.GLOW, 0, 2, 0),
      E.box(e.wx - n, e.wx + n, e.wz - n, e.wz + n, e.wy - n, e.wy + n),
      pt.addLocal(e.wx, e.wy, e.wz, t, [1, 0.78, 0.34], 0.6, 0, Math.abs(e.wz * 0.137) % 1);
  };
  for (let e of [Ce[6], Ce[7], Ce[8]]) rn(e, 1.7);
  let an = 0.72,
    on = [
      [0.257, 0.261, 0.24, 0],
      [0.468, 0.261, 0.38, 0],
      [0.302, 0.3175, 0.25, 1],
      [0.507, 0.344, 0.32, 1],
      [0.359, 0.351, 0.27, 1],
      [0.378, 0.373, 0.24, 1],
      [0.476, 0.388, 0.21, 1],
      [0.507, 0.386, 0.21, 1],
      [0.6045, 0.358, 0.22, 0],
      [0.671, 0.33, 0.29, 0],
      [0.7025, 0.308, 0.3, 0],
    ].map(([e, t, n, r], i) => {
      let a = r ? S : 0,
        o = Ke(e, t, a + an);
      return { i, x: o[0], z: r ? Math.min(o[2], jt(o[0]) - n - 0.12) : o[2], y: a, r: n, turn: i * 1.7 };
    });
  for (let [e, t] of [
    [-1.45, -12.7],
    [-0.2, -13.3],
    [-1.35, -15.1],
    [-0.1, -15.9],
    [-1.4, -17.7],
    [-0.15, -18.5],
    [-1.3, -20.4],
    [0, -20.9],
  ])
    on.push({ i: on.length, x: e, z: t, y: S, r: 0.25, turn: on.length * 1.7 });
  let B = on[3],
    V = { x: B.x, y: B.y, z: B.z + B.r + 0.33 },
    sn = (e) => {
      let { x: t, z: n, y: a, r: o } = e,
        s = a + an,
        c = o * 0.55 + 0.08;
      E.lampFor(t, a + 1.3, n),
        O(De, Surface.PLAIN, 0.3, 1),
        E.box(t - 0.028, t + 0.028, n - 0.028, n + 0.028, a + 0.36, s - 0.03, !1);
      for (let i = 0; i < 3; i++) {
        let o = e.turn + i * 2.0944,
          s = Math.cos(o),
          l = Math.sin(o);
        r(E, t, a + 0.42, n, t + s * c * 0.75, a + 0.2, n + l * c * 0.75, 0.03),
          r(E, t + s * c * 0.75, a + 0.2, n + l * c * 0.75, t + s * c, a + 0.015, n + l * c, 0.03);
      }
      (E = dt), D(2, 2, Surface.PLAIN, 0.3, 1.6, 0, 1.06), St(t, n, s - 0.035, s, o), (E = st);
    },
    cn = (t, n, r, i, a) => {
      let o = nt.nv;
      nt.noLamp(), e(nt, t, n, r, i, a, 0);
      for (let e = o; e < nt.nv; e++)
        (nt.col[e * 3] = -1.22), (nt.col[e * 3 + 1] = 2), (nt.col[e * 3 + 2] = 3);
    },
    ln = [],
    un = (e, t, n) =>
      on.every((r) => r === e || Math.hypot(r.x - t, r.z - n) > r.r + 0.3) &&
      ln.every((e) => Math.hypot(e[0] - t, e[1] - n) > 0.52),
    H = (e, t, n, r = !1) => {
      let i = e.r + 0.33;
      for (let [r, a] of [
        [t, n],
        [-n, t],
        [n, -t],
        [-t, -n],
      ]) {
        let t = e.x + r * i,
          n = e.z + a * i;
        if (un(e, t, n)) return ln.push([t, n]), cn(t, n, e.y, r, a), [t, n];
      }
      return r
        ? (ln.push([e.x + t * i, e.z + n * i]),
          cn(e.x + t * i, e.z + n * i, e.y, t, n),
          [e.x + t * i, e.z + n * i])
        : null;
    };
  E = nt;
  for (let e of on) sn(e);
  let dn = (e, t = 1) => {
      E.lampFor(e.x, e.y + 1.3, e.z),
        wt(e.x - 0.1 * t, e.z - 0.015, e.y + an),
        e !== B &&
          Et(e.x + 0.13 * t, e.z + 0.05, e.y + an, fn[Math.floor((e.x * 7.3 + e.z * 3.1 + 100) % fn.length)]);
    },
    fn = [g(9049638), g(9049638), g(14206058), null];
  dn(B, -1);
  for (let e of [6, 7, 11, 12, 13, 14, 15, 16, 17, 18]) dn(on[e], e % 2 ? 1 : -1);
  E = st;
  let U = { x: 6.3, z: -10 },
    W = new re(65536);
  (W.orient = !0),
    W.setLamps(Ce),
    W.noLamp(),
    W.color(g(3352090), 2.2).data(Surface.PLAIN, 0.4, 1.4, 0),
    oe(W, [U.x, -0.1, U.z], [U.x - 0.2, 4.4, U.z - 0.1], 0.3, 0.2, 8),
    oe(W, [U.x - 0.2, 4.3, U.z - 0.1], [U.x - 1.6, 6.8, U.z - 0.3], 0.2, 0.1, 7),
    oe(W, [U.x - 0.2, 4.3, U.z - 0.1], [U.x + 0.9, 7.6, U.z - 0.8], 0.19, 0.1, 7);
  {
    let e = seededRandom(77),
      t = (e) => {
        let t = Math.hypot(e[0], e[1], e[2]) || 1;
        return [e[0] / t, e[1] / t, e[2] / t];
      },
      n = (e, t) => [e[1] * t[2] - e[2] * t[1], e[2] * t[0] - e[0] * t[2], e[0] * t[1] - e[1] * t[0]],
      r = g(3352090),
      a = (r, i, a, o, s) => {
        let c = t(n(i, [e() - 0.5, 1, e() - 0.5])),
          l = t(n(c, i));
        l[1] < 0 && (l = [-l[0], -l[1], -l[2]]);
        let u = [r[0] + i[0] * a * 0.42, r[1] + i[1] * a * 0.42, r[2] + i[2] * a * 0.42],
          d = [r[0] + i[0] * a, r[1] + i[1] * a - a * 0.12, r[2] + i[2] * a],
          f = s * 37,
          p = s * 91,
          m = W.vert(r[0], r[1], r[2], l[0], l[1], l[2], f, p, 1),
          h = W.vert(
            u[0] + c[0] * o * 0.5 - l[0] * o * 0.18,
            u[1] + c[1] * o * 0.5 - l[1] * o * 0.18,
            u[2] + c[2] * o * 0.5 - l[2] * o * 0.18,
            l[0],
            l[1],
            l[2],
            f + 0.03,
            p + 0.05,
            1,
          ),
          ee = W.vert(d[0], d[1], d[2], l[0], l[1], l[2], f, p + 0.1, 1),
          g = W.vert(
            u[0] - c[0] * o * 0.5 - l[0] * o * 0.18,
            u[1] - c[1] * o * 0.5 - l[1] * o * 0.18,
            u[2] - c[2] * o * 0.5 - l[2] * o * 0.18,
            l[0],
            l[1],
            l[2],
            f - 0.03,
            p + 0.05,
            1,
          ),
          _ = W.vert(u[0], u[1], u[2], l[0], l[1], l[2], f, p + 0.05, 1);
        for (let [e, t, n] of [
          [m, h, _],
          [h, ee, _],
          [ee, g, _],
          [g, m, _],
        ])
          W.tri3(e, t, n), W.tri3(e, n, t);
      },
      o = (r, o, s, c) => {
        let l = t([o[0] - r[0], o[1] - r[1], o[2] - r[2]]),
          u = t(n(l, [0, 1, 0]));
        for (let n = 0; n < s; n++) {
          let d = 0.12 + (0.9 * n) / (s - 1),
            f = [r[0] + (o[0] - r[0]) * d, r[1] + (o[1] - r[1]) * d, r[2] + (o[2] - r[2]) * d],
            p = n % 2 ? 1 : -1,
            m = 0.55 + e() * 0.7,
            h = (e() - 0.62) * 0.9,
            ee = e(),
            g =
              n >= s - 2
                ? t([l[0] + u[0] * p * 0.3, l[1] - 0.15 + h * 0.4, l[2] + u[2] * p * 0.3])
                : t([l[0] * 0.75 + u[0] * p * m, l[1] * 0.75 + h, l[2] * 0.75 + u[2] * p * m]);
          W.noLamp(),
            W.rgb(-(0.75 + ee * 1.05), 2, 2).data(Surface.PLAIN, ee, 0.6, 0),
            a(f, g, c * (0.26 + e() * 0.16), c * (0.11 + e() * 0.05), ee);
        }
      },
      s = (e, t, n, a) => {
        W.noLamp(), W.color(r, 2.2).data(Surface.PLAIN, 0.4, 1.4, 0), oe(W, e, t, n, a, 5);
      };
    for (let t = 0; t < 34; t++) {
      let n = t >= 18,
        r = n ? (t - 18) / 15 : t / 17,
        i = n
          ? 2.75 + Math.PI + (((t - 18) % 8) / 7 - 0.5) * 3.5 + (e() - 0.5) * 0.5
          : 2.75 + (e() - 0.5) * 1.3 + ((t % 3) - 1) * 0.3,
        a = 2.5 - r * 0.9 + e() * 0.7,
        c = 4.6 + r * 3.4,
        l = Math.cos(i),
        u = Math.sin(i) * 0.9 - (n ? 0 : 0.2),
        d = U.x - (n ? -0.25 : 0.5),
        f = U.z - (n ? 0.45 : 0.2),
        p = [d + l * a * 0.55, c + 0.25, f + u * a * 0.55],
        m = [d + l * a, c - 0.2 - a * 0.12, f + u * a];
      s([d, c, f], p, 0.07, 0.045), s(p, m, 0.045, 0.015), o(p, m, 9, 1);
      for (let t = 0; t < 7; t++) {
        let n = 0.16 + (0.8 * t) / 6,
          r = n < 0.55 ? n / 0.55 : (n - 0.55) / 0.45,
          i =
            n < 0.55
              ? [d + (p[0] - d) * r, c + (p[1] - c) * r, f + (p[2] - f) * r]
              : [p[0] + (m[0] - p[0]) * r, p[1] + (m[1] - p[1]) * r, p[2] + (m[2] - p[2]) * r],
          a = (t % 2 ? 1 : -1) * (0.6 + e() * 0.6),
          h = (0.95 - n * 0.4) * (0.75 + e() * 0.5),
          ee = l * Math.cos(a) - u * Math.sin(a),
          g = l * Math.sin(a) + u * Math.cos(a),
          _ = [i[0] + ee * h, i[1] + (e() - 0.6) * 0.55 * h, i[2] + g * h];
        s(i, _, 0.022, 0.008), o(i, _, 11, 1);
      }
    }
  }
  let pn = [],
    mn = (e, t, n, r = 0) => {
      let a = Math.cos(r),
        o = Math.sin(r),
        s = _(
          ot,
          e,
          { x: t, y: 0, z: n, yaw: r },
          Ce.map((e) => [(e.wx - t) * a - (e.wz - n) * o, e.wy, (e.wx - t) * o + (e.wz - n) * a, e.power]),
        ),
        c = s.geometry.attributes.color,
        l = s.geometry.attributes.aData;
      for (let e = 0; e < c.count; e++) {
        let t = Math.round(l.getX(e));
        (t === Surface.WALL || t === Surface.STONE) && c.setXYZ(e, -0.8, 2, 0);
      }
      (c.needsUpdate = !0), pn.push(s);
    };
  mn(
    { w: 11.4, d: 8, face: `N`, stories: 3, style: `town`, lit: 0.3, wall: 3, roof: 2, seed: 0.36, home: !0 },
    -3.5,
    21.4,
  ),
    mn(
      {
        w: 7.2,
        d: 8,
        face: `N`,
        stories: 4,
        style: `stucco`,
        lit: 0.25,
        wall: 4,
        roof: 1,
        seed: 0.22,
        home: !0,
      },
      11.2,
      21.4,
    ),
    mn(
      {
        w: 9,
        d: 10.2,
        face: `W`,
        stories: 3,
        style: `stucco`,
        lit: 0.3,
        wall: 1,
        roof: 2,
        seed: 0.31,
        home: !0,
      },
      17,
      -8.2,
    ),
    mn(
      {
        w: 9,
        d: 10.6,
        face: `W`,
        stories: 4,
        style: `town`,
        lit: 0.25,
        wall: 4,
        roof: 3,
        seed: 0.77,
        home: !0,
      },
      17,
      2.3,
    ),
    mn(
      {
        w: 9,
        d: 9.6,
        face: `W`,
        stories: 3,
        style: `town`,
        lit: 0.2,
        wall: 0,
        roof: 6,
        seed: 0.55,
        home: !0,
      },
      17,
      12.5,
    );
  let hn = { value: 0 },
    gn = b.walkMat();
  gn.uniforms.uTime = hn;
  let G = new ae(16384);
  G.reset(0, 0, 0, 0), G.setLamps(Ce);
  let _n = [],
    vn = 0,
    yn = 0,
    bn = (e) => (e ? ce[vn++ % ce.length] : le[yn++ % le.length]),
    xn = new Set([`lady`, `arlesienne`, `girl`]);
  (E = st),
    H(B, 0, 1, !0),
    G.lampFor(V.x, V.y + 1.2, V.z),
    G.figure([V.x, V.y, V.z, 0], [B.x, B.y, B.z, 0.37], [3, 1, 1, 0]);
  {
    let e = !0;
    y(G, () => (e ? ((e = !1), 0.55) : w()), { seated: !0, glass: !0, table: an, kind: `painter`, s: 1 });
  }
  let Sn = [],
    K = (e, t, n, r, i = {}) => {
      let [a, o] = H(e, t, n, !0),
        s = w(),
        c = !!i.reading;
      G.lampFor(e.x, e.y + 1.2, o),
        G.figure([a, e.y, o, 0], [e.x, e.y, e.z, s], [3, +!c, 1, 0]),
        y(G, w, { seated: !0, glass: !c, table: an, paper: c, kind: r, ...i }),
        Sn.push({
          ax: a,
          ay: e.y,
          az: o,
          bx: e.x,
          by: e.y,
          bz: e.z,
          speed: 0,
          mode: 3,
          p1: 0,
          p2: 0,
          phase: s,
          kind: r,
          tall: 1.2,
          woman: xn.has(r),
          voice: bn(xn.has(r)),
          last: -99,
        });
    },
    q = on,
    Cn = [1842214, 2504030, 3099194, 4861732, 3816018, 2310218, 5255264, 5909026].map(g),
    J = () => ({ top: Cn[Math.floor(w() * Cn.length)] });
  H(q[0], 1, 0),
    H(q[1], -1, 0),
    H(q[1], 1, 0),
    H(q[2], 1, 0),
    H(q[2], 0, -1),
    H(q[3], 0, -1),
    H(q[3], 1, 0),
    H(q[4], 0, 1),
    H(q[4], 0, -1),
    H(q[5], 0, -1),
    H(q[5], -1, 0),
    H(q[8], 0, 1),
    H(q[9], -1, 0),
    H(q[9], 1, 0),
    H(q[10], 0, -1),
    H(q[10], 1, 0),
    K(q[6], 0, -1, `gent`, J()),
    K(q[7], 0, -1, `worker`, J()),
    H(q[7], 1, 0),
    K(q[11], 0, -1, `lady`, J()),
    K(q[11], -1, 0, `gent`, { reading: !0, ...J() }),
    K(q[12], 0, -1, `gent`, J()),
    K(q[12], 1, 0, `worker`, J()),
    K(q[12], 0, 1, `lady`, J()),
    K(q[13], 0, -1, `arlesienne`, J()),
    K(q[13], 1, 0, `zouave`),
    K(q[14], 0, -1, `patron`, { reading: !0, ...J() }),
    K(q[14], -1, 0, `lady`, J()),
    K(q[15], 0, -1, `gent`, J()),
    K(q[15], -1, 0, `worker`, J()),
    K(q[16], 0, -1, `lady`, J()),
    K(q[16], 0, 1, `gent`, J()),
    K(q[17], 0, -1, `patron`, J()),
    K(q[18], 0, -1, `worker`, J()),
    K(q[18], -1, 0, `lady`, J());
  {
    let e = -9.25,
      t = N(e) + 0.42,
      n = w();
    cn(t, e, S, -1, 0),
      G.lampFor(t + 1, 1.4, e),
      G.figure([t, S, e, 0], [t + 1, S, e, n], [3, 0, 0, 0]),
      y(G, w, { seated: !0, kind: `gent`, top: g(1381660), legs: g(1381660) });
  }
  let Y = (() => {
    let e = Ke(0.4435, 0.337, S);
    return {
      ax: e[0],
      ay: S,
      az: e[2],
      bx: B.x - B.r - 0.42,
      by: S,
      bz: B.z + 0.1,
      speed: 1,
      mode: 1,
      p1: 3.5,
      p2: 6.5,
      phase: 0,
      kind: `waiter`,
      tall: 1.72,
    };
  })();
  G.lampFor(Y.ax, 1.4, Y.az + 1.5),
    G.figure([Y.ax, Y.ay, Y.az, Y.speed], [Y.bx, Y.by, Y.bz, Y.phase], [1, Y.p1, Y.p2, 0]),
    y(G, w, { kind: `waiter`, top: g(15328466), hold: { L: `tray` } });
  let wn = (e, t, n, r, i, a, o = {}, s = 0) => {
    let c = 2 + w() * 5,
      l = 2 + w() * 5;
    a.forEach((u, d) => {
      let f = a.length > 1 ? (d ? 0.34 : -0.34) : 0;
      G.lampFor(clamp((e + n) / 2, -1, 4), 1.2, clamp((t + r) / 2, -12, -2)),
        G.figure([e, 0, t, i], [n, 0, r, s], [1, c, l, f]),
        y(G, w, { kind: u, x0: f, ...(d === 0 ? o : {}) });
    });
    let u = xn.has(a[0]);
    _n.push({
      ax: e,
      ay: 0,
      az: t,
      bx: n,
      by: 0,
      bz: r,
      speed: i,
      mode: 1,
      p1: c,
      p2: l,
      phase: s,
      kind: a[0],
      tall: a[0] === `boy` || a[0] === `girl` ? 1.15 : 1.72,
      child: a[0] === `boy` || a[0] === `girl`,
      woman: u,
      voice: bn(u),
      last: -99,
    });
  };
  {
    let e = Ke(0.7805, 0.356, 0),
      t = Ke(0.675, 0.337, 0);
    wn(e[0], e[2], 3, 9, 1, [`lady`, `gent`], { top: g(11049534) }, 0),
      wn(t[0], t[2], 5.6, 2.5, 1.9, [`boy`], { top: g(14856734), legs: g(13211674) }, 0);
  }
  wn(-0.6, 6, 7.5, -12, 1.05, [`gent`], { cane: !0 }),
    wn(7.5, -14, -0.7, 8, 1.25, [`worker`], { hold: { R: `lantern` } }),
    wn(6, 6, 3.3, -30, 0.95, [`lady`, `arlesienne`]),
    wn(8.2, -6, -0.6, -2.4, 1.3, [`zouave`]),
    wn(2.3, -40, 3.2, 14, 1.35, [`postman`]),
    wn(-0.8, 4.5, 10, 3, 1.1, [`arlesienne`]),
    wn(4.4, 13, 2.6, -9.5, 0.9, [`worker`, `worker`]);
  {
    G.lampFor(4.5, 1.2, -22),
      G.figure([4.9, 0, -26, 0], [4.4, 0, -29, w()], [0, 0.5, 0, 0]),
      y(G, w, { kind: `lady`, top: g(11549218) });
    let e = 9.4,
      t = -14.6;
    G.lampFor(e, 1.2, t),
      G.figure([e, 0, t, 0], [8.4, 0, -14, w()], [5, 1, 0, 0]),
      y(G, w, { kind: `worker`, violin: !0, bow: !0 });
    for (let [n, r, i] of [
      [-1.9, 1.4, `lady`],
      [-2.4, -0.4, `gent`],
      [-1.2, 2.5, `girl`],
      [-0.2, 2.3, `worker`],
    ])
      G.lampFor(e + n, 1.2, t + r),
        G.figure([e + n, 0, t + r, 0], [e, 0, t, w()], [0, 0.5, 0, 0]),
        y(G, w, { kind: i });
    let n = 9.6,
      r = -7.6,
      i = 1.25,
      a = w();
    G.lampFor(n, 1.2, r),
      G.figure([n, 0, r, 0], [9.94, 0, r, a], [4, i, 0, 0]),
      y(G, w, { kind: `gent` }),
      G.figure([n, 0, r, 0], [9.26, 0, r, a], [4, i, 0, 0]),
      y(G, w, { kind: `lady` });
    for (let e = 0; e < 2; e++) {
      let t = e * 2.6 + 0.4;
      G.lampFor(U.x, 1.2, U.z),
        G.figure(
          [U.x, 0, U.z, 0],
          [U.x + Math.cos(t) * 1.35, 0, U.z + Math.sin(t) * 1.35, w()],
          [4, 0.82, 1, 0],
        ),
        y(G, w, { kind: e ? `girl` : `boy` });
    }
    G.lampFor(8.4, 1.2, -18.4),
      G.figure([8, 0, -18, 0], [7.7, 0, -17.2, w()], [5, 0, 0, 0]),
      y(G, w, { kind: `lady`, broom: !0 });
  }
  let Tn = new Mesh(G.build(), gn);
  Tn.frustumCulled = !1;
  let En = te(b, 11),
    X = { a: [2, -46], b: [6.6, 36] },
    Dn = Math.hypot(X.b[0] - X.a[0], X.b[1] - X.a[1]),
    On = (X.b[0] - X.a[0]) / Dn,
    kn = (X.b[1] - X.a[1]) / Dn,
    An = c(b.glowMat, 64),
    jn = ne(st, $e),
    Mn = ne(ct, it),
    Nn = ne(lt, at),
    Pn = ne(ut, ot),
    Fn = ne(dt, et),
    In = ne(nt, tt),
    Ln = ne(ft, rt),
    Rn = ne(W, $e),
    zn = new Mesh(pt.build(), b.glowMat);
  (zn.frustumCulled = !1),
    (zn.renderOrder = 60),
    Re.add(Ze.mesh, jn, Fn, In, Mn, Nn, Ln, Pn, Rn, ...pn, zn, Tn, En.group, An.mesh);
  let Bn = new Vector3(V.x, V.y + 1.25, V.z),
    Vn = 0.42,
    Hn = 0.78,
    Z = {
      pos: new Vector3(Bn.x + Vn, Bn.y + Hn, Bn.z + 1.85),
      look: new Vector3(Bn.x, Bn.y + 0.3, Bn.z - 10),
      fov: 56,
      roll: 0,
    },
    Un = { x: 5.1, y: 0, z: -8.3, yaw: Math.PI / 2 - 0.25, snap: !0 },
    Wn = ie(),
    Gn = -0.1,
    Kn = 0.05,
    qn = new Vector3(We.pos[0], We.pos[1], We.pos[2]),
    Q = {
      t: 0,
      clock: 0,
      yaw: Gn,
      pitch: Kn,
      yawT: Gn,
      pitchT: Kn,
      lookY: 0,
      lookP: 0,
      glass: 1,
      glasses: 1,
      sips: 0,
      raised: -9,
      spark: 0,
      hailT: 7,
      told: 0,
      emptyTold: !1,
      saying: null,
      answer: null,
      cartT: 16,
      cartDir: 0,
      cartS: 9,
      star: null,
      starT: 18,
    },
    $ = { x: 0, y: 0, z: 0 },
    Jn = { x: 0, y: 0 },
    Yn = new Vector4(),
    Xn = document.getElementById(`pad-jump`),
    Zn = Xn ? Xn.textContent : ``;
  Xn && (Xn.textContent = `Santé`),
    (C.custom.innerHTML = `<div class="p-glass"><span><i></i></span><em>your glass</em></div>`);
  let Qn = C.custom.querySelector(`i`),
    $n = C.custom.querySelector(`em`),
    er = () => {
      (Qn.style.height = `${Math.round(clamp(Q.glass, 0, 1) * 100)}%`),
        ($n.textContent =
          Q.glass <= 0.01
            ? `empty — the waiter is on his way over`
            : Q.glasses > 1
              ? `your glass · the ${[``, `first`, `second`, `third`, `fourth`, `fifth`, `sixth`][Q.glasses] || `latest`}`
              : `your glass`);
    },
    tr = null;
  function nr(e, t, n = null) {
    Q.saying && Q.saying.el.remove();
    let r = document.createElement(`div`);
    (r.className = `bubble mine`), (r.textContent = t), C.labels.appendChild(r);
    let i = document.createRange();
    i.selectNodeContents(r);
    let a = i.getBoundingClientRect().width,
      o = getComputedStyle(r);
    a > 0 &&
      (r.style.width = `${Math.ceil(a + parseFloat(o.paddingLeft) + parseFloat(o.paddingRight)) + 1}px`);
    let s = clamp(t.split(/\s+/).length * 0.36 + 1.3, 2.6, 6);
    if (((Q.saying = { who: e, el: r, t: s }), (e.last = Q.clock), n && !Pe.muted)) {
      try {
        tr?.pause();
      } catch {}
      (tr = new Audio(`/hails/${n}.mp3`)), (tr.volume = 0.9), tr.play().catch(() => {});
    }
  }
  let rr = new Map();
  function ir(e) {
    let t = rr.get(e);
    (t && t.length) || ((t = [...(we[e] || we.george)].sort(() => Math.random() - 0.5)), rr.set(e, t));
    let n = t.pop();
    return { text: se(ue[e][n]), clip: `${e}.${n}` };
  }
  function ar(e, t) {
    let n = null,
      r = e;
    for (let e of [..._n, ...Sn]) {
      if (e.child || Q.clock - e.last < t) continue;
      l(e, hn.value, $);
      let i = Math.hypot($.x - V.x, $.z - V.z);
      if (i >= r * (e.mode === 3 ? 0.62 : 1)) continue;
      let a = d(Le, $.x, $.y + e.tall, $.z, Jn);
      !a ||
        a.x < 40 ||
        a.x > window.innerWidth - 40 ||
        a.y < 60 ||
        a.y > window.innerHeight - 40 ||
        ((r = i / (e.mode === 3 ? 0.62 : 1)), (n = e));
    }
    return n;
  }
  function or() {
    Object.assign(Q, {
      t: 0,
      clock: 0,
      yaw: Gn,
      pitch: Kn,
      yawT: Gn,
      pitchT: Kn,
      glass: 1,
      glasses: 1,
      sips: 0,
      raised: -9,
      spark: 0,
      hailT: 7,
      told: 0,
      emptyTold: !1,
      answer: null,
      cartT: 16,
      cartDir: 0,
      cartS: 9,
      star: null,
      starT: 18,
    }),
      (hn.value = 0),
      (Q.saying &&= (Q.saying.el.remove(), null));
    for (let e of [..._n, ...Sn]) e.last = -99;
    C.points(0), C.lives(0, 0), C.clock(`Place du Forum, Arles · September 1888`), er();
  }
  function sr() {
    if (((Q.raised = Q.clock), (Q.spark = 1), Pe.star(), Q.glass > 0.01)) {
      (Q.glass = Math.max(0, Q.glass - 0.2)), Q.sips++, C.note(Ee[(Q.sips - 1) % Ee.length], 2);
      let e = ar(12, 9);
      e && (Q.answer = { who: e, t: 0.7 });
    } else C.note(`Empty! The waiter will be over in a moment`, 2.4);
    er();
  }
  function cr(e, t, n, r) {
    (Q.t += e),
      n && (Q.clock += e),
      (hn.value += e * (n ? 1 : r)),
      (Ze.uniforms.uTime.value += e),
      (Ze.uniforms.uLive.value = r);
    let i =
      (1 - smoothstep(0.03, 0.42, b.camera.position.distanceTo(qn) / qn.distanceTo(Z.pos))) *
      (1 - 0.04 * smoothstep(0, 0.2, r));
    for (let e of [$e, et, rt, it, at, ot]) e.uniforms.uCast.value = i;
    b.tune({
      bloom: 0.4 * r * (1 - 0.6 * i),
      vignette: 0.3 * r * (1 - i),
      outline: 0.8 * r * (1 - i),
      ao: 0.6 * r * (1 - i),
    }),
      n &&
        (t.looking && ((Q.yawT -= t.lookYaw - Q.lookY), (Q.pitchT += t.lookPitch - Q.lookP)),
        (Q.yawT += t.steer * 1.5 * e),
        (Q.pitchT += (t.throttle - t.brake) * 0.8 * e),
        (Q.pitchT = clamp(Q.pitchT, -0.36, 0.86)),
        (Q.yawT = clamp(Q.yawT, -0.9, 3.5)),
        t.jumpPressed && Q.clock - Q.raised > 1.3 && sr(),
        !Q.told && Q.clock > 1.2
          ? ((Q.told = 1),
            C.note(
              Ie.touch
                ? `Drag to look about · Santé raises your glass`
                : `Drag to look about · SPACE raises your glass`,
              5,
            ))
          : Q.told === 1 && Q.clock > 26 && ((Q.told = 2), C.note(`Stay as long as you like`, 3.4))),
      (Q.lookY = t.lookYaw),
      (Q.lookP = t.lookPitch),
      (Q.yaw = damp(Q.yaw, Q.yawT, 9, e)),
      (Q.pitch = damp(Q.pitch, Q.pitchT, 9, e));
    let a = Math.sin(Q.yaw),
      o = Math.cos(Q.yaw),
      c = Math.cos(Q.pitch),
      u = Math.sin(Q.pitch),
      p = 0.012 * Math.sin(Q.t * 0.9),
      h = 1.25 + 0.6000000000000001 * (1 - smoothstep(0.5, 1.5, Math.abs(Math.atan2(a, o))));
    Z.pos.set(Bn.x - a * h + o * Vn, Bn.y + Hn + p - u * 0.5, Bn.z + o * h + a * Vn),
      Z.look.set(Z.pos.x + a * c * 10, Z.pos.y + u * 10 - 0.9, Z.pos.z - o * c * 10);
    let ee = b.view();
    (Z.fov = clamp((2 * Math.atan(Math.tan(21 * pe) * (ee.H / ee.W))) / pe, 56, 80)),
      Object.assign(Wn, {
        x: Un.x,
        y: -30,
        z: Un.z,
        heading: 0,
        walk: !0,
        stride: 0,
        park: Un,
        speed: 0,
        ground: -30,
      }),
      m(Ne, Wn, e, Fe, 0),
      Ne.setLamp(Yn.set(3.4, 3, -7.4, 0.6)),
      Pe.update({ speed: 0, grounded: !0, walking: !0 }, 1),
      Q.cartDir === 0
        ? (n && (Q.cartT -= e), Q.cartT <= 0 && (Q.cartDir = Q.cartS < Dn / 2 ? 1 : -1))
        : ((Q.cartS += Q.cartDir * 3.5 * e),
          ((Q.cartDir > 0 && Q.cartS > Dn) || (Q.cartDir < 0 && Q.cartS < 9)) &&
            ((Q.cartS = clamp(Q.cartS, 9, Dn)), (Q.cartDir = 0), (Q.cartT = 14 + Math.random() * 16)));
    let g = X.a[0] + On * Q.cartS,
      _ = X.a[1] + kn * Q.cartS,
      te = Q.cartDir < 0 ? -1 : 1;
    if (
      (En.group.position.set(g, 0, _),
      (En.group.rotation.y = Math.atan2(-On * te, -kn * te)),
      En.update(e, Q.cartDir ? 3.5 : 0),
      En.mat.uniforms.uDynLamp.value.set(clamp(g - 1.5, -1, 5), 3, clamp(_, -14, 2), 0.8),
      Q.answer && (Q.answer.t -= e) <= 0)
    ) {
      let e = Q.answer.who,
        t = ir(e.voice);
      (Q.answer = null), nr(e, t.text, t.clip), (Q.hailT = Math.max(Q.hailT, 9));
    }
    if (n && !Q.saying && !Q.answer && (Q.hailT -= e) <= 0) {
      let e = ar(7.5, 34);
      if (e && e.mode === 1) {
        let t = ir(e.voice);
        nr(e, t.text, t.clip), (Q.hailT = 11 + Math.random() * 9);
      } else Q.hailT = 1.5;
    }
    if (
      (n &&
        Q.glass <= 0.01 &&
        !Q.emptyTold &&
        Q.clock - Q.raised > 2.2 &&
        ((Q.emptyTold = !0), C.note(`The glass is empty — the waiter will be over`, 3)),
      n &&
        Q.glass <= 0.01 &&
        Q.clock - Q.raised > 2.5 &&
        (l(Y, hn.value, $), Math.hypot($.x - Y.bx, $.z - Y.bz) < 0.6))
    ) {
      (Q.glass = 1), Q.glasses++, (Q.emptyTold = !1), er(), Pe.orb(3);
      let [e, t] = Te[(Q.glasses - 2) % Te.length];
      nr(Y, se(ue[e][t]), `${e}.${t}`), C.note(`The waiter fills your glass`, 2.6);
    }
    if (Q.saying) {
      let t = Q.saying;
      if (((t.t -= e), t.t <= 0)) t.el.remove(), (Q.saying = null);
      else {
        t.t < 0.6 && t.el.classList.add(`going`), l(t.who, hn.value, $);
        let e = d(Le, $.x, $.y + t.who.tall + 0.14, $.z, Jn);
        if (!e) t.el.style.display = `none`;
        else {
          t.el.style.display = ``;
          let n = Math.hypot($.x - Z.pos.x, $.z - Z.pos.z),
            r = clamp(14 / Math.max(n, 1), 0.7, 1);
          t.el.style.transform = `translate(-50%, -100%) translate(${clamp(e.x, 120, window.innerWidth - 120).toFixed(1)}px, ${Math.max(70, e.y).toFixed(1)}px) scale(${r.toFixed(3)})`;
        }
      }
    }
    An.begin();
    for (let e = 0; e < 6; e++) {
      let t = Q.t * (1.3 + e * 0.37) + e * 2.1,
        n = 0.34 + 0.2 * Math.sin(Q.t * 0.7 + e);
      An.put(
        Bt.x + Math.cos(t) * n,
        Bt.y - 0.1 + 0.22 * Math.sin(Q.t * 2.3 + e * 1.7),
        Bt.z + Math.sin(t) * n,
        0.022,
        [1, 0.9, 0.6],
        0.5 * r,
        3,
        e,
      );
    }
    if (
      ((Q.spark = Math.max(0, Q.spark - e * 1.5)),
      Q.spark > 0 &&
        An.put(
          V.x + (B.x - V.x) * 0.6,
          B.y + an + 0.16 + (1 - Q.spark) * 0.12,
          V.z + (B.z - V.z) * 0.6,
          0.5 * Q.spark + 0.12,
          [1, 0.92, 0.7],
          Q.spark * 1.6,
          3,
          0.3,
        ),
      n && !Q.star && (Q.starT -= e) <= 0)
    ) {
      let e = Math.random() * 6.28;
      (Q.star = {
        x: Math.cos(e) * 40 + 2,
        y: 46 + Math.random() * 14,
        z: -30 + Math.sin(e) * 22,
        vx: (Math.random() - 0.5) * 30,
        vy: -9 - Math.random() * 6,
        vz: (Math.random() - 0.5) * 30,
        t: 0,
      }),
        (Q.starT = 22 + Math.random() * 30);
    }
    if (Q.star) {
      let t = Q.star;
      t.t += e;
      let n = Math.sin(Math.min(1, t.t / 1.1) * Math.PI);
      for (let e = 0; e < 6; e++) {
        let r = t.t - e * 0.035;
        An.put(
          t.x + t.vx * r,
          t.y + t.vy * r,
          t.z + t.vz * r,
          1.3 - e * 0.16,
          [0.9, 0.97, 1],
          n * (1 - e / 6) * 1.6,
          3,
          e,
        );
      }
      t.t > 1.1 && (Q.star = null);
    }
    return An.end(), null;
  }
  return {
    group: Re,
    cam: Z,
    start: or,
    update: cr,
    g: Q,
    pose: We,
    frame: `then`,
    fit: !0,
    leave: [2.3, 5.3],
    folk: _n,
    sitters: Sn,
    waiter: Y,
    tables: on,
    seat: V,
    clock: hn,
    look: {
      fog: he,
      fogRange: [42, 118],
      moonDir: [0.4, 0.75, 0.5],
      moonCol: [0.085, 0.13, 0.3],
      ambSky: [0.035, 0.058, 0.16],
      ambGround: [0.03, 0.035, 0.075],
      warm: [1, 0.7, 0.22],
      glow: 1,
      outline: 0,
      vignette: 0,
      ao: 0,
      bloom: 0,
    },
    dispose() {
      Q.saying && Q.saying.el.remove();
      try {
        tr?.pause();
      } catch {}
      Xn && (Xn.textContent = Zn),
        Ne.setLamp(Yn.set(0, -999, 0, 0)),
        Re.traverse((e) => {
          e.geometry && e.geometry.dispose(),
            e.material &&
              e.material !== b.glowMat &&
              e.material !== b.paintMat &&
              e.material !== b.walkerMat &&
              e.material !== En.mat &&
              e.material.dispose();
        }),
        En.dispose();
    },
  };
}
export { Me as default };
