/**
 * ride/bike —— 骑手和自行车，全是代码搭出来的几何，没有一个是模型文件。
 *
 * 车身、车架、轮子、车把、车灯、骑手的躯干/头/手臂/腿/帽子/围巾，
 * 每一件都是一组带 surface kind 的方块和圆柱，交给笔触材质去画。
 * 所以它能和房屋、麦田共用同一套笔触语言——这就是"骑手像是从画里长出来的"的原因。
 *
 * 动画参数（wheel 转角、crank 踏频、lean 侧倾、pitch 前倾、cheer 欢呼、bail 摔倒）
 * 由关卡每帧算好传进来，这里只负责映射到骨骼/部件的变换。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 15763–16983 行（已把 three 的压缩名还原）。
 */


import { DynamicDrawUsage, Euler, Group, Matrix4, Mesh, PlaneGeometry, Quaternion, ShaderMaterial, Vector3 } from "../../vendor/three.module.js";
import { clamp, damp } from "../lib/mathx.js";
import { GlowQuads, MeshBuilder, Surface } from "../lib/mesh.js";
import { C as o, D as l, E as f, O as F, S as L, T as ve } from "../world/kitlib.js";
import { Ao, Bo, Do, Fo, Io, J, Lo, Mo, No, Oo, Po, Ro, jo, ko, zo } from "../world/chunk.js";

function Vo() {
  let e = new MeshBuilder(4096);
  e.reset(0, 0, 0, 0);
  let t = 0.32599999999999996,
    n = 0.024;
  e.color(J.tire).data(Surface.PLAIN, 0.2, 0.45, 0);
  let r = [];
  for (let i = 0; i <= 26; i++) {
    let a = (i / 26) * Math.PI * 2,
      o = Math.cos(a),
      s = Math.sin(a),
      c = [];
    for (let r = 0; r <= 7; r++) {
      let i = (r / 7) * Math.PI * 2,
        l = Math.cos(i),
        u = Math.sin(i);
      c.push(e.vert(o * (t + l * n), s * (t + l * n), u * n, o * l, s * l, u, a * t, i * n, 1));
    }
    r.push(c);
  }
  for (let t = 0; t < 26; t++)
    for (let n = 0; n < 7; n++) {
      let i = r[t][n],
        a = r[t][n + 1],
        o = r[t + 1][n + 1],
        s = r[t + 1][n];
      e.tri3(i, a, o), e.tri3(i, o, s);
    }
  e.color(J.rim).data(Surface.PLAIN, 0.6, 0.4, 0);
  for (let t = 0; t < 16; t++) {
    let n = (t / 16) * Math.PI * 2;
    F(
      e,
      0,
      0,
      t % 2 ? 0.022 : -0.022,
      Math.cos(n) * 0.30599999999999994,
      Math.sin(n) * 0.30599999999999994,
      0,
      0.008,
      t * 0.1,
    );
  }
  return e.color(J.metal), F(e, 0, 0, -0.05, 0, 0, 0.05, 0.05), e.build();
}

function Ho() {
  let e = new MeshBuilder(4096);
  e.reset(0, 0, 0, 0), e.color(J.frame).data(Surface.PLAIN, 0.4, 0.5, 0);
  let t = 0.034;
  F(e, Ao[0], Ao[1], 0, jo[0], jo[1], 0, t),
    F(e, jo[0], jo[1] - 0.04, 0, Mo[0], Mo[1] - 0.03, 0, t),
    F(e, Ao[0], Ao[1], 0, No[0], No[1], 0, t * 1.1);
  for (let n of [-0.045, 0.045])
    F(e, Ao[0], Ao[1], n * 0.6, Oo[0], Oo[1], n, t * 0.7),
      F(e, jo[0], jo[1] - 0.06, n * 0.5, Oo[0], Oo[1], n, t * 0.65);
  F(e, jo[0], jo[1], 0, jo[0] - 0.012, jo[1] + 0.035, 0, 0.026),
    e.color(J.saddle),
    L(e, jo[0] - 0.055, jo[1] + 0.048, 0, 0.088, 0.03, 0.076, 10, 5),
    L(e, jo[0] + 0.055, jo[1] + 0.044, 0, 0.085, 0.024, 0.036, 8, 5),
    e.color(J.frame, 0.8);
  for (let [t, n, r] of [
    [Oo[0], 0.1, 0.98],
    [ko[0], 0.22, 0.86],
  ])
    for (let i = 0; i < 7; i++) {
      let a = Math.PI * (n + ((r - n) * i) / 7),
        o = Math.PI * (n + ((r - n) * (i + 1)) / 7),
        s = 0.378;
      F(e, t + Math.cos(a) * s, Do + Math.sin(a) * s, 0, t + Math.cos(o) * s, Do + Math.sin(o) * s, 0, 0.052);
    }
  return (
    e.color(J.frame, 1.3),
    F(e, Ao[0] + 0.02, Ao[1] + 0.07, 0.065, Oo[0] + 0.06, Oo[1] + 0.05, 0.065, 0.045),
    e.color(J.metal, 0.7),
    F(e, jo[0] - 0.02, jo[1] - 0.12, 0, Oo[0] - 0.2, Oo[1] + 0.4, 0, 0.02),
    F(e, Oo[0] - 0.2, Oo[1] + 0.4, -0.07, Oo[0] - 0.2, Oo[1] + 0.4, 0.07, 0.02),
    F(e, Oo[0], Oo[1], 0.05, Oo[0] - 0.2, Oo[1] + 0.4, 0.07, 0.014),
    F(e, Oo[0], Oo[1], -0.05, Oo[0] - 0.2, Oo[1] + 0.4, -0.07, 0.014),
    e.rgb(1, 0.12, 0.05).data(Surface.GLOW, 0, 4.5, 0),
    o(e, Oo[0] - 0.385, Oo[1] + 0.18, 0, 0.03, 0.05, 0.05),
    e.build()
  );
}

