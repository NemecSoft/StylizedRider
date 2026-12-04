/**
 * game/landmarks —— 城镇的四个"有名有姓的地方"，以及它们在网格上的位置。
 *
 * 教堂尖顶、Le Café de Nuit、画家的山丘（The Painter's Knoll）、Forum 广场。
 * HUD 左上角那张目标清单、小地图上的图标、传送环、关卡里的目标点，都从这里取坐标。
 *
 * 坐标有两种：网格坐标（gx/gz，世界生成用的整数格）和世界坐标（wx/wz，跳过 warp 之后的真实位置）。
 * 两者之间换算要过 warpX/warpZ —— 忘了换会出现"图标在 A、建筑在 B"。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 17920–18397 行（已把 three 的压缩名还原）。
 */


import { clamp, hash01, hash3, seededRandom } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { $ as e, G as v, K as A, Q as de, W as De, Z as Ne, at as ze, et as We, it as nt, nt as mt, ot as _t, rt as Et, tt as Mt } from "../world/kitlib.js";
var Vs = {
    steeple: {
      label: `steeple`,
      color: `#ffd76a`,
      icon: `M12 2 L8.6 11.5 H15.4 Z M9.9 11.5 V21.5 H14.1 V11.5 M14.1 15 H20.5 V21.5 H14.1`,
    },
    cafe: {
      label: `night café`,
      color: `#ff9166`,
      icon: `M5 9.5 H17 V14.5 A6 6 0 0 1 5 14.5 Z M17 11 H19 A2.5 2.5 0 0 1 19 16 H16.7 M4.5 21.5 H17.5 M9 6.8 V4.2 M13 6.8 V4.2`,
    },
    gallery: {
      label: `gallery`,
      color: `#a9d4ff`,
      icon: `M4 4.5 H20 V19.5 H4 Z M7 16.5 L10.5 11.5 L13 14.5 L15 12.5 L17.5 16.5 Z M15.3 8.4 A1.3 1.3 0 1 0 17.9 8.4 A1.3 1.3 0 1 0 15.3 8.4`,
    },
    square: {
      label: `market square`,
      color: `#ffbf66`,
      icon: `M3.5 20.5 H20.5 M6 20.5 V17 H18 V20.5 M12 17 V8.5 M12 8.5 C9.4 5 6.6 7.6 7.4 11.6 M12 8.5 C14.6 5 17.4 7.6 16.6 11.6`,
    },
    view: {
      label: `viewpoint`,
      color: `#9be7b4`,
      icon: `M12 2 C8.4 7 7.4 13 9.5 18.5 H14.5 C16.6 13 15.6 7 12 2 Z M12 18.5 V22`,
    },
  },
  Hs = [
    `Saint-Martin`,
    `Saint-Paul`,
    `Sainte-Anne`,
    `Saint-Rémy`,
    `Notre-Dame`,
    `Saint-Trophime`,
    `Sainte-Marthe`,
    `Saint-Julien`,
    `Saint-Césaire`,
    `Sainte-Claire`,
    `Saint-Roch`,
    `Saint-Honorat`,
    `Saint-Vincent`,
    `Sainte-Lucie`,
  ],
  Us = [
    `Café de la Gare`,
    `Café de l’Alcazar`,
    `Café du Forum`,
    `Café des Étoiles`,
    `Café de Minuit`,
    `Café du Midi`,
    `Café Lamartine`,
    `Café des Amis`,
    `Café de la Lune`,
    `Café du Rhône`,
    `Café des Lanternes`,
    `Café du Billard`,
  ],
  Ws = [
    `Galerie des Iris`,
    `Galerie des Tournesols`,
    `Galerie des Amandiers`,
    `Galerie des Oliviers`,
    `Galerie des Cyprès`,
    `Galerie du Semeur`,
    `Galerie des Blés`,
    `Galerie des Vergers`,
    `Galerie de l’Arlésienne`,
    `Galerie du Zouave`,
    `Galerie des Moissons`,
    `Galerie du Pont`,
  ],
  Gs = [
    `Place du Forum`,
    `Place Lamartine`,
    `Place de la République`,
    `Place des Lices`,
    `Place du Marché`,
    `Place aux Herbes`,
    `Place de la Fontaine`,
    `Place Voltaire`,
    `Place des Platanes`,
    `Place du Midi`,
    `Place des Étoiles`,
    `Place du Puits`,
  ],
  Ks = new Map(),
  qs = [e(Ne.camGrid.gx), nt(Ne.camGrid.gz)];

