/**
 * levels/rhone —— Starry Night Over the Rhône / 「Ride the Reflections」
 *
 * 玩法：河面上只有**灯的倒影**能承住自行车，暗水不行。踩在亮条上骑，
 * 遇到条与条之间的缺口要跳过去（Space，按住跳得远），W 猛蹬。
 * 掉进暗水扣一条命，三条命掉光就 "THE RIVER HAS HIM" 结算。
 *
 * 坐标系统（这一关最容易看晕的地方）：
 *   th   —— 极角，绕河湾的方位
 *   rho  —— 离岸距离（沿半径往外）
 *   H[]  —— 一组"灯影带"，每条带有 th 中心、角度半宽、径向起止 r0/r1
 *   wn(th, rho) —— 查脚下有没有亮条；返回 null 就是暗水，站不住
 * 玩家其实一直在半径方向往外骑（rho 增大），到对岸就算过关。
 *
 * 站不住的表现：`y = v ? 0.02 : -9`——没亮条时地面高度直接给 -9，
 * 于是重力把骑手拉下去，`$.y < -0.25` 就扣命。所以"掉水"不是碰撞检测，是高度判定。
 *
 * 静置不操作会一路漂出亮条、连掉三条命、弹出结算卡——**这是设计，不是 bug**。
 * 验收时用它做对照：两边结算卡上的 "N m out from the bank" 必须一模一样。
 *
 * 来源：dump/assets/rhone-*.js（Vite 的按需加载 chunk），已还原 three 的符号名。
 */


import { ClampToEdgeWrapping, DataTexture, FloatType, Group, LinearFilter, Mesh, NearestFilter, RedFormat, UnsignedByteType, Vector3, Vector4 } from "../../vendor/three.module.js";
import { clamp, damp, lerp, seededRandom, smoothstep } from "../lib/mathx.js";
import { Surface } from "../lib/mesh.js";
import { a as c, f, h as m, i as h, l as g, n as v, o as y, p as b, s as S, t as C, u as ne, v as re, x as ie } from "../world/kitlib.js";

var ae = 0.6,
  oe = {
    boatA: {
      at: [0.36834, 0.27958, 0.67086, 0.49905],
      s: [0.1792, 0.08984, 0.57861, 0.98828],
      base: [
        [0.371, 0.316],
        [0.38, 0.304],
        [0.39, 0.2975],
        [0.4, 0.2935],
        [0.42, 0.29],
        [0.44, 0.288],
        [0.455, 0.2865],
        [0.47, 0.2855],
        [0.5, 0.285],
        [0.53, 0.2845],
        [0.56, 0.284],
        [0.59, 0.2835],
        [0.61, 0.2832],
        [0.625, 0.2848],
        [0.635, 0.2875],
        [0.645, 0.2915],
        [0.655, 0.2965],
        [0.668, 0.301],
      ],
    },
    boatB: {
      at: [0.3628, 0.23712, 0.49408, 0.45849],
      s: [0.00293, 0.08203, 0.17627, 0.98828],
      base: [
        [0.3655, 0.284],
        [0.372, 0.279],
        [0.385, 0.269],
        [0.4, 0.2605],
        [0.42, 0.253],
        [0.44, 0.2485],
        [0.455, 0.246],
        [0.4705, 0.2452],
      ],
    },
    couple: {
      at: [0.7071, 0, 0.82027, 0.2104],
      s: [0.58154, 0.12695, 0.73096, 0.98828],
      base: [
        [0.7065, 0.015],
        [0.814, 0.015],
      ],
    },
  },
  se = [
    [-0.08, 0.095],
    [0, 0.115],
    [0.05, 0.135],
    [0.1, 0.15],
    [0.15, 0.16],
    [0.2, 0.165],
    [0.25, 0.17],
    [0.3, 0.18],
    [0.34, 0.195],
    [0.37, 0.215],
    [0.4, 0.232],
    [0.43, 0.244],
    [0.47, 0.25],
    [0.52, 0.262],
    [0.58, 0.27],
    [0.63, 0.284],
    [0.668, 0.3],
    [0.69, 0.292],
    [0.72, 0.283],
    [0.78, 0.262],
    [0.85, 0.24],
    [0.92, 0.228],
    [1, 0.22],
    [1.08, 0.214],
  ],
  ce = [
    [-0.08, 0.385],
    [0, 0.435],
    [0.04, 0.455],
    [0.08, 0.472],
    [0.12, 0.487],
    [0.16, 0.5],
    [0.2, 0.51],
    [0.24, 0.518],
    [0.28, 0.524],
    [0.32, 0.529],
    [0.36, 0.533],
    [0.4, 0.536],
    [0.44, 0.539],
    [0.48, 0.542],
    [0.5, 0.545],
    [0.52, 0.547],
    [0.56, 0.548],
    [0.6, 0.549],
    [0.7, 0.549],
    [0.8, 0.548],
    [0.9, 0.547],
    [1, 0.546],
    [1.08, 0.545],
  ],
  le = [
    [-0.08, 0.512],
    [0, 0.525],
    [0.05, 0.532],
    [0.1, 0.538],
    [0.15, 0.543],
    [0.2, 0.548],
    [0.25, 0.551],
    [0.3, 0.553],
    [0.35, 0.555],
    [0.4, 0.556],
    [0.45, 0.557],
    [0.5, 0.558],
    [0.56, 0.559],
    [0.65, 0.558],
    [0.75, 0.557],
    [0.85, 0.556],
    [0.95, 0.555],
    [1.08, 0.554],
  ],
  ue = [
    [0.01, 0.585, 0.01],
    [0.026, 0.585, 0.01],
    [0.072, 0.558, 0.008],
    [0.086, 0.558, 0.008],
    [0.17, 0.572, 0.03],
    [0.215, 0.58, 0.01],
    [0.268, 0.575, 0.028],
    [0.37, 0.572, 0.026],
    [0.447, 0.575, 0.024],
    [0.548, 0.563, 0.016],
    [0.567, 0.561, 0.016],
    [0.627, 0.556, 0.014],
    [0.655, 0.554, 0.014],
    [0.681, 0.554, 0.014],
    [0.722, 0.556, 0.012],
    [0.797, 0.546, 0.014],
    [0.922, 0.551, 0.026],
    [0.966, 0.546, 0.026],
  ],
  de = [
    [0.172, 0.019, 0.415, 0.135],
    [0.273, 0.016, 0.492, 0.2],
    [0.378, 0.015, 0.5, 0.275],
    [0.457, 0.014, 0.512, 0.33],
    [0.563, 0.021, 0.527, 0.3],
    [0.66, 0.034, 0.537, 0.33],
    [0.812, 0.012, 0.475, 0.33],
    [0.888, 0.014, 0.51, 0.27],
    [0.937, 0.016, 0.497, 0.25],
    [0.987, 0.014, 0.49, 0.25],
  ],
  fe = [
    [-0.08, 0.6],
    [0, 0.6],
    [0.085, 0.6],
    [0.137, 0.6],
    [0.165, 0.602],
    [0.2, 0.603],
    [0.25, 0.6],
    [0.3, 0.598],
    [0.35, 0.595],
    [0.4, 0.592],
    [0.45, 0.59],
    [0.5, 0.586],
    [0.52, 0.58],
    [0.55, 0.568],
    [0.6, 0.566],
    [0.7, 0.565],
    [0.75, 0.56],
    [0.85, 0.558],
    [0.92, 0.56],
    [1, 0.562],
    [1.08, 0.562],
  ],
  pe = [
    [0.207, 0.004, 0.62],
    [0.26, 0.003, 0.615],
    [0.318, 0.004, 0.612],
    [0.388, 0.003, 0.61],
    [0.458, 0.004, 0.6],
    [0.615, 0.004, 0.59],
  ],
  me = { left: 0.102, right: 0.135, eaves: 0.637, tip: [0.1135, 0.676] },
  he = [
    [-0.08, 0.63],
    [0, 0.612],
    [0.02, 0.625],
    [0.035, 0.64],
    [0.05, 0.645],
    [0.07, 0.63],
    [0.085, 0.606],
    [0.1, 0.602],
    [0.137, 0.602],
    [0.145, 0.628],
    [0.16, 0.636],
    [0.17, 0.636],
    [0.176, 0.604],
  ],
  ge = [
    [-0.08, 0.64],
    [0, 0.622],
    [0.018, 0.634],
    [0.033, 0.65],
    [0.052, 0.655],
    [0.072, 0.642],
    [0.088, 0.64],
    [0.096, 0.69],
    [0.141, 0.69],
    [0.146, 0.646],
    [0.172, 0.646],
    [0.18, 0.606],
    [0.2, 0.604],
    [0.25, 0.601],
    [0.3, 0.599],
    [0.35, 0.596],
    [0.4, 0.593],
    [0.45, 0.591],
    [0.5, 0.587],
    [0.52, 0.581],
    [0.55, 0.569],
    [0.6, 0.567],
    [0.7, 0.566],
    [0.75, 0.561],
    [0.85, 0.559],
    [0.92, 0.561],
    [1, 0.563],
    [1.08, 0.563],
  ],
  _e = {
    A: {
      rail: [
        [0.371, 0.3225],
        [0.38, 0.3235],
        [0.39, 0.321],
        [0.4, 0.319],
        [0.42, 0.315],
        [0.44, 0.312],
        [0.46, 0.3095],
        [0.48, 0.307],
        [0.5, 0.305],
        [0.52, 0.3035],
        [0.54, 0.302],
        [0.56, 0.301],
        [0.58, 0.3],
        [0.6, 0.2995],
        [0.62, 0.2995],
        [0.64, 0.301],
        [0.655, 0.303],
        [0.668, 0.304],
      ],
      masts: [
        [0.5013, 0.296, 0.5013, 0.479],
        [0.6074, 0.296, 0.6068, 0.488],
      ],
      rig: [
        [0.4998, 0.463, 0.482, 0.334],
        [0.503, 0.463, 0.546, 0.309],
        [0.5035, 0.376, 0.524, 0.31],
      ],
    },
    B: {
      rail: [
        [0.3655, 0.2915],
        [0.38, 0.2885],
        [0.4, 0.285],
        [0.42, 0.2825],
        [0.44, 0.2805],
        [0.46, 0.2795],
        [0.4705, 0.279],
      ],
      masts: [[0.463, 0.247, 0.4656, 0.449]],
      rig: [[0.4662, 0.36, 0.4885, 0.311]],
    },
  },
  ve = Math.PI / 180,
  T = 7.5,
  E = { pos: [0, T, 0], yaw: 0, pitch: -5.35 * ve, vfov: 64 * ve },
  ye = 7.5,
  be = 12,
  xe = 4.5,
  Se = 19,
  Ce = 6.3,
  we = 5.2,
  Te = 8,
  D = 4,
  Ee = 2.45,
  De = 13,
  Oe = 15,
  ke = 3.4,
  Ae = 20,
  je = 50,
  Me = 1.35,
  Ne = 3.4,
  Pe = 24.5,
  Fe = 3 * ve,
  Ie = 2.2,
  Le = [1, 0.86, 0.46],
  Re = [0.72, 1, 0.78],
  ze = y(10470632),
  Be = y(15266559),
  Ve = y(5926798),
  He = y(3557484),
  Ue = y(1186352),
  We = [1, 0.78, 0.34],
  Ge = y(1455407),
  Ke = y(725017),
  qe = y(857638),
  Je = {
    ramp: [
      [0.001, 0.006, 0.021],
      [0.003, 0.026, 0.071],
      [0.014, 0.07, 0.153],
      [0.055, 0.168, 0.294],
      [0.222, 0.414, 0.541],
    ],
    mean: [0.048, 0.126, 0.213],
    scan: 0.94,
    level: 0.42,
    wander: 0.42,
    row: 0.0058,
    long: 0.028,
  },
  Ye = 0.535,
  Xe = [
    [0.69, 0.36, 0.79, 0.5],
    [0.05, 0.02, 0.6, 0.14],
    [0.262, 0.34, 0.284, 0.48],
    [0.368, 0.36, 0.388, 0.49],
    [0.552, 0.4, 0.575, 0.51],
    [0.879, 0.33, 0.897, 0.5],
    [0.928, 0.31, 0.947, 0.49],
    [0.84, 0.02, 0.99, 0.17],
  ],
  Ze = [2, 2, 3, 3, 4, 4, 6, 5];
