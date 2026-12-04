/**
 * levels/cypress —— Road with Cypress and Star / 「The Night Road」
 *
 * 玩法：沿着梵高画里那条夜路骑一圈（一圈约 430 m），收光球送回教堂尖顶。
 * A/D 转向、W 猛蹬、S 刹车、Space 跳。路上所有人都朝你迎面而来——
 * 行人、推车、马车，撞上会掉速，所以要绕开。
 *
 * 结构：一条闭合样条路（rows 里那串手写的 [x, y, z] 就是路的中心线采样点），
 * 沿路铺石板、摆房屋与树，路外是麦田。玩家位置用路上的弧长参数表示，
 * 所以"跑一圈"是参数回绕，不是真的走回原点。
 *
 * 柏树是这一关的标志物：树干是一串收窄的圆锥，叶子是成簇的笔触片。
 * 它不参与碰撞（可以穿过去），只是视觉上的地标。
 *
 * 来源：dump/assets/cypress-*.js（Vite 的按需加载 chunk），已还原 three 的符号名。
 */


import { Group, Mesh, ShaderMaterial, Vector3, Vector4 } from "../../vendor/three.module.js";
import { clamp, damp, lerp, seededRandom, smoothstep } from "../lib/mathx.js";
import { Surface } from "../lib/mesh.js";
import { a, c as o, h as u, l as d, m as f, n as m, o as h, p as g, r as v, s as y, t as b, u as x, v as C, x as w } from "../world/kitlib.js";

var T = 0.52,
  E = {
    at: [0.35, 0.21375, 0.73028, 1],
    base: [
      [0.555, 0.246],
      [0.632, 0.246],
    ],
    rows: [
      [0.9999, 0.4944, 0.5845],
      [0.992, 0.4866, 0.5915],
      [0.9842, 0.4866, 0.5937],
      [0.9764, 0.4845, 0.5993],
      [0.9683, 0.4859, 0.6042],
      [0.9605, 0.4859, 0.6049],
      [0.9526, 0.488, 0.6028],
      [0.9448, 0.4838, 0.5923],
      [0.937, 0.4782, 0.5979],
      [0.9292, 0.4761, 0.5986],
      [0.9213, 0.4817, 0.6085],
      [0.9135, 0.4775, 0.6085],
      [0.9054, 0.4683, 0.6035],
      [0.8976, 0.4585, 0.6021],
      [0.8898, 0.4493, 0.6042],
      [0.882, 0.4352, 0.6077],
      [0.8741, 0.4408, 0.6085],
      [0.8663, 0.45, 0.6113],
      [0.8585, 0.4556, 0.6134],
      [0.8507, 0.4458, 0.6183],
      [0.8426, 0.4479, 0.6176],
      [0.8347, 0.4528, 0.6165],
      [0.8269, 0.4665, 0.6373],
      [0.8191, 0.4673, 0.6366],
      [0.8113, 0.4655, 0.6401],
      [0.8034, 0.4655, 0.6426],
      [0.7956, 0.462, 0.6542],
      [0.7875, 0.4599, 0.6542],
      [0.7797, 0.4599, 0.65],
      [0.7719, 0.45, 0.6437],
      [0.764, 0.4387, 0.6394],
      [0.7562, 0.4408, 0.6401],
      [0.7484, 0.4465, 0.6401],
      [0.7406, 0.4401, 0.6458],
      [0.7327, 0.4352, 0.6528],
      [0.7246, 0.4313, 0.6627],
      [0.7168, 0.4257, 0.6592],
      [0.709, 0.4254, 0.6599],
      [0.7012, 0.4299, 0.6585],
      [0.6934, 0.438, 0.6496],
      [0.6855, 0.444, 0.6514],
      [0.6777, 0.4514, 0.657],
      [0.6699, 0.4468, 0.6655],
      [0.6618, 0.438, 0.6641],
      [0.654, 0.4472, 0.6662],
      [0.6461, 0.4451, 0.6845],
      [0.6383, 0.4324, 0.6845],
      [0.6305, 0.4324, 0.693],
      [0.6227, 0.4204, 0.6965],
      [0.6148, 0.4099, 0.693],
      [0.607, 0.4085, 0.6866],
      [0.5989, 0.3923, 0.6898],
      [0.5911, 0.3989, 0.7],
      [0.5833, 0.4021, 0.7014],
      [0.5754, 0.3937, 0.7042],
      [0.5676, 0.3775, 0.7035],
      [0.5598, 0.3842, 0.6989],
      [0.552, 0.3782, 0.6965],
      [0.5439, 0.3775, 0.6923],
      [0.536, 0.381, 0.6908],
      [0.5282, 0.388, 0.6852],
      [0.5204, 0.3817, 0.6824],
      [0.5126, 0.3768, 0.6796],
      [0.5047, 0.3845, 0.6817],
      [0.4969, 0.3859, 0.6831],
      [0.4891, 0.388, 0.6831],
      [0.481, 0.388, 0.6778],
      [0.4732, 0.3891, 0.6761],
      [0.4654, 0.3796, 0.6856],
      [0.4575, 0.3768, 0.6944],
      [0.4497, 0.3785, 0.6958],
      [0.4419, 0.3754, 0.6979],
      [0.4341, 0.3898, 0.6972],
      [0.4262, 0.3856, 0.7028],
      [0.4181, 0.3739, 0.6965],
      [0.4103, 0.3817, 0.6923],
      [0.4025, 0.3845, 0.6789],
      [0.3947, 0.4218, 0.6732],
      [0.3868, 0.4218, 0.6521],
      [0.379, 0.4246, 0.6493],
      [0.3712, 0.4303, 0.6451],
      [0.3631, 0.4236, 0.6563],
      [0.3553, 0.4176, 0.6556],
      [0.3474, 0.4225, 0.6609],
      [0.3396, 0.419, 0.663],
      [0.3318, 0.4162, 0.6697],
      [0.324, 0.4257, 0.6669],
      [0.3161, 0.431, 0.6648],
      [0.3083, 0.4331, 0.6641],
      [0.3002, 0.431, 0.6613],
      [0.2924, 0.4317, 0.6585],
      [0.2846, 0.4338, 0.6542],
      [0.2768, 0.4408, 0.6486],
      [0.2689, 0.45, 0.6472],
      [0.2611, 0.4563, 0.6465],
      [0.2533, 0.4725, 0.6423],
      [0.2455, 0.5352, 0.6387],
      [0.2374, 0.5514, 0.6306],
      [0.2295, 0.5525, 0.5982],
    ],
  },
  D = {
    walkers: {
      at: [0.64754, 0, 0.83169, 0.18469],
      s: [0.00466, 0.23192, 0.30926, 0.99082],
      base: [
        [0.672, 0.012],
        [0.792, 0.012],
      ],
    },
    cart: {
      at: [0.81585, 0.27103, 0.98134, 0.44873],
      s: [0.31392, 0.26062, 0.58765, 0.99082],
      base: [
        [0.836, 0.29],
        [0.962, 0.29],
      ],
    },
    inn: {
      at: [0.75634, 0.37664, 1, 0.61554],
      s: [0.59231, 0.00918, 0.99534, 0.99082],
      base: [
        [0.775, 0.418],
        [1, 0.418],
      ],
    },
  },
  ee = [
    [0.095, 0],
    [0.13, 0.03],
    [0.17, 0.055],
    [0.2, 0.075],
    [0.22, 0.095],
    [0.25, 0.105],
    [0.27, 0.115],
    [0.3, 0.13],
    [0.345, 0.15],
    [0.38, 0.165],
    [0.42, 0.175],
    [0.47, 0.185],
    [0.52, 0.195],
    [0.57, 0.205],
    [0.61, 0.215],
    [0.645, 0.232],
    [0.675, 0.255],
    [0.7, 0.285],
    [0.715, 0.315],
    [0.722, 0.34],
    [0.73, 0.358],
    [0.745, 0.368],
    [0.8, 0.378],
    [0.84, 0.386],
    [0.9, 0.4],
    [0.95, 0.412],
    [1, 0.42],
  ],
  te = [
    [0.3, 0.13],
    [0.31, 0.165],
    [0.33, 0.195],
    [0.36, 0.205],
    [0.4, 0.21],
    [0.46, 0.215],
    [0.52, 0.22],
    [0.56, 0.228],
    [0.6, 0.24],
    [0.625, 0.255],
    [0.645, 0.28],
    [0.66, 0.3],
    [0.675, 0.325],
    [0.69, 0.345],
    [0.705, 0.36],
    [0.72, 0.368],
    [0.745, 0.368],
  ],
  O = Math.PI / 180,
  k = 4.3,
  A = { pos: [0, k, 0], yaw: 0, pitch: 4.1 * O, vfov: 62 * O },
  j = 4.4,
  ne = 1.4,
  re = 1,
  ie = 2.45,
  ae = 10.5,
  oe = 16.5,
  se = 4,
  ce = 19,
  le = 7.2,
  ue = [1, 0.86, 0.46],
  de = [0.78, 1, 0.82],
  fe = [
    [50, -84],
    [74, -100],
    [102, -104],
    [128, -94],
    [146, -72],
    [152, -44],
    [146, -16],
    [130, 8],
    [106, 28],
    [78, 42],
    [48, 50],
    [20, 52],
    [4, 44],
    [-4, 30],
  ],
  pe = {
    ramp: [
      [0.003, 0.011, 0.054],
      [0.012, 0.041, 0.146],
      [0.055, 0.11, 0.202],
      [0.132, 0.204, 0.276],
      [0.26, 0.339, 0.4],
    ],
    mean: [0.089, 0.142, 0.224],
    scan: 0.94,
    margin: [0.02, 0.05],
    foot: 0.535,
    top: 0.985,
    row: 0.005,
    long: 0.024,
    flow: 0.006,
    lot: [0.03, 0.97],
    feats: {
      seed: 1890,
      own: [
        { at: [0.2475, 0.8086], reach: 0.27, fan: [-80, 5], warm: !0, spin: 0.7 },
        { at: [0.056, 0.675], reach: 0.05, fan: [-30, 60], warm: !0, spin: -0.8 },
        { at: [0.7, 0.932], reach: 0.17, fan: [150, 260], spin: -0.6 },
        { at: [0.837, 0.714], reach: 0.2, fan: [100, 250], spin: 0.5 },
        { at: [0.09, 0.579], reach: 0.1, fan: [10, 120], spin: -0.5 },
      ],
      more: [
        [0, 0.2, 0.25, 3, 14, 40],
        [3, 0.16, 0.24, 7, 8, 55],
        [2, 0.12, 0.18, 6, 10, 62],
        [3, 0.09, 0.14, 8, 6, 70],
        [1, 0.035, 0.05, 8, 8, 60],
      ],
    },
  },
  me = [
    [0.5, 0.03, 0.64, 0.15],
    [0.03, 0.25, 0.3, 0.4],
    [0.33, 0.166, 0.5, 0.198],
    [0.43, 0.5, 0.62, 0.88],
    [0.18, 0.421, 0.38, 0.444],
    [0.875, 0.454, 0.945, 0.474],
  ];