function Uo() {
  let e = new MeshBuilder(4096);
  e.reset(0, 0, 0, 0), e.color(J.frame).data(Surface.PLAIN, 0.4, 0.5, 0);
  let t = Mo[0],
    n = Mo[1],
    r = No[0] - t,
    i = No[1] - n,
    a = ko[0] - t,
    s = ko[1] - n;
  F(e, 0, 0.02, 0, r, i, 0, 0.046);
  for (let t of [-0.05, 0.05]) F(e, r, i, t * 0.7, a, s, t, 0.028);
  e.color(J.metal), F(e, 0, 0, 0, -0.03, 0.13, 0, 0.026);
  for (let t of [-1, 1])
    F(e, -0.03, 0.13, 0, -0.01, 0.15, t * 0.17, 0.022),
      F(e, -0.01, 0.15, t * 0.17, -0.075, 0.135, t * 0.275, 0.022),
      e.color(J.saddle),
      F(e, -0.075, 0.135, t * 0.275, -0.15, 0.13, t * 0.29, 0.032),
      e.color(J.metal);
  L(e, 0.1, -0.12, 0, 0.05, 0.045, 0.045, 8, 5),
    e.rgb(1, 0.86, 0.55).data(Surface.GLOW, 0, 7, 0),
    o(e, 0.148, -0.12, 0, 0.012, 0.06, 0.06),
    e.color(J.wicker).data(Surface.PLAIN, 0.7, 0.35, 0);
  let c = (e, t, n) => ({ c: [0.17, e, 0], u: [0, 0, t], v: [n, 0, 0], sq: 2.2 });
  l(e, [c(-0.07, 0.1, 0.075), c(0, 0.125, 0.09), c(0.085, 0.145, 0.105)], 12, !0, !1),
    e.color(J.wicker, 0.55),
    l(e, [c(0.08, 0.135, 0.095), c(0.02, 0.118, 0.082)], 12, !1, !0);
  for (let [t, n, r, i] of [
    [0.15, 0.25, -0.055, 0.075],
    [0.215, 0.215, 0.05, 0.068],
    [0.115, 0.3, 0.025, 0.06],
  ]) {
    e.color(J.stem).data(Surface.PLAIN, 0.3, 0.3, 0),
      F(e, 0.17, 0.04, r * 0.4, t, n, r, 0.014),
      Bo(e, J.petal, 0.9 + r, 0.6);
    for (let a = 0; a < 9; a++) {
      let o = (a / 9) * Math.PI * 2,
        s = e.pl(t, n + 0.012, r),
        c = e.pl(t + Math.cos(o - 0.3) * i * 0.5, n + 0.01, r + Math.sin(o - 0.3) * i * 0.5),
        l = e.pl(t + Math.cos(o) * i, n - 0.008, r + Math.sin(o) * i),
        u = e.pl(t + Math.cos(o + 0.3) * i * 0.5, n + 0.01, r + Math.sin(o + 0.3) * i * 0.5);
      e.quad(s, c, l, u, 0, 0, i, i);
    }
    e.color(J.seed), L(e, t, n + 0.012, r, i * 0.42, 0.016, i * 0.42, 8, 4);
  }
  return e.build();
}

function Wo() {
  let e = new MeshBuilder(1024);
  e.reset(0, 0, 0, 0),
    e.color(J.metal).data(Surface.PLAIN, 0.5, 0.4, 0),
    F(e, 0, 0, -0.08, 0, 0, 0.08, 0.03),
    F(e, 0, 0, 0.08, Po, 0, 0.09, 0.022),
    F(e, 0, 0, -0.08, -0.17, 0, -0.09, 0.022);
  for (let t = 0; t < 10; t++) {
    let n = (t / 10) * Math.PI * 2,
      r = ((t + 1) / 10) * Math.PI * 2;
    F(
      e,
      Math.cos(n) * 0.085,
      Math.sin(n) * 0.085,
      0.06,
      Math.cos(r) * 0.085,
      Math.sin(r) * 0.085,
      0.06,
      0.012,
    );
  }
  return e.build();
}

var Go = (() => {
    let e = [0.14, 1.47],
      t = [e[0] - Io[0], e[1] - Io[1]],
      n = Math.hypot(t[0], t[1]);
    return { d: [t[0] / n, t[1] / n], len: n, top: e };
  })(),
  Ko = [Go.top[0] + 0.075, Go.top[1] + 0.185],
  qo = [0.097, 1.397, 0.208];

function Jo(e, t = 0) {
  let n = Go.d,
    r = [n[1], -n[0]],
    i = -0.032 * Math.sin(Math.PI * Math.min(Math.max(e, 0), 1));
  return [Io[0] + n[0] * Go.len * e + r[0] * (t + i), Io[1] + n[1] * Go.len * e + r[1] * (t + i)];
}

function Yo() {
  let e = new MeshBuilder(8192);
  e.reset(0, 0, 0, 0);
  let t = Go.d,
    n = [t[1], -t[0], 0],
    r = (e, t, r, i, a = 1) => {
      let o = Jo(e);
      return { c: [o[0], o[1], 0], u: [0, 0, t], v: [n[0] * r, n[1] * r, 0], back: i / r, sq: a };
    },
    i = (e, t, n, r, i, a) => ({
      c: [e, t, 0],
      u: [0, 0, n],
      v: [Math.cos(a) * r, Math.sin(a) * r, 0],
      back: i / r,
      sq: 1.2,
    });
  Bo(e, J.smock, 0.7),
    l(
      e,
      [
        i(-0.19, 0.988, 0.196, 0.128, 0.126, 0.56),
        i(-0.19, 0.995, 0.224, 0.152, 0.146, 0.56),
        i(-0.16, 1.045, 0.22, 0.138, 0.142, 0.25),
        r(0.13, 0.186, 0.122, 0.132),
        r(0.24, 0.166, 0.118, 0.128),
        r(0.45, 0.186, 0.132, 0.142),
        r(0.66, 0.206, 0.138, 0.152, 1.1),
        r(0.84, 0.226, 0.118, 0.136, 1.25),
        r(0.93, 0.176, 0.094, 0.108),
        r(0.99, 0.08, 0.07, 0.074),
        r(1.03, 0.062, 0.058, 0.06),
      ],
      16,
      !1,
      !1,
      (e, t) => 0.86 + 0.14 * Math.sin(t * Math.PI * 2) + (e < 4 ? -0.08 : 0) + (e < 1 ? -0.16 : 0),
    ),
    Bo(e, J.smockLight, 0.3),
    l(e, [r(0.975, 0.094, 0.084, 0.088), r(1.045, 0.074, 0.07, 0.072)], 14, !1, !1);
  for (let t of [-1, 1])
    Bo(e, J.smock, 0.75 + t * 0.08), L(e, qo[0], qo[1], t * qo[2], 0.082, 0.078, 0.078, 10, 6);
  return e.build();
}

function Xo(e) {
  let t = new MeshBuilder(2048);
  if ((t.reset(0, 0, 0, 0), Bo(t, J.leatherDark, 0.2, 0.8), !e)) {
    for (let e of [-0.142, 0.132]) {
      let n = Jo(0.87, e),
        r = Jo(0.12, e * 0.92);
      f(
        t,
        [n[0], n[1], 0.15],
        [r[0], r[1], -0.165],
        [
          [0, 0.021],
          [1, 0.021],
        ],
        6,
      );
    }
    return t.build();
  }
  let n = [
      [0, 0.215, 0.14, 0.142],
      [0.13, 0.186, 0.122, 0.132],
      [0.24, 0.166, 0.118, 0.128],
      [0.45, 0.186, 0.132, 0.142],
      [0.66, 0.206, 0.138, 0.152],
      [0.84, 0.226, 0.118, 0.136],
      [0.93, 0.176, 0.094, 0.108],
      [0.99, 0.08, 0.07, 0.074],
      [1.03, 0.062, 0.058, 0.06],
    ],
    r = (e) => {
      let t = 0;
      for (; t < n.length - 2 && e > n[t + 1][0]; ) t++;
      let r = n[t],
        i = n[t + 1],
        a = Math.min(1, Math.max(0, (e - r[0]) / (i[0] - r[0])));
      return [r[1] + (i[1] - r[1]) * a, r[2] + (i[2] - r[2]) * a, r[3] + (i[3] - r[3]) * a];
    },
    i = 0.026,
    a = [];
  for (let e = 0; e <= 40; e++) {
    let t = (e / 40) * Math.PI * 2,
      n = Math.cos(t),
      o = Math.sin(t),
      s = 0.15 + 0.835 * ((1 + n) / 2) ** 0.9,
      [c, l, u] = r(s),
      d = Jo(s, (o > 0 ? l : u) * o + i * o);
    a.push([d[0], d[1], (c + i) * n]);
  }
  for (let e = 0; e < 40; e++)
    f(
      t,
      a[e],
      a[e + 1],
      [
        [0, 0.019],
        [1, 0.019],
      ],
      6,
    );
  return t.build();
}

var Zo = Jo(0.3);

