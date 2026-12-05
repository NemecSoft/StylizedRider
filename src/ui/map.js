/**
 * ui/map —— 左下角那张圆形小地图。
 *
 * 底图不是一张图片，是按世界数据（街道走向、房屋、地标）用 canvas 现画的，
 * 所以它和 3D 场景永远是同一套坐标，不会出现"地图上有条路、实际没有"。
 *
 * 骑手是个三角箭头，跟着朝向转；地标是图标 + 方向。圆形裁切靠 CSS。
 * 只在需要时才重绘（骑手移动了或视角转了），不是每帧。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 19124–19457 行（已把 three 的压缩名还原）。
 */


import { damp } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { $ as e, it as nt } from "../world/kitlib.js";
import { Vs, Xs } from "../game/landmarks.js";
import { Dc, Ec, Mc, Nc, Oc, Pc, Tc } from "../ui/hud.js";
import { tr } from "../i18n.js";

function Fc(t, { onPick: n, onNext: r }) {
  t.innerHTML = `
    <div id="map-list"><div class="map-head"><span>Highlights</span><span class="map-key"><kbd>Tab</kbd> next</span></div></div>
    <div id="map-disc"><canvas id="map-canvas"></canvas><div id="map-gloss"></div></div>`;
  let i = t.querySelector(`#map-list`),
    a = t.querySelector(`#map-disc`),
    o = t.querySelector(`#map-canvas`),
    s = o.getContext(`2d`),
    c = [];
  for (let e = 0; e < Oc; e++) {
    let t = document.createElement(`button`);
    (t.type = `button`),
      (t.className = `map-row`),
      (t.innerHTML = `<span class="map-ico"></span><span class="map-text"><span class="map-name"></span><span class="map-kind"></span></span><span class="map-dist"></span><span class="map-arrow">↑</span>`),
      t.addEventListener(`click`, (r) => {
        r.stopPropagation(), c[e].hl && n(c[e].hl), t.blur();
      }),
      i.appendChild(t),
      c.push({
        el: t,
        hl: null,
        key: ``,
        dist: ``,
        ico: t.querySelector(`.map-ico`),
        name: t.querySelector(`.map-name`),
        kind: t.querySelector(`.map-kind`),
        distEl: t.querySelector(`.map-dist`),
        arrow: t.querySelector(`.map-arrow`),
      });
  }
  let l = 0,
    u = 1;
  // 底图缓存：街道/房屋多边形每帧重画很贵（约 1/6 的单帧 CPU），
  // 改成只在中心位移够多、缩放变化时才重画，其余帧直接贴图。
  const base = document.createElement(`canvas`);
  let baseU = 0,
    baseKey = ``;
  // 尺寸只在"真的变了"的时候量：每帧读 clientWidth 会强制一次布局计算，
  // LoAF 里那批 layout 40~70ms 的长帧就是按这个路子来的。
  function d() {
    let e = a.clientWidth || 208,
      t = Math.min(window.devicePixelRatio || 1, 2);
    (e !== l || t !== u) && ((l = e), (u = t), (o.width = Math.round(e * t)), (o.height = Math.round(e * t)));
  }
  window.addEventListener(`resize`, d);
  window.addEventListener(`orientationchange`, d);
  let f = Ec,
    p = [],
    m = [],
    h = 0,
    g = [],
    _ = [];
  o.addEventListener(`click`, (e) => {
    let t = o.getBoundingClientRect(),
      i = e.clientX - t.left,
      a = e.clientY - t.top,
      s = null,
      c = 18;
    for (let e of g) {
      let t = Math.hypot(e.x - i, e.y - a);
      t < c && ((c = t), (s = e.hl));
    }
    s ? n(s) : r && document.documentElement.classList.contains(`touch`) && r();
  });
  function v(e, t) {
    (_.length = 0), Xs(e.gx, e.gz, 11, _);
    let n = t.target;
    for (let t of _) t._d = Math.hypot(t.wx - e.wx, t.wz - e.wz);
    _.sort((e, t) => e._d - t._d), (p = []), n && p.push(n);
    for (let e of _) {
      if (p.length >= Oc) break;
      (n && e.key === n.key) || t.visited.has(e.key) || p.push(e);
    }
    (m = _.filter((e) => e._d < 1100).slice(0, 14)),
      n && !m.some((e) => e.key === n.key) && ((n._d = Math.hypot(n.wx - e.wx, n.wz - e.wz)), m.push(n));
  }
  return {
    el: t,
    get listed() {
      return p;
    },
    cycle(e) {
      if (p.length < 2) return null;
      let t = e.target,
        n = t ? p.findIndex((e) => e.key === t.key) : -1;
      return p[(n + 1) % p.length];
    },
    show(e) {
      t.classList.toggle(`on`, e);
    },
    update(t, n, r, i, a, o, _ = null) {
      l || d(), (h -= t), h <= 0 && ((h = 0.25), v(r, i)), (f = damp(f, r.flying ? Dc : Ec, 2.2, t));
      let y = i.target,
        b = l,
        x = b / 2,
        S = x / f,
        C = Math.hypot(a, o) || 1,
        w = a / C,
        T = o / C,
        E = -T * S,
        D = w * S,
        O = -w * S,
        k = -T * S,
        A = x - (E * r.wx + D * r.wz),
        ee = x - (O * r.wx + k * r.wz),
        j = (e, t) => E * e + D * t + A,
        M = (e, t) => O * e + k * t + ee;
      s.setTransform(u, 0, 0, u, 0, 0),
        s.clearRect(0, 0, b, b);
      let N = Math.ceil((f + 40) / 60),
        te = e(r.gx),
        ne = nt(r.gz);
      if (u !== baseU || base.width !== Math.round(b * u)) {
        (baseU = u), (base.width = Math.round(b * u)), (base.height = Math.round(b * u)), (baseKey = ``);
      }
      const wantKey = `${Math.round(r.wx / 0.75)}:${Math.round(r.wz / 0.75)}:${(f / 0.05).toFixed(0)}:${b}:${u}`;
      if (wantKey !== baseKey) {
        baseKey = wantKey;
        const g2 = base.getContext(`2d`);
        g2.setTransform(u, 0, 0, u, 0, 0),
          g2.clearRect(0, 0, b, b),
          (g2.fillStyle = Tc.street),
          g2.fillRect(0, 0, b, b),
          g2.setTransform(u * E, u * O, u * D, u * k, u * A, u * ee);
        for (let e2 = te - N; e2 <= te + N; e2++)
          for (let t2 = ne - N; t2 <= ne + N; t2++) {
            let n2 = Mc(e2, t2);
            (g2.fillStyle = Tc[n2.kind]),
              g2.fill(n2.ground),
              n2.olives && ((g2.fillStyle = Tc.olive), g2.fill(n2.olives)),
              n2.cypresses && ((g2.fillStyle = Tc.cypress), g2.fill(n2.cypresses)),
              n2.houses &&
                ((g2.fillStyle = Tc.house),
                g2.fill(n2.houses),
                n2.ridges && ((g2.strokeStyle = Tc.roofLine), (g2.lineWidth = 0.9 / S), g2.stroke(n2.ridges))),
              n2.hall && ((g2.fillStyle = Tc.hall), g2.fill(n2.hall)),
              n2.water && ((g2.fillStyle = Tc.water), g2.fill(n2.water));
          }
      }
      s.setTransform(1, 0, 0, 1, 0, 0), s.drawImage(base, 0, 0), s.setTransform(u, 0, 0, u, 0, 0);
      if (y && i.arrivedFor < 0 && i.trail.length) {
        s.beginPath(), s.moveTo(r.wx, r.wz);
        let e = i.trail;
        for (let t = Math.max(0, i.progress); t < e.length; t++)
          s.lineTo(warpX(e[t].gx, e[t].gz), warpZ(e[t].gx, e[t].gz));
        (s.lineJoin = `round`),
          (s.lineCap = `round`),
          (s.strokeStyle = `rgba(8, 10, 40, 0.75)`),
          (s.lineWidth = 4.6 / S),
          s.setLineDash([]),
          s.stroke(),
          (s.strokeStyle = `#fff1a6`),
          (s.lineWidth = 2.2 / S),
          s.setLineDash([3.2 / S, 4.2 / S]),
          (s.lineDashOffset = (-n * 9) / S),
          s.stroke(),
          s.setLineDash([]);
      }
      s.setTransform(u, 0, 0, u, 0, 0);
      let P = s.createRadialGradient(x, x, x * 0.35, x, x, x);
      P.addColorStop(0, `rgba(6, 9, 40, 0)`),
        P.addColorStop(1, `rgba(6, 9, 40, 0.55)`),
        (s.fillStyle = P),
        s.fillRect(0, 0, b, b),
        (g = []);
      let re = (e, t, r, i, a, o = 1) => {
          let c = Vs[e.type].color,
            l = (i ? 10.5 : 8.5) * o;
          if (((s.globalAlpha = a && !i ? 0.5 : 1), i)) {
            let e = (n * 0.9) % 1;
            (s.strokeStyle = c),
              (s.globalAlpha = 0.9 * (1 - e)),
              (s.lineWidth = 1.6),
              s.beginPath(),
              s.arc(t, r, l + 2 + e * 11, 0, 6.2832),
              s.stroke(),
              (s.globalAlpha = 1);
          }
          s.beginPath(),
            s.arc(t, r, l, 0, 6.2832),
            (s.fillStyle = `rgba(7, 10, 38, 0.94)`),
            s.fill(),
            (s.strokeStyle = c),
            (s.lineWidth = i ? 2 : 1.3),
            s.stroke();
          let u = (l * 1.26) / 24;
          s.save(),
            s.translate(t - 12 * u, r - 12 * u),
            s.scale(u, u),
            (s.lineWidth = 1.9),
            (s.lineJoin = `round`),
            (s.lineCap = `round`),
            (s.strokeStyle = c),
            s.stroke(Nc[e.type]),
            s.restore(),
            (s.globalAlpha = 1),
            g.push({ x: t, y: r, hl: e });
        },
        ie = null;
      for (let e of m) {
        let t = !!y && e.key === y.key,
          n = j(e.wx, e.wz),
          r = M(e.wx, e.wz);
        Math.hypot(n - x, r - x) > x - 13 ||
          (t ? (ie = { h: e, x: n, y: r }) : re(e, n, r, !1, i.visited.has(e.key)));
      }
      if ((ie && re(ie.h, ie.x, ie.y, !0, !1), _ && _.length)) {
        (s.lineWidth = 1.4), (s.strokeStyle = `rgba(8, 10, 40, 0.95)`);
        for (let e of _) {
          let t = j(e.wx, e.wz),
            n = M(e.wx, e.wz),
            r = t - x,
            i = n - x,
            a = Math.hypot(r, i),
            o = x - 6,
            c = a > o;
          c && ((t = x + (r / a) * o), (n = x + (i / a) * o)),
            (s.globalAlpha = c ? 0.55 : 1),
            s.beginPath(),
            s.arc(t, n, c ? 3 : 4, 0, 6.2832),
            (s.fillStyle = e.color),
            s.fill(),
            s.stroke();
        }
        s.globalAlpha = 1;
      }
      {
        let e = Math.atan2(r.fz, r.fx) - Math.atan2(T, w);
        s.save(),
          s.translate(x, x),
          s.rotate(e),
          s.beginPath(),
          s.moveTo(0, -8.5),
          s.lineTo(6, 6.5),
          s.lineTo(0, 3.4),
          s.lineTo(-6, 6.5),
          s.closePath(),
          (s.fillStyle = `#fffbe6`),
          (s.strokeStyle = `rgba(8, 10, 40, 0.95)`),
          (s.lineWidth = 1.6),
          (s.lineJoin = `round`),
          (s.shadowColor = `rgba(255, 220, 120, 0.9)`),
          (s.shadowBlur = 9),
          s.fill(),
          (s.shadowBlur = 0),
          s.stroke(),
          s.restore();
      }
      if (ie) {
        s.font = `600 10.5px ui-rounded, "SF Pro Rounded", -apple-system, "Segoe UI", system-ui, sans-serif`;
        let label = tr(ie.h.name),
          e = s.measureText(label).width,
          t = ie.y < x + x * 0.45,
          n = ie.y + (t ? 19 : -19),
          r = Math.sqrt(Math.max(0, x * x - (n - x) * (n - x))) - 6,
          i = Math.max(x - r, Math.min(x + r - e, ie.x - e / 2));
        (s.textBaseline = `middle`),
          (s.lineWidth = 3.2),
          (s.strokeStyle = `rgba(6, 9, 36, 0.92)`),
          (s.lineJoin = `round`),
          s.strokeText(label, i, n),
          (s.fillStyle = `#fff1c4`),
          s.fillText(label, i, n);
      }
      s.restore();
      for (let e of m) {
        let t = !!y && e.key === y.key,
          n = j(e.wx, e.wz) - x,
          r = M(e.wx, e.wz) - x,
          a = Math.hypot(n, r);
        if (a <= x - 13 || (i.visited.has(e.key) && !t)) continue;
        let o = n / a,
          c = r / a;
        if (t) re(e, x + o * (x - 13), x + c * (x - 13), !0, !1);
        else {
          let t = x + o * (x - 5),
            n = x + c * (x - 5);
          (s.globalAlpha = 0.95 - 0.5 * Math.min(1, e._d / 1100)),
            (s.fillStyle = Vs[e.type].color),
            s.beginPath(),
            s.moveTo(t + o * 4.5, n + c * 4.5),
            s.lineTo(t - o * 3 - c * 3.6, n - c * 3 + o * 3.6),
            s.lineTo(t - o * 3 + c * 3.6, n - c * 3 - o * 3.6),
            s.closePath(),
            s.fill(),
            (s.globalAlpha = 1);
        }
      }
      {
        let e = Math.hypot(D, k) || 1,
          t = -D / e,
          n = -k / e;
        (s.font = `700 9.5px ui-rounded, "SF Pro Rounded", -apple-system, "Segoe UI", system-ui, sans-serif`),
          (s.textAlign = `center`),
          (s.textBaseline = `middle`);
        let r = x + t * (x - 9),
          i = x + n * (x - 9);
        (s.fillStyle = `rgba(6, 9, 36, 0.85)`),
          s.beginPath(),
          s.arc(r, i, 6.5, 0, 6.2832),
          s.fill(),
          (s.fillStyle = `#ffe9a8`),
          s.fillText(`N`, r, i + 0.5),
          (s.textAlign = `start`);
      }
      for (let e = 0; e < Oc; e++) {
        let t = c[e],
          n = p[e];
        if (!n) {
          t.hl && ((t.hl = null), (t.key = ``), t.el.classList.add(`off`));
          continue;
        }
        let a = !!y && n.key === y.key,
          o = i.prismCount(n),
          s = `${n.key}${a ? `*` : ``}${i.visited.has(n.key) ? `v` : ``}${o}`;
        if (t.key !== s) {
          (t.key = s),
            (t.hl = n),
            t.el.classList.remove(`off`),
            t.el.classList.toggle(`dest`, a),
            t.el.style.setProperty(`--hl`, Vs[n.type].color),
            (t.ico.innerHTML = Pc(n.type)),
            (t.name.textContent = n.name),
            (t.kind.textContent = ``);
          let e = document.createElement(`span`);
          (e.className = `map-label`),
            (e.textContent = a ? `destination` : Vs[n.type].label),
            t.kind.appendChild(e);
          let r = document.createElement(`span`);
          r.className = `map-pips`;
          for (let e = 0; e < 3; e++) {
            let t = document.createElement(`i`);
            e < o && (t.className = `got`), r.appendChild(t);
          }
          t.kind.appendChild(r);
        }
        let l = Math.hypot(n.wx - r.wx, n.wz - r.wz),
          u =
            a && i.arrivedFor >= 0
              ? `here`
              : l < 995
                ? `${Math.round(l / 5) * 5} m`
                : `${(l / 1e3).toFixed(1)} km`;
        t.dist !== u && ((t.dist = u), (t.distEl.textContent = u));
        let d = Math.atan2(M(n.wx, n.wz) - x, j(n.wx, n.wz) - x) + Math.PI / 2;
        t.arrow.style.transform = `rotate(${d.toFixed(2)}rad)`;
      }
    },
  };
}

export { Fc };
