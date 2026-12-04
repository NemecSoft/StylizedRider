/**
 * game/portal —— 画廊、画作卡片、以及"走进画里"的那段过场。
 *
 * 这是整个游戏的门面：首页那张《星月夜》画框、点 STEP INTO THE PAINTING 之后的推镜、
 * 选中一幅画后弹出的卡片（标题/年份/玩法说明/PLAY）、以及进画时的 cover → card → play 三阶段。
 *
 * 三个阶段的状态机在 #portal 的 class 上（hidden → card → play），CSS 靠它做动画。
 * **点 PLAY 必须等 class 变成 card**，在 hidden 阶段点是无效的（按钮文字还是初始的 "Play"，
 * 也不是 disabled，所以看不出问题）。
 *
 * 关卡资源是 Promise.all 一起等：画作大图、关卡模块、flow 图、每个 patch 贴片。
 * 任何一项 reject 就会把 D.failed 置真，界面上只弹一句 "That painting would not open"。
 * 少一张 patch 图就是这个下场——排查时先看网络面板，别怀疑渲染。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 20423–21127 行（已把 three 的压缩名还原）。
 */


import { Euler, Group, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, PlaneGeometry, Quaternion, Scene, ShaderMaterial, Vector3 } from "../../vendor/three.module.js";
import { clamp, lerp, smootherstep } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { Surface } from "../lib/mesh.js";
import { B as r, W as De, a as z, k as at, nt as mt, s as Dt, t as At, yr as Wt } from "../world/kitlib.js";
import { vo } from "../boot/env.js";
import { Vs, Xs } from "../game/landmarks.js";
import { DEC_SRGB_GLSL, LEVELS, UP, findLevel } from "../levels/loader.js";
import { uo } from "../render/brushMaterial.js";