function Qo() {
  let e = new MeshBuilder(1024);
  e.reset(0, 0, 0, 0);
  let t = Go.d,
    n = [t[1], -t[0], 0];
  Bo(e, J.leather, 0.45, 0.8);
  let r = Jo(0.3, -0.165),
    i = (e, i, a) => ({
      c: [r[0] + t[0] * e, r[1] + t[1] * e, -0.035],
      u: [0, 0, i],
      v: [n[0] * a, n[1] * a, 0],
      sq: 2.2,
    });
  return (
    l(
      e,
      [i(-0.13, 0.115, 0.045), i(-0.06, 0.13, 0.058), i(0.07, 0.13, 0.058), i(0.125, 0.118, 0.046)],
      12,
      !0,
      !0,
    ),
    Bo(e, J.leatherDark, 0.2, 0.8),
    l(e, [i(0.035, 0.134, 0.062), i(0.13, 0.122, 0.05)], 12, !1, !1),
    e.build()
  );
}

var $o = Jo(-0.105),
  es = -Math.atan2(Go.d[0], Go.d[1]);

function ts() {
  let e = new MeshBuilder(512);
  e.reset(0, 0, 0, 0);
  let t = Go.d,
    n = Math.cos(-es),
    r = Math.sin(-es),
    i = (e) => [e[0] * n - e[1] * r, e[0] * r + e[1] * n, e[2]],
    a = (e, t, n, r, a) => ({ c: i([e - $o[0], t - $o[1], 0]), u: [0, 0, n], v: i(r), back: a, sq: 1.2 });
  return (
    Bo(e, J.smock, 0.7),
    l(
      e,
      [
        a(Io[0] - 0.045, Io[1] - 0.06, 0.17, [0.1, -0.027, 0], 0.85),
        a($o[0], $o[1], 0.192, [t[1] * 0.132, -t[0] * 0.132, 0], 0.118 / 0.132),
      ],
      16,
      !1,
      !1,
      (e, t) => 0.86 + 0.14 * Math.sin(t * Math.PI * 2) - (e < 1 ? 0.24 : 0.08),
    ),
    e.build()
  );
}

var ns = 0.27,
  rs = 0.25,
  is = 0.18;

function as(e) {
  let t = new MeshBuilder(1024);
  return (
    t.reset(0, 0, 0, 0),
    Bo(t, J.smock, e),
    f(
      t,
      [0, 0, 0],
      [ns, 0, 0],
      [
        [0, 0.074],
        [0.45, 0.068],
        [1, 0.058],
      ],
      10,
    ),
    t.build()
  );
}

function os(e) {
  let t = new MeshBuilder(1024);
  return (
    t.reset(0, 0, 0, 0),
    Bo(t, J.smock, e),
    L(t, 0, 0, 0, 0.06, 0.06, 0.06, 8, 5),
    f(
      t,
      [0, 0, 0],
      [0.135, 0, 0],
      [
        [0, 0.058],
        [0.5, 0.053],
        [1, 0.046],
      ],
      10,
    ),
    Bo(t, J.smockLight, 0.2),
    f(
      t,
      [0.125, 0, 0],
      [0.15, 0, 0],
      [
        [0, 0.05],
        [1, 0.05],
      ],
      9,
    ),
    Bo(t, J.skin, 0.3, 0.6),
    f(
      t,
      [0.15, 0, 0],
      [0.176, 0, 0],
      [
        [0, 0.034],
        [1, 0.035],
      ],
      8,
    ),
    t.build()
  );
}

function ss(e, t) {
  let n = new MeshBuilder(2048);
  n.reset(0, 0, 0, 0);
  let r = 1.22,
    i = [-0.037 * r, -0.0125 * r, 0.0125 * r, 0.037 * r];
  if ((Bo(n, J.skin, 0.3, 0.6), L(n, 0.004, 0, 0, 0.037, 0.035, 0.037, 8, 5), t)) {
    L(n, 0.052 * r, 0, 0, 0.05 * r, 0.019 * r, 0.05 * r, 10, 6);
    let t = e > 0 ? [0.078, 0.092, 0.086, 0.066] : [0.066, 0.086, 0.092, 0.078];
    for (let e = 0; e < 4; e++)
      f(
        n,
        [0.088 * r, 0.001, i[e]],
        [(0.088 + t[e]) * r, -0.013 * r, i[e] * 1.1],
        [
          [0, 0.0138 * r],
          [1, 0.0112 * r],
        ],
        6,
      );
    f(
      n,
      [0.022 * r, -0.004, -e * 0.044 * r],
      [0.078 * r, -0.01 * r, -e * 0.094 * r],
      [
        [0, 0.0158 * r],
        [1, 0.0125 * r],
      ],
      6,
    );
  } else {
    L(n, 0.047 * r, 0.005, 0, 0.05 * r, 0.028 * r, 0.05 * r, 10, 6);
    for (let e = 0; e < 4; e++)
      L(n, 0.09 * r, 0.002, i[e], 0.017 * r, 0.017 * r, 0.0135 * r, 6, 4),
        f(
          n,
          [0.094 * r, -0.004 * r, i[e]],
          [0.086 * r, -0.05 * r, i[e]],
          [
            [0, 0.0138 * r],
            [1, 0.013 * r],
          ],
          6,
        ),
        f(
          n,
          [0.086 * r, -0.052 * r, i[e]],
          [0.046 * r, -0.058 * r, i[e]],
          [
            [0, 0.013 * r],
            [1, 0.012 * r],
          ],
          6,
        );
    f(
      n,
      [0.02 * r, -0.014 * r, -e * 0.05 * r],
      [0.082 * r, -0.04 * r, -e * 0.028 * r],
      [
        [0, 0.0162 * r],
        [1, 0.013 * r],
      ],
      6,
    );
  }
  return n.build();
}