function Js(e, t, n, r, i, a, o) {
  return {
    key: `${e}:${t}:${n}`,
    type: e,
    name: a,
    i: t,
    j: n,
    gx: r,
    gz: i,
    wx: warpX(r, i),
    wz: warpZ(r, i),
    y: mt(r, i),
    ...o,
  };
}

function Ys(e, t) {
  let n = e * 65536 + t,
    r = Ks.get(n);
  if (r) return r;
  Ks.size > 2e4 && Ks.clear(), (r = []);
  let i = de(e, t),
    a = seededRandom(hash3(e, t, 60606)),
    o = (e) => e[Math.floor(a() * e.length)];
  if (i === `plaza`) {
    let n = De(e, t),
      i = e === 0 && t === -1;
    if (n.church) {
      let a = n.church;
      r.push(
        Js(`steeple`, e, t, a.tx, a.tz, i ? `The Steeple` : o(Hs), {
          home: i,
          top: a.baseY + a.towerH + a.spireH,
          sx: (a.nave.x0 + a.nave.x1) / 2,
          sz: a.tz,
        }),
      );
    } else {
      let i = n.solids.find((e) => e.fountain),
        a = i ? (i.x0 + i.x1) / 2 : n.cx,
        s = i ? (i.z0 + i.z1) / 2 : n.cz;
      r.push(Js(`square`, e, t, a, s, o(Gs), { top: mt(a, s) + 9 }));
    }
  } else if (i === `town`) {
    let n = e === -1 && t === -1;
    if (n || hash01(e, t, 555) < 0.24) {
      let i = De(e, t).hall;
      if (i) {
        let a = (i.x0 + i.x1) / 2;
        r.push(
          Js(i.theme, e, t, a, i.zc, n ? `Le Café de Nuit` : o(i.theme === `cafe` ? Us : Ws), {
            home: n,
            top: i.top + 5,
          }),
        );
      }
    }
  } else if (e === qs[0] && t === qs[1]) {
    let { gx: n, gz: i } = Ne.camGrid;
    r.push(Js(`view`, e, t, n, i, `The Painter’s Knoll`, { home: !0, top: mt(n, i) + 10 }));
  }
  return Ks.set(n, r), r;
}

function Xs(t, n, r, i = []) {
  let a = e(t),
    o = nt(n);
  for (let e = a - r; e <= a + r; e++)
    for (let t = o - r; t <= o + r; t++) {
      let n = Ys(e, t);
      for (let e = 0; e < n.length; e++) i.push(n[e]);
    }
  return i;
}

var Zs = 260,
  Qs = [1, 0.84, 0.36],
  $s = [1, 0.93, 0.7],
  ec = [1, 0.92, 0.62],
  tc = 13,
  nc = 12,
  rc = [1, 0.95, 0.8],
  ic = [1, 0.42, 0.3],
  ac = [0.8, 0.9, 1],
  oc = [1, 0.8, 0.36],
  sc = new Map();

function cc(e) {
  let t = sc.get(e.key);
  if (t) return t;
  sc.size > 400 && sc.clear(), (t = []);
  let n = seededRandom(hash3(e.i, e.j, 7313)),
    r = (r, i, a) =>
      t.push({
        gx: r,
        gz: i,
        y: mt(r, i) + 1.35 + a,
        key: `${e.key}:${t.length}`,
        phase: n() * 6.28,
        air: a > 0.5,
      });
  if (e.type === `cafe` || e.type === `gallery`) {
    let t = De(e.i, e.j).hall,
      n = t.x1 - t.x0;
    r(t.x0 + n * 0.2, t.zc + 2.7, 0), r(t.x0 + n * 0.62, t.zc - 2.7, 1), r(t.x0 + n * 0.84, t.zc + 2.5, 0);
  } else if (e.type === `steeple`) {
    let t = De(e.i, e.j).church.nave,
      n = t.x1 - t.x0;
    r(t.x0 + n * 0.3, e.gz + 2.5, 0), r(t.x0 + n * 0.56, e.gz - 2.5, 1.1), r(t.x0 + n * 0.82, e.gz + 2.5, 0);
  } else {
    let t = e.type === `square` ? 4.6 : 3.8,
      i = n() * 6.28;
    for (let n = 0; n < 3; n++) {
      let a = i + (n / 3) * 6.28;
      r(e.gx + Math.cos(a) * t, e.gz + Math.sin(a) * t, n === 1 ? 1.1 : 0);
    }
  }
  return sc.set(e.key, t), t;
}