function O(e, t, n, r) {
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
function k(k) {
  let { def: Qe, tex: $e, bike: et, audio: A, hud: j, shared: tt, device: nt } = k,
    rt = new Group(),
    it = [0.028, 0.06, 0.11],
    at = Math.tan(E.vfov / 2),
    ot = at * Qe.aspect,
    st = Math.cos(E.pitch),
    ct = Math.sin(E.pitch),
    M = (-7.5 * ct) / st,
    lt = (e, t) => {
      let n = (e - 0.5) * 2 * ot,
        r = (t - 0.5) * 2 * at;
      return [n, ct + r * st, -st + r * ct];
    },
    ut = (e, t, n = 0) => {
      let r = lt(e, t),
        i = (n - T) / r[1];
      return [i * r[0], i * r[2]];
    },
    N = (e, t, n) => {
      let r = lt(e, t);
      return T + (n / Math.hypot(r[0], r[2])) * r[1];
    },
    P = (e, t) => [t * Math.sin(e), M - t * Math.cos(e)],
    dt = (e) => 0.5 + Math.tan(e) / (st * 2 * ot),
    F = (e) => Math.atan((e - 0.5) * 2 * ot * st),
    ft = (e, t) => {
      let [n, r] = ut(e, t);
      return Math.hypot(n, M - r);
    },
    pt = (e) => (t) => {
      if (t <= e[0][0]) return e[0][1];
      for (let n = 1; n < e.length; n++)
        if (t <= e[n][0]) {
          let r = e[n - 1],
            i = e[n];
          return r[1] + ((i[1] - r[1]) * (t - r[0])) / (i[0] - r[0]);
        }
      return e[e.length - 1][1];
    },
    mt = pt(se),
    ht = pt(ce),
    gt = pt(le),
    _t = 81 * ve,
    vt = new Float32Array(721),
    yt = new Float32Array(721),
    bt = new Float32Array(721),
    I = F(0),
    xt = ft(0, ht(0));
  for (let e = 0; e <= 720; e++) {
    let t = -_t + (2 * _t * e) / 720,
      n = Math.max(dt(t), 0);
    (vt[e] = ft(dt(t), mt(dt(t)))),
      (yt[e] = Math.max(t < I ? xt * (1 + 0.5 * (I - t)) : ft(n, ht(n)), vt[e] + 6));
    let [r, i] = t < I ? P(I, xt) : P(t, yt[e]);
    bt[e] = clamp(N(n, gt(n), Math.hypot(r, i)), 1.2, 6.5);
  }
  let St = (e, t) => {
      let n = clamp((t + _t) / (2 * _t), 0, 1) * 720,
        r = Math.min(719, Math.floor(n));
      return e[r] + (e[r + 1] - e[r]) * (n - r);
    },
    L = (e) => St(vt, e),
    R = (e) => St(yt, e),
    z = (e) => St(bt, e),
    B = (e) => ((e = clamp(e, 0, 1)), e * e * (3 - 2 * e)),
    V = (e, t) => Ee * B((L(e) - t) / De),
    Ct = de.map(([e, , t, n], r) => [Math.max(ft(e, n), L(F(e)) + 0.5), r < Te ? 1e9 : ft(e, t)]),
    H = [];
  for (let e = 0; e < Te; e++) {
    let [t, n, r] = de[e],
      i = F(t),
      a = R(i),
      o = Ct[e][0];
    H.push({
      i: e,
      u: t,
      hw: n,
      th: i,
      wall: a,
      H: z(i),
      end: a,
      rho0: e === D ? Math.max(o, 22.8) : t > 0.36 && t < 0.7 ? Math.max(o, Pe / Math.cos(i)) : o,
      head: ft(t, r),
      k: n * 2 * ot * st * Math.cos(i) ** 2,
    });
  }
  let wt = (e, t) => clamp(e.k * t, 1.05, Me);
  for (let e of H)
    (e.half = Math.max(ke, wt(e, e.wall) + 0.7) / e.wall),
      (e.reach = Math.max(e.wall, R(e.th - e.half), R(e.th + e.half)));
  let U = [];
  {
    let e = F(-0.03),
      t = F(1.03);
    for (let n = 0; n <= 520; n++) {
      let r = lerp(e, t, n / 520),
        [i, a] = P(r, R(r));
      U.push({ th: r, x: i, z: a });
    }
    for (let e = 0; e <= 520; e++) {
      let t = U[Math.max(0, e - 18)],
        n = U[Math.min(520, e + 18)],
        r = Math.hypot(n.x - t.x, n.z - t.z);
      (U[e].tx = (n.x - t.x) / r), (U[e].tz = (n.z - t.z) / r);
    }
  }
  let Tt = (e) => {
      let t = U[Math.round(clamp((e - U[0].th) / (U[U.length - 1].th - U[0].th), 0, 1) * (U.length - 1))];
      return Math.max(0.3, Math.abs(Math.sin(e) * t.tz + Math.cos(e) * t.tx));
    },
    Et = (e, t) => R(e) + t / Tt(e),
    Dt = (e) => {
      let t = U.map((t) => ({ x: t.x + t.tz * e, z: t.z - t.tx * e, s: 0 }));
      for (let e = 0; e < t.length; e++) {
        let n = t[Math.max(0, e - 6)],
          r = t[Math.min(t.length - 1, e + 6)],
          i = Math.hypot(r.x - n.x, r.z - n.z),
          a = t[e];
        (a.tx = (r.x - n.x) / i),
          (a.tz = (r.z - n.z) / i),
          (a.th = Math.atan2(a.x, M - a.z)),
          e && (a.s = t[e - 1].s + Math.hypot(a.x - t[e - 1].x, a.z - t[e - 1].z));
      }
      return t;
    },
    W = (e, t) => {
      let n = 0,
        r = 0,
        i = 1 / 0;
      for (; n < U.length - 1 && U[n].th < t; ) n++;
      for (let a = Math.max(0, n - 90); a <= Math.min(e.length - 1, n + 90); a++) {
        let n = Math.abs(e[a].th - t);
        n < i && ((i = n), (r = a));
      }
      return e[r].s;
    },
    G = (e, t) => {
      let n = 1;
      for (; n < e.length - 1 && e[n].s < t; ) n++;
      let r = e[n - 1],
        i = e[n],
        a = clamp((t - r.s) / Math.max(i.s - r.s, 1e-6), 0, 1),
        o = lerp(r.tx, i.tx, a),
        s = lerp(r.tz, i.tz, a),
        c = Math.hypot(o, s);
      return { x: lerp(r.x, i.x, a), z: lerp(r.z, i.z, a), tx: o / c, tz: s / c };
    },
    Ot = pt(ge),
    kt = 1024,
    At = new Float32Array(kt);
  for (let e = 0; e < kt; e++) At[e] = Ot((e + 0.5) / kt);
  let jt = new DataTexture(At, kt, 1, RedFormat, FloatType);
  (jt.minFilter = jt.magFilter = NearestFilter), (jt.wrapS = jt.wrapT = ClampToEdgeWrapping), (jt.needsUpdate = !0);
  let Mt = [
      [-0.025, 0.01],
      [0.08, 0.025],
    ],
    Nt = v($e, {
      pitch: E.pitch,
      vfov: E.vfov,
      aspect: Qe.aspect,
      haze: it,
      hazeLow: it,
      inset: [0.002, 0.002],
      tone: k.tone,
      win: [0, Ye, 1, 0.962],
      feather: [0.05, 0.012],
      horizon: Mt[0],
      flow: k.flow,
      flowAmp: 0.004,
      wind: [1, 0.2],
      mirror: jt,
      strokes: {
        ...Je,
        foot: 0.612,
        top: 0.955,
        flow: 0.006,
        lot: [0.04, 0.96],
        feats: {
          seed: 1888,
          own: [
            [0.55, 0.834, 0.036],
            [0.477, 0.871, 0.03],
            [0.382, 0.882, 0.032],
            [0.624, 0.771, 0.03],
            [0.687, 0.795, 0.032],
            [0.049, 0.8175, 0.03],
          ].map(([e, t, n], r) => ({
            at: [e, t],
            reach: n,
            fan: [0, 360],
            warm: !0,
            spin: r % 2 ? 0.5 : -0.5,
          })),
          more: [
            [0, 0.026, 0.04, 9, 10, 70],
            [2, 0.022, 0.034, 9, 12, 80],
            [4, 0.02, 0.03, 9, 8, 60],
          ],
        },
      },
    });
  Nt.uniforms.uMirror.value = 1;
  let K = 1024,
    Pt = new Uint8Array(K * Te).fill(255),
    q = new DataTexture(Pt, K, Te, RedFormat, UnsignedByteType);
  (q.minFilter = q.magFilter = LinearFilter), (q.wrapS = q.wrapT = ClampToEdgeWrapping), (q.needsUpdate = !0);
  let Ft = {
      pose: E,
      aspect: Qe.aspect,
      tone: k.tone,
      scan: $e,
      plate: k.patch.ground,
      vtop: ae,
      picks: Xe,
      lit: 0,
      vary: 0.4,
      soft: 0.3,
      fine: 1.5,
    },
    It = m(k.paintMat, {
      cast: !0,
      ...Ft,
      slant: 0.6,
      fine: 2.6,
      size: [0.5, 0.8],
      river: {
        lanes: H.map((e, t) => [e.th, e.k, e.rho0, Ze[t]]),
        centre: [0, M],
        streak: Me,
        rhoMax: 300,
        lit: q,
        dark: k.patch.dark,
        far: [0.38, 0.47, 0.31, 0.41],
        sheen: 0.12,
        dash: [0.038, 0.0078, 1.9, 0.14],
      },
    }),
    Lt = m(k.paintMat, {
      cast: !0,
      ...Ft,
      vary: 0.5,
      soft: 0.4,
      fine: 2.3,
      size: [0.62, 1.4],
      lay: { dash: [0.05, 0.0105, 1, 0.11], lie: [-0.5, -0.12, 0.7, 1.05] },
    }),
    Rt = F(1),
    zt = (e) => e > I && e < Rt,
    J = [I, Rt];
  for (let e = 0; e <= 136; e++) J.push(-_t + (2 * _t * e) / 136);
  for (let e of H) J.push(e.th - e.half, e.th + e.half);
  J.sort((e, t) => e - t);
  let Bt = (() => {
    let e = new C(32768),
      t = new C(8192);
    e.reset(0, 0, 0, 0),
      t.reset(0, 0, 0, 0),
      e.rgb(-1, 3, 0).data(Surface.WATER, 0.37, 0, 0),
      t.rgb(-1, 1, 1).data(Surface.GRASS, 0.1, 1, 0);
    let n = [],
      r = [];
    for (let i of J) {
      let a = L(i),
        o = Math.min(R(i), 372),
        s = [],
        c = [],
        l = Math.sin(i),
        u = Math.cos(i);
      t.rgb(-1, 1, i > 0.3 ? 7 : 1);
      for (let e = 0; e <= 22; e++) {
        let n = lerp(0.4, a, (e / 22) ** 0.85),
          [r, o] = P(i, n),
          c = clamp((a - n) / De, 0, 1),
          d = (-2.45 * 6 * c * (1 - c)) / De,
          f = -d * l,
          p = d * u,
          m = Math.hypot(f, 1, p);
        s.push(t.vert(r, Math.max(Ee * B(c), 0.02), o, f / m, 1 / m, p / m, r, o));
      }
      {
        let e =
            a +
            0.2 +
            0.75 * (0.5 + 0.5 * Math.sin(i * 61 + 1.3) * Math.sin(i * 173 + 0.4)) +
            0.35 * Math.sin(i * 419 + 2.1) ** 2,
          [n, r] = P(i, e);
        s.push(t.vert(n, 0.012, r, 0, 1, 0, n, r));
      }
      let d = zt(i) ? o + 0.6 : 440;
      for (let t = 0; t <= 110; t++) {
        let [n, r] = P(i, t === 110 ? d : a * (o / a) ** (t / 110));
        c.push(e.vert(n, 0, r, 0, 1, 0, n, r));
      }
      n.push(s), r.push(c);
    }
    for (let i = 0; i < J.length - 1; i++) {
      for (let e = 0; e <= 22; e++)
        O(t, n[i][e], n[i + 1][e], n[i + 1][e + 1]), O(t, n[i][e], n[i + 1][e + 1], n[i][e + 1]);
      for (let t = 0; t < 110; t++)
        O(e, r[i][t], r[i + 1][t], r[i + 1][t + 1]), O(e, r[i][t], r[i + 1][t + 1], r[i][t + 1]);
    }
    return [S(e, It), S(t, Lt)];
  })();
  for (let e of Bt) e.layers.enable(1);
  let Vt = [60, 170],
    Ht = m(k.paintMat, {
      cast: !0,
      pose: E,
      aspect: Qe.aspect,
      tone: k.tone,
      scan: $e,
      picks: [
        [0.036, 0.575, 0.066, 0.615],
        [0.03, 0.488, 0.12, 0.52],
      ],
      lit: 0,
      vary: 0.5,
      soft: 0.3,
      fine: 1.2,
      size: [1.5, 1],
      lamps: 0.6,
      far: { near: Vt[0], away: Vt[1], pick: 0 },
    }),
    Ut = pt(fe),
    Wt = pt(he),
    Y = seededRandom(1888),
    Gt = F(0.094),
    Kt = F(0.536),
    qt = F(0.548),
    Jt = F(0.985),
    Yt = Dt(17.6),
    Xt = [],
    Zt = (e, t, n = 3.9, r = 1, i = !0) => {
      let a = z(Math.atan2(e, M - t));
      Xt.push({ x: e, z: t, y0: a, y: a + n, power: r, his: i, sd: Xt.length * 0.37 + 0.1 });
    };
  for (let e of H)
    for (let t of [-1, 1]) {
      let n = e.th + t * (e.half + 1.3 / e.wall);
      Zt(...P(n, Et(n, 1.5)));
    }
  for (let [e] of ue) {
    let t = F(e);
    e > 0.03 && H.every((e) => Math.abs(t - e.th) > e.half + 7 / e.wall) && Zt(...P(t, Et(t, 1.6)));
  }
  for (let e = W(Yt, Gt) + 9, t = W(Yt, Jt); e < t; e += 17) {
    let t = G(Yt, e);
    Zt(t.x, t.z, 3.6, 1, !1);
  }
  let Qt = new C(16384);
  Qt.reset(0, 0, 0, 0);
  let X = [0, 3, 7, 12, 19, 27, 36, 44, je],
    Z = new C(32768);
  Z.reset(0, 0, 0, 0), Z.setLamps(Xt.map((e) => ({ wx: e.x, wy: e.y, wz: e.z, power: e.power * 0.36 })));
  {
    let e = (e, t, n) => {
        let [r, i] = P(e, t);
        return Z.p(r, n, i);
      },
      t = (e, t, n) => {
        let [r, i] = P(e, t);
        Z.lampFor(r, n, i);
      },
      n = 0;
    for (let r = 0; r < J.length - 1; r++) {
      let i = J[r],
        o = J[r + 1],
        s = (i + o) / 2,
        c = Math.min(R(i), 372),
        l = Math.min(R(o), 372),
        u = z(i),
        d = z(o),
        f = Tt(i),
        p = Tt(o),
        [m, h] = P(i, c),
        [g, _] = P(o, l),
        v = n,
        y = (n += Math.hypot(g - m, _ - h));
      if (zt(s) && !H.some((e) => Math.abs(s - e.th) < e.half)) {
        t(s, (c + l) / 2 - 0.6, (u + d) / 2),
          Z.rgb(-1, 2, 1).data(Surface.WALL, 0.4, 0, 0),
          Z.quad(
            e(i, c, -0.5),
            e(o, l, -0.5),
            e(o, l, d - 0.3),
            e(i, c, u - 0.3),
            v / 2.7,
            0,
            y / 2.7,
            ((u + d) / 2 + 0.2) / 3,
          ),
          Z.color(Ve).data(Surface.PLAIN, 0.4, 1.2, 0),
          Z.quad(
            e(i, c - 0.12, u - 0.3),
            e(o, l - 0.12, d - 0.3),
            e(o, l - 0.12, d),
            e(i, c - 0.12, u),
            v,
            0,
            y,
            0.3,
          ),
          Z.quad(e(i, c - 0.12, u), e(o, l - 0.12, d), e(o, l + 0.5, d), e(i, c + 0.5, u), v, 0, y, 0.6),
          Z.color(He).data(Surface.STONE, 0.4, 0, 0);
        for (let n = 0; n < X.length - 1; n++)
          t(s, (c + l) / 2 + (X[n] + X[n + 1]) / (f + p), (u + d) / 2 + 0.6),
            Z.quad(
              e(i, c + X[n] / f, u),
              e(o, l + X[n] / p, d),
              e(o, l + X[n + 1] / p, d),
              e(i, c + X[n + 1] / f, u),
              v,
              X[n],
              y,
              X[n + 1],
            );
      }
    }
    {
      let t = I + 4e-4,
        n = R(t),
        r = z(t),
        i = Tt(t);
      Z.rgb(-1, 2, 1).data(Surface.WALL, 0.4, 0, 0).noLamp();
      for (let a = 0; a < X.length - 1; a++)
        Z.quad(
          e(t, n + X[a + 1] / i, -0.5),
          e(t, n + X[a] / i, -0.5),
          e(t, n + X[a] / i, r),
          e(t, n + X[a + 1] / i, r),
          X[a] / 2.7,
          0,
          X[a + 1] / 2.7,
          r / 3,
        );
    }
    for (let e of H) {
      let n = [-1, 1].map((t) => {
          let n = e.th + t * e.half;
          return { th: n, rf: R(n), H: z(n), q: Tt(n) };
        }),
        r = 2 * e.half * e.wall,
        i = (e, t, n) => {
          let [r, i] = P(e.th, e.rf + t);
          return Z.p(r, n, i);
        };
      for (let o = 0; o < 8; o++) {
        let s = o / 8,
          c = (o + 1) / 8,
          l = Oe * s,
          u = Oe * c,
          [d, f] = n;
        t(e.th, e.wall + (l + u) / 2, e.H * B((s + c) / 2) + 0.8),
          Z.color(He).data(Surface.STONE, 0.4, 0, 0),
          Z.quad(
            i(d, l, d.H * B(s)),
            i(f, l, f.H * B(s)),
            i(f, u, f.H * B(c)),
            i(d, u, d.H * B(c)),
            0,
            l,
            r,
            u,
          ),
          Z.rgb(-1, 2, 1).data(Surface.WALL, 0.4, 0, 0).noLamp(),
          Z.quad(
            i(d, l, d.H * B(s) - 0.5),
            i(d, u, d.H * B(c) - 0.5),
            i(d, u, d.H),
            i(d, l, d.H),
            l / 2.7,
            0,
            u / 2.7,
            d.H / 3,
          ),
          Z.quad(
            i(f, u, f.H * B(c) - 0.5),
            i(f, l, f.H * B(s) - 0.5),
            i(f, l, f.H),
            i(f, u, f.H),
            l / 2.7,
            0,
            u / 2.7,
            f.H / 3,
          );
      }
      let o = X.findIndex((e) => e / Math.max(n[0].q, n[1].q) > 15.5),
        s = (e) => [Oe, ...X.slice(o).map((t) => t / e.q)],
        c = s(n[0]),
        l = s(n[1]);
      Z.color(He).data(Surface.STONE, 0.4, 0, 0);
      for (let a = 0; a < c.length - 1; a++)
        t(e.th, e.wall + (c[a] + c[a + 1]) / 2, e.H + 0.6),
          Z.quad(
            i(n[0], c[a], n[0].H),
            i(n[1], l[a], n[1].H),
            i(n[1], l[a + 1], n[1].H),
            i(n[0], c[a + 1], n[0].H),
            0,
            c[a],
            r,
            c[a + 1],
          );
    }
    {
      let e = (e, t, n, r, i, o = null) => {
          let s = o ?? z(Math.atan2(e, M - t)) - 0.3,
            c = [];
          Qt.color(Ge).data(Surface.LEAF, i, 0, 0).noLamp();
          for (let a = 0; a <= 8; a++) {
            let o = a / 8,
              l = s + n * o ** 0.86,
              u = Math.sin(Math.PI * (0.16 + 0.8 * o)) ** 0.55 * (1 - 0.1 * o),
              d = [];
            for (let n = 0; n <= 8; n++) {
              let c = (n / 8) * Math.PI * 2,
                f =
                  1 +
                  0.3 * Math.sin(3 * c + o * 6 + i * 10) +
                  0.18 * Math.sin(5 * c - o * 9 + i * 3) +
                  0.12 * Math.sin(2 * c + o * 14 + i * 21),
                p = a === 8 ? 0.02 : r * u * f,
                m = 0.35 * Math.sin(o * 2.6 + i * 9) * o,
                h = Math.cos(c),
                g = Math.sin(c);
              d.push(
                Qt.vert(
                  e + h * p + m,
                  l,
                  t + g * p,
                  h * 0.92,
                  0.38,
                  g * 0.92,
                  c * r + i * 40,
                  l - s + i * 17,
                  1,
                ),
              );
            }
            c.push(d);
          }
          for (let e = 0; e < 8; e++)
            for (let t = 0; t < 8; t++) {
              let n = c[e][t],
                r = c[e][t + 1],
                i = c[e + 1][t + 1],
                a = c[e + 1][t];
              Qt.tri3(n, i, r), Qt.tri3(n, a, i);
            }
        },
        t = seededRandom(53),
        n = (n, r, i, a, o) => {
          for (let s of n) {
            let n = Dt(s),
              c = W(n, F(i));
            for (let i = W(n, F(r)) + t() * 3; i < c; i += 4.4 + t() * 3.2) {
              let r = G(n, i),
                s = Math.atan2(r.x, M - r.z),
                c = dt(s);
              if (c < 0.014) continue;
              let l = clamp((N(c, Wt(c) - 0.003, Math.hypot(r.x, r.z)) - z(s)) * (a + t() * (1 - a)), 5, 19);
              e(
                r.x + (t() - 0.5) * 2,
                r.z + (t() - 0.5) * 2,
                l * (0.82 + 0.3 * t()),
                (0.9 + l * (0.21 + t() * 0.08)) * o,
                t(),
              );
            }
          }
        };
      n([5, 10, 16, 23, 31, 40], 0.004, 0.098, 0.72, 1), n([7, 15], 0.146, 0.172, 0.86, 0.75);
    }
    for (let e of Xt)
      Z.color(Ue).data(Surface.PLAIN, 0.3, 0.5, 0).noLamp(),
        Z.box(e.x - 0.07, e.x + 0.07, e.z - 0.07, e.z + 0.07, e.y0 - 0.3, e.y - 0.3),
        Z.rgb(1, 0.82, 0.42).data(Surface.GLOW, 0, 3, 0),
        Z.box(e.x - 0.17, e.x + 0.17, e.z - 0.17, e.z + 0.17, e.y - 0.3, e.y + 0.1);
  }
  let $t = m(k.paintMat, { cast: !0, pose: E, aspect: Qe.aspect, tone: k.tone, scan: $e }),
    en = S(Qt, $t),
    tn = [S(Z, Ht)],
    nn = [];
  {
    let e = (e, t) => {
        let n = Math.atan2(e, M - t),
          r = clamp(dt(n), -0.08, 1.08);
        return N(r, Ut(r), Math.hypot(e, t)) - z(n);
      },
      t = (e, t, n, r) =>
        Xt.filter((n) => Math.hypot(n.x - e, n.z - t) < 25).map((i) => {
          let a = i.x - e,
            o = i.z - t;
          return [
            a * Math.cos(n) - o * Math.sin(n),
            i.y - r,
            a * Math.sin(n) + o * Math.cos(n),
            i.power * 0.62,
          ];
        }),
      n = (e, n, r, i, a, o, s = 1) => {
        let c = Math.atan2(-a, i),
          l = z(Math.atan2(n, M - r)),
          u = e(Ht, o, { x: n, y: l, z: r, yaw: c }, t(n, r, c, l));
        tn.push(u), s < 0.995 && nn.push({ m: u, x: n, z: r, top: l, foot: l - u.position.y, low: s });
      },
      r = (t, r, i, a, o = !1) => {
        let s = Dt(t + r / 2),
          c = W(s, a),
          l = W(s, i);
        for (; c - l > 6.5; ) {
          let t = o ? 11 + Y() * 7 : 8.5 + Y() * 4.5;
          c - (l + t) < 6.5 && (t = c - l);
          let i = G(s, l + t / 2),
            a = e(i.x, i.z),
            u = !o && a > 5.5 ? 2 : 1,
            d = u * 3 + 0.3,
            f = !o && t < 10 && Y() < 0.3,
            p = (f ? t : r) / 2,
            m = o ? 1.1 + Y() * 0.4 : clamp(a - d, 1.3, 2.6);
          n(
            b,
            i.x,
            i.z,
            i.tx,
            i.tz,
            {
              w: t + 0.3,
              d: r,
              face: `S`,
              home: !0,
              stories: u,
              pitch: m / p,
              gableFront: f,
              shop: !o && Y() < 0.22,
              style: o ? `cottage` : Y() < 0.5 ? `stucco` : `town`,
              lit: o ? 0.2 + Y() * 0.2 : 0.34 + Y() * 0.3,
              wall: Math.floor(Y() * 7),
              roof: Y() < 0.08 ? 5 : Math.floor(Y() * 4),
              seed: Y(),
              hip: Y() < 0.18,
              chimney: !o && Y() < 0.8,
            },
            clamp(a / (d + m), 0.3, 1),
          ),
            (l += t);
        }
      },
      i = (me.left + me.right) / 2,
      a = Dt(24.3),
      o = W(a, F(i)),
      s = G(a, o);
    {
      let t = Math.atan2(s.x, M - s.z),
        r = Math.hypot(s.x, s.z),
        c = clamp(N(i, me.eaves, r) - z(t), 7, 22),
        l = clamp(N(me.tip[0], me.tip[1], r) - z(t), c + 3, 30),
        u = G(a, o + 2 + 9 / 2),
        d = clamp(e(u.x, u.z), 5.4, 11.2),
        p = clamp(d * 0.6, 3.6, 6.6);
      n(f, s.x, s.z, s.tx, s.tz, {
        towerH: c,
        spireH: l - c,
        nave: 9,
        eave: p,
        rise: clamp(d - p, 1.8, 4.6),
        lit: 0.9,
      });
    }
    let c = G(a, o - 2.9),
      l = G(a, o + 2.3 + 9);
    r(Ae, 8.5, Gt, Math.atan2(c.x, M - c.z)),
      r(Ae, 8.5, Math.atan2(l.x, M - l.z), Kt),
      r(Ae, 6.5, qt, Jt, !0);
    {
      let [e, , t] = pe[pe.length - 1],
        r = Dt(36),
        i = G(r, W(r, F(e))),
        a = Math.atan2(i.x, M - i.z),
        o = N(e, t, Math.hypot(i.x, i.z)) - z(a);
      n(
        b,
        i.x,
        i.z,
        i.tx,
        i.tz,
        {
          w: 4.6,
          d: 4.6,
          face: `S`,
          home: !0,
          stories: 3,
          pitch: 1,
          style: `town`,
          lit: 0.4,
          wall: 3,
          roof: 1,
          seed: 0.42,
          hip: !0,
          chimney: !1,
        },
        clamp(o / (9.3 + 2.3), 0.4, 1),
      );
    }
  }
  for (let e of tn) (e.frustumCulled = !1), e.layers.enable(1);
  tn.push(en);
  let rn = m(k.paintMat, {
      cast: !0,
      pose: E,
      aspect: Qe.aspect,
      tone: k.tone,
      scan: $e,
      picks: [[0.41, 0.2885, 0.6, 0.2975]],
      lit: 0,
      vary: 0.4,
      soft: 0.6,
      fine: 1,
      rim: 0,
      around: 0.3,
    }),
    an = (() => {
      let e = new C(16384);
      e.reset(0, 0, 0, 0), e.noLamp();
      let t = (e, t, n) => {
          let r = lt(e, t),
            i = (n - T) / r[1];
          return [i * r[0], n, i * r[2]];
        },
        n = (t, n, r, i, o, s = 0, c = 1.2, l = !1) => {
          let u = n[0] - t[0],
            d = n[1] - t[1],
            f = n[2] - t[2],
            p = i[0] - t[0],
            m = i[1] - t[1],
            h = i[2] - t[2],
            g = [d * h - f * m, f * p - u * h, u * m - d * p],
            _ = Math.hypot(...g) || 1;
          (g = g.map((e) => e / _)), g[0] * o[0] + g[1] * o[1] + g[2] * o[2] < 0 && (g = g.map((e) => -e));
          let v = (t[0] + n[0] + r[0] + i[0]) / 4,
            y = (t[1] + n[1] + r[1] + i[1]) / 4,
            b = (t[2] + n[2] + r[2] + i[2]) / 4,
            x = g[0] * -v + g[1] * (T - y) + g[2] * -b > 0;
          l ? e.color(qe).data(Surface.PLAIN, 0.4, c, 0) : e.rgb(-1, x ? 0 : 2, 0).data(Surface.PLAIN, 0.4, c, 0);
          let ee = Math.hypot(u, d, f),
            S = Math.hypot(p, m, h),
            C = [t, n, r, i].map((t, n) =>
              e.vert(t[0], t[1], t[2], g[0], g[1], g[2], s + (n === 1 || n === 2 ? ee : 0), n < 2 ? 0 : S),
            );
          O(e, C[0], C[1], C[2]), O(e, C[0], C[2], C[3]);
        },
        r = (t, n, r, i, o = 5) => {
          let s = [n[0] - t[0], n[1] - t[1], n[2] - t[2]],
            c = Math.hypot(...s),
            l = Math.abs(s[1]) / c > 0.9 ? [1, 0, 0] : [0, 1, 0],
            u = [s[1] * l[2] - s[2] * l[1], s[2] * l[0] - s[0] * l[2], s[0] * l[1] - s[1] * l[0]],
            d = Math.hypot(...u);
          u = u.map((e) => e / d);
          let f = [u[1] * s[2] - u[2] * s[1], u[2] * s[0] - u[0] * s[2], u[0] * s[1] - u[1] * s[0]],
            p = Math.hypot(...f);
          (f = f.map((e) => e / p)), e.color(Ke).data(Surface.PLAIN, 0.3, 0.5, 0);
          for (let a = 0; a < o; a++) {
            let s = (a / o) * Math.PI * 2,
              l = ((a + 1) / o) * Math.PI * 2,
              d = (s + l) / 2,
              p = f.map((e, t) => Math.cos(s) * e + Math.sin(s) * u[t]),
              m = f.map((e, t) => Math.cos(l) * e + Math.sin(l) * u[t]),
              h = f.map((e, t) => Math.cos(d) * e + Math.sin(d) * u[t]),
              g = [
                [t, p, r, 0],
                [t, m, r, 0],
                [n, m, i, c],
                [n, p, i, c],
              ].map(([t, n, r, i], o) =>
                e.vert(
                  t[0] + n[0] * r,
                  t[1] + n[1] * r,
                  t[2] + n[2] * r,
                  h[0],
                  h[1],
                  h[2],
                  (o === 1 || o === 2 ? 0.05 : 0) + a * 0.05,
                  i,
                ),
              );
            O(e, g[0], g[1], g[2]), O(e, g[0], g[2], g[3]);
          }
        },
        i = 0.07,
        o = (e, t, r, a, o = 0) => {
          let c = Math.hypot(t[0] - e[0], t[2] - e[2]),
            l = (t[0] - e[0]) / c,
            u = (t[2] - e[2]) / c,
            d = -u,
            f = l;
          d * (e[0] + t[0]) + f * (e[2] + t[2]) < 0 && ((d = -d), (f = -f));
          let p = [];
          for (let n = 0; n <= 18; n++) {
            let i = n / 18,
              l = Math.sin(Math.PI * 0.5 * clamp(i / 0.42, 0, 1)) ** 0.7,
              u = o > 0 ? lerp(1, o, smoothstep(0.6, 1, i)) : Math.sin(Math.PI * 0.5 * clamp((1 - i) / 0.42, 0, 1)) ** 0.7;
            p.push({
              x: lerp(e[0], t[0], i),
              z: lerp(e[2], t[2], i),
              w: Math.max((r / 2) * Math.min(l, u), 0.012),
              y: a + (lerp(e[1], t[1], i) - a) * Math.abs(2 * i - 1) ** 2.4,
              s: i * c,
            });
          }
          let m = (e, t, n, r = 1) => [e.x + d * e.w * t * r, n, e.z + f * e.w * t * r];
          for (let e = 0; e < 18; e++) {
            let t = p[e],
              r = p[e + 1],
              a = Math.min(i, t.y - 0.03),
              o = Math.min(i, r.y - 0.03);
            for (let e of [-1, 1])
              n(
                m(t, e, -0.12, 0.7),
                m(r, e, -0.12, 0.7),
                m(r, e, r.y),
                m(t, e, t.y),
                [d * e, 0.25, f * e],
                t.s,
                1.2,
                !0,
              ),
                n(m(t, e, t.y), m(r, e, r.y), m(r, e, r.y, 0.8), m(t, e, t.y, 0.8), [0, 1, 0], t.s, 0.8, !0),
                n(
                  m(t, e, t.y, 0.8),
                  m(r, e, r.y, 0.8),
                  m(r, e, o, 0.5),
                  m(t, e, a, 0.5),
                  [-d * e, 0.4, -f * e],
                  t.s,
                );
            n(m(t, -1, a, 0.5), m(r, -1, o, 0.5), m(r, 1, o, 0.5), m(t, 1, a, 0.5), [0, 1, 0], t.s);
          }
          if (o > 0) {
            let e = p[18];
            n(
              m(e, -1, -0.12, 0.7),
              m(e, 1, -0.12, 0.7),
              m(e, 1, e.y),
              m(e, -1, e.y),
              [l, 0.2, u],
              0,
              1.2,
              !0,
            );
          }
          for (let e of [0.3, 0.5, 0.7]) {
            let t = p[Math.round(e * 18)],
              r = t.y - 0.02,
              i = 0.09;
            n(
              [t.x - l * i + d * t.w * -0.82, r, t.z - u * i + f * t.w * -0.82],
              [t.x - l * i + d * t.w * 0.82, r, t.z - u * i + f * t.w * 0.82],
              [t.x + l * i + d * t.w * 0.82, r, t.z + u * i + f * t.w * 0.82],
              [t.x + l * i + d * t.w * -0.82, r, t.z + u * i + f * t.w * -0.82],
              [0, 1, 0],
              0,
              0.8,
              !0,
            );
          }
          let h = p[9];
          return (e, t) => {
            let n = lt(e, t),
              r = (h.x * d + h.z * f) / (n[0] * d + n[2] * f);
            return [n[0] * r, T + n[1] * r, n[2] * r];
          };
        },
        c = (e, { masts: t, rig: n }) => {
          for (let [n, a, o, s] of t) {
            let t = e(n, a),
              c = e(o, s);
            r([t[0], Math.min(t[1], i), t[2]], c, 0.036, 0.022);
          }
          for (let [t, i, a, o] of n) r(e(t, i), e(a, o), 0.011, 0.011, 3);
        };
      {
        let e = _e.A.rail,
          n = oe.boatA.base,
          r = e.length - 2,
          i = n.length - 2;
        c(
          o(t(e[0][0], (e[0][1] + n[0][1]) / 2, 0.55), t(e[r][0], (e[r][1] + n[i][1]) / 2, 0.5), 1, 0.19),
          _e.A,
        );
      }
      {
        let e = _e.B.rail,
          n = oe.boatB.base,
          r = e.length - 1,
          i = n.length - 1,
          a = t(e[0][0], (e[0][1] + n[0][1]) / 2, 0.32),
          s = ut(n[i][0], n[i][1]),
          l = t(e[r][0], e[r][1], 0.2),
          u = [(s[0] + l[0]) / 2, 0.24, (s[1] + l[2]) / 2],
          d = Math.hypot(u[0] - a[0], u[2] - a[2]),
          f = -(u[2] - a[2]) / d,
          p = (u[0] - a[0]) / d,
          m = Math.abs((l[0] - s[0]) * f + (l[2] - s[1]) * p);
        c(o(a, u, clamp(m / 0.8, 0.85, 1.5), 0.2, 0.8), _e.B);
      }
      let l = S(e, rn);
      return l.layers.enable(1), l;
    })(),
    on = { value: 0 },
    sn = k.walkMat();
  sn.uniforms.uTime = on;
  let cn = (() => {
      let e = new re(4096);
      e.reset(0, 0, 0, 0);
      let t = (e, t) => {
          let n = Ee,
            r = null;
          for (let i = 0; i < 10; i++)
            (r = ut(e, t, n)), (n = V(Math.atan2(r[0], M - r[1]), Math.hypot(r[0], M - r[1])));
          return [r[0], n, r[1]];
        },
        n = oe.couple.base,
        r = t((n[0][0] + n[1][0]) / 2, n[0][1]),
        i = Math.atan2(r[0], M - r[2]),
        a = Math.hypot(r[0], M - r[2]),
        o = i + 5 / a,
        s = Math.max(a - 4.5, 2.5),
        [c, l] = P(o, s),
        d = [c, V(o, s), l];
      [
        {
          kind: `worker`,
          top: y(1714764),
          legs: y(1581370),
          dress: [0.62, 0.2, 0.37, 0.1, 0.3, 0.2, 0.3, 0.12, 0.9],
        },
        { kind: `lady`, top: y(1320991), dress: [0.34, 0.3, 0.52, 0.2, 0.5, 0.5, 0.2, 0.1, 0.9, 0.9] },
      ].forEach((t, n) => {
        let i = n ? 0.3 : -0.3,
          a = t.dress.slice();
        e.figure([r[0], r[1], r[2], 0.6], [d[0], d[1], d[2], 0], [1, 4, 6, i]),
          ie(e, () => (a.length ? a.shift() : 0.5), { kind: t.kind, top: t.top, legs: t.legs, x0: i });
      });
      let f = new Mesh(e.build(), sn);
      return (f.frustumCulled = !1), f;
    })(),
    ln = ue.map(([e, t, n]) => {
      let r = F(e),
        [i, a] = P(r, Et(r, 19.4)),
        o = N(e, t, Math.hypot(i, a));
      return (
        o < z(r) + 0.4 && (([i, a] = P(r, Et(r, 0.4))), (o = N(e, t, Math.hypot(i, a)))),
        { x: i, y: o, z: a, size: n * 2 * ot * Math.hypot(i, a) * 0.62, sd: e * 7.3 }
      );
    }),
    un = c(k.glowMat, ln.length),
    dn = c(k.glowMat, Xt.length),
    fn = h(160, [0.9, 0.95, 1.1]),
    pn = c(k.glowMat, 200);
  rt.add(Nt.mesh, ...Bt, ...tn, an, cn, un.mesh, dn.mesh, fn.mesh, pn.mesh);
  let mn = new Vector3(...E.pos),
    hn = new Vector3(0, T + 40 * ct, -40 * st),
    Q = { pos: mn.clone(), look: hn.clone(), fov: 64, roll: 0 },
    gn = new Vector3(),
    _n = new Vector3(),
    vn = ne(),
    $ = {
      t: 0,
      px: 0,
      pz: 0,
      th: Fe,
      rho: Ie,
      y: Ee,
      vy: 0,
      vl: 0,
      speed: 0,
      lives: 3,
      score: 0,
      streak: 0,
      got: 0,
      stars: 0,
      segs: [],
      drops: [],
      bits: [],
      lane: [],
      way: [],
      safe: null,
      sink: 0,
      grace: 0,
      done: 0,
      lost: 0,
      coy: 0,
      clock: 0,
      told: 0,
      cheer: 0,
      on: !1,
      shake: 0,
      mode: `wait`,
      camTh: Fe,
      camY: T,
      lookY: 1.5,
      fin: null,
      far: 0,
      hopped: !1,
      go: 0,
    };
  function yn() {
    let e = seededRandom((Math.random() * 1e9) | 0);
    ($.segs.length = 0), ($.drops.length = 0), ($.lane.length = 0);
    let t = (e, t) => clamp((t - e.rho0) / (e.end - e.rho0), 0, 1);
    for (let n of H) {
      $.lane.push({ amp: 0, rate: 0.25 + e() * 0.3, ph: e() * 6.3 });
      let r = n.rho0 + (n.i === D ? 0 : e() * 5);
      for (; r < n.end - 4; ) {
        let i = t(n, r),
          a = lerp(17, 7.5, i) * (0.7 + e() * 0.7);
        n.i === D && r < n.rho0 + 1 && (a = 20);
        let o = Math.min(n.reach + 1.5, r + a),
          c = i > 0.15 && e() < lerp(0.25, 0.7, smoothstep(0.15, 0.8, i));
        c && (o = Math.min(o, r + 9)),
          $.segs.push({
            i: n.i,
            r0: r,
            r1: o,
            far: i,
            blink: c,
            period: 2.6 + e() * 1.4,
            ph: e(),
            lit: 1,
            sd: e(),
            n: $.segs.length,
          });
        let l = lerp(3.4, 6.2, i) * (0.85 + e() * 0.3);
        e() < 0.4 && $.drops.push({ i: n.i, r: o + l / 2, far: i, y: 1.55, star: !0, sd: e(), got: !1 }),
          (r = o + l);
      }
      $.segs.push({
        i: n.i,
        r0: Math.min(r, n.end - 9),
        r1: n.reach + 1.5,
        far: 1,
        still: !0,
        blink: !1,
        period: 3,
        ph: 0,
        lit: 1,
        sd: e(),
        n: $.segs.length,
      });
    }
    let n = H[D],
      r = H[3],
      i = H[2],
      a = Math.max(r.rho0 + 9, 34) + e() * 5,
      o = a + 12 + e() * 7,
      c = e() < 0.65;
    ($.way = [
      { L: n, from: n.rho0, to: a },
      { L: r, from: a, to: c ? o : 1e9 },
    ]),
      c && $.way.push({ L: i, from: o, to: 1e9 });
    for (let t = 0; t < $.way.length - 1; t++) {
      let n = $.way[t];
      bn(n.L, n.to + 9, n.to + 25 + e() * 6);
    }
    for (let e of $.way)
      xn(e.L, e.from - 7, e.to + 7, [
        [e.from - 1, e.from + 11],
        [e.to - 6, e.to + 5],
      ]);
    for (let t = 1; t < $.way.length; t++)
      $.drops.push({
        i: $.way[t - 1].L.i,
        th: ($.way[t - 1].L.th + $.way[t].L.th) / 2,
        r: $.way[t].from,
        far: 0,
        y: 1.5,
        star: !0,
        sd: e(),
        got: !1,
      });
    for (let t of $.segs) {
      let n = t.way ? $.way.find((e) => e.L.i === t.i) : null;
      for (let r = t.r0 + 2.5; r < t.r1 - 2; r += 4.5) {
        let i = n ? (r > n.from + 2 && r < n.to - 1.5 ? 0.92 : 0) : 0.2;
        e() < i && $.drops.push({ i: t.i, r, far: t.still ? 0 : t.far, y: 0.75, star: !1, sd: e(), got: !1 });
      }
    }
  }
  function bn(e, t, n) {
    for (let r = $.segs.length - 1; r >= 0; r--) {
      let i = $.segs[r];
      i.i !== e.i ||
        i.r1 <= t ||
        i.r0 >= n ||
        (i.r0 < t - 4 ? (i.r1 = t) : i.r1 > n + 4 ? (i.r0 = n) : $.segs.splice(r, 1));
    }
    let r = Math.min(...$.segs.filter((t) => t.i === e.i && t.r0 >= n - 0.01).map((e) => e.r0));
    for (let n = $.drops.length - 1; n >= 0; n--) {
      let i = $.drops[n];
      i.i === e.i && i.r > t - 4 && i.r < r + 0.5 && $.drops.splice(n, 1);
    }
  }
  function xn(e, t, n, r) {
    (t = Math.max(t, e.rho0)), (n = Math.min(n, e.reach + 1.5));
    let i = $.segs.filter((r) => r.i === e.i && r.r1 > t && r.r0 < n).sort((e, t) => e.r0 - t.r0),
      a = null;
    for (let e of i) {
      if (((e.blink = !1), (e.lit = 1), (e.way = !0), !a)) e.r0 = Math.min(e.r0, t);
      else {
        let t = r.some(([t, n]) => a.r1 < n && e.r0 > t)
          ? -1.5
          : lerp(3.6, 6.2, e.far) - Ne * Math.abs(Sn(e) - Sn(a));
        e.r0 - a.r1 > t && (a.r1 = e.r0 - t);
      }
      a = e;
    }
    a && (a.r1 = Math.max(a.r1, n));
  }
  let Sn = (e) => (e.still ? 0 : smoothstep(0.2, 0.6, e.far)),
    Cn = (e) => {
      let t = $.lane[e.i];
      return t.amp * Math.sin($.t * t.rate + t.ph) * Sn(e);
    };
  function wn(e, t) {
    for (let n of $.segs) {
      if (n.lit < 0.5) continue;
      let r = H[n.i],
        i = Cn(n);
      if (t >= n.r0 + i - 0.35 && t <= n.r1 + i + 0.35 && Math.abs(t * Math.sin(e - r.th)) < wt(r, t) + 0.3)
        return n;
    }
    return null;
  }
  function Tn(e, t) {
    for (let n of H) {
      if (Math.abs(e - n.th) >= n.half) continue;
      let r = R(e);
      if (t > r - 0.5) return ($.fin = n), Math.max(z(e) * B((t - r) / Oe), 0.02);
    }
    return -1;
  }
  let En = (e) => {
    let t = H[0];
    for (let n of H) Math.abs(n.th - e) < Math.abs(t.th - e) && (t = n);
    return t;
  };
  function Dn() {
    yn();
    let [e, t] = P(Fe, Ie);
    Object.assign($, {
      t: 0,
      px: e,
      pz: t,
      th: Fe,
      rho: Ie,
      y: V(Fe, Ie),
      vy: 0,
      vl: 0,
      speed: 0,
      lives: 3,
      score: 0,
      streak: 0,
      got: 0,
      stars: 0,
      safe: $.segs.find((e) => e.i === D),
      sink: 0,
      grace: 0,
      done: 0,
      lost: 0,
      coy: 0,
      clock: 0,
      told: 0,
      cheer: 0,
      shake: 0,
      mode: `wait`,
      camTh: Fe,
      camY: T,
      lookY: 1.5,
      fin: null,
      far: 0,
      hopped: !1,
      go: 0,
    }),
      (on.value = 0),
      ($.bits.length = 0),
      Object.assign(vn, ne(), { heading: Fe - Math.PI / 2 }),
      Q.pos.copy(mn),
      Q.look.copy(hn),
      (Q.roll = 0),
      j.points(0),
      j.lives(3),
      j.clock(`Across the Rhône`);
  }
  function On(e, t, n = 16) {
    for (let r = 0; r < n; r++) {
      let n = Math.random() * Math.PI * 2,
        r = 1.5 + Math.random() * 3.5;
      $.bits.push({
        x: e,
        y: 0.1,
        z: t,
        vx: Math.cos(n) * r,
        vy: 3 + Math.random() * 5,
        vz: Math.sin(n) * r,
        t: 0,
        life: 0.6 + Math.random() * 0.5,
        c: Math.random() < 0.4 ? Be : ze,
        a: n,
      });
    }
  }
  function kn() {
    ($.th = Math.atan2($.px, M - $.pz)), ($.rho = Math.hypot($.px, M - $.pz));
  }
  function An(e, t, n, r) {
    $.t += e;
    let i = k.view();
    (Nt.uniforms.uTime.value += e), (Nt.uniforms.uLive.value = r);
    let a = k.camera.position,
      o = 1 - smoothstep(0.4, 7, a.distanceTo(mn));
    (It.uniforms.uGame.value = r * (1 - o)),
      (Lt.uniforms.uPose.value = o),
      (Ht.uniforms.uFarLoad.value.x = o);
    for (let e of [It, Lt, Ht, rn, $t]) e.uniforms.uCast.value = o;
    Nt.uniforms.uHorizon.value.set(lerp(Mt[1][0], Mt[0][0], o), lerp(Mt[1][1], Mt[0][1], o));
    for (let e of nn) {
      let t = lerp(1, e.low, Math.max(o, smoothstep(Vt[0], Vt[1], Math.hypot(e.x - a.x, e.z - a.z))));
      (e.m.scale.y = t), (e.m.position.y = e.top - t * e.foot);
    }
    k.tune({
      bloom: 0.7 * r * (1 - 0.75 * o),
      vignette: 0.3 * r * (1 - o),
      outline: 0.8 * r * (1 - o),
      ao: 0.85 * r * (1 - o),
    }),
      $.mode !== `wait` && o < 0.5 && ($.go += e),
      (on.value = $.go),
      $.mode === `wait` && (r > 0.22 || n) && ($.mode = `in`),
      $.mode === `in` && n && $.hopped && $.vy <= 0 && $.rho > H[D].rho0 + 0.4 && ($.mode = `ride`);
    let c = n && $.mode === `ride` && $.done <= 0 && $.lives > 0;
    c && ($.clock += e);
    {
      let t = En($.th),
        n = clamp(($.rho - t.rho0) / (t.end - t.rho0), 0, 1);
      for (let t = 0; t < Te; t++)
        $.lane[t].amp = c ? damp($.lane[t].amp, Ne * smoothstep(0.25, 0.8, n), 1, e) : $.lane[t].amp;
    }
    ($.grace = Math.max(0, $.grace - e)),
      ($.cheer = Math.max(0, $.cheer - e)),
      ($.shake = Math.max(0, $.shake - e * 2.5));
    let l = 0,
      u = 0;
    if ($.mode === `wait`) (l = V($.th, $.rho)), ($.y = l);
    else if ($.sink > 0) {
      if ((($.sink -= e), ($.y -= 2.6 * e), $.sink <= 0 && $.lives > 0)) {
        let e =
            $.safe && $.safe.lit > 0.5
              ? $.safe
              : $.segs
                  .filter((e) => e.lit > 0.5 && e.r1 <= $.rho + 6)
                  .sort((e, t) => Math.abs(e.r1 - $.rho) - Math.abs(t.r1 - $.rho))[0] || $.safe,
          t = H[e.i],
          n = Cn(e),
          r = clamp($.rho - 6, e.r0 + n + 1.5, e.r1 + n - 2);
        ([$.px, $.pz] = P(t.th, r)),
          kn(),
          ($.y = 0.02),
          ($.vy = 0),
          ($.vl = 0),
          ($.speed = 4),
          ($.grace = 2.2);
      }
    } else {
      let r = $.done > 0;
      r && ($.done += e);
      let i = r
        ? $.rho > R($.th) + Oe + 4
          ? 0
          : 5.5
        : $.mode === `in`
          ? !n && $.rho > 13
            ? 0
            : $.hopped
              ? ye
              : lerp(4.4, 7.2, smoothstep(8, 16, $.rho))
          : c
            ? t.throttle > 0
              ? be
              : t.brake > 0
                ? xe
                : ye
            : 0;
      $.speed += clamp(i - $.speed, -9 * e, 6 * e);
      let a = H[D],
        o = r
          ? clamp(($.fin.th - $.th) * $.rho * 1.5, -3, 3)
          : c
            ? t.steer * we
            : $.mode === `in`
              ? clamp((a.th - $.th) * $.rho * 2.2, -4, 4)
              : 0;
      $.vl = damp($.vl, o, 9, e);
      let f = Math.sin($.th),
        p = Math.cos($.th);
      ($.px += (f * $.speed + p * $.vl) * e), ($.pz += (-p * $.speed + f * $.vl) * e), kn();
      let m = H[0].th - 0.16,
        h = H[7].th + 0.16;
      ($.th < m || $.th > h) && (([$.px, $.pz] = P(clamp($.th, m, h), $.rho)), kn(), ($.vl = 0));
      let g = $.rho < L($.th) + 0.3;
      $.mode === `in` &&
        !$.hopped &&
        n &&
        $.rho > L($.th) - 0.9 &&
        (($.hopped = !0), ($.vy = 7.7), ($.y += 0.06), ($.speed = Math.max($.speed, 7.2)), A.jump());
      let _ = g ? -1 : Tn($.th, $.rho);
      !g &&
        _ < 0 &&
        $.rho > R($.th) - 0.7 &&
        $.y < z($.th) &&
        !H.some((e) => Math.abs($.th - e.th) < e.half) &&
        (([$.px, $.pz] = P($.th, R($.th) - 0.7)), kn(), ($.speed = Math.min($.speed, 1)));
      let v = g || _ >= 0 ? null : wn($.th, $.rho),
        y = g ? V($.th, $.rho) : _ >= 0 ? _ : v ? 0.02 : -9;
      (l = Math.max(y, 0)),
        ($.on = !!v),
        c &&
          _ >= 0 &&
          $.y < _ + 0.6 &&
          (($.done = 0.001), ($.cheer = 2.5), A.deliver(), j.note(`Across the Rhône!`, 2.6));
      let b = $.y <= y + 0.02 || (y > -1 && $.y < y + 0.3 && $.vy <= 0.5);
      if ((($.coy = b && $.vy <= 0.5 ? 0.14 : $.coy - e), c && t.jumpPressed && $.coy > 0 && $.y > -0.2))
        ($.vy = Ce), ($.y = Math.max($.y, y > -1 ? y + 0.03 : 0.03)), ($.coy = 0), A.jump();
      else if (b && $.vy <= 0.5) ($.y = y), ($.vy = 0), v && ($.safe = v);
      else {
        let n = c && t.jump > 0;
        ($.vy -= ($.vy > 0 ? (n ? Se * 0.72 : Se) : n ? Se * 0.62 : Se * 0.95) * e),
          ($.y += $.vy * e),
          $.y <= y && y > -1
            ? (($.y = y), $.vy < -6 && A.land(-$.vy), ($.vy = 0))
            : $.y < -0.25 && c
              ? $.grace > 0
                ? (($.y = 0.02), ($.vy = 3.5))
                : ($.lives--,
                  ($.streak = 0),
                  ($.sink = 0.9),
                  ($.shake = 1),
                  j.lives($.lives),
                  On($.px, $.pz, 22),
                  A.bail(),
                  A.bump(10),
                  $.lives <= 0 && j.note(`The river has the bicycle`, 2.4))
              : $.y < -0.25 && (($.y = -0.25), ($.vy = 0));
      }
      u =
        y > -1
          ? $.y > y + 0.1
            ? Math.min(4, ($.y - y + 0.3) * 2)
            : 0
          : $.y > 0.08
            ? Math.min(4, ($.y + 0.3) * 2)
            : 0;
    }
    c && !$.told && $.rho > L($.th) - 5
      ? (($.told = 1),
        j.note(
          nt.touch
            ? `Keep to the light — Leap over the dark water`
            : `Keep to the light — SPACE leaps the dark water`,
          3.4,
        ))
      : c &&
        $.told === 1 &&
        $.rho > $.way[1].from - 8 &&
        En($.th) === $.way[0].L &&
        (($.told = 2), j.note(`This streak gives out ahead — leap across to the next`, 3.4)),
      ($.far = Math.max($.far, $.rho - L($.th)));
    let f =
      $.rho < L($.th) && !u
        ? Math.atan((V($.th, $.rho + 0.6) - V($.th, $.rho - 0.6)) / 1.2)
        : $.done > 0 && $.fin && !u
          ? Math.atan(($.fin.H / Oe) * ($.y > 0.05 && $.y < $.fin.H - 0.05 ? 1.2 : 0))
          : 0;
    Object.assign(vn, {
      x: $.px,
      y: Math.max($.y, -1.6),
      z: $.pz,
      heading: $.th - Math.PI / 2 + Math.atan2($.vl, Math.max($.speed, 3)) * 0.5,
      steer: clamp($.vl / 7, -1, 1),
      lean: clamp($.vl / 7, -1, 1) * 0.3,
      speed: $.speed,
      air: u,
      pitch: u ? clamp($.vy * 0.035, -0.4, 0.4) : f,
      sprint: c && t.throttle > 0 && !u,
      wheel: vn.wheel + ($.speed * e) / 0.34,
      crank: vn.crank + (u ? 0 : clamp($.speed * 0.62, 2, 9) * e),
      cheer: $.cheer > 0,
      bail: $.sink > 0,
      ground: l,
    }),
      (et.root.visible =
        $.mode !== `wait` &&
        !($.grace > 0 && Math.floor($.t * 12) % 2 == 0) &&
        !($.sink > 0 && $.y < -1.5) &&
        !($.lives <= 0 && $.sink <= 0)),
      g(et, vn, e, tt, $.mode === `wait` ? 0 : 1.6 * r);
    let p = Math.sin($.th),
      m = Math.cos($.th);
    et.setLamp(
      jn.set($.px + p * 1.2, l + 0.25, $.pz - m * 1.2, $.mode === `wait` ? 0 : $.on && !u ? 1 : 0.35),
    ),
      A.update({ speed: $.mode === `wait` ? 0 : $.speed, grounded: !u, walking: !1 }, 1),
      ($.camTh = damp($.camTh, $.th, 5, e));
    let h = Math.sin($.camTh),
      _ = -Math.cos($.camTh);
    $.camY = damp($.camY, l + 3.3, 3.5, e);
    let v = $.px + h * 7,
      y = $.pz + _ * 7,
      b = Math.atan2(v, M - y),
      ee = Math.hypot(v, M - y);
    ($.lookY = damp($.lookY, ($.done > 0 ? l : ee < L(b) ? V(b, ee) : 0) + 1.5, 4, e)),
      gn.set($.px - h * 6.6, $.camY + $.shake * 0.2 * Math.sin($.t * 47), $.pz - _ * 6.6),
      _n.set(v, $.lookY, y);
    let S = $.mode === `wait` ? 0 : smoothstep(2.6, 12.5, $.rho);
    Q.pos.lerpVectors(mn, gn, S), Q.look.lerpVectors(hn, _n, S);
    let C = (2 * Math.atan(Math.min(at, (ot * i.H) / i.W))) / ve;
    if (
      ((Q.fov = lerp(C, 64 + 7 * smoothstep(ye, be, $.speed), S)),
      (Q.roll = -clamp($.vl / 7, -1, 1) * 0.045 * S),
      Pt.fill(255),
      r > 0)
    ) {
      for (let e of H) Pt.fill(0, e.i * K, (e.i + 1) * K);
      for (let e of $.segs) {
        if (e.blink) {
          let t = ($.t / e.period + e.ph) % 1;
          e.lit = t < 0.58 ? 1 : t < 0.7 ? (Math.floor($.t * 14) % 2 ? 0.95 : 0.6) : t < 0.94 ? 0.07 : 0.6;
        }
        let t = Cn(e),
          n = Math.max(0, Math.round(((e.r0 + t) / 300) * K)),
          r = Math.min(K, Math.round(((e.r1 + t) / 300) * K)),
          i = Math.round(e.lit * 255),
          a = e.i * K;
        for (let e = n; e < r; e++) Pt[a + e] < i && (Pt[a + e] = i);
      }
      for (let e of H) Pt.fill(255, e.i * K, e.i * K + Math.min(K, Math.round((e.rho0 / 300) * K)));
    }
    (q.needsUpdate = !0), un.begin();
    for (let e of ln) un.put(e.x, e.y, e.z, e.size, [1, 0.76, 0.32], 0.12 * r, 3, e.sd);
    un.end(), dn.begin();
    for (let e of Xt) {
      let t = Math.hypot(e.x - $.px, e.z - $.pz),
        n = Math.max(
          o,
          smoothstep(Vt[0] * (e.his ? 2 : 1), Vt[1] * (e.his ? 1.6 : 1), Math.hypot(e.x - a.x, e.z - a.z)),
        );
      n < 0.99 &&
        dn.put(
          e.x,
          e.y - 0.1,
          e.z,
          clamp(t * 0.03, 0.9, 2.3),
          We,
          (0.55 + 0.45 * smoothstep(8, 60, t)) * r * (1 - n),
          3,
          e.sd,
        );
    }
    dn.end(), pn.begin(), fn.begin();
    for (let e of $.drops) {
      if (e.got || e.r < $.rho - 12 || e.r > $.rho + 150) continue;
      let t = H[e.i],
        n = $.lane[e.i],
        i = e.r + n.amp * Math.sin($.t * n.rate + n.ph) * smoothstep(0.2, 0.6, e.far),
        a = e.y + Math.sin($.t * 2.4 + e.sd * 9) * 0.1,
        [o, l] = P(e.th ?? t.th, i),
        u = r * smoothstep(5, 12, $.rho) * (1 - smoothstep(55, 95, Math.hypot(o - $.px, l - $.pz)));
      u <= 0.01 ||
        (e.star ? pn.put(o, a, l, 0.95, Re, 1.5 * u, 2, e.sd) : pn.put(o, a, l, 0.42, Le, 1.4 * u, 5, e.sd),
        c &&
          Math.hypot(o - $.px, l - $.pz) < 1.5 &&
          Math.abs(a - ($.y + 0.9)) < 1.1 &&
          ((e.got = !0),
          $.streak++,
          e.star
            ? (($.score += 50), $.stars++, A.star(), ($.cheer = 0.7))
            : (($.score += 10 * Math.min(5, 1 + Math.floor($.streak / 6))), $.got++, A.orb($.streak))));
    }
    $.on &&
      !u &&
      $.speed > 3 &&
      Math.random() < e * 30 &&
      $.bits.push({
        x: $.px - p * 0.9 + (Math.random() - 0.5) * 0.5,
        y: 0.08,
        z: $.pz + m * 0.9 + (Math.random() - 0.5) * 0.5,
        vx: -p * 1.5 + (Math.random() - 0.5) * 1.2,
        vy: 0.8 + Math.random(),
        vz: m * 1.5,
        t: 0,
        life: 0.5,
        c: null,
        a: 0,
      });
    for (let t = $.bits.length - 1; t >= 0; t--) {
      let n = $.bits[t];
      if (((n.t += e), n.t > n.life)) {
        $.bits.splice(t, 1);
        continue;
      }
      (n.vy -= (n.c ? 12 : 2) * e), (n.x += n.vx * e), (n.y += n.vy * e), (n.z += n.vz * e);
      let r = 1 - n.t / n.life;
      n.c
        ? fn.put(n.x, Math.max(n.y, 0.02), n.z, 0.34, 0.1, n.a + n.t * 5, n.c, r, n.a)
        : pn.put(n.x, n.y, n.z, 0.16, Le, r * 0.9, 3, n.a);
    }
    if ((pn.end(), fn.end(), c)) {
      let e = En($.th),
        t = Math.max(0, Math.round(e.wall - $.rho));
      j.clock($.rho < L($.th) ? `Across the Rhône` : `${t} m to the town`), j.points($.score);
    }
    if (n && $.lives <= 0 && ($.lost += e) > 2) {
      let e = Math.round(Math.max(0, $.far));
      return {
        score: $.score + e,
        title: `The river has him`,
        lines: [`${e} m out from the bank`, `${$.got} orbs · ${$.stars} stars`],
      };
    }
    if (n && $.done > 2.6) {
      let e = $.fin || H[D],
        t = Math.round(e.end - H[D].rho0),
        n = $.clock,
        r = Math.max(0, Math.round((t / ye + 6 - n) * 15));
      return {
        score: $.score + t * 3 + $.lives * 150 + r,
        title: `Across the Rhône`,
        lines: [
          `${t} m of water — ${t * 3}`,
          `${$.got} orbs · ${$.stars} stars`,
          `${n.toFixed(1)} s${r ? ` — ${r} for speed` : ``}`,
          `${$.lives} of 3 lives kept — ${$.lives * 150}`,
        ],
      };
    }
    return null;
  }
  let jn = new Vector4();
  return {
    group: rt,
    cam: Q,
    start: Dn,
    update: An,
    g: $,
    pose: E,
    frame: `then`,
    lanes: H,
    car: P,
    rhoShore: L,
    rhoFoot: R,
    waterMat: It,
    townMat: Ht,
    risers: nn,
    look: {
      fog: it,
      fogRange: [150, 470],
      moonDir: [0.3, 0.7, -0.6],
      moonCol: [0.42, 0.46, 0.44],
      ambSky: [0.14, 0.16, 0.18],
      ambGround: [0.08, 0.09, 0.09],
      warm: [1, 0.62, 0.2],
      glow: 1.15,
      outline: 0,
      vignette: 0,
      ao: 0,
      bloom: 0,
    },
    dispose() {
      (et.root.visible = !0),
        et.setLamp(jn.set(0, -999, 0, 0)),
        rt.traverse((e) => {
          e.geometry && e.geometry.dispose(),
            e.material && e.material !== k.glowMat && e.material !== k.paintMat && e.material.dispose();
        }),
        q.dispose(),
        jt.dispose();
    },
  };
}
export { k as default };