function cs() {
  let e = new MeshBuilder(8192);
  e.reset(0, 0, 0, 0);
  let t = Ko[0] - Go.top[0],
    n = Ko[1] - Go.top[1];
  Bo(e, J.skin, 0.3, 0.7),
    f(
      e,
      [-0.004, -0.03, 0],
      [t - 0.03, n - 0.09, 0],
      [
        [0, 0.054],
        [1, 0.048],
      ],
      10,
    ),
    L(e, t, n, 0, 0.106, 0.12, 0.097, 14, 10),
    L(e, t + 0.034, n - 0.058, 0, 0.074, 0.07, 0.079, 12, 8),
    Bo(e, J.skinShade, 0.5, 0.6),
    L(e, t + 0.108, n - 0.022, 0, 0.026, 0.032, 0.02, 8, 5);
  for (let r of [-1, 1]) L(e, t - 0.006, n - 0.012, r * 0.097, 0.018, 0.032, 0.014, 6, 5);
  L(e, t + 0.086, n + 0.034, 0, 0.022, 0.013, 0.066, 10, 5);
  for (let r of [-1, 1]) {
    let i = t + 0.0935,
      a = n + 0.01,
      o = r * 0.043;
    e.color(J.eyeWhite).data(Surface.PLAIN, 0.1, 0.3, 0),
      L(e, i, a, o, 0.0065, 0.0072, 0.0135, 8, 5),
      e.color(J.iris).data(Surface.PLAIN, 0.1, 0.3, 0),
      L(e, i + 0.0035, a - 2e-4, o - r * 3e-4, 0.0048, 0.0066, 0.0068, 7, 5),
      e.color(J.eye).data(Surface.PLAIN, 0.1, 0.3, 0),
      L(e, i + 0.0066, a - 2e-4, o - r * 3e-4, 0.0026, 0.0034, 0.0034, 6, 4),
      Bo(e, J.skin, 0.3, 0.7),
      L(e, i - 5e-4, a + 0.0076, o, 0.0088, 0.0048, 0.0152, 8, 4),
      L(e, i - 0.001, a - 0.0072, o, 0.0068, 0.0024, 0.0124, 8, 3);
  }
  Bo(e, J.hair, 0.55, 0.7);
  for (let r of [-1, 1]) L(e, t + 0.097, n + 0.0325, r * 0.041, 0.016, 0.0058, 0.023, 6, 3);
  L(e, t + 0.05, n - 0.086, 0, 0.074, 0.078, 0.084, 12, 8),
    L(e, t + 0.098, n - 0.05, 0, 0.026, 0.016, 0.05, 8, 4),
    L(e, t - 0.04, n - 0.01, 0, 0.082, 0.098, 0.099, 12, 8);
  for (let r of [-1, 1]) L(e, t + 0.02, n - 0.04, r * 0.088, 0.03, 0.05, 0.02, 6, 5);
  let r = n + 0.064,
    i = 0.07;
  Bo(e, J.hat, 0.9, 0.9),
    ve(e, [t + 0.01, r, 0], 0.098, 0.255, 22, 0.034, i, 1),
    Bo(e, J.hatShade, 0.6, 0.9),
    ve(e, [t + 0.01, r - 0.006, 0], 0.098, 0.25, 22, 0.034, i, 0.7),
    Bo(e, J.hat, 0.9, 0.9);
  let a = (e, n) => ({ c: [t + 0.01, r + e, 0], u: [n, -n * i, 0], v: [0, 0, n * 0.95] });
  l(e, [a(-0.004, 0.106), a(0.05, 0.102), a(0.09, 0.092), a(0.106, 0.064)], 16, !1, !0),
    Bo(e, J.band, 0.2, 0.8),
    l(e, [a(0.002, 0.109), a(0.036, 0.107)], 16, !1, !1),
    Bo(e, J.scarf, 0.8, 0.8);
  let o = (e, t) => ({ c: [0.012 + e * 0.3, e - 0.012, 0], u: [t, 0, 0], v: [0, 0, t * 1.05] });
  return l(e, [o(-0.03, 0.094), o(0, 0.088), o(0.035, 0.078), o(0.055, 0.066)], 14, !1, !1), e.build();
}

function ls(e) {
  let t = new MeshBuilder(1024);
  t.reset(0, 0, 0, 0), Bo(t, J.trousers, e);
  let n = 0.074,
    r = [
      ...[90, 70, 50, 30, 12].map((e) => {
        let t = (e * Math.PI) / 180;
        return [-0.094 * Math.sin(t), 0.097 * Math.cos(t), Math.sin(t)];
      }),
      [0, 0.097, 0],
      [0.06, 0.097, 0],
      [Lo * 0.3, 0.095, 0],
      [Lo * 0.75, 0.082, 0],
      [Lo, n, 0],
      [0.4733, n * 0.82, -0.5],
      [0.4992, n * 0.42, -0.85],
    ],
    i = [],
    a = 0;
  r.forEach(([e, n, o], s) => {
    s > 0 && (a += Math.hypot(e - r[s - 1][0], n - r[s - 1][1]));
    let c = Math.sqrt(1 - o * o),
      l = [];
    for (let r = 0; r <= 12; r++) {
      let i = (r / 12) * Math.PI * 2,
        s = Math.cos(i),
        u = Math.sin(i);
      l.push(
        t.vert(
          e,
          s * n,
          u * n,
          -o,
          s * c,
          u * c,
          (r / 12) * Math.PI * 2 * Math.max(n, e < 0 ? 0.097 : 0),
          a,
          1,
        ),
      );
    }
    i.push(l);
  });
  for (let e = 0; e < i.length - 1; e++)
    for (let n = 0; n < 12; n++) {
      let r = i[e][n],
        a = i[e][n + 1],
        o = i[e + 1][n + 1],
        s = i[e + 1][n];
      t.tri3(r, a, o), t.tri3(r, o, s);
    }
  let o = r.length - 1,
    s = t.vert(r[o][0], 0, 0, 1, 0, 0, 0, a, 1);
  for (let e = 0; e < 12; e++) t.tri3(s, i[o][e], i[o][e + 1]);
  return t.build();
}

function us(e) {
  let t = new MeshBuilder(1024);
  return (
    t.reset(0, 0, 0, 0),
    Bo(t, J.trousers, e),
    L(t, 0, 0, 0, 0.078, 0.078, 0.076, 10, 6),
    f(
      t,
      [0, 0, 0],
      [0.39999999999999997, 0, 0],
      [
        [0, 0.072],
        [0.3, 0.076],
        [0.72, 0.058],
        [1, 0.05],
      ],
      12,
    ),
    Bo(t, J.boot, 0.2, 0.7),
    f(
      t,
      [0.35, 0, 0],
      [Ro, 0, 0],
      [
        [0, 0.056],
        [1, 0.052],
      ],
      10,
    ),
    t.build()
  );
}

function ds(e = !0) {
  let t = new MeshBuilder(1024);
  t.reset(0, 0, 0, 0), Bo(t, J.boot, 0.2, 0.7);
  let n = (e, t, n, r) => ({ c: [e, r, 0], u: [0, 0, t], v: [0, n, 0], sq: 1.5, back: 0.75 });
  return (
    l(
      t,
      [
        n(-0.085, 0.034, 0.04, 0),
        n(-0.05, 0.048, 0.056, 0.004),
        n(0.02, 0.052, 0.052, 0),
        n(0.09, 0.058, 0.042, -0.006),
        n(0.16, 0.052, 0.034, -0.012),
        n(0.205, 0.034, 0.024, -0.016),
      ],
      12,
      !0,
      !0,
      (e, t) => (t > 0.5 ? 0.6 : 1),
    ),
    e && (t.color(J.metal).data(Surface.PLAIN, 0.3, 0.3, 0), o(t, 0.03, -0.052, 0, 0.095, 0.02, 0.105)),
    t.build()
  );
}

function fs() {
  let e = new MeshBuilder(256);
  return (
    e.reset(0, 0, 0, 0),
    e.color(J.metal).data(Surface.PLAIN, 0.3, 0.3, 0),
    o(e, Po, 0, 0.135, 0.095, 0.02, 0.105),
    o(e, -0.17, 0, -0.135, 0.095, 0.02, 0.105),
    e.build()
  );
}

var ps = 10;

function ms() {
  let e = new MeshBuilder(256);
  e.reset(0, 0, 0, 0), Bo(e, J.scarf, 0.8, 0.8);
  for (let t = 0; t < 2; t++) {
    let t = e.nv;
    for (let t = 0; t <= ps; t++)
      e.vert(0, 0, 0, 0, 0, 1, 0, t * 0.085, 1 - (t / ps) * 0.25),
        e.vert(0, 0, 0, 0, 0, 1, 0.075, t * 0.085, 1 - (t / ps) * 0.25);
    for (let n = 0; n < ps; n++) {
      let r = t + n * 2;
      e.tri3(r, r + 1, r + 3), e.tri3(r, r + 3, r + 2);
    }
  }
  let t = e.build();
  return t.getAttribute(`position`).setUsage(DynamicDrawUsage), t;
}