function lc(e, t) {
  let n = [],
    r = seededRandom(hash3(e, t, 9917)),
    i = (i, a, o, s) => n.push({ gx: i, gz: a, y: o, key: `${e}:${t}:${s}`, phase: r() * 6.28 });
  for (let [n, r] of [
    [`x`, `a`],
    [`z`, `b`],
  ]) {
    let a = v(n, e, t);
    if (a.arch) {
      let e = (a.arch.a0 + a.arch.a1) / 2,
        [t, o] = n === `x` ? [a.c, e] : [e, a.c];
      i(t, o, a.arch.top + 1.3, r + `arch`);
    }
  }
  let a = De(e, t);
  if (Et(a.kind) && a.houses.length) {
    let e = r() < 0.6 ? 1 : r() < 0.5 ? 2 : 0;
    for (let t = 0; t < e; t++) {
      let e = a.houses[Math.floor(r() * a.houses.length)];
      if (e.church) continue;
      let n = (e.x0 + e.x1) / 2,
        o = (e.z0 + e.z1) / 2;
      i(n, o, A(e, n, o) + 1.3, `r` + t);
    }
  }
  return n;
}

function uc(t, n, r, i, a, o) {
  let s = e(t),
    c = nt(n),
    l = null,
    u = 1e9;
  for (let e = 12; e <= 42 && !l; e += 15)
    for (let o = s - e; o <= s + e; o++)
      for (let s = c - e; s <= c + e; s++) {
        let e = Ys(o, s);
        for (let o = 0; o < e.length; o++) {
          let s = e[o];
          if (a.has(s.key) || s.type !== `steeple`) continue;
          let c = s.gx - t,
            d = s.gz - n,
            f = Math.hypot(c, d);
          if (f < 170) continue;
          let p = (c * r + d * i) / f,
            m = Math.abs(f - 480) / 480 - p * 0.5;
          m < u && ((u = m), (l = s));
        }
      }
  return l;
}

function dc(e, t, n, r) {
  if (e.type === `cafe` || e.type === `gallery`)
    return !!t.hall && t.hall.key === `${e.i}:${e.j}` && Math.abs(n - e.gx) < 11;
  let i = Math.hypot(e.gx - n, e.gz - r);
  return e.type === `steeple`
    ? Math.hypot(n - e.sx, r - e.sz) < 2.5 && t.y < e.y + 3.5
    : i < 9.5 && !t.onRoof;
}

var fc = (t) => {
    let n = e(t + 0.01);
    return Math.abs(ze(n) - t) < 0.5 ? n : n + 1;
  },
  pc = (e) => {
    let t = nt(e + 0.01);
    return Math.abs(_t(t) - e) < 0.5 ? t : t + 1;
  };

function mc(e, t) {
  let n = e.blk;
  if (e.type === `steeple`) {
    let r = t > e.gx ? n.i + 1 : n.i;
    return { entryI: r, ex: ze(r), ez: e.gz, endX: e.sx };
  }
  let r = t > e.gx,
    i = r ? n.i + 1 : n.i,
    a = e.type === `cafe` || e.type === `gallery`;
  return {
    entryI: i,
    ex: ze(i),
    ez: a ? n.hall.zc : clamp(e.gz, n.z0 + 3, n.z1 - 3),
    endX: a ? e.gx : e.gx + (r ? 3.6 : -3.6),
  };
}