function Al(e) {
  let {
      scene: t,
      camera: n,
      shared: i,
      post: a,
      game: o,
      player: s,
      bike: c,
      chase: l,
      input: u,
      audio: d,
      glowMat: f,
      paintMat: p,
      walkerMat: m,
      toast: h,
      note: g,
      setProjection: _,
      rideFocal: v,
      layout: y,
      townView: b,
      award: x,
    } = e,
    S = (e) => document.getElementById(e),
    C = S(`portal`),
    w = a.composite.uniforms,
    T = new Scene(),
    E = { scene: null, world: 0, active: !1, PORTALS: LEVELS },
    D = {
      phase: `off`,
      t: 0,
      def: null,
      mod: null,
      tex: null,
      realm: null,
      loaded: !1,
      failed: !1,
      hole: null,
      from: null,
      earned: 0,
      booted: !1,
      coverT: -1,
      keepTex: null,
      keep: null,
      result: null,
      s: 0,
      mix0: 0,
    },
    O = new Wt(),
    k = new Map(),
    A = (e) => {
      let t = k.get(e);
      return (
        t ||
          ((t = new Promise((t, n) => {
            O.load(
              `/` + e,
              (e) => {
                (e.colorSpace = ``),
                  (e.generateMipmaps = !0),
                  (e.minFilter = LinearMipmapLinearFilter),
                  (e.magFilter = LinearFilter),
                  (e.anisotropy = 4),
                  t(e);
              },
              void 0,
              () => {
                k.delete(e), n(Error(`could not load ${e}`));
              },
            );
          })),
          k.set(e, t)),
        t
      );
    },
    ee = uo(i, { dynamic: !0 }),
    j = new Map(),
    M = new Set(),
    N = new Set(),
    te = new Map(),
    ne = 0,
    re = !1,
    ie = [],
    ae = () => {
      Vs.gallery.label = `gallery · four canvases to step into`;
      try {
        localStorage.setItem(`nightrider-portals`, `1`);
      } catch {}
    };
  try {
    localStorage.getItem(`nightrider-portals`) === `1` && ae();
  } catch {}
  function oe(e, t) {
    let n = te.get(e.id);
    return (
      n ||
        ((n = new ShaderMaterial({
          uniforms: { tMap: { value: t }, uTime: i.uTime },
          vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `
          precision highp float;
          uniform sampler2D tMap; uniform float uTime; varying vec2 vUv;
          ${DEC_SRGB_GLSL}
          void main() {
            vec2 w = vec2(sin(vUv.y * 13.0 + uTime * 0.7) + sin(vUv.x * 9.0 - uTime * 0.5), cos(vUv.x * 11.0 + uTime * 0.6) + cos(vUv.y * 7.0 + uTime * 0.4));
            vec3 c = dec(texture2D(tMap, vUv + w * 0.003).rgb);
            gl_FragColor = vec4(c * (1.05 + 0.22 * sin(uTime * 1.7)), 1.0);
          }`,
        })),
        te.set(e.id, n)),
      n
    );
  }
  function F(e) {
    let t = De(e.i, e.j).hall;
    if (t && t.theme === `gallery`) for (let n of r(t)) se(`${e.key}/${n.n}`, e.key, t, n);
  }
  function se(e, n, r, i) {
    if (j.has(e) || M.has(e)) return;
    let a = LEVELS[i.n % LEVELS.length];
    M.add(e),
      A(`worlds/${a.id}-t.webp`)
        .then((o) => {
          if ((M.delete(e), j.has(e) || !N.has(n))) return;
          let s = i.side < 0 ? r.z0 + r.wall : r.z1 - r.wall,
            c = warpX(i.x, s),
            l = warpZ(i.x, s),
            u = warpX(i.x + 0.5, s) - warpX(i.x - 0.5, s),
            d = warpZ(i.x + 0.5, s) - warpZ(i.x - 0.5, s),
            p = Math.hypot(u, d);
          (u /= p), (d /= p);
          let m = warpX(i.x, r.zc) - c,
            h = warpZ(i.x, r.zc) - l,
            g = m * u + h * d;
          (m -= g * u), (h -= g * d);
          let _ = Math.hypot(m, h);
          (m /= _), (h /= _);
          let v = new Group(),
            y = mt(i.x, s);
          v.position.set(c + m * 0.03, y, l + h * 0.03), (v.rotation.y = Math.atan2(m, h));
          let b = 2.6,
            x = b * a.aspect;
          x > 4.2 && ((x = 4.2), (b = x / a.aspect));
          let S = 2.45,
            C = 0.17,
            w = 0.1,
            T = new At(256);
          T.color(at.gold).data(Surface.PLAIN, 2.8, 0.7, 0),
            T.box(-x / 2 - C, x / 2 + C, 0, w, S + b / 2, S + b / 2 + C),
            T.box(-x / 2 - C, x / 2 + C, 0, w, S - b / 2 - C, S - b / 2),
            T.box(-x / 2 - C, -x / 2, 0, w, S - b / 2, S + b / 2),
            T.box(x / 2, x / 2 + C, 0, w, S - b / 2, S + b / 2);
          let E = Dt(T, ee),
            D = new Mesh(new PlaneGeometry(x, b), oe(a, o));
          D.position.set(0, S, 0.05), (D.frustumCulled = !1);
          let O = E.geometry.attributes.color,
            k = Float32Array.from(O.array),
            A = z(f, 12);
          v.add(E, D),
            t.add(v, A.mesh),
            j.set(e, {
              key: e,
              gallery: n,
              group: v,
              gilt: E,
              pic: D,
              gold: O,
              gold0: k,
              motes: A,
              def: a,
              h: r,
              fy: y,
              ax: c,
              az: l,
              tx: u,
              tz: d,
              nx: m,
              nz: h,
              half: x / 2,
              ph: b,
              yc: S,
              seed: i.n / 4 + 0.1,
            });
        })
        .catch(() => {
          M.delete(e);
        });
  }
  function ce(e) {
    let n = j.get(e);
    n &&
      (t.remove(n.group, n.motes.mesh),
      n.gilt.geometry.dispose(),
      n.pic.geometry.dispose(),
      n.motes.mesh.geometry.dispose(),
      j.delete(e));
  }
  E.town = (e, t = !0) => {
    if (!D.booted) {
      D.booted = !0;
      let e = findLevel(new URLSearchParams(location.search).get(`portal`));
      if (e) {
        ge(e, null);
        return;
      }
    }
    if (((ne -= e), ne <= 0)) {
      (ne = 0.6), (ie.length = 0), Xs(s.gx, s.gz, 2, ie);
      let e = ie
        .filter((e) => e.type === `gallery`)
        .sort((e, t) => Math.hypot(e.wx - s.wx, e.wz - s.wz) - Math.hypot(t.wx - s.wx, t.wz - s.wz))
        .slice(0, 2);
      N.clear();
      for (let t of e) N.add(t.key);
      for (let e of [...j.values()]) N.has(e.gallery) || ce(e.key);
      for (let t of e) F(t);
    }
    let n = null,
      r = 1e9;
    for (let e of j.values()) {
      let a = s.wx - e.ax,
        o = s.wz - e.az,
        c = a * e.tx + o * e.tz,
        l = a * e.nx + o * e.nz,
        u = !!s.hall && s.hall.key === e.h.key,
        d = Math.hypot(a, o);
      d < r && ((r = d), (n = e));
      {
        let t = 0.5 + 0.5 * Math.sin(i.uTime.value * 2.6 + e.seed * 6),
          n = 1 + 2.2 * t * t * (3 - 2 * t),
          r = e.gold.array;
        for (let t = 0; t < r.length; t++) r[t] = e.gold0[t] * n;
        e.gold.needsUpdate = !0;
      }
      if (
        (e.motes.begin(),
        e.motes.end(),
        !(!u || Math.abs(s.y - e.fy) > 1.4) &&
          (!re &&
            l < 9 &&
            Math.abs(c) < 9 &&
            ((re = !0), ae(), h(`Paintings within the painting — ride into one`, 4600)),
          t && l < 1.3 && l > -0.6 && Math.abs(c) < e.half + 0.1))
      ) {
        ge(e.def, {
          gx: s.gx,
          gz: s.gz + Math.sign(e.h.zc - s.gz) * 1.2,
          heading: Math.cos(s.heading) >= 0 ? 0 : Math.PI,
        });
        return;
      }
    }
    n && ee.uniforms.uDynLamp.value.set(n.ax + n.nx * 2.6, n.fy + 3.6, n.az + n.nz * 2.6, 1);
  };
  function I() {
    if (!D.def) return;
    let e = window.innerWidth,
      t = window.innerHeight,
      n = D.def.aspect,
      r = clamp(t * 0.3, 196, 280),
      i = Math.min(t * 0.95 - r, t * 0.64),
      a = i * n;
    a > e * 0.86 && ((a = e * 0.86), (i = a / n));
    let o = clamp(Math.min(a, i) * 0.05, 8, 26);
    (a -= 2 * o), (i = a / n);
    let s = i + 2 * o + r,
      c = Math.max(t * 0.03, (t - s) / 2),
      l = e / 2,
      u = c + o + i / 2;
    (D.hole = { cx: l, cy: u, w: a, h: i, b: o }),
      w.uHole.value.set((l - a / 2) / e, 1 - (u + i / 2) / t, (l + a / 2) / e, 1 - (u - i / 2) / t);
    let d = (e) => `${e.toFixed(1)}px`,
      f = { l: l - a / 2 - o, t: u - i / 2 - o, w: a + 2 * o, h: i + 2 * o };
    for (let e of [S(`p-frame`), S(`p-shadow`)])
      (e.style.left = d(f.l)), (e.style.top = d(f.t)), (e.style.width = d(f.w)), (e.style.height = d(f.h));
    S(`p-frame`).style.borderWidth = d(o);
    let p = S(`p-lip`);
    (p.style.left = d(l - a / 2)),
      (p.style.top = d(u - i / 2)),
      (p.style.width = d(a)),
      (p.style.height = d(i));
    let m = S(`p-wall`),
      h = f.l + f.w,
      g = f.t + f.h;
    (m.style.transformOrigin = `${d(l)} ${d(u)}`),
      (m.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${d(f.l)} ${d(f.t)}, ${d(f.l)} ${d(g)}, ${d(h)} ${d(g)}, ${d(h)} ${d(f.t)}, ${d(f.l)} ${d(f.t)})`),
      (S(`p-plaque`).style.top = d(g + clamp(t * 0.022, 10, 24)));
  }
  window.addEventListener(`resize`, () => {
    D.phase !== `off` && I();
  });
  let le = (e) => {
      try {
        return parseInt(localStorage.getItem(`nightrider-best-${e}`) || `0`, 10) || 0;
      } catch {
        return 0;
      }
    },
    ue = (e, t) => {
      try {
        localStorage.setItem(`nightrider-best-${e}`, String(t));
      } catch {}
    },
    de = (e) => {
      C.className = e;
    },
    fe = 0,
    pe = {
      points(e) {
        S(`p-points`).textContent = Math.round(e).toLocaleString();
      },
      clock(e) {
        S(`p-clock`).textContent = e;
      },
      lives(e, t = 3) {
        S(`p-lives`).innerHTML =
          `${`<b>●</b>`.repeat(Math.max(0, e))}${`<i>●</i>`.repeat(Math.max(0, t - e))}`;
      },
      note(e, t = 2.2) {
        let n = S(`p-note`);
        (n.textContent = e),
          n.classList.add(`on`),
          clearTimeout(fe),
          (fe = setTimeout(() => n.classList.remove(`on`), t * 1e3));
      },
      custom: S(`p-custom`),
      labels: S(`p-labels`),
    },
    me = {
      fog: (e) => i.uFogColor.value.setRGB(...e),
      fogRange: (e) => i.uFogRange.value.set(...e),
      moonDir: (e) => i.uMoonDir.value.set(...e).normalize(),
      moonCol: (e) => i.uMoonCol.value.setRGB(...e),
      ambSky: (e) => i.uAmbSky.value.setRGB(...e),
      ambGround: (e) => i.uAmbGround.value.setRGB(...e),
      warm: (e) => i.uWarmCol.value.setRGB(...e),
      glow: (e) => {
        i.uGlow.value = e;
      },
      exposure: (e) => {
        w.uExposure.value = e;
      },
      outline: (e) => {
        w.uOutline.value = e;
      },
      vignette: (e) => {
        w.uVignette.value = e;
      },
      ao: (e) => {
        w.uAO.value = e;
      },
      bloom: (e) => {
        w.uBloom.value = e;
      },
      reach: (e) => {
        w.uReach.value.set(...e);
      },
    };
  function he(e) {
    D.keep = {
      fog: i.uFogColor.value.toArray(),
      fogRange: i.uFogRange.value.toArray(),
      moonDir: i.uMoonDir.value.toArray(),
      moonCol: i.uMoonCol.value.toArray(),
      ambSky: i.uAmbSky.value.toArray(),
      ambGround: i.uAmbGround.value.toArray(),
      warm: i.uWarmCol.value.toArray(),
      glow: i.uGlow.value,
      exposure: w.uExposure.value,
      outline: w.uOutline.value,
      vignette: w.uVignette.value,
      ao: w.uAO.value,
      bloom: w.uBloom.value,
      reach: w.uReach.value.toArray(),
    };
    for (let t of Object.keys(e || {})) me[t] && me[t](e[t]);
    i.uHeadPower.value = 0;
  }
  function L() {
    if (D.keep) {
      for (let e of Object.keys(D.keep)) me[e](D.keep[e]);
      D.keep = null;
    }
  }
  function ge(e, t) {
    if (D.phase !== `off` || o.state !== `ride`) return;
    Object.assign(D, {
      phase: `cover`,
      t: 0,
      def: e,
      from: t,
      mod: null,
      tex: null,
      loaded: !1,
      failed: !1,
      earned: 0,
      coverT: -1,
      result: null,
    }),
      (o.state = `realm`),
      (E.active = !0),
      (E.world = LEVELS.indexOf(e) + 1),
      u.clear(),
      (s.speed = Math.min(s.speed, 3)),
      (S(`p-title`).textContent = e.title),
      (S(`p-sub`).innerHTML = `Vincent van Gogh, ${e.year} &middot; <em>${e.game}</em>`),
      (S(`p-how`).innerHTML = vo.touch ? e.touch : e.how),
      (S(`p-how`).hidden = !(vo.touch ? e.touch : e.how));
    let n = le(e.id);
    (S(`p-best`).textContent = !e.place && n > 0 ? `Your best here: ${n.toLocaleString()}` : ``),
      C.toggleAttribute(`data-place`, !!e.place),
      (S(`p-play`).disabled = !0),
      (S(`p-play`).textContent = `Opening…`),
      (D.keepTex = w.tPainting.value),
      I(),
      document.getElementById(`hud`).classList.add(`realm`),
      de(`leaving`),
      C.offsetWidth,
      de(`card`),
      d.arrive(),
      ae(),
      g(`portal`, { world: e.id }),
      A(`worlds/${e.id}-t.webp`)
        .then((t) => {
          D.def === e && !D.tex && ((w.tPainting.value = t), D.coverT < 0 && (D.coverT = D.t));
        })
        .catch(() => {}),
      Promise.all([
        A(`worlds/${e.id}${vo.small ? `-s` : ``}.webp`),
        e.load(),
        A(`worlds/${e.id}-f.png`),
        ...(e.patches || []).map((t) =>
          A(`worlds/p-${e.id}-${t}${vo.small && (e.small || []).includes(t) ? `-s` : ``}.webp`),
        ),
      ])
        .then(([t, n, r, ...i]) => {
          D.def === e &&
            ((D.tex = t),
            (D.mod = n),
            (D.flow = r),
            (D.loaded = !0),
            (D.patch = {}),
            (e.patches || []).forEach((e, t) => {
              D.patch[e] = i[t];
            }),
            (w.tPainting.value = t),
            D.coverT < 0 && (D.coverT = D.t));
        })
        .catch(() => {
          D.def === e && (D.failed = !0);
        });
  }
  function _e() {
    let e = D.def,
      t = {
        def: e,
        tex: D.tex,
        flow: D.flow,
        patch: D.patch || {},
        camera: n,
        shared: i,
        bike: c,
        audio: d,
        device: vo,
        input: u,
        glowMat: f,
        paintMat: p,
        walkerMat: m,
        hud: pe,
        dynMat: () => uo(i, { dynamic: !0 }),
        walkMat: () => uo(i, { walker: !0 }),
        view: () => o.view,
        tone: {
          uExposure: w.uExposure,
          uSaturation: w.uSaturation,
          uContrast: w.uContrast,
          uHdrPeak: w.uHdrPeak,
        },
        res: () => ({ w: a.width, h: a.height }),
        tune: (e) => {
          for (let t of Object.keys(e)) me[t] && me[t](e[t]);
        },
      };
    pe.points(0),
      pe.clock(``),
      (S(`p-lives`).innerHTML = ``),
      (pe.custom.innerHTML = ``),
      (pe.labels.innerHTML = ``),
      (D.realm = D.mod.default(t)),
      T.add(D.realm.group),
      T.add(c.root),
      he(D.realm.look),
      (E.scene = T),
      D.realm.start(),
      (S(`p-play`).disabled = !1),
      (S(`p-play`).textContent = e.enter || `Play`),
      C.toggleAttribute(`data-fly`, !!D.realm.frame);
  }
  function ve() {
    D.phase === `card` && D.realm && ((D.phase = `open`), (D.t = 0), u.clear(), de(`opening`), d.wings());
  }
  function ye() {
    D.phase === `result` && (D.realm.start(), (D.phase = `play`), (D.t = 0), u.clear(), de(`play`));
  }
  function be() {
    D.phase !== `off` &&
      D.phase !== `close` &&
      D.phase !== `uncover` &&
      D.phase !== `cover` &&
      (D.realm && D.realm.frame && (Ie(), I()),
      (D.phase = `close`),
      (D.t = 0),
      (D.mix0 = o.titleMix),
      u.clear(),
      de(`closing`));
  }
  function R(e) {
    (D.result = e), (D.phase = `result`), (D.t = 0);
    let t = D.def,
      n = Math.max(0, Math.round(e.score)),
      r = le(t.id),
      i = n > r;
    i && ue(t.id, n);
    let a = Math.min(1500, Math.round(n / 20) * 10);
    (D.earned = Math.max(D.earned, a)),
      (S(`p-r-title`).textContent = e.title || t.game),
      (S(`p-r-score`).textContent = n.toLocaleString()),
      (S(`p-r-lines`).innerHTML = (e.lines || []).map((e) => `<span>${e}</span>`).join(``)),
      (S(`p-r-best`).textContent =
        i && r > 0
          ? `A new best — it was ${r.toLocaleString()}`
          : i
            ? `Your first score here`
            : `Your best here: ${r.toLocaleString()}`),
      (S(`p-r-reward`).textContent =
        D.earned > 0 ? `${D.earned.toLocaleString()} orbs go back to the town with you` : ``),
      de(`result`),
      u.clear(),
      i ? d.deliver() : d.arrive(),
      g(`portal_score`, { world: t.id, score: n });
  }
  function xe() {
    (D.realm &&= (T.remove(D.realm.group), D.realm.dispose?.(), null)),
      t.add(c.root),
      L(),
      (E.scene = null),
      D.from && ((s.gx = D.from.gx), (s.gz = D.from.gz), (s.heading = D.from.heading)),
      (s.speed = 0),
      (s.vy = 0),
      (s.steer = 0),
      (s.lean = 0),
      s.syncWorld(),
      l.snap(s),
      (pe.custom.innerHTML = ``),
      (pe.labels.innerHTML = ``);
  }
  function Se() {
    let e = D.def,
      t = D.earned;
    (w.tPainting.value = D.keepTex),
      (o.titleMix = 0),
      y(),
      document.getElementById(`hud`).classList.remove(`realm`),
      de(`hidden`),
      C.removeAttribute(`data-place`),
      C.removeAttribute(`data-fly`),
      Object.assign(D, { phase: `off`, def: null, mod: null, tex: null, loaded: !1, result: null }),
      (E.active = !1),
      (E.world = 0),
      (o.state = `ride`),
      u.clear(),
      t > 0 && x(t, e);
  }
  S(`p-play`).addEventListener(`click`, ve),
    S(`p-back`).addEventListener(`click`, be),
    S(`p-again`).addEventListener(`click`, ye),
    S(`p-done`).addEventListener(`click`, be),
    S(`p-leave`).addEventListener(`click`, (e) => {
      be(), e.currentTarget.blur();
    }),
    (E.key = (e) => {
      if (!E.active || e.repeat) return !1;
      let t = e.code === `Enter` || e.code === `Space`;
      return e.code === `Escape`
        ? (be(), !0)
        : t && D.phase === `card`
          ? (ve(), !0)
          : t && D.phase === `result` && D.t > 0.7
            ? (ye(), !0)
            : !1;
    });
  let we = new Quaternion(),
    Te = new Quaternion(),
    Ee = new Matrix4(),
    Oe = new Euler(0, 0, 0, `YXZ`),
    ke = new Vector3(),
    je = new Quaternion(),
    Me = new Vector3(0, 0, 1),
    Ne = [`p-wall`, `p-frame`, `p-lip`, `p-shadow`];
  function Fe(e, t, n) {
    let r = D.hole,
      i = window.innerWidth,
      a = window.innerHeight,
      o = r.w * e,
      s = r.h * e;
    w.uHole.value.set((r.cx - o / 2) / i, 1 - (t + s / 2) / a, (r.cx + o / 2) / i, 1 - (t - s / 2) / a);
    for (let n of Ne)
      S(n).style.transform = `translate(0px, ${(t - r.cy).toFixed(2)}px) scale(${e.toFixed(4)})`;
    S(`p-card`).style.opacity = D.covers ? `` : String(1 - smootherstep(0.72, 1, n));
  }
  function Ie() {
    for (let e of Ne) S(e).style.transform = ``;
    S(`p-card`).style.opacity = ``;
  }
  function Le(e, t) {
    let r = D.realm,
      i = r.pose,
      a = o.view.H,
      s = window.innerWidth,
      c = Math.tan(i.vfov / 2),
      l = D.hole.h / 2 / c,
      u = r.fit
        ? Math.min(a / 2 / c, s / 2 / (c * D.def.aspect))
        : Math.max(a / 2 / c, s / 2 / (c * D.def.aspect)),
      d = v(r.cam.fov),
      f = Math.exp(lerp(Math.log(l), Math.log(u), e)),
      p = lerp(D.hole.cy, a / 2, e);
    we.setFromEuler(Oe.set(i.pitch, -i.yaw, 0)),
      Ee.lookAt(r.cam.pos, r.cam.look, UP),
      Te.setFromRotationMatrix(Ee),
      r.cam.roll && Te.multiply(je.setFromAxisAngle(Me, r.cam.roll)),
      n.position.copy(ke.set(i.pos[0], i.pos[1], i.pos[2]).lerp(r.cam.pos, t)),
      n.quaternion.copy(we).slerp(Te, t),
      _(Math.exp(lerp(Math.log(f), Math.log(d), t)), p),
      (D.s = t),
      (D.covers = !r.fit),
      D.phase === `open` && Fe(f / l, p, e);
  }
  function Re(e) {
    let t = D.realm,
      r = t.pose,
      i = o.view.H;
    we.setFromEuler(Oe.set(r.pitch, -r.yaw, 0));
    let a = D.hole.h / 2 / Math.tan(r.vfov / 2);
    if (((D.s = e), e <= 0)) {
      n.position.set(r.pos[0], r.pos[1], r.pos[2]),
        n.quaternion.copy(we),
        _(a, D.hole.cy),
        t.frame && D.phase === `open` && Fe(1, D.hole.cy, 0);
      return;
    }
    Ee.lookAt(t.cam.pos, t.cam.look, UP),
      Te.setFromRotationMatrix(Ee),
      t.cam.roll && Te.multiply(je.setFromAxisAngle(Me, t.cam.roll)),
      n.position.copy(ke.set(r.pos[0], r.pos[1], r.pos[2]).lerp(t.cam.pos, e)),
      n.quaternion.copy(we).slerp(Te, e);
    let s = v(t.cam.fov),
      c = Math.exp(lerp(Math.log(a), Math.log(s), e)),
      l = lerp(D.hole.cy, i / 2, e);
    _(c, l),
      t.frame &&
        D.phase === `open` &&
        ((D.covers = D.hole.h * (s / a) >= i - 1 && D.hole.w * (s / a) >= window.innerWidth - 1),
        Fe(c / a, l, e));
  }
  return (
    (E.step = (e) => {
      D.t += e;
      let t = D.realm;
      if (D.phase === `cover`) {
        if ((b(e), (o.titleMix = D.coverT < 0 ? 0 : smootherstep(0, 0.6, D.t - D.coverT)), D.failed)) {
          h(`That painting would not open — try it again`, 3600), (D.earned = 0), Se();
          return;
        }
        D.loaded && o.titleMix >= 1 && D.t > 0.8 && (_e(), (D.phase = `card`), (D.t = 0));
      } else if (D.phase === `card`) (o.titleMix = 1), t.update(e, u, !1, 0), Re(0);
      else if (D.phase === `open`) {
        (o.titleMix = 1 - smootherstep(0.25, 1.65, D.t)),
          t.update(e, u, !1, smootherstep(1, t.frame === `then` ? (t.leave ? 4.4 : 3.6) : 2.8, D.t));
        let n = t.frame === `then`,
          r = t.leave || [2.5, 4.4];
        n ? Le(smootherstep(0.3, 1.9, D.t), smootherstep(r[0], r[1], D.t)) : Re(smootherstep(1, 3.4, D.t)),
          D.t >= (n ? r[1] : 3.4) && ((D.phase = `play`), (D.t = 0), de(`play`), u.clear());
      } else if (D.phase === `play`) {
        o.titleMix = 0;
        let n = t.update(e, u, !0, 1);
        Re(1), n && R(n);
      } else
        D.phase === `result`
          ? ((o.titleMix = 0), t.update(e, u, !1, 1), Re(1))
          : D.phase === `close`
            ? ((o.titleMix = Math.max(D.mix0, smootherstep(0, 0.45, D.t))),
              t && (t.update(e, u, !1, 1), Re(D.s)),
              D.t >= 0.55 && (xe(), (D.phase = `uncover`), (D.t = 0), de(`leaving`), b(e)))
            : D.phase === `uncover` && (b(e), (o.titleMix = 1 - smootherstep(0.1, 0.8, D.t)), D.t >= 0.85 && Se());
    }),
    (E.frames = j),
    (E.begin = (e) => {
      let t = findLevel(e);
      t && ge(t, null);
    }),
    (E.state = D),
    E
  );
}

export { Al };