function hs(e) {
  let t = new MeshBuilder(4096);
  t.reset(0, 0, 0, 0);
  let n = e ? -1 : 1,
    r = (e, r, i) => t.pl(e, r, i * n),
    i = (e) =>
      e < 0.42
        ? [(e / 0.42) * -0.06, (e / 0.42) * 0.16, (e / 0.42) * 0.62]
        : [
            -0.06 - 0.2 * ((e - 0.42) / 0.58),
            0.16 - 0.1 * ((e - 0.42) / 0.58),
            0.62 + 0.86 * ((e - 0.42) / 0.58),
          ];
  Bo(t, J.feather, 0.5, 1.2),
    f(
      t,
      [0, 0, 0],
      [-0.06, 0.16, 0.62 * n],
      [
        [0, 0.045],
        [1, 0.034],
      ],
      8,
    ),
    f(
      t,
      [-0.06, 0.16, 0.62 * n],
      [-0.26, 0.06, 1.48 * n],
      [
        [0, 0.034],
        [1, 0.016],
      ],
      8,
    );
  let a = (e, n, a, o, s, c) => {
    let [l, u, d] = i(e),
      f = Math.hypot(o[0], o[1], o[2]),
      p = o[0] / f,
      m = o[1] / f,
      h = o[2] / f,
      g = -h,
      _ = p,
      v = Math.hypot(g, _) || 1;
    (g /= v), (_ /= v), t.color(c);
    let y = r(l - g * a * 0.5, u + s, d - _ * a * 0.5),
      b = r(l + g * a * 0.5, u + s, d + _ * a * 0.5),
      x = l + p * n * 0.7,
      S = u + s + m * n * 0.7,
      C = d + h * n * 0.7,
      w = r(x - g * a * 0.56, S, C - _ * a * 0.56),
      T = r(x + g * a * 0.56, S, C + _ * a * 0.56),
      E = r(l + p * n, u + s + m * n, d + h * n);
    t.quad(y, b, T, w, 0, 0, a, n * 0.7, 1, 1, 0.92, 0.92),
      t.tri(w, T, E, 0, n * 0.7, a, n * 0.7, a / 2, n, 0.92, 0.92, 0.8);
  };
  for (let e = 0; e < 13; e++) {
    let t = 0.1 + (e / 12) * 0.9,
      n = e % 3 == 0 ? J.featherGold : e % 3 == 1 ? J.feather : J.featherBlue;
    a(t, 0.5 + 0.62 * t ** 0.8, 0.2 - 0.07 * t, [-1, -0.1 - 0.1 * t, 0.1 + 1.25 * t * t], -0.01 * e, n);
  }
  for (let e = 0; e < 9; e++) {
    let t = 0.06 + (e / 8) * 0.86;
    a(t, 0.26 + 0.12 * t, 0.19, [-1, -0.04, 0.2 + 0.7 * t * t], 0.02, e % 2 ? J.feather : J.featherBlue);
  }
  return t.build();
}