function hc(t, n, r, i, a) {
  let o = i.blk,
    { entryI: s, ex: c, ez: l, endX: u } = mc(i, t),
    d = [],
    f = e(t),
    p = nt(n),
    m = ze(f),
    h = ze(f + 1),
    g = _t(p),
    _ = _t(p + 1),
    v = t > m + We(f) && t < h - We(f + 1),
    y = n > g + Mt(p) && n < _ - Mt(p + 1),
    b,
    x = t,
    S = n;
  if (!v && y) (b = `x`), (x = t <= m + We(f) ? m : h);
  else if (v && !y) (b = `z`), (S = n <= g + Mt(p) ? g : _);
  else if (!v && !y)
    (x = t <= m + We(f) ? m : h),
      (S = n <= g + Mt(p) ? g : _),
      (b = Math.abs(Math.sin(r)) > Math.abs(Math.cos(r)) ? `x` : `z`);
  else {
    let e = t - m,
      r = h - t,
      i = n - g,
      a = _ - n,
      o = Math.min(e, r, i, a);
    o === e || o === r ? ((b = `x`), (x = o === e ? m : h)) : ((b = `z`), (S = o === i ? g : _));
  }
  d.push([x, S]);
  let C = Math.cos(r),
    w = Math.sin(r),
    T,
    E,
    D;
  if (b === `x`) {
    T = fc(x);
    let e = nt(S),
      t = _t(e),
      n = _t(e + 1),
      r = Math.abs(w) > 0.3 ? w > 0 : Math.abs(n - l) < Math.abs(t - l);
    (E = r ? e + 1 : e), (D = r ? 1 : -1);
  } else {
    E = pc(S);
    let t = e(x),
      n = ze(t),
      r = ze(t + 1),
      i = Math.abs(C) > 0.3 ? C > 0 : Math.abs(r - c) < Math.abs(n - c);
    (T = i ? t + 1 : t), (D = i ? 1 : -1);
  }
  d.push([ze(T), _t(E)]);
  let O = s,
    k = _t(E) <= l ? o.j : o.j + 1,
    A = b === `x` ? `z` : `x`;
  b === `x` &&
    T === O &&
    Math.sign(k - E) === -D &&
    ((T += a() < 0.5 ? 1 : -1), d.push([ze(T), _t(E)]), (A = `x`)),
    b === `z` &&
      E === k &&
      Math.sign(O - T) === -D &&
      ((E += a() < 0.5 ? 1 : -1), d.push([ze(T), _t(E)]), (A = `z`));
  let ee = 0;
  for (; (T !== O || E !== k) && ee++ < 120; )
    T === O ? (A = `x`) : E === k && (A = `z`),
      A === `z`
        ? ((T += Math.sign(O - T) * Math.min(Math.abs(O - T), 1 + Math.floor(a() * 2))), (A = `x`))
        : ((E += Math.sign(k - E) * Math.min(Math.abs(k - E), 1 + Math.floor(a() * 2))), (A = `z`)),
      d.push([ze(T), _t(E)]);
  d.push([c, l]), d.push([u, l]);
  let j = [d[0]];
  for (let e = 1; e < d.length; e++) {
    let t = d[e],
      n = j[j.length - 1];
    Math.hypot(t[0] - n[0], t[1] - n[1]) > 1 && j.push(t);
  }
  return _c(j);
}

function gc(e, t) {
  let n = e.blk,
    r = De(-1, -1).hall,
    i = ze(0),
    a = ze(-1),
    o = _t(n.j);
  if (r)
    return [
      [i, t],
      [i, o],
      [a, o],
      [a, r.zc],
      [i, r.zc],
      [n.church.tower.x0 - 6, e.gz],
      [e.sx, e.gz],
    ];
  let { ex: s, ez: c, endX: l } = mc(e, i);
  return [
    [i, t],
    [i, o],
    [s, o],
    [s, c],
    [l, c],
  ];
}

