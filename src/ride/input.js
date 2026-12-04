/**
 * ride/input —— 键盘和触屏，统一成一份"意图"。
 *
 * 键盘：WASD 走停转，Space 跳（长按跳远），E 花式，T 剧场视角，F 下车，
 *       C/N/P 切画质，Enter 说话。
 * 触屏：左下虚拟摇杆 + 右下跳跃键，摇杆推到底算冲刺。
 *
 * 对外只暴露 { throttle, steer, brake, jump, jumpPressed, ... }，
 * 关卡不关心你用的是键盘还是手指。jumpPressed 是"这一帧刚按下"，跳跃要用它，
 * 用 jump 会导致按住就连跳。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 17661–17919 行（已把 three 的压缩名还原）。
 */


function Bs(e) {
  let t = new Set(),
    n = {
      steer: 0,
      throttle: 0,
      brake: 0,
      jump: 0,
      jumpPressed: !1,
      trick: 0,
      trickPressed: !1,
      lookYaw: 0,
      lookPitch: 0,
      looking: !1,
      lastLook: -10,
      zoom: 1,
      zoomTo: 1,
      any: !1,
    },
    r = !1,
    i = !1,
    a = [`KeyA`, `ArrowLeft`],
    o = [`KeyD`, `ArrowRight`],
    s = [`KeyW`, `ArrowUp`],
    c = [`KeyS`, `ArrowDown`],
    l = [`KeyE`, `ShiftLeft`, `ShiftRight`],
    u = new Set([...a, ...o, ...s, ...c, `Space`]),
    d = (e) => !!(e.target && e.target.closest && e.target.closest(`#board`));
  window.addEventListener(`keydown`, (e) => {
    e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      d(e) ||
      (u.has(e.code) && e.preventDefault(),
      e.code === `Space` && !e.repeat && (r = !0),
      l.includes(e.code) && !e.repeat && (i = !0),
      t.add(e.code),
      (n.any = !0));
  }),
    window.addEventListener(`keyup`, (e) => t.delete(e.code)),
    window.addEventListener(`blur`, () => t.clear());
  let f = null;
  e.addEventListener(`pointerdown`, (t) => {
    t.pointerType !== `touch` &&
      ((f = { x: t.clientX, y: t.clientY, yaw: n.lookYaw, pitch: n.lookPitch }),
      (n.looking = !0),
      e.setPointerCapture(t.pointerId));
  }),
    e.addEventListener(`pointermove`, (e) => {
      f &&
        e.pointerType !== `touch` &&
        ((n.lookYaw = f.yaw + (e.clientX - f.x) * 0.0052),
        (n.lookPitch = Math.max(-0.5, Math.min(0.9, f.pitch + (e.clientY - f.y) * 0.004))));
    });
  let p = (e) => {
    e.pointerType !== `touch` && ((f = null), (n.looking = !1), (n.lastLook = performance.now() / 1e3));
  };
  e.addEventListener(`pointerup`, p),
    e.addEventListener(`pointercancel`, p),
    e.addEventListener(
      `wheel`,
      (e) => {
        e.preventDefault();
        let t = Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode === 1 ? 32 : 1) * (e.ctrlKey ? 4 : 1)));
        n.zoomTo = Math.max(0.5, Math.min(2.8, n.zoomTo * Math.exp(t * 0.0016)));
      },
      { passive: !1 },
    );
  let m = document.getElementById(`stick`),
    h = document.getElementById(`stick-knob`),
    g = null,
    _ = null,
    v = null,
    y = 0,
    b = !1,
    x = !1,
    S = !1,
    C = (e, t = 0, n = 0, r = 0, i = 0) => {
      m &&
        (m.classList.toggle(`on`, e),
        e &&
          ((m.style.left = `${t}px`),
          (m.style.top = `${n}px`),
          (h.style.transform = `translate(${r}px, ${i}px)`)));
    },
    w = (e, t) => Math.hypot(e.clientX - t.x, e.clientY - t.y);
  e.addEventListener(
    `touchstart`,
    (e) => {
      e.preventDefault(), (n.any = !0);
      for (let t of e.changedTouches)
        !g && t.clientX < window.innerWidth * 0.5
          ? ((g = { id: t.identifier, x0: t.clientX, y0: t.clientY }),
            document.getElementById(`stick-demo`)?.classList.remove(`on`),
            C(!0, t.clientX, t.clientY))
          : _
            ? (v ||= { id: t.identifier, d0: Math.max(30, w(t, _)), zoom0: n.zoomTo })
            : ((_ = {
                id: t.identifier,
                x: t.clientX,
                y: t.clientY,
                x0: t.clientX,
                y0: t.clientY,
                yaw: n.lookYaw,
                pitch: n.lookPitch,
              }),
              (n.looking = !0));
    },
    { passive: !1 },
  ),
    e.addEventListener(
      `touchmove`,
      (e) => {
        e.preventDefault();
        for (let t of e.changedTouches) {
          if (g && t.identifier === g.id) {
            let e = t.clientX - g.x0,
              n = t.clientY - g.y0,
              r = Math.hypot(e, n);
            r > 70 && ((e *= 70 / r), (n *= 70 / r));
            let i = e / 70,
              a = n / 70,
              o = Math.abs(i),
              s = o < 0.22 ? 0 : (o - 0.22) / 0.78;
            (y = Math.sign(i) * s ** 2.2), (b = a < -0.4), (x = a > 0.4), C(!0, g.x0, g.y0, e, n);
          } else
            _ &&
              t.identifier === _.id &&
              ((_.x = t.clientX),
              (_.y = t.clientY),
              v ||
                ((n.lookYaw = _.yaw + (t.clientX - _.x0) * 0.0052),
                (n.lookPitch = Math.max(-0.5, Math.min(0.9, _.pitch + (t.clientY - _.y0) * 0.004)))));
          if (v && _ && (t.identifier === v.id || t.identifier === _.id)) {
            let r = t.identifier === v.id ? t : [...e.touches].find((e) => e.identifier === v.id);
            r && (n.zoomTo = Math.max(0.5, Math.min(2.8, (v.zoom0 * v.d0) / Math.max(30, w(r, _)))));
          }
        }
      },
      { passive: !1 },
    );
  let T = (e) => {
    e.preventDefault();
    for (let t of e.changedTouches)
      g && t.identifier === g.id && ((g = null), (y = 0), (b = x = !1), C(!1)),
        v && t.identifier === v.id && (v = null),
        _ &&
          t.identifier === _.id &&
          ((_ = null), (v = null), (n.looking = !1), (n.lastLook = performance.now() / 1e3));
  };
  e.addEventListener(`touchend`, T, { passive: !1 }),
    e.addEventListener(`touchcancel`, T, { passive: !1 }),
    ((e, t, r) => {
      let i = document.getElementById(e);
      if (!i) return;
      let a = (e) => {
        i.classList.contains(`down`) && (i.classList.remove(`down`), r()), e && e.preventDefault();
      };
      i.addEventListener(`pointerdown`, (e) => {
        e.preventDefault();
        try {
          i.setPointerCapture(e.pointerId);
        } catch {}
        i.classList.add(`down`), (n.any = !0), t();
      }),
        i.addEventListener(`pointerup`, a),
        i.addEventListener(`pointercancel`, a),
        i.addEventListener(`lostpointercapture`, () => a()),
        i.addEventListener(`contextmenu`, (e) => e.preventDefault());
    })(
      `pad-jump`,
      () => {
        (S = !0), (r = !0);
      },
      () => {
        S = !1;
      },
    );
  let E = (e) => e.some((e) => t.has(e)),
    D = { steer: 0, throttle: !1, brake: !1, jump: !1, trick: !1, prev: [], lastT: 0, looking: !1 };
  (n.onLeap = null), (n.pad = !1);
  let O = (e) => {
      window.dispatchEvent(new KeyboardEvent(`keydown`, { code: e, bubbles: !0 })),
        window.dispatchEvent(new KeyboardEvent(`keyup`, { code: e, bubbles: !0 }));
    },
    k = (e, t = 0.2) => (Math.abs(e) < t ? 0 : (e - Math.sign(e) * t) / (1 - t));
  function A(e) {
    let t = Math.min(0.1, Math.max(0, e - D.lastT));
    (D.lastT = e), (D.steer = 0), (D.throttle = D.brake = D.jump = D.trick = !1);
    let a = navigator.getGamepads ? navigator.getGamepads() : [],
      o = 0,
      s = 0,
      c = 0,
      l = 0,
      u = !1;
    for (let e of a) {
      if (!e || !e.connected) continue;
      let a = (t) => !!(e.buttons[t] && (e.buttons[t].pressed || e.buttons[t].value > 0.35)),
        d = D.prev[e.index] || (D.prev[e.index] = []),
        f = (e) => a(e) && !d[e];
      (o += k(e.axes[0] || 0)),
        (s += k(e.axes[1] || 0)),
        (c += k(e.axes[2] || 0)),
        (l += k(e.axes[3] || 0)),
        a(14) && --o,
        a(15) && (o += 1),
        a(7) && (D.throttle = !0),
        a(6) && (D.brake = !0),
        a(0) && (D.jump = !0),
        (a(2) || a(5)) && (D.trick = !0),
        f(0) && ((r = !0), n.onLeap && n.onLeap()),
        (f(2) || f(5)) && (i = !0);
      let p = !!document.querySelector(`#board:not(.hidden)`);
      f(1) && O(p ? `Escape` : `KeyF`),
        f(3) && O(`KeyT`),
        f(4) && O(`Tab`),
        f(9) && O(`Enter`),
        f(8) && O(`Escape`),
        a(12) && (n.zoomTo = Math.max(0.5, n.zoomTo * Math.exp(-1.2 * t))),
        a(13) && (n.zoomTo = Math.min(2.8, n.zoomTo * Math.exp(1.2 * t)));
      for (let t = 0; t < e.buttons.length; t++) (d[t] = a(t)), d[t] && (u = !0);
      (o || s || c || l) && (u = !0);
    }
    u && ((n.any = !0), (n.pad = !0)),
      (D.steer = Math.max(-1, Math.min(1, o))),
      s < -0.45 && (D.throttle = !0),
      s > 0.45 && (D.brake = !0),
      c || l
        ? ((n.lookYaw += c * 2.6 * t),
          (n.lookPitch = Math.max(-0.5, Math.min(0.9, n.lookPitch + l * 1.8 * t))),
          (n.looking = D.looking = !0))
        : D.looking && ((D.looking = !1), (n.looking = !1), (n.lastLook = e));
  }
  return (
    (n.update = (e) => {
      A(e),
        (n.steer = +!!E(o) - !!E(a) + y + D.steer),
        (n.steer = Math.max(-1, Math.min(1, n.steer))),
        (n.throttle = E(s) || b || D.throttle ? 1 : 0),
        (n.brake = E(c) || x || D.brake ? 1 : 0),
        (n.jump = t.has(`Space`) || S || D.jump ? 1 : 0),
        (n.jumpPressed = r),
        (r = !1),
        (n.trick = E(l) || D.trick ? 1 : 0),
        (n.trickPressed = i),
        (i = !1),
        (n.zoom += (n.zoomTo - n.zoom) * 0.16),
        !n.looking &&
          e - n.lastLook > 1.2 &&
          ((n.lookYaw *= 0.94),
          (n.lookPitch *= 0.94),
          Math.abs(n.lookYaw) < 0.001 && (n.lookYaw = 0),
          Math.abs(n.lookPitch) < 0.001 && (n.lookPitch = 0));
    }),
    (n.clear = () => {
      t.clear(), (r = !1), (i = !1), (n.lookYaw = 0), (n.lookPitch = 0);
    }),
    n
  );
}

export { Bs };