var gs = () =>
  new ShaderMaterial({
    uniforms: { uBend: { value: 0 }, uBendCenter: { value: new Vector3() }, uAlpha: { value: 0.55 } },
    vertexShader: `
    uniform float uBend; uniform vec3 uBendCenter; varying vec2 vUv;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vec2 d = wp.xz - uBendCenter.xz;
      wp.y += uBend * dot(d, d);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }`,
    fragmentShader: `
    precision highp float; uniform float uAlpha; varying vec2 vUv;
    void main() {
      vec2 c = vUv * 2.0 - 1.0;
      float a = smoothstep(1.0, 0.2, length(c)) * uAlpha;
      gl_FragColor = vec4(0.004, 0.006, 0.030, a);
    }`,
    transparent: !0,
    depthWrite: !1,
    polygonOffset: !0,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

function _s(e, t, n) {
  let r = new Group(),
    i = new Group();
  r.add(i);
  let a = (e) => {
      let n = new Mesh(e, t);
      return (n.frustumCulled = !1), n;
    },
    o = 0.85,
    s = new Group();
  (s.position.y = o), r.remove(i), r.add(s), s.add(i);
  let c = new Group();
  c.position.set(Mo[0], 0, 0);
  let l = a(Ho());
  l.position.x = -Mo[0];
  let u = a(Vo());
  u.position.set(Oo[0] - Mo[0], Oo[1], 0);
  let d = new Group();
  d.position.set(Mo[0], Mo[1], 0);
  let f = a(Uo()),
    p = a(Vo());
  p.position.set(ko[0] - Mo[0], ko[1] - Mo[1], 0), d.add(f, p);
  let m = a(Wo());
  m.position.set(Ao[0] - Mo[0], Ao[1], 0);
  let h = a(fs());
  (h.visible = !1), m.add(h), c.add(l, u, m);
  let g = new Group();
  g.add(c, d);
  let _ = new Group();
  _.position.set(Io[0], Io[1], 0);
  let v = a(Yo());
  v.position.set(-Io[0], -Io[1], 0);
  let y = a(cs());
  y.position.set(Go.top[0] - Io[0], Go.top[1] - Io[1], 0);
  let b = a(ms());
  b.position.copy(v.position);
  let x = a(ts());
  x.position.set($o[0] - Io[0], $o[1] - Io[1], 0), (x.rotation.z = es);
  let S = new Group(),
    C = a(Qo());
  S.add(C), _.add(S);
  let w = new Vector3(Go.d[0], Go.d[1], 0),
    T = a(Xo(!1)),
    E = a(Xo(!0));
  T.position.copy(v.position), E.position.copy(v.position), (E.visible = !1), _.add(T, E);
  let D = new Quaternion(),
    O = new Euler(0, 0, 0, `YXZ`);
  _.add(v, y, b), i.add(g, _);
  let k = [];
  for (let e of [-1, 1]) {
    let t = a(as(0.75 + e * 0.08)),
      n = a(os(0.75 + e * 0.08)),
      r = new Group();
    r.position.x = is;
    let o = a(ss(e, !1)),
      s = a(ss(e, !0));
    (s.visible = !1),
      r.add(o, s),
      n.add(r),
      i.add(t, n),
      k.push({ side: e, upper: t, fore: n, hand: r, fist: o, open: s });
  }
  let A = [];
  for (let e of [-1, 1]) {
    let t = a(ls(0.4 + e * 0.1)),
      n = a(us(0.6 + e * 0.1)),
      r = a(ds()),
      o = a(ds(!1));
    (o.visible = !1), i.add(t, n, r, o), A.push({ side: e, thigh: t, shin: n, foot: r, boot: o });
  }
  let ee = [];
  for (let e of [-1, 1]) {
    let t = new Group();
    t.position.set(-0.2, 1.2, e * 0.1);
    let r = a(hs(e < 0)),
      i = new GlowQuads(4);
    i.reset(0, 0),
      i.addLocal(-0.26, 0.06, 1.48 * e, 0.3, [0.85, 0.92, 1], 1.4, 3, 0.4),
      i.addLocal(-0.06, 0.16, 0.62 * e, 0.22, [1, 0.92, 0.7], 1, 3, 0.8);
    let o = new Mesh(i.build(), n);
    (o.frustumCulled = !1),
      (o.renderOrder = 61),
      t.add(r, o),
      t.scale.setScalar(1e-4),
      (t.visible = !1),
      _.add(t),
      ee.push({ side: e, pivot: t, glow: o });
  }
  let j = 0,
    M = new GlowQuads(4);
  M.reset(0, 0),
    M.addLocal(Mo[0] + 0.17, Mo[1] - 0.12, 0, 0.5, [1, 0.85, 0.55], 1.5, 3, 0.2),
    M.addLocal(Oo[0] - 0.4, Oo[1] + 0.18, 0, 0.17, [1, 0.1, 0.04], 0.85, 3, 0.7);
  let N = new Mesh(M.build(), n);
  (N.frustumCulled = !1), (N.renderOrder = 61), g.add(N);
  let te = gs();
  (te.uniforms.uBend = e.uBend), (te.uniforms.uBendCenter = e.uBendCenter);
  let ne = new Mesh(new PlaneGeometry(2, 1).rotateX(-Math.PI / 2), te);
  (ne.frustumCulled = !1), (ne.renderOrder = 4), r.add(ne);
  let re = b.geometry.getAttribute(`position`),
    ie = [Go.top[0] - 0.05, Go.top[1] + 0.012],
    ae = 0,
    oe = new Vector3(),
    F = new Vector3(),
    se = new Vector3(),
    ce = new Vector3(),
    I = new Vector3(),
    le = new Vector3(),
    ue = new Vector3(),
    de = new Vector3(),
    fe = new Vector3(1, 0, 0),
    pe = new Vector3(0, 1, 0),
    me = new Vector3(0, 0, 1),
    he = new Vector3(),
    L = new Vector3(),
    ge = new Matrix4(),
    _e = new Vector3(),
    ve = new Quaternion(),
    ye = new Quaternion(),
    be = {
      q: new Quaternion().setFromRotationMatrix(
        new Matrix4().makeBasis(new Vector3(0.7071, 0, 0.7071), new Vector3(0, 1, 0), new Vector3(-0.7071, 0, 0.7071)),
      ),
      wrist: new Vector3(-0.105, 0.038, -0.115),
    },
    R = {
      t: 0,
      stand: 0,
      superK: 0,
      noHand: 0,
      whipK: 0,
      cheer: 0,
      hat: 0,
      foot: 0,
      grabL: 0,
      grabR: 0,
      bail: 0,
      look: 0,
      walk: 0,
      hang: 0,
      tuck: 0,
      twist: 0,
      climb: 0,
    },
    xe = new Vector3();
  function Se(e, t, n, r, i, a = rs) {
    ce.subVectors(n, t);
    let o = ce.length(),
      s = ns + a - 0.006;
    (o = Math.min(Math.max(o, 0.07), s)), ce.normalize();
    let c = (ns * ns - a * a + o * o) / (2 * o),
      l = Math.sqrt(Math.max(ns * ns - c * c, 0));
    I.copy(r).addScaledVector(ce, -r.dot(ce)),
      I.lengthSq() < 1e-6 && I.set(0, -1, 0),
      I.normalize(),
      se.copy(t).addScaledVector(ce, c).addScaledVector(I, l),
      e.upper.position.copy(t),
      e.upper.quaternion.setFromUnitVectors(fe, le.subVectors(se, t).normalize()),
      le.copy(t).addScaledVector(ce, o).sub(se).normalize(),
      e.fore.position.copy(se),
      he.copy(i).addScaledVector(le, -i.dot(le)),
      he.lengthSq() < 0.02 && he.set(-1, 0, 0).addScaledVector(le, le.x),
      he.normalize(),
      L.crossVectors(le, he),
      e.fore.quaternion.setFromRotationMatrix(ge.makeBasis(le, he, L));
  }
  let we = {
      root: r,
      tilt: i,
      steer: d,
      shadow: ne,
      pose(e) {
        let t = e.dt || 0.016,
          n = e.speed || 0,
          r = e.air > 0;
        (R.t += t),
          (R.stand = damp(R.stand, e.sprint && !r ? 1 : 0, 7, t)),
          (R.superK = damp(R.superK, +(e.trickPose === 1), 13, t)),
          (R.noHand = damp(R.noHand, +(e.trickPose === 2), 13, t)),
          (R.whipK = damp(R.whipK, +(e.trickPose === 3 || Math.abs(e.whip || 0) > 0.15), 13, t)),
          (R.cheer = damp(R.cheer, +!!e.cheer, e.cheer ? 10 : 5, t)),
          (R.bail = damp(R.bail, +!!e.bail, 10, t)),
          (R.foot = damp(R.foot, +(n < 0.4 && !r && !e.walk), 6, t)),
          (R.walk = e.park && e.park.snap ? +!!e.walk : damp(R.walk, +!!e.walk, 7, t));
        let a = R.walk,
          l = e.stride || 0;
        // 车已经在往前跑的时候，绝不显示“下车/站立”姿势：
        // 飞行落地后曾经会残留 walk 权重，人物看起来像站在车上不骑。
        // 走路时速度本来就是 0，所以这个压制不会影响真正的步行。
        R.walk *= 1 - clamp((n - 1.2) / 2.2, 0, 1);
        a = R.walk;
        (R.hang = damp(R.hang, e.walk && r ? 1 : 0, 9, t)),
          (R.tuck = damp(R.tuck, e.walk && r ? clamp(Math.abs(e.flipV || 0) / 4.5, 0, 1) : 0, 11, t)),
          (R.twist = damp(R.twist, e.walk && r ? clamp(Math.abs(e.spinV || 0) / 4.5, 0, 1) : 0, 11, t)),
          (R.climb = damp(R.climb, e.walk && e.scramble ? 1 : 0, 12, t));
        let f = a * Math.min(1, n / 1.2),
          v = Math.min(0.34, 0.2 + 0.03 * n),
          b = clamp((n - 3.2) / 2, 0, 1);
        (R.hat = damp(R.hat, +((n > 17 || (e.hyper || 0) > 0.4) && !r && R.cheer < 0.3 && R.stand < 0.5), 4, t)),
          (R.grabL = damp(R.grabL, +(e.grab < 0), e.grab < 0 ? 24 : 9, t)),
          (R.grabR = damp(R.grabR, +(e.grab > 0), e.grab > 0 ? 24 : 9, t)),
          (R.look = damp(R.look, clamp(e.look || 0, -1.1, 1.1), 5, t));
        let x = e.squash || 0,
          M = R.bail * Math.sin(R.t * 23) * 0.35;
        (u.rotation.z = -e.wheel),
          (p.rotation.z = -e.wheel),
          (m.rotation.z = -e.crank),
          (d.rotation.y = (-e.steer * 0.42 + M) * (1 - a) + 0.34 * a);
        let N = Math.sin(e.crank) * 0.115 * R.stand;
        if (
          (i.rotation.set(e.lean + N - R.foot * 0.07 + M * 0.2, 0, e.pitch, `YZX`),
          (i.position.y = e.bob - o),
          s.rotation.set(0, -(e.spin || 0), e.flip || 0, `YZX`),
          a > 0.001 && e.park)
        ) {
          i.updateWorldMatrix(!0, !1), i.worldToLocal(xe.set(e.park.x, e.park.y, e.park.z));
          let t = a * a * (3 - 2 * a);
          g.position.copy(xe).multiplyScalar(t),
            i
              .getWorldQuaternion(ve)
              .invert()
              .multiply(D.setFromEuler(O.set(0.1, e.park.yaw, 0))),
            g.quaternion.identity().slerp(ve, t);
        } else g.position.set(0, 0, 0), g.quaternion.identity();
        (h.visible = a > 0.5),
          (E.visible = a > 0.5),
          (T.visible = !E.visible),
          (c.rotation.y = -(e.whip || 0));
        let P = Io[0] + 0.11 * R.stand - 0.27 * R.superK + 0.17 * a,
          se =
            Io[1] +
            0.15 * R.stand +
            0.3 * R.superK -
            0.11 * x +
            0.05 * R.whipK +
            a * (-0.012 - 0.05 * b * (1 - R.hang) + 0.014 * f * Math.cos(l * 2) - 0.13 * x);
        _.position.set(P, se, 0);
        let ce =
            Math.sin(e.crank) * 0.04 * Math.min(1, n / 4) * (e.flying ? 0.3 : 1) * (1 - R.superK) * (1 - a),
          I = a * (0.66 - 0.04 * n * (1 - R.hang) - 0.85 * R.tuck - 0.12 * R.climb + 0.06 * R.twist),
          le =
            (r ? 0.08 : 0) -
            Math.abs(ce) * 0.3 -
            0.24 * R.stand -
            0.82 * R.superK +
            0.2 * R.cheer +
            0.16 * R.noHand -
            0.14 * x +
            0.1 * R.foot +
            0.05 * R.hat +
            I;
        {
          let e = a * a * (3 - 2 * a),
            t = Go.d;
          S.position.set(Zo[0] - Io[0] - t[0] * 0.13 * e, Zo[1] - Io[1] - t[1] * 0.13 * e, 0),
            S.quaternion.setFromAxisAngle(w, -0.42 * e),
            C.position.set(-Zo[0] - t[1] * 0.07 * e, -Zo[1] + t[0] * 0.07 * e, 0);
        }
        _.rotation.set(
          ce - e.steer * 0.1 * (1 - a) - N * 0.7,
          e.steer * 0.1 * (1 - a) - R.look * 0.12 * (1 - 0.6 * a) + 0.07 * f * Math.sin(l),
          le,
          `YZX`,
        );
        let fe = R.foot * Math.sin(R.t * 0.6) * 0.5,
          he = -e.steer * (0.32 - 0.14 * a) - R.look * 0.75 + fe;
        y.rotation.set(
          -ce * 0.8 + N * 0.3,
          0,
          -e.pitch * 0.5 - le * 0.75 - I * 0.02 - 0.7 * R.tuck * a + (e.flying ? 0.12 : 0) + 0.12 * R.cheer,
          `YZX`,
        ),
          ve.setFromAxisAngle(me, -I),
          ye.setFromAxisAngle(pe, he),
          ve.multiply(ye).multiply(ye.setFromAxisAngle(me, I)),
          y.quaternion.premultiply(ve),
          y.position.set(Go.top[0] - Io[0] - 0.035 * a, Go.top[1] - Io[1] + 0.012 * a, 0),
          _.updateMatrix(),
          de.set(Ko[0] - Io[0], Ko[1] - Io[1] + 0.15, 0).applyMatrix4(_.matrix);
        for (let e of k) {
          let t = e.side;
          oe.set(qo[0] - Io[0], qo[1] - Io[1], t * qo[2]).applyMatrix4(_.matrix),
            F.set(zo[0] - Mo[0], zo[1] + 0.045 - Mo[1], t * zo[2]).applyAxisAngle(pe, d.rotation.y),
            (F.x += Mo[0]),
            (F.y += Mo[1]),
            ue.set(-0.25, -0.7, t * 0.75);
          let r = (e, t, n, r) => {
            e > 0.001 && ((F.x += (t - F.x) * e), (F.y += (n - F.y) * e), (F.z += (r - F.z) * e));
          };
          if ((r(R.noHand, oe.x - 0.02, oe.y + 0.2, oe.z + t * 0.5), a > 0.001)) {
            let e = -Math.sin(l + (t > 0 ? 0 : Math.PI)) * f;
            t < 0 && e < 0 && (e *= 0.7);
            let i = 0.05 + 0.22 * b + e * (0.34 + 0.05 * n),
              o = 0.492 - 0.14 * b,
              s = oe.x + Math.sin(i) * o,
              c = oe.y - Math.cos(i) * o,
              u = oe.z + t * (t < 0 ? 0.1 : 0.04),
              d = (e, t, n, r) => {
                (s += (t - s) * e), (c += (n - c) * e), (u += (r - u) * e);
              };
            d(R.hang, oe.x + 0.07, oe.y - 0.11, oe.z + t * 0.33),
              d(R.twist, oe.x + 0.17, oe.y - 0.2, t * 0.04),
              d(R.tuck, P + 0.31, se - 0.19, t * 0.15),
              d(
                R.climb,
                oe.x + 0.27,
                oe.y + 0.27 + 0.17 * Math.sin(R.t * 9 + (t > 0 ? 0 : Math.PI)),
                oe.z + t * 0.02,
              ),
              r(a, s, c, u);
          }
          let i = t < 0 ? R.hat : 0;
          i > 0.001 && ((oe.y += 0.06 * i), (oe.z += 0.015 * i)),
            r(i, de.x + be.wrist.x, de.y + be.wrist.y, de.z + be.wrist.z),
            t > 0 && r(R.cheer, oe.x + 0.1, oe.y + 0.41 + 0.055 * Math.sin(R.t * 11), oe.z + 0.16);
          let o = t < 0 ? R.grabL : R.grabR;
          // 伸手捡光球：不是贴着车把抖一下，而是明显向前外侧伸出、手掌张开，
          // 保持半秒再把重心收回车把。
          r(o, oe.x + 0.56, oe.y + 0.1, oe.z + t * 0.5),
            r(
              R.bail * 0.8,
              oe.x + 0.1 + 0.12 * Math.sin(R.t * 19 + t),
              oe.y + 0.25 + 0.15 * Math.sin(R.t * 17 + t * 2),
              oe.z + t * 0.4,
            );
          let s = Math.min(1, R.noHand + (t > 0 ? R.cheer : 0) + R.bail);
          s + i > 0.3
            ? ue.set(-0.15, -0.35, t * 0.95)
            : a > 0.5 &&
              ue.set(
                -1 + R.twist + 0.8 * R.climb,
                0.15 - 0.75 * R.twist - 0.65 * R.climb,
                t * (0.25 + 0.6 * R.twist + 0.6 * R.climb),
              ),
            _e.set(-0.9 * s + 0.2 * a, (1 - s) * (1 - a), t * (0.45 * s + a)).normalize(),
            Se(e, oe, F, ue, _e, rs - 0.07 * i),
            e.hand.quaternion.identity(),
            i > 0.001 && e.hand.quaternion.slerp(ye.copy(e.fore.quaternion).invert().multiply(be.q), i);
          let c =
            Math.max(R.noHand, i, o, R.bail, a * R.climb, a * R.hang * (1 - R.tuck) * (1 - R.twist)) > 0.5;
          (e.open.visible = c), (e.fist.visible = !c);
        }
        for (let t of A) {
          let n = e.crank + (t.side > 0 ? 0 : Math.PI),
            r = Ao[0] + Math.cos(-n) * Po,
            i = Ao[1] + Math.sin(-n) * Po + 0.085,
            o = t.side * Fo,
            s = 1,
            c = P,
            u = se - 0.03,
            d = (e, t, n, a) => {
              e > 0.001 && ((r += (t - r) * e), (i += (n - i) * e), (o += (a - o) * e), (s *= 1 - e));
            };
          if (
            (d(R.superK, c - 0.86, u + 0.14, t.side * 0.1),
            d(R.whipK, c + 0.34, u - 0.36, t.side * 0.22),
            t.side < 0 && d(R.foot, 0.06, 0.07, -0.33),
            a > 0.001)
          ) {
            let e = l + (t.side > 0 ? 0 : Math.PI),
              n = t.side > 0,
              r = c + Math.sin(e) * v * f,
              i = 0.052 + Math.max(0, Math.cos(e)) * (0.1 + 0.1 * b) * f,
              o = t.side * 0.088,
              s = (e, t, n, a) => {
                (r += (t - r) * e), (i += (n - i) * e), (o += (a - o) * e);
              };
            s(R.hang, c + (n ? 0.22 : -0.16), u - (n ? 0.64 : 0.77), t.side * 0.09),
              s(R.twist, c + 0.02, u - 0.885, t.side * 0.055),
              s(R.tuck, c + 0.25, u - 0.33, t.side * 0.1),
              s(R.climb, c + 0.31, u - 0.56 + 0.17 * Math.sin(R.t * 9 + (n ? Math.PI : 0)), t.side * 0.1),
              d(a, r, i, o);
          }
          d(R.bail * 0.6, c + 0.2 + 0.2 * Math.sin(R.t * 15 + t.side), u - 0.7, t.side * 0.3);
          let p = r - c,
            m = i - u,
            h = Math.hypot(p, m),
            g = 0.8979999999999999;
          h > g && ((p *= g / h), (m *= g / h), (h = g));
          let _ = (Lo * Lo - Ro * Ro + h * h) / (2 * h),
            y = Math.sqrt(Math.max(Lo * Lo - _ * _, 0)),
            x = c + (p * _) / h - (m * y) / h,
            S = u + (m * _) / h + (p * y) / h,
            C = c + p,
            w = u + m,
            T = (t.side * 0.129 + o) / 2 + t.side * 5e-4;
          t.thigh.position.set(c, u, t.side * 0.1),
            t.thigh.rotation.set(0, -Math.atan2(T - t.side * 0.1, Lo), Math.atan2(S - u, x - c), `ZYX`),
            t.shin.position.set(x, S, T);
          let E = Math.atan2(w - S, C - x);
          t.shin.rotation.set(0, -Math.atan2(o - T, Ro), E, `ZYX`),
            t.foot.position.set(C - 0.02 * s, w - 0.035 * s, o),
            (t.foot.rotation.z = (-0.22 + 0.25 * Math.sin(-n)) * s + (E + 1.25) * R.superK),
            (t.boot.visible = a > 0.5),
            (t.foot.visible = !t.boot.visible),
            t.boot.position.copy(t.foot.position),
            (t.boot.rotation.z = t.foot.rotation.z);
        }
        ae += t * (2.5 + n * 0.9);
        let L = Math.min(1, n / 9),
          ge = re.array;
        for (let t = 0; t < 2; t++) {
          let n = t === 0 ? -1 : 1;
          for (let r = 0; r <= ps; r++) {
            let i = r / ps,
              a = r * (0.085 - t * 0.012),
              o = i ** 1.3 * (0.05 + 0.1 * L),
              s = ae * (1 + t * 0.17) - r * 0.85 + t * 1.9,
              c = -a * (0.25 + 0.75 * L),
              l = -a * (1 - L) * 0.95 + a * L * 0.1,
              u = ie[0] + c,
              d = ie[1] + l + Math.sin(s) * o,
              f = n * (0.035 + i * 0.05) + Math.cos(s * 0.83 + 1) * o * 0.9 - e.steer * i * 0.16 * L,
              p = 0.036 * (1 - 0.35 * i),
              m = (t * 11 + r) * 6,
              h = Math.sin(s * 0.6) * 0.8;
            (ge[m] = u),
              (ge[m + 1] = d - Math.cos(h) * p),
              (ge[m + 2] = f - Math.sin(h) * p),
              (ge[m + 3] = u),
              (ge[m + 4] = d + Math.cos(h) * p),
              (ge[m + 5] = f + Math.sin(h) * p);
          }
        }
        re.needsUpdate = !0;
        let Ce = +!!e.wings;
        j += (Ce - j) * Math.min(1, t * 5);
        for (let t of ee) {
          t.pivot.visible = j > 0.002;
          let n = j < 0.5 ? 2 * j * j : 1 - (-2 * j + 2) ** 2 / 2;
          t.pivot.scale.setScalar(Math.max(1e-4, n * (1 + 0.25 * Math.sin(Math.min(j, 1) * Math.PI))));
          let r, i;
          if (e.flying) {
            let t = Math.sin(e.flap || 0);
            (r = e.climb ? 0.1 + t * 0.78 : 0.16 + t * 0.1),
              (i = e.climb ? -0.1 + Math.cos(e.flap || 0) * 0.1 : -0.05);
          } else (r = 1.12 + Math.sin(ae * 0.5) * 0.04), (i = -0.55);
          t.pivot.rotation.set(-t.side * r, t.side * i, 0, `YXZ`);
        }
        te.uniforms.uAlpha.value = 0.55 * Math.max(0, 1 - e.air * 0.25);
        let we = 1 + e.air * 0.12;
        ne.scale.set(we * (1 - 0.58 * a), 1, we * (1 - 0.25 * a));
      },
      setLamp(e) {
        t.uniforms.uDynLamp.value.copy(e);
      },
      setColors(e) {
        if (!Te) {
          let e = Object.keys(J);
          (Te = []),
            r.traverse((n) => {
              if (!n.isMesh || n.material !== t) return;
              let r = n.geometry.getAttribute(`color`);
              if (!r) return;
              let i = new Int8Array(r.count).fill(-1),
                a = new Float32Array(r.count);
              for (let t = 0; t < r.count; t++) {
                let n = r.getX(t),
                  o = r.getY(t),
                  s = r.getZ(t);
                for (let r = 0; r < e.length; r++) {
                  let c = J[e[r]],
                    l = n / c[0];
                  if (l > 0 && Math.abs(o / c[1] - l) < 0.01 * l && Math.abs(s / c[2] - l) < 0.01 * l) {
                    (i[t] = r), (a[t] = l);
                    break;
                  }
                }
              }
              Te.push({ a: r, key: i, k: a });
            }),
            (Te.keys = e);
        }
        let n = Te.keys.map((t) => e[t] || J[t]);
        for (let { a: e, key: t, k: r } of Te) {
          for (let i = 0; i < e.count; i++)
            if (t[i] >= 0) {
              let a = n[t[i]];
              e.setXYZ(i, a[0] * r[i], a[1] * r[i], a[2] * r[i]);
            }
          e.needsUpdate = !0;
        }
        // 翅膀上的两片 glow 原先固定成一蓝一金，会盖过翅骨本身的颜色。
        // 这里把它们也刷成同一个 hue 的亮/中两档，保证红衣就是红翅。
        for (let gl of ee) {
          let ga = gl.glow?.geometry?.getAttribute?.(`color`);
          if (!ga) continue;
          let cA = e.feather || J.feather,
            cB = e.featherGold || J.featherGold;
          for (let i = 0; i < ga.count; i++) {
            let c = i < 4 ? cA : cB;
            ga.setXYZ(i, c[0], c[1], c[2]);
          }
          ga.needsUpdate = !0;
        }
      },
    },
    Te = null;
  return we;
}

export { Vo, Ho, Uo, Wo, Go, Ko, qo, Jo, Yo, Xo, Zo, Qo, $o, es, ts, ns, rs, is, as, os, ss, cs, ls, us, ds, fs, ps, ms, hs, gs, _s };