function _c(e) {
  for (let t = 1; t < e.length - 2; t++) {
    let n = e[t - 1],
      r = e[t],
      i = e[t + 1],
      a = e[t + 2];
    if (Math.abs(r[1] - i[1]) > 0.5 || Math.abs(n[0] - r[0]) > 0.5 || Math.abs(a[0] - i[0]) > 0.5) continue;
    let o = fc(r[0]),
      s = fc(i[0]);
    if (Math.abs(o - s) !== 1) continue;
    let c = pc(r[1]);
    for (let e of [c - 1, c]) {
      let t = De(Math.min(o, s), e).hall;
      if (!t) continue;
      let c = (n[1] - t.zc) * (t.zc - r[1]) >= 0 && Math.abs(n[1] - r[1]) > 1,
        l = (t.zc - a[1]) * (r[1] - a[1]) >= 0;
      if (c && l) {
        (r[1] = t.zc), (i[1] = t.zc);
        break;
      }
    }
  }
  return e;
}

function vc(t) {
  let n = [],
    r = tc * 1.6;
  for (let e = 0; e < t.length - 1; e++) {
    let [i, a] = t[e],
      [o, s] = t[e + 1],
      c = Math.hypot(o - i, s - a),
      l = r;
    for (; l < c; l += tc) n.push([i + ((o - i) * l) / c, a + ((s - a) * l) / c]);
    r = l - c;
  }
  let i = t[t.length - 1];
  n.push([i[0], i[1]]);
  let a = n;
  for (let e = 0; e < 2; e++) {
    let e = a.map((e) => [e[0], e[1]]);
    for (let t = 1; t < a.length - 1; t++)
      (e[t][0] = (a[t - 1][0] + 2 * a[t][0] + a[t + 1][0]) / 4),
        (e[t][1] = (a[t - 1][1] + 2 * a[t][1] + a[t + 1][1]) / 4);
    a = e;
  }
  let o = [],
    s = a.length,
    c = (e) => {
      if (e < 1 || e > s - 2) return 0;
      let t = a[e][0] - a[e - 1][0],
        n = a[e][1] - a[e - 1][1],
        r = a[e + 1][0] - a[e][0],
        i = a[e + 1][1] - a[e][1];
      return (t * r + n * i) / (Math.hypot(t, n) * Math.hypot(r, i) || 1);
    },
    l = new Float32Array(s);
  for (let e = 5; e < s - 6; e += 6 + ((e * 7) % 3))
    c(e - 1) > 0.995 &&
      c(e) > 0.995 &&
      c(e + 1) > 0.995 &&
      c(e + 2) > 0.995 &&
      ((l[e] = 1.6), (l[e + 1] = 2.5), e + 2 < s - 4 && (l[e + 2] = 1.6));
  for (let t = 0; t < s; t++) {
    let n = a[Math.max(0, t - 1)],
      r = a[Math.min(s - 1, t + 1)],
      i = r[0] - n[0],
      c = r[1] - n[1],
      u = Math.hypot(i, c) || 1,
      d = Math.sin(t * 0.9) * 0.8 * Math.min(1, (s - 1 - t) / 3) * (l[t] ? 0.2 : 1),
      f = a[t][0] - (c / u) * d,
      p = a[t][1] + (i / u) * d,
      m = mt(f, p) + 1.15 + l[t],
      h = l[t] > 0,
      g = De(e(f), nt(p)),
      _ = g.church && g.church.hall;
    _ && p > _.z0 && p < _.z1 && f > _.x0 && f < _.x1 && ((m = mt(f, p) + 1.15), (h = !1));
    let v = g.hall;
    if (v && p > v.z0 && p < v.z1 && f > v.x0 && f < v.x1) {
      (m = mt(f, p) + 1.15), (h = !1);
      for (let e of v.obstacles)
        f > e.x0 - 3.2 &&
          f < e.x1 + 3.2 &&
          p > e.z0 - 1.2 &&
          p < e.z1 + 1.2 &&
          ((f = (e.x0 + e.x1) / 2), (p = (e.z0 + e.z1) / 2), (m = e.top + 1.25), (h = !0));
    }
    o.push({ gx: f, gz: p, y: m, air: h, idx: t, taken: !1, phase: t * 0.7 });
  }
  return o;
}

export { Vs, Hs, Us, Ws, Gs, Ks, qs, Js, Ys, Xs, Zs, Qs, $s, ec, tc, nc, rc, ic, ac, oc, sc, cc, lc, uc, dc, fc, pc, mc, hc, gc, _c, vc };