h(859930);
function M(e, t, n, r) {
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
function N(N) {
  let { def: P, bike: he, audio: F, hud: I, shared: ge } = N,
    _e = new Group(),
    ve = [0.075, 0.105, 0.2],
    ye = Math.tan(A.vfov / 2),
    be = ye * P.aspect,
    xe = Math.cos(A.pitch),
    Se = Math.sin(A.pitch),
    Ce = (e, t) => {
      let n = (e - 0.5) * 2 * be,
        r = (t - 0.5) * 2 * ye;
      return [n, Se + r * xe, -xe + r * Se];
    },
    L = (e) => -0.04 * e,
    R = (e, t) => {
      let n = Ce(e, t),
        r = k / (-0.04 * n[2] - n[1]);
      return [r * n[0], r * n[2]];
    },
    z = (() => {
      let e = [],
        t = (t, n) => {
          let r = e[e.length - 1];
          (!r || Math.hypot(t - r[0], n - r[1]) > 0.5) && e.push([t, n]);
        },
        n = ee.map(([e, t]) => R(e, t)),
        r = [];
      for (let e = 0; e < n.length - 1; e++) {
        let t = n[e],
          i = n[e + 1],
          a = Math.max(1, Math.round(Math.hypot(i[0] - t[0], i[1] - t[1]) / 2));
        for (let e = 0; e < a; e++) r.push([t[0] + ((i[0] - t[0]) * e) / a, t[1] + ((i[1] - t[1]) * e) / a]);
      }
      r.push(n[n.length - 1]);
      let i = (e, t) =>
          e.map((n, r) => {
            let i = 0,
              a = 0,
              o = 0;
            for (let n = Math.max(0, r - t); n <= Math.min(e.length - 1, r + t); n++)
              (i += e[n][0]), (a += e[n][1]), o++;
            return [i / o, a / o];
          }),
        a = i(i(r, 4), 4),
        o = a.map((e, t) => {
          let n = a[Math.max(0, t - 3)],
            r = a[Math.min(a.length - 1, t + 3)],
            i = Math.hypot(r[0] - n[0], r[1] - n[1]);
          return [e[0] - ((r[1] - n[1]) / i) * j, e[1] + ((r[0] - n[0]) / i) * j];
        }),
        s = [o[4][0] - o[0][0], o[4][1] - o[0][1]],
        c = Math.hypot(s[0], s[1]),
        l = [];
      for (let e = 24; e >= 1; e -= 6) l.push([o[0][0] - (s[0] / c) * e, o[0][1] - (s[1] / c) * e]);
      let u = 0;
      for (let e = 0; e < o.length; e++)
        e && (u += Math.hypot(o[e][0] - o[e - 1][0], o[e][1] - o[e - 1][1])), e % 5 == 0 && l.push(o[e]);
      for (let e of fe) l.push(e);
      let d = l.length,
        f = (e, t) => {
          let n = l[(e + d - 1) % d],
            r = l[e % d],
            i = l[(e + 1) % d],
            a = l[(e + 2) % d],
            o = t * t,
            s = o * t;
          return [
            0.5 *
              (2 * r[0] +
                (i[0] - n[0]) * t +
                (2 * n[0] - 5 * r[0] + 4 * i[0] - a[0]) * o +
                (3 * r[0] - n[0] - 3 * i[0] + a[0]) * s),
            0.5 *
              (2 * r[1] +
                (i[1] - n[1]) * t +
                (2 * n[1] - 5 * r[1] + 4 * i[1] - a[1]) * o +
                (3 * r[1] - n[1] - 3 * i[1] + a[1]) * s),
          ];
        },
        p = [];
      for (let e = 0; e < d; e++) for (let t = 0; t < 24; t++) p.push(f(e, t / 24));
      let m = 0,
        h = 0;
      for (let e = 0; e < p.length; e++) {
        let n = p[e],
          r = p[(e + 1) % p.length],
          i = Math.hypot(r[0] - n[0], r[1] - n[1]);
        for (; h <= m + i; ) {
          let e = (h - m) / i;
          t(n[0] + (r[0] - n[0]) * e, n[1] + (r[1] - n[1]) * e), (h += 1.5);
        }
        m += i;
      }
      let g = 0,
        _ = 1 / 0;
      e.forEach((e, t) => {
        let n = Math.hypot(e[0], e[1]);
        n < _ && ((_ = n), (g = t));
      });
      let v = e.length,
        y = [],
        b = 0;
      for (let t = 0; t < v; t++) {
        let n = e[(g + t) % v],
          r = e[(g + t + 1) % v],
          i = e[(g + t + v - 1) % v],
          a = Math.hypot(r[0] - i[0], r[1] - i[1]);
        y.push({ x: n[0], z: n[1], hx: (r[0] - i[0]) / a, hz: (r[1] - i[1]) / a, s: b }),
          (b += Math.hypot(r[0] - n[0], r[1] - n[1]));
      }
      return { P: y, N: v, round: b, edge: a, painted: u };
    })(),
    B = z.round,
    we = { x: 0, z: 0, hx: 0, hz: 1 },
    V = (e, t = 0, n = we) => {
      let r = ((e % B) + B) % B,
        i = 0,
        a = z.N - 1;
      for (; i < a; ) {
        let e = (i + a + 1) >> 1;
        z.P[e].s <= r ? (i = e) : (a = e - 1);
      }
      let o = z.P[i],
        s = z.P[(i + 1) % z.N],
        c = (i + 1 < z.N ? s.s : B) - o.s,
        l = clamp((r - o.s) / c, 0, 1),
        u = lerp(o.hx, s.hx, l),
        d = lerp(o.hz, s.hz, l),
        f = Math.hypot(u, d);
      return (
        (n.hx = u / f),
        (n.hz = d / f),
        (n.x = lerp(o.x, s.x, l) - n.hz * t),
        (n.z = lerp(o.z, s.z, l) + n.hx * t),
        n
      );
    },
    Te = (e, t, n) => {
      let r = 1 / 0,
        i = 0,
        a = Math.round(((((n % B) + B) % B) / B) * z.N);
      for (let n = -14; n <= 14; n++) {
        let o = (((a + n) % z.N) + z.N) % z.N,
          s = z.P[o],
          c = (e - s.x) ** 2 + (t - s.z) ** 2;
        c < r && ((r = c), (i = o));
      }
      let o = z.P[i],
        s = e - o.x,
        c = t - o.z;
      return [o.s + s * o.hx + c * o.hz, -s * o.hz + c * o.hx];
    },
    Ee = (() => {
      let e = te.map(([e, t]) => R(e, t));
      return z.P.map((t) => {
        let n = t.x + t.hz * j,
          r = t.z - t.hx * j;
        if (t.s > 80 || r > 0) return ne;
        let i = 1 / 0;
        for (let t = 0; t < e.length - 1; t++) {
          let a = e[t],
            o = e[t + 1],
            s = (o[0] - a[0]) ** 2 + (o[1] - a[1]) ** 2,
            c = clamp(((n - a[0]) * (o[0] - a[0]) + (r - a[1]) * (o[1] - a[1])) / s, 0, 1);
          i = Math.min(i, Math.hypot(n - a[0] - (o[0] - a[0]) * c, r - a[1] - (o[1] - a[1]) * c));
        }
        return clamp(i, 0.15, 2.6);
      });
    })(),
    De = m(N.patch.sky, {
      pitch: A.pitch,
      vfov: A.vfov,
      aspect: P.aspect,
      haze: ve,
      hazeLow: [0.05, 0.07, 0.1],
      inset: [0.002, 0.002],
      tone: N.tone,
      win: [0, -1e3, 1, 1e3],
      feather: [0.05, 0.02],
      horizon: [-0.07, 0.02],
      flow: N.flow,
      flowAmp: 0.004,
      wind: [0.5, 0.85],
      strokes: pe,
    }),
    Oe = u(N.paintMat, {
      pose: A,
      aspect: P.aspect,
      tone: N.tone,
      scan: N.tex,
      plate: N.patch.ground,
      vtop: T,
      picks: me,
      lit: 0,
      vary: 0.45,
      soft: 0.34,
      fine: 2.3,
      gain: 1.08,
      size: [0.8, 0.66],
      upto: 0.405,
      lamps: 0.3,
    }),
    ke = new b(65536),
    H = new b(131072);
  ke.reset(0, 0, 0, 0), H.reset(0, 0, 0, 0);
  let Ae = () => ke.rgb(-1, 1, 0).data(Surface.ROAD, 0.37, 0, 0),
    je = () => H.rgb(-1, 1, 2).data(Surface.GRASS, 0.3, 1, 0),
    Me = () => H.rgb(-1, 1, 1).data(Surface.GRASS, 0.3, 1, 0),
    Ne = (e, t, n = ke) => {
      let r = e.map((e, r) => n.vert(e[0], e[1], e[2], 0, 1, 0, t[r][0], t[r][1]));
      M(n, r[0], r[1], r[2]), M(n, r[0], r[2], r[3]);
    },
    Pe = (e, t) =>
      Math.sin(e * 0.53 + 1.7 * Math.sin(t * 0.31)) * Math.sin(t * 0.47 + 1.3 * Math.sin(e * 0.27)),
    U = new b(16384),
    Fe = new b(8192);
  U.reset(0, 0, 0, 0), Fe.reset(0, 0, 0, 0);
  let Ie = N.device.small ? 18 : 26,
    Le = (e, t) => 1 - smoothstep(30, 44, Math.hypot(e + 4, t + 14)),
    Re = (e, t) => lerp(10.5, 6.4, Le(e, t));
  {
    let e = 1 / 0,
      t = -1 / 0,
      r = 1 / 0,
      a = -1 / 0;
    for (let n of z.P)
      (e = Math.min(e, n.x)), (t = Math.max(t, n.x)), (r = Math.min(r, n.z)), (a = Math.max(a, n.z));
    let o = 0.6 * Math.PI,
      s = Math.cos(o),
      c = Math.sin(o),
      l = (e, t) => {
        let n = Math.hypot(e, t),
          r = Math.atan2(e, -t);
        return (
          smoothstep(120, 330, n) *
          (0.08 + 0.92 * smoothstep(0.15, -0.55, e / Math.max(n, 1))) *
          (19 + 6 * Math.sin(r * 3 + 1.1) + 4 * Math.sin(r * 7 + 0.4) + 2.5 * Math.sin(r * 13 + 2.2))
        );
      },
      u = (n, o, l, u, d, f, p, m, h = 0, g = null) => {
        let v = Math.floor((e - m) / u) * u,
          y = Math.floor((r - m) / u) * u,
          b = Math.ceil((t + m - v) / u),
          x = Math.ceil((a + m - y) / u),
          C = b + 1,
          w = new Float32Array(C * (x + 1)),
          T = new Float32Array(C * (x + 1)),
          E = new Float32Array(C * (x + 1)),
          D = new Int32Array(C * (x + 1));
        for (let e = 0; e <= x; e++)
          for (let t = 0; t <= b; t++) {
            let n = v + t * u,
              r = y + e * u,
              i = 1 / 0,
              a = 0;
            for (let e = 0; e < z.N; e++) {
              let t = z.P[e],
                o = (n - t.x) * (n - t.x) + (r - t.z) * (r - t.z);
              o < i && ((i = o), (a = e));
            }
            let o = z.P[a],
              s = e * C + t;
            (w[s] = Math.sqrt(i)),
              (D[s] = a),
              (T[s] = o.s + (n - o.x) * o.hx + (r - o.z) * o.hz),
              (E[s] = -(n - o.x) * o.hz + (r - o.z) * o.hx);
          }
        o();
        for (let e = 0; e < x; e++)
          for (let t = 0; t < b; t++) {
            let r = [(e + 1) * C + t, (e + 1) * C + t + 1, e * C + t + 1, e * C + t],
              a = 0.25 * (w[r[0]] + w[r[1]] + w[r[2]] + w[r[3]]);
            if (a < d || a >= f || (g && g(a, v + (t + 0.5) * u, y + (e + 0.5) * u) === !1)) continue;
            let o = v + t * u,
              m = o + u,
              b = y + e * u,
              x = b + u,
              ee = [
                [o, 0, x],
                [m, 0, x],
                [m, 0, b],
                [o, 0, b],
              ],
              te = 1 / 0,
              O = -1 / 0;
            for (let e of r) (te = Math.min(te, T[e])), (O = Math.max(O, T[e]));
            let k = z.P[D[r[0]]],
              A = O - te > u * 3,
              j = ee.map((e, t) => {
                let n = A ? k.s + (e[0] - k.x) * k.hx + (e[2] - k.z) * k.hz : T[r[t]],
                  i = A ? -(e[0] - k.x) * k.hz + (e[2] - k.z) * k.hx : E[r[t]];
                return [s * n - c * i, c * n + s * i];
              });
            ee.forEach((e, t) => {
              e[1] =
                lerp(L(e[2]), L(clamp(e[2], -78, 80)), h * smoothstep(38, 154, w[r[t]])) - 0.04 - p + l(w[r[t]], e[0], e[2]);
            }),
              Ne(ee, j, n);
          }
      },
      d = (e, t) => 1 - smoothstep(6.5, 11, Math.hypot(e, t + 2.5)),
      f = (e, t, n) =>
        lerp(
          0.16 + (0.82 * re - 0.16) * (1 - smoothstep(0, 1.2, e - Re(t, n))) + 0.84 * smoothstep(Ie - 5, Ie + 1, e),
          0.82 * re,
          d(t, n),
        ) *
        smoothstep(0, 2.4, e - j - ne + 0.6 * Pe(t, n)) *
        (1 - smoothstep(36, 43, e + 3 * Pe(t, n))),
      p = (e, t, r) =>
        d(t, r) >= 0.35 && e < 14
          ? !1
          : (e > Re(t, r) + 1.6 && e < Ie - 2.5 ? H.rgb(-0.5, 1, 1).data(Surface.GRASS, 0.3, 1, 0) : Me(), !0);
    u(H, Me, f, 1.25, -1e9, 14.5, 0, 18, 0, p),
      u(
        Fe,
        () => Fe.rgb(-1, 1, 1).data(Surface.GRASS, 0.3, 1, 0),
        f,
        1.25,
        -1e9,
        14.5,
        0,
        18,
        0,
        (e, t, n) => d(t, n) >= 0.35 && e < 14,
      ),
      u(H, Me, f, 5, 11, 47, 0.05, 56, 0, p);
    let m = (e, t, n) => l(t, n),
      h = () => U.rgb(-1, 1, 4).data(Surface.GRASS, 0.3, 1, 0);
    u(U, h, m, 5, 32, 78, 0.1, 90, 1),
      u(U, h, m, 20, 66, 240, 0.16, 260, 1),
      u(U, h, m, 80, 200, 1e9, 0.3, 900, 1);
  }
  let W = (() => {
      let [e, t] = R((E.base[0][0] + E.base[1][0]) / 2, E.base[0][1]);
      return { x: e, z: t, d: Math.hypot(e, t) };
    })(),
    G = seededRandom(1861),
    ze = (e, t, n, r, i, a = 0.14, o = 1, s = 1) => {
      let c = Math.hypot(r, 0.5 + a, i),
        l = r / c,
        u = (0.5 + a) / c,
        d = i / c,
        f = 0.5 * (t[4] + n[4]),
        p = -r * a * f,
        m = -i * a * f,
        h = Math.max(n[3] - t[3], 0.05),
        g = e.vert(t[0], t[1] - 0.06, t[2], l, u, d, t[3], 0),
        _ = e.vert(n[0], n[1] - 0.06, n[2], l, u, d, n[3], 0),
        v = e.vert(n[0] + p, n[1] + n[4], n[2] + m, l, u, d, n[3], n[4]),
        y = e.vert(t[0] + p, t[1] + t[4], t[2] + m, l, u, d, t[3], t[4]);
      e.tri3(g, _, v), e.tri3(g, v, y);
      let b = (n[0] - t[0]) / h,
        x = (n[2] - t[2]) / h,
        S = N.device.small ? 3 : 4 + +(G() < 0.5);
      for (let a = 0; a < S; a++) {
        let c = (a + 0.15 + 0.7 * G()) / S,
          f = (0.05 + 0.08 * G()) * s,
          h = ((0.18 + 0.62 * G() * G()) * Math.min(1, n[4] / 0.5) + 0.08) * o,
          g = (G() - 0.42) * 0.42 * o,
          _ = 0.16 + 0.1 * G(),
          v = t[0] + (n[0] - t[0]) * c,
          y = t[2] + (n[2] - t[2]) * c,
          C = t[1] + (n[1] - t[1]) * c,
          w = t[4] + (n[4] - t[4]) * c,
          T = t[3] + (n[3] - t[3]) * c,
          E = 0.3 * h,
          D = e.vert(v - b * f + p, C + w - _, y - x * f + m, l, u, d, T - f, w - _),
          ee = e.vert(v + b * f + p, C + w - _, y + x * f + m, l, u, d, T + f, w - _),
          te = e.vert(v + b * g + p - r * E, C + w + h, y + x * g + m - i * E, l, u, d, T + g, w + h);
        e.tri3(D, ee, te);
      }
    },
    K = new b(N.device.small ? 65536 : 131072);
  K.reset(0, 0, 0, 0);
  {
    let e = seededRandom(1853),
      t = N.device.small ? 3 : 1.7,
      r = { x: 0, z: 0, hx: 0, hz: 1 },
      i = { x: 0, z: 0, hx: 0, hz: 1 };
    K.rgb(-1, 1, 1).data(Surface.CYPRESS, 0.3, 0, 0);
    let a = (e, t, n) => {
        let r = (n - 1.2) * (n - 1.2);
        for (let n = 0; n < z.N; n += 2) {
          let i = z.P[n];
          if ((e - i.x) * (e - i.x) + (t - i.z) * (t - i.z) < r) return !1;
        }
        return !0;
      },
      o = (e, t) => j + (t < 0 ? Ee[((Math.round((e / B) * z.N) % z.N) + z.N) % z.N] : ne),
      s = 0;
    for (let n = -6; n < B - 6 - t * 0.5; n += n < 30 ? t * 0.55 : t, s++)
      for (let t of [-1, 1]) {
        let c = Ie + (s % 2 ? 0 : 1.5),
          l = o(n, t) + 0.5;
        V(n, 0, r);
        let u = r.hx,
          d = r.hz;
        V(n, t * (l + 4), i);
        let f = Math.max(l, Re(i.x, i.z)) + e() * 0.5,
          p = null;
        for (; f < c; ) {
          let r = 0.55 + e() * 0.3;
          if (
            (V(n + 0.5 * Math.sin(f * 0.37 + s * 1.9) + (e() - 0.5) * 0.3, t * (f + r), i),
            !a(i.x, i.z, f + r))
          )
            break;
          let o = [i.x, L(i.z), i.z, f + r, 0.86 + 0.24 * e()];
          p && ze(K, p, o, -u, -d), (p = o), (f += r);
        }
      }
  }
  {
    let e = seededRandom(1888),
      t = { x: 0, z: 0, hx: 0, hz: 1 };
    K.rgb(-0.95, 2, 4).data(Surface.CYPRESS, 0.3, 0, 0);
    for (let n of [-1, 1]) {
      let r = null,
        a = 0;
      for (let o = 0; o <= z.N; o += 1) {
        let s = z.P[o % z.N],
          c = o < z.N ? s.s : B,
          l = 47 + 2.2 * Math.sin(c * 0.07 + n * 1.3);
        V(c, n * l, t);
        let u = !0,
          d = (l - 2.5) * (l - 2.5);
        for (let e = 0; e < z.N && u; e += 2) {
          let n = z.P[e];
          (t.x - n.x) * (t.x - n.x) + (t.z - n.z) * (t.z - n.z) < d && (u = !1);
        }
        if (!u) {
          r = null;
          continue;
        }
        let f = Math.hypot(t.x, t.z),
          p = 0.45 + 0.75 * smoothstep(0.2, -0.5, t.x / Math.max(f, 1));
        a += r ? Math.hypot(t.x - r[0], t.z - r[2]) : 4;
        let m = [
          t.x,
          L(t.z) - 0.4,
          t.z,
          a,
          (2.6 + 1.6 * (0.5 + 0.5 * Math.sin(c * 0.13 + n * 2)) + 1.2 * e()) * p,
        ];
        r && Math.hypot(m[0] - r[0], m[2] - r[2]) < 16 && ze(K, r, m, n * t.hz, -n * t.hx, 0.4, 1.7, 2.6),
          (r = m);
      }
    }
  }
  let Be = Math.cos(0.6 * Math.PI),
    Ve = Math.sin(0.6 * Math.PI);
  ((e, t, n, r, i) => {
    let a = e.length,
      o = a;
    for (let t = 0; t < o; t++) {
      let o = e[t],
        s = e[(t + 1) % a],
        c = o.s,
        l = t === a - 1 ? B : s.s,
        u = n(t),
        d = n((t + 1) % a),
        f = r(t),
        p = r((t + 1) % a),
        m = (e, t, n) =>
          [-(j + t), -4.4, -4.4 / 2, 0, j / 2, j, j + n].map((t, n) => [
            e.x - e.hz * t,
            L(e.z + e.hx * t) + (n === 0 || n === 6 ? -0.03 : i),
            e.z + e.hx * t,
            t,
          ]),
        h = m(o, u, f),
        g = m(s, d, p);
      for (let e = 0; e < 6; e++) {
        let t = e === 0 || e === 5;
        t ? je() : Ae();
        let n = [
          [c, h[e][3]],
          [l, g[e][3]],
          [l, g[e + 1][3]],
          [c, h[e + 1][3]],
        ];
        Ne(
          [h[e], g[e], g[e + 1], h[e + 1]],
          t ? n.map(([e, t]) => [Be * e - Ve * t, Ve * e + Be * t]) : n,
          t ? H : ke,
        );
      }
    }
  })(
    z.P,
    !0,
    (e) => Ee[e],
    () => ne,
    0.02,
  );
  let q = f({
    pose: A,
    aspect: P.aspect,
    tone: N.tone,
    cut: N.patch.tree,
    at: E.at,
    place: (e, t, n = 0) => {
      let r = Ce(e, t),
        i = (W.d + n) / ((r[0] * W.x + r[2] * W.z) / W.d);
      return [i * r[0], k + i * r[1], i * r[2]];
    },
    span: W.d * 2 * be,
    tip: { rise: 0.13, mid: (E.rows[0][1] + E.rows[0][2]) / 2, blunt: 0.8 },
  });
  {
    let [e, t] = Te(W.x, W.z, Math.hypot(W.x, W.z));
    (W.s = e), (W.t = t);
  }
  let He = y(ke, Oe),
    Ue = u(N.paintMat, {
      pose: A,
      aspect: P.aspect,
      tone: N.tone,
      scan: N.tex,
      plate: N.patch.ground,
      vtop: T,
      picks: me,
      lit: 0,
      vary: 0.5,
      soft: 0.4,
      fine: 2.3,
      gain: 1.06,
      size: [0.62, 1.4],
      upto: 0.405,
      lamps: 0.3,
    }),
    We = y(H, Ue),
    Ge = u(N.paintMat, {
      pose: A,
      aspect: P.aspect,
      tone: N.tone,
      scan: N.tex,
      plate: N.patch.ground,
      vtop: T,
      picks: me,
      lit: 0,
      vary: 0.6,
      soft: 0.3,
      fine: 3.2,
      gain: 1.1,
      size: [0.5, 0.42],
      upto: 0.405,
      lamps: 0.3,
      rim: 0,
    }),
    Ke = y(K, Ge),
    qe = u(N.paintMat, {
      pose: A,
      aspect: P.aspect,
      tone: N.tone,
      scan: N.tex,
      plate: N.patch.ground,
      vtop: T,
      picks: me,
      lit: 0,
      vary: 0.6,
      soft: 0.3,
      fine: 3.2,
      gain: 1.1,
      size: [0.4, 0.62],
      upto: 0.405,
      lamps: 0.3,
    }),
    Je = y(Fe, qe),
    Ye = u(N.paintMat, {
      pose: A,
      aspect: P.aspect,
      tone: N.tone,
      scan: N.tex,
      plate: N.patch.ground,
      vtop: T,
      picks: me,
      lit: 0,
      vary: 0.4,
      soft: 0.5,
      fine: 2,
      gain: 1,
      size: [0.9, 2.2],
      upto: 0.52,
    }),
    Xe = y(U, Ye),
    J = (() => {
      let e = R(D.inn.base[0][0], D.inn.base[0][1]),
        t = R(D.inn.base[1][0], D.inn.base[1][1]),
        n = t[0] - e[0],
        r = t[1] - e[1],
        i = Math.hypot(n, r),
        a = e[0] + n * 0.49,
        o = e[1] + r * 0.49 - 2;
      return { x: a, z: o, y: L(o), ax: n / i, az: r / i, L: Math.min(i * 0.62, 8.6), D: 5.6 };
    })(),
    Ze = (() => {
      let e = new b(8192),
        { L: t, D: i } = J,
        a = 3.5;
      e.reset(0, 0, 0, 0), e.noLamp();
      let o = Math.atan2(-J.az, J.ax),
        c = Math.sin(o),
        u = Math.cos(o),
        d = c * -J.x + u * -J.z > 0 ? 1 : -1,
        f = g(
          N.paintMat,
          {
            w: t,
            d: i,
            face: d > 0 ? `S` : `N`,
            stories: 1,
            style: `cottage`,
            lit: 0.96,
            wall: 2,
            roof: 5,
            home: !0,
            seed: 0.61,
            chimney: !1,
            pitch: 0.4,
          },
          { x: J.x, y: J.y, z: J.z, yaw: o },
          [[-t * 0.18, 2.5, d * (i / 2 + 1.1), 0.9]],
        ),
        p = new b(4096);
      p.reset(0, 0, 0, 0), p.rgb(-1.08, 2, 5).data(Surface.DIRT, 0.44, 1, 0);
      let m = 2.55,
        _ = i / 2 + 0.9,
        v = (e) => a * 1.32 * (1 - 0.17 * Math.sin(Math.PI * e)),
        x = (e, n) => {
          let r = e / 14,
            i = -1 + (2 * n) / 10;
          return [-t / 2 - 0.55 + (t + 1.1) * r, m + v(r) * (1 - Math.abs(i)) ** 0.84, i * _];
        },
        S = [];
      for (let e = 0; e <= 14; e++) {
        S.push([]);
        for (let t = 0; t <= 10; t++) {
          let n = x(e, t),
            r = x(Math.min(e + 1, 14), t),
            o = x(Math.max(e - 1, 0), t),
            s = x(e, Math.min(t + 1, 10)),
            c = x(e, Math.max(t - 1, 0)),
            l = r[0] - o[0],
            u = r[1] - o[1],
            d = r[2] - o[2],
            f = s[0] - c[0],
            m = s[1] - c[1],
            h = s[2] - c[2],
            g = u * h - d * m,
            _ = d * f - l * h,
            v = l * m - u * f;
          _ < 0 && ((g = -g), (_ = -_), (v = -v));
          let y = Math.hypot(g, _, v) || 1;
          S[e].push(p.vert(n[0], n[1], n[2], g / y, _ / y, v / y, n[0], (t / 10 - 0.5) * (i + a * 1.6)));
        }
      }
      for (let e = 0; e < 14; e++)
        for (let t = 0; t < 10; t++)
          M(p, S[e][t], S[e + 1][t], S[e + 1][t + 1]), M(p, S[e][t], S[e + 1][t + 1], S[e][t + 1]);
      e.color(h(1845782)).data(Surface.PLAIN, 0.3, 1, 0);
      for (let t = 0; t < 14; t++) {
        let n = [x(t, 0), x(t + 1, 0), x(t + 1, 10), x(t, 10)].map((t) =>
          e.vert(t[0], t[1] - 0.02, t[2], 0, -1, 0, t[0], t[2]),
        );
        M(e, n[0], n[1], n[2]), M(e, n[0], n[2], n[3]);
      }
      let C = (e, t, n, r) => {
        M(e, t, n, r), M(e, t, r, n);
      };
      e.color(h(3498062)).data(Surface.WALL, 0.42, 0, 0);
      for (let n of [0, 14]) {
        let r = n ? t / 2 + 0.02 : -t / 2 - 0.02,
          i = n ? 1 : -1,
          a = [];
        for (let t = 0; t <= 10; t++) {
          let o = x(n, t);
          a.push(e.vert(r, o[1] - 0.12, o[2] * 0.93, i, 0, 0, o[2], o[1]));
        }
        let o = e.vert(r, 2.9, 0, i, 0, 0, 0, 2.9);
        for (let t = 0; t < 10; t++) C(e, o, a[t], a[t + 1]);
      }
      e.color(h(1451034)).data(Surface.PLAIN, 0.3, 1, 0);
      let w = (t, n, r) => {
        let i = [t, n, [n[0], n[1] - 0.3, n[2]], [t[0], t[1] - 0.3, t[2]]].map((t) =>
          e.vert(t[0], t[1], t[2], r[0], r[1], r[2], t[0] + t[2], t[1]),
        );
        C(e, i[0], i[1], i[2]), C(e, i[0], i[2], i[3]);
      };
      for (let e = 0; e < 14; e++) w(x(e, 0), x(e + 1, 0), [0, 0, -1]), w(x(e, 10), x(e + 1, 10), [0, 0, 1]);
      for (let e = 0; e < 10; e++) w(x(0, e), x(0, e + 1), [-1, 0, 0]), w(x(14, e), x(14, e + 1), [1, 0, 0]);
      {
        let r = t * 0.27,
          i = 1.25,
          a = 2.15,
          o = d * (_ - 0.25),
          s = [];
        for (let e = 0; e <= 8; e++) {
          let t = (Math.PI * e) / 8,
            n = r - i * Math.cos(t),
            c = 3.0999999999999996 + a * Math.sin(t) ** 0.75,
            l = -Math.cos(t),
            u = Math.sin(t);
          s.push([p.vert(n, c, o, l, u, 0, n, 0), p.vert(n, c, d * 0.2, l, u, 0, n, _)]);
        }
        for (let e = 0; e < 8; e++)
          C(p, s[e][0], s[e + 1][0], s[e + 1][1]), C(p, s[e][0], s[e + 1][1], s[e][1]);
        let c = [],
          l = [];
        for (let t = 0; t <= 8; t++) {
          let n = (Math.PI * t) / 8,
            s = Math.cos(n),
            u = Math.sin(n) ** 0.75;
          c.push(e.vert(r - i * s, 3.0999999999999996 + a * u, o + d * 0.02, 0, 0, d, s, u)),
            l.push(
              e.vert(
                r - i * 0.72 * s,
                3.0999999999999996 + a * 0.78 * u,
                o + d * 0.02,
                0,
                0,
                d,
                s * 0.7,
                u * 0.7,
              ),
            );
        }
        for (let t = 0; t < 8; t++) C(e, c[t], c[t + 1], l[t + 1]), C(e, c[t], l[t + 1], l[t]);
        e.color(h(2902592)).data(Surface.WALL, 0.5, 0, 0);
        let u = [];
        for (let t = 0; t <= 8; t++) {
          let n = (Math.PI * t) / 8;
          u.push(
            e.vert(
              r - i * 0.72 * Math.cos(n),
              3.0999999999999996 + a * 0.78 * Math.sin(n) ** 0.75,
              o + d * 0.03,
              0,
              0,
              d,
              Math.cos(n),
              Math.sin(n),
            ),
          );
        }
        let f = e.vert(r, 3.0999999999999996, o + d * 0.03, 0, 0, d, 0, 0);
        for (let t = 0; t < 8; t++) C(e, f, u[t], u[t + 1]);
      }
      e.color(h(6958114)).data(Surface.WALL, 0.3, 0, 0),
        e.box(t * 0.16, t * 0.16 + 0.75, -0.38, 0.38, m + v(0.66) - 0.6, m + v(0.66) + 1);
      let T = y(e, N.paintMat),
        E = y(p, Oe);
      for (let e of [T, E]) e.position.set(J.x, J.y, J.z), (e.rotation.y = o);
      let D = new Group();
      D.add(f, T, E);
      {
        q.geometry.computeBoundingBox();
        let e = q.geometry.boundingBox,
          n = [(e.min.x + e.max.x) / 2, e.min.y, (e.min.z + e.max.z) / 2],
          a = e.max.y - e.min.y,
          c = Math.cos(o),
          u = Math.sin(o);
        for (let [e, o, f, p, m] of [
          [-t / 2 - 2.4, -d * (i / 2 + 1.6), 12.5, 0.5, 0.82],
          [t * 0.1, -d * (i / 2 + 3), 11, -0.9, 0.74],
          [t / 2 + 2.6, -d * (i / 2 + 0.6), 15.5, 0.15, 0.86],
        ]) {
          let t = new ShaderMaterial({
              vertexShader: q.material.vertexShader,
              fragmentShader: q.material.fragmentShader,
              uniforms: { ...q.material.uniforms, uLocal: { value: 1 }, uGain: { value: m } },
              side: 2,
            }),
            i = new Mesh(q.geometry, t),
            d = new Group();
          (i.frustumCulled = !1),
            i.position.set(-n[0], -n[1], -n[2]),
            d.add(i),
            d.position.set(J.x + e * c + o * u, J.y - 0.8, J.z - e * u + o * c),
            (d.rotation.y = Math.atan2(n[0], n[2]) - Math.atan2(d.position.x, d.position.z) + p),
            d.scale.setScalar(f / a),
            D.add(d);
        }
      }
      return {
        mesh: D,
        lit: [
          [-t * 0.2, 1.7],
          [t * 0.24, 1.7],
        ].map(([e, t]) => {
          let n = d * (i / 2 + 0.3);
          return [J.x + e * Math.cos(o) + n * Math.sin(o), J.y + t, J.z - e * Math.sin(o) + n * Math.cos(o)];
        }),
      };
    })(),
    Qe = { value: 0 },
    $e = N.walkMat();
  $e.uniforms.uTime = Qe;
  let et = (() => {
      let e = D.walkers.base,
        [t, n] = R((e[0][0] + e[1][0]) / 2, e[0][1]),
        [r, i] = Te(t, n, Math.hypot(t, n));
      return { x: t, z: n, s: r, t: i };
    })(),
    tt = [],
    nt = (() => {
      let e = new C(8192),
        t = seededRandom(1890);
      e.reset(0, 0, 0, 0);
      let n = (n, r, i, a, o, s, c) => {
          let l = L(n.z),
            u = L(r.z);
          i.forEach((i, d) => {
            let f = d ? 0.36 : -0.36,
              p = (i.dress || []).slice();
            e.figure([n.x, l, n.z, o], [r.x, u, r.z, a], [1, s, c, f]),
              w(e, () => (p.length ? p.shift() : t()), {
                kind: i.kind,
                x0: f,
                s: i.s,
                top: i.top,
                legs: i.legs,
              });
          }),
            tt.push({
              ax: n.x,
              ay: l,
              az: n.z,
              bx: r.x,
              by: u,
              bz: r.z,
              speed: o,
              mode: 1,
              p1: s,
              p2: c,
              phase: a,
            });
        },
        r = V(et.s - 17, 2.3, { x: 0, z: 0, hx: 0, hz: 1 });
      n(
        { x: et.x, z: et.z },
        { x: r.x, z: r.z },
        [
          {
            kind: `worker`,
            s: 0.82,
            top: h(4936520),
            legs: h(9202479),
            dress: [0.1, 0.37, 0.05, 0.5, 0.2, 0.8, 0.1, 0.9],
          },
          {
            kind: `worker`,
            s: 0.82,
            top: h(2042951),
            legs: h(5595258),
            dress: [0.3, 0.71, 0.3, 0.1, 0.4, 0.8, 0.5, 0.2],
          },
        ],
        0,
        1.25,
        2.2,
        1.6,
      );
      for (let e = 0; B - (150 + e * 78) > 70; e++) {
        let r = 150 + e * 78,
          i = 16 + t() * 8,
          a = (e % 2 ? 1 : -1) * (1.6 + t() * 0.9);
        n(
          V(r, a, { x: 0, z: 0, hx: 0, hz: 1 }),
          V(r - i, a, { x: 0, z: 0, hx: 0, hz: 1 }),
          [{ kind: t() < 0.5 ? `worker` : `arlesienne` }, { kind: t() < 0.3 ? `gent` : `worker` }],
          0,
          1.05 + t() * 0.3,
          1.5 + t() * 2,
          1.5 + t() * 2,
        );
      }
      let i = new Mesh(e.build(), $e);
      return (i.frustumCulled = !1), i;
    })(),
    rt = (() => {
      let e = D.cart.base,
        [t, n] = R((e[0][0] + e[1][0]) / 2, e[0][1]),
        [r, i] = Te(t, n, Math.hypot(t, n));
      return { s: r, t: i };
    })(),
    it = [
      { c: v(N, 7), s0: rt.s, t0: rt.t, t1: 2.5, v: 3.6, his: !0 },
      { c: v(N, 11), s0: rt.s + B * 0.52, t0: 2.4, t1: 2.4, v: 3.6, his: !1 },
    ],
    Y = a(N.glowMat, 176);
  _e.add(De.mesh, Xe, We, Je, Ke, He, q, Ze.mesh, nt, ...it.map((e) => e.c.group), Y.mesh);
  let at = new Vector3(...A.pos),
    ot = new Vector3(0, k + Math.sin(A.pitch) * 10, -Math.cos(A.pitch) * 10),
    st = { pos: at.clone(), look: ot.clone(), fov: A.vfov / O, roll: 0 },
    X = x(),
    Z = {
      t: 0,
      clock: 0,
      mode: `wait`,
      s: -9,
      off: -2,
      x: 0,
      z: 0,
      y: 0,
      vy: 0,
      turn: 0,
      speed: 0,
      steer: 0,
      score: 0,
      streak: 0,
      got: 0,
      stars: 0,
      bump: 0,
      wob: 0,
      done: 0,
      time: 0,
      told: !1,
      once: !1,
      cheer: 0,
      camS: -9,
      camT: 1.2,
      drops: [],
      shake: 0,
      air: !1,
      knocks: 0,
      go: 0,
      home: 0,
    },
    ct = new Vector4(),
    lt = new Vector3(),
    ut = new Vector3(),
    Q = { x: 0, z: 0, hx: 0, hz: 1 },
    $ = { x: 0, z: 0, hx: 0, hz: 1 },
    dt = { x: 0, y: 0, z: 0 },
    ft = B + 4;
  function pt() {
    Object.assign(Z, {
      t: 0,
      clock: 0,
      mode: `wait`,
      s: -9,
      off: -2,
      y: 0,
      vy: 0,
      turn: 0,
      speed: 0,
      steer: 0,
      score: 0,
      streak: 0,
      got: 0,
      stars: 0,
      bump: 0,
      wob: 0,
      done: 0,
      time: 0,
      told: !1,
      once: !1,
      cheer: 0,
      camS: -9,
      camT: -2,
      shake: 0,
      air: !1,
      knocks: 0,
      go: 0,
      home: 0,
    }),
      Object.assign(X, x()),
      (Qe.value = 0),
      (Z.drops.length = 0);
    let e = seededRandom((Math.random() * 1e9) | 0);
    for (let t = 34; t < B - 34; t += 34 + e() * 16) {
      let n = (e() - 0.5) * 4.6;
      for (let r = 0; r < 4; r++) {
        let i = V(t + r * 3.6, n + Math.sin(r * 0.9) * 0.5, $);
        Z.drops.push({ x: i.x, y: L(i.z) + 0.8, z: i.z, s: t + r * 3.6, star: !1, sd: e(), got: !1 });
      }
      if (e() < 0.3) {
        let n = V(t + 22, (e() - 0.5) * 3, $);
        Z.drops.push({ x: n.x, y: L(n.z) + 2.2, z: n.z, s: t + 22, star: !0, sd: e(), got: !1 });
      }
    }
    I.points(0), I.lives(0, 0), I.clock(``);
  }
  function mt(e, t) {
    Z.bump > 0 ||
      ((Z.bump = 0.9),
      (Z.wob = 0.7),
      (Z.shake = 0.8),
      Z.knocks++,
      (Z.speed *= e),
      (Z.turn += t * 0.22),
      (Z.streak = 0),
      F.bail(),
      F.bump(9));
  }
  function ht(e, t, n, r) {
    (Z.t += e),
      (De.uniforms.uTime.value += e),
      (De.uniforms.uLive.value = r),
      Z.mode === `wait` && n && (Z.mode = `in`);
    let a = Z.mode === `ride`,
      s = n && a && Z.done <= 0;
    s && (Z.clock += e),
      (Z.bump = Math.max(0, Z.bump - e)),
      (Z.wob = Math.max(0, Z.wob - e)),
      (Z.cheer = Math.max(0, Z.cheer - e)),
      (Z.shake = Math.max(0, Z.shake - e * 2.5));
    let l = Math.max(0, Math.abs(Z.off) - j),
      u = Z.y <= 0.02 && Z.vy <= 0;
    if (((Z.steer = damp(Z.steer, s ? t.steer : 0, s && t.steer !== 0 ? 5.5 : 7, e)), s)) {
      let n = Z.speed,
        r = (2.3 - 0.95 * smoothstep(4, 16, n)) * Math.max(clamp(n / 2.2, 0, 1), Math.abs(t.steer) > 0.1 ? 0.28 : 0);
      Z.turn = clamp(Z.turn + Z.steer * r * e * (u ? 1 : 0.3), -1.25, 1.25);
    } else
      Z.turn = damp(
        Z.turn,
        clamp(((Z.done > 0 ? -2.9 : -2) - Z.off) * 0.12, -0.3, 0.3) * +(Z.mode === `in` || Z.done > 0),
        3,
        e,
      );
    let f =
      Z.mode === `wait`
        ? 0
        : Z.mode === `in`
          ? 7.5
          : Z.done > 0
            ? clamp((B + 44 - Z.s) * 0.7, 0, 8)
            : s
              ? t.throttle > 0
                ? oe
                : t.brake > 0
                  ? se
                  : ae
              : 0;
    l > 0 && (f = Math.min(f, 8 - 3.4 * smoothstep(0, 2.8, l)));
    let p = f > Z.speed ? 5.4 : t.brake > 0 ? 11 : l > 0 ? 9 : 3.4;
    (Z.speed += clamp(f - Z.speed, -p * e, p * e)),
      Z.done > 0 && (Z.speed = Math.min(Z.speed, Math.max(0, (B + 44 - Z.s) * 0.9))),
      V(Z.s, 0, Q),
      V(Z.s + 1, 0, $);
    let m = Math.atan2(Q.hx * $.hz - Q.hz * $.hx, Q.hx * $.hx + Q.hz * $.hz);
    if (
      ((Z.s += (Math.cos(Z.turn) * Z.speed * e) / Math.max(0.5, 1 - Z.off * m)),
      (Z.off += Math.sin(Z.turn) * Z.speed * e),
      Math.abs(Z.off) > 11.5 &&
        ((Z.off = Math.sign(Z.off) * 11.5), (Z.turn = damp(Z.turn, -Math.sign(Z.off) * 0.3, 4, e))),
      Z.mode === `in` && Z.s > 6 && (Z.mode = `ride`),
      u)
    )
      (Z.y = 0), (Z.vy = 0), s && t.jumpPressed && ((Z.vy = le), (Z.y += 0.03), F.jump());
    else {
      let n = s && t.jump > 0;
      (Z.vy -= (Z.vy > 0 ? (n ? ce * 0.7 : ce) : n ? ce * 0.6 : ce * 0.95) * e),
        (Z.y += Z.vy * e),
        Z.y <= 0 && ((Z.y = 0), Z.vy < -6 && F.land(-Z.vy), (Z.vy = 0));
    }
    (Z.air = Z.y > 0.06), V(Z.s, Z.off, Q), (Z.x = Q.x), (Z.z = Q.z);
    let h = L(Z.z),
      g = Math.cos(Z.turn),
      v = Math.sin(Z.turn),
      y = Q.hx * g - Q.hz * v,
      b = Q.hz * g + Q.hx * v,
      x = Math.atan2(b, y);
    s &&
      !Z.told &&
      Z.clock > 0.4 &&
      ((Z.told = !0), I.note(`Once round the wheat, and back to the cypress`, 3.4)),
      Z.mode !== `wait` && (Z.go += e),
      (Qe.value = Z.go);
    let C = ((Z.s % B) + B) % B;
    for (let e of tt)
      if ((o(e, Z.go, dt), s && !Z.air && Math.abs(dt.x - Z.x) < 0.95 && Math.abs(dt.z - Z.z) < 0.95)) {
        let e = Math.sign((Z.x - dt.x) * -Q.hz + (Z.z - dt.z) * Q.hx) || 1;
        mt(0.45, e), I.note(`Pardon!`, 1.2), (Z.off += e * 0.6);
      }
    if (Z.home === 0 && Z.s > B - 100) {
      let e = it[0],
        t = ((((e.s0 - e.v * Z.go) % B) + B) % B) - C;
      t > B / 2 ? (t -= B) : t < -B / 2 && (t += B),
        (t < -45 || t > 170 || Z.s > B - 40) &&
          ((Z.home = Z.go), (Z.homeLeft = clamp(((e.v * (B + 3 - Z.s)) / Math.max(Z.speed, 6)) * 0.9, 3, 30)));
    }
    for (let t of it) {
      let n,
        r,
        a = Z.go > 0;
      if (t.his && Z.home > 0) {
        let e = Math.max(0, (Z.homeLeft || 30) - t.v * (Z.go - Z.home));
        (n = t.s0 + e), (r = t.t0), (a = e > 0);
      } else (n = (((t.s0 - t.v * Z.go) % B) + B) % B), (r = lerp(t.t0, t.t1, smoothstep(0.3, 3.2, Z.go)));
      V(n, r, $),
        t.c.group.position.set($.x, L($.z), $.z),
        (t.c.group.rotation.y = Math.atan2($.hx, $.hz)),
        t.c.update(e, a ? t.v : 0);
      let o = n - C;
      if (
        (o > B / 2 ? (o -= B) : o < -B / 2 && (o += B),
        s && !Z.air && o > -t.c.back - 0.5 && o < t.c.front + 0.5 && Math.abs(Z.off - r) < t.c.side + 0.45)
      ) {
        let e = Math.sign(Z.off - r) || 1;
        mt(0.3, e), I.note(`Mind the carriage!`, 1.2), (Z.off += e * 0.6);
      }
    }
    s && !Z.air && Math.abs(C - W.s) < 1.6 && Math.abs(Z.off - W.t) < 1.5 && (mt(0.25, 1), (Z.off += 0.7)),
      s &&
        Z.s >= ft &&
        ((Z.done = 0.001),
        (Z.time = Z.clock),
        (Z.cheer = 2.4),
        F.deliver(),
        I.note(`Once round the wheat — home again!`, 2.8)),
      Z.done > 0 && (Z.done += e),
      (he.root.visible = Z.mode !== `wait`),
      Object.assign(X, {
        x: Z.x,
        y: h + Z.y,
        z: Z.z,
        heading: x,
        steer: Z.steer,
        lean: Z.steer * clamp(Z.speed / 9, 0, 1.3) * 0.42,
        pitch: damp(X.pitch, Z.air ? clamp(Z.vy * 0.035, -0.4, 0.4) : 0, 8, e),
        speed: Z.speed,
        air: Z.air ? Math.min(4, Z.y * 2 + 0.5) : 0,
        sprint: s && t.throttle > 0 && !Z.air && Z.speed > 4,
        bail: Z.wob > 0,
        cheer: Z.cheer > 0,
        wheel: X.wheel + (Z.speed * e) / 0.34,
        crank: X.crank + (Z.air || f < Z.speed - 0.5 ? 0 : clamp(Z.speed * 0.62, 0, 9) * e),
        ground: h,
      }),
      d(he, X, e, ge, Z.mode === `wait` ? 0 : 1.5 * r),
      he.setLamp(ct.set(Z.x, h + Z.y + 3.2, Z.z + 1.6, Z.mode === `wait` ? 0 : 0.42)),
      F.update({ speed: Z.mode === `wait` ? 0 : Z.speed, grounded: !Z.air, walking: !1 }, 1),
      (Z.camS = damp(Z.camS, Z.s, 6, e)),
      (Z.camT = damp(Z.camT, Z.off, 3.2, e));
    let w = smoothstep(6, 16, Z.speed),
      T = 5.4 + 1.3 * w;
    V(Z.s - T, lerp(Z.off, Z.camT, 0.5), $),
      lt.set($.x, L($.z) + Math.max(Z.y * 0.5, 0) + ie + Z.shake * 0.12 * Math.sin(Z.t * 45), $.z),
      V(Z.s + 4.2, Z.off, $),
      ut.set($.x, L($.z) + Z.y + 1.55, $.z);
    let E = Z.mode === `wait` ? 0 : Math.min(smoothstep(-6, 7, Z.s), 1 - smoothstep(B - 16, B + 3, Z.s));
    st.pos.lerpVectors(at, lt, E), st.look.lerpVectors(ot, ut, E);
    let D = N.view(),
      ee = (2 * Math.atan(Math.max(ye, (be * D.H) / D.W))) / O;
    (st.fov = lerp(ee, 70 + 10 * w, E)),
      (st.roll = -X.lean * 0.2 * E),
      N.tune({ bloom: 0.7 * r, vignette: 0.3 * r, outline: 0.8 * r, ao: 0.6 * r }),
      Y.begin();
    for (let e of Z.drops) {
      if (e.got || e.s < Z.s - 2.5 || e.s > Z.s + 170) continue;
      let t = e.y + Math.sin(Z.t * 2.4 + e.sd * 9) * 0.1;
      e.star
        ? Y.put(e.x, t, e.z, 0.95, de, 1.5 * r, 2, e.sd)
        : Y.put(e.x, t, e.z, 0.42, ue, 1.45 * r, 5, e.sd),
        s &&
          Math.abs(e.x - Z.x) < 1.25 &&
          Math.abs(e.z - Z.z) < 1.3 &&
          Math.abs(t - (h + Z.y + 0.9)) < (e.star ? 1 : 1.5) &&
          ((e.got = !0),
          Z.streak++,
          e.star
            ? ((Z.score += 50), Z.stars++, F.star())
            : ((Z.score += 10 * Math.min(5, 1 + Math.floor(Z.streak / 6))), Z.got++, F.orb(Z.streak)));
    }
    if (
      (Ze.lit.forEach(([e, t, n], i) =>
        Y.put(
          e,
          t,
          n,
          2.2,
          [1, 0.66, 0.26],
          (0.34 + 0.04 * Math.sin(Z.t * 3.1 + i * 2)) * r,
          3,
          0.3 + i * 0.3,
        ),
      ),
      Y.end(),
      s && (I.clock(`${Math.max(0, Math.round(ft - Z.s))} m round`), I.points(Z.score)),
      n && Z.done > 3)
    ) {
      let e = ft / 7.6,
        t = Math.max(0, Math.round((e - Z.time) * 16)),
        n = Z.knocks === 0 ? 300 : 0,
        r = Math.floor(Z.time),
        i = `${Math.floor(r / 60)}:${String(r % 60).padStart(2, `0`)}.${Math.floor((Z.time % 1) * 10)}`;
      return {
        score: Z.score + t + n,
        title: `Round the wheat by night`,
        lines: [
          `${i}${t ? ` — ${t} for speed` : ``}`,
          `${Z.got} orbs · ${Z.stars} stars`,
          n ? `Nobody's pardon begged — ${n}` : `${Z.knocks} on the road had to step aside`,
        ],
      };
    }
    return null;
  }
  return {
    group: _e,
    cam: st,
    start: pt,
    update: ht,
    g: Z,
    pose: A,
    frame: `then`,
    fit: !0,
    way: z,
    place: V,
    along: Te,
    gy: L,
    folk: tt,
    carts: it,
    things: { menAt: et, cartAt: rt, innAt: J, treeAt: W },
    look: {
      fog: ve,
      fogRange: [170, 560],
      moonDir: [-0.35, 0.62, 0.6],
      moonCol: [0.46, 0.56, 0.86],
      ambSky: [0.14, 0.2, 0.4],
      ambGround: [0.1, 0.11, 0.14],
      warm: [1, 0.66, 0.26],
      glow: 1.1,
      outline: 0,
      vignette: 0,
      ao: 0,
      bloom: 0,
    },
    dispose() {
      (he.root.visible = !0),
        he.setLamp(ct.set(0, -999, 0, 0)),
        _e.traverse((e) => {
          e.geometry && e.geometry.dispose(),
            e.material && e.material !== N.glowMat && e.material !== N.paintMat && e.material.dispose();
        });
    },
  };
}
export { N as default };
