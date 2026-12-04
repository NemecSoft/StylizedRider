/**
 * game/talk —— 路上那些 NPC 会扭头跟你说话。
 *
 * 台词本身在 audio/hails.js（每人 12 句，带配音 mp3），这里管的是"什么时候说、对谁说、
 * 气泡在屏幕上停多久、说完怎么接下一句"。
 *
 * 触发条件是距离 + 朝向 + 冷却：你骑过去、他看见你，才会开口。
 * 气泡是 DOM 不是 3D 文字，所以永远正对镜头、也不会被雾吃掉。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 20110–20275 行（已把 three 的压缩名还原）。
 */


import { i as Yt, o as Xt } from "../audio/hails.js";
import { cl, dl, fl, hl, ll, ml, ol, pl, sl, ul, vl } from "../net/presence.js";
import { tr } from "../i18n.js";

function yl({
  world: e,
  time: t,
  town: n,
  show: r,
  seen: i,
  quiet: a,
  onNear: o,
  onError: s,
  onUnheard: c,
  url: l = `/api/talk`,
}) {
  let u = { near: null, with: null, busy: !1 },
    d = new Map(),
    f = new Map(),
    p = { x: 0, y: 0, z: 0 },
    m = 0,
    h = null,
    g = null,
    _ = -2.5,
    v = 0,
    y = 0,
    b = 0,
    x = 0,
    S = !1,
    C = () => {
      S || ((S = !0), c?.());
    },
    w = new Map(),
    T = (e) => `npc:${e}`;
  (u.update = (n, s, c, l = !1) => {
    if (((b += n), (m -= n), m > 0)) return;
    m = 0.15;
    let d = t(),
      f = c && Math.abs(s.speed) < ll ? e.personNear(s.wx, s.wz, s.y, ol, d) : null;
    if (u.with) {
      let t = Math.hypot(e.personAt(u.with.p, d, p).x - s.wx, p.z - s.wz);
      !c || t > sl || (!u.busy && !l && b - y > hl)
        ? ((u.with = null), e.hold(null))
        : (f && f.cid === u.with.cid) || (f = u.engaged() || l || t < ol * 1.6 ? u.with : f);
    }
    u.near = f;
    let x = f ? vl(f.p) : null;
    x !== h && ((h = x), o?.(x));
    let S =
      !c || Math.abs(s.speed) >= ll
        ? null
        : e.personNear(s.wx, s.wz, s.y, pl, d, (e, t) =>
            w.has(e) && b - w.get(e) <= cl ? (w.set(e, b), !1) : !i || i(t.x, t.y + 1.7, t.z),
          );
    if (S && !u.with && !u.busy && !l && b - _ > dl && b > v + fl) {
      (f = S), w.delete(f.cid), w.set(f.cid, b), w.size > 400 && w.delete(w.keys().next().value), (_ = b);
      let e = Yt(Xt(f.p.kind, f.p.seed)),
        t = T(f.cid);
      E(t, f.p);
      let n = Math.max(2.6, Math.min(6, e.text.split(/\s+/).length * 0.36 + 1.2));
      r(t, tr(e.text), { hold: n, passing: !0 }),
        (v = b + n - 1),
        a()
          ? C()
          : (D(`${ml}/${e.clip}.mp3`, 0.9),
            g.addEventListener(
              `ended`,
              () => {
                v = Math.min(v, b);
              },
              { once: !0 },
            ));
    }
  }),
    (u.engaged = () => u.busy || b < x),
    (u.facing = (n) =>
      u.with ? (e.personAt(u.with.p, t(), p), (n.x = p.x), (n.y = p.y), (n.z = p.z), n) : null),
    (u.leave = () => {
      !u.busy && b >= x && u.with && ((u.with = null), e.hold(null));
    });
  let E = (e, t) => {
    f.set(e, t), f.size > 40 && f.delete(f.keys().next().value);
  };
  function D(e, t) {
    try {
      g?.pause();
    } catch {}
    (g = new Audio(e)), (g.volume = t), g.play().catch(() => {});
  }
  function O(e, t, n, i) {
    D(`${l}?speak=${encodeURIComponent(e)}`, 0.95);
    let a = g;
    a.addEventListener(
      `playing`,
      () => {
        r(t, n, { hold: i + 6 }), (y = b + i), (x = b + Math.min(i + 3, 16));
      },
      { once: !0 },
    ),
      a.addEventListener(
        `ended`,
        () => {
          r(t, n, { hold: 1.4 }), (y = b), (x = b);
        },
        { once: !0 },
      ),
      a.addEventListener(
        `error`,
        () => {
          x = Math.min(x, b + 1);
        },
        { once: !0 },
      );
  }
  return (
    (u.begin = () => {
      let n = u.near;
      return n ? ((u.with && u.with.cid === n.cid) || ((u.with = n), e.hold(n.p, t())), (y = b), !0) : !1;
    }),
    (u.where = (n, r) => {
      let i = f.get(n);
      return i ? (e.personAt(i, t(), p), r.set(p.x, p.y + (i.tall || 1.7) + 0.42, p.z)) : null;
    }),
    (u.say = async (i) => {
      let o = u.with || u.near;
      if (!o || u.busy) return !1;
      (u.with && u.with.cid === o.cid) || ((u.with = o), e.hold(o.p, t())), (u.busy = !0), (y = b);
      let c = T(o.cid);
      E(c, o.p);
      let f = d.get(o.cid) || [];
      r(c, `…`, { hold: 12, wait: !0 });
      try {
        let e = await fetch(l, {
            method: `POST`,
            headers: { "content-type": `application/json` },
            body: JSON.stringify({
              who: { kind: o.p.kind, seed: o.p.seed, doing: o.p.doing },
              say: i,
              history: f,
              town: n(),
              voice: !a(),
            }),
          }),
          t = await e.json().catch(() => ({}));
        if (!e.ok || !t.text) return r(c, null), s?.(t.message || `They did not seem to hear you.`), !1;
        for (f.push({ by: `rider`, text: i }, { by: `villager`, text: t.text }); f.length > ul; ) f.shift();
        d.set(o.cid, f), d.size > 60 && d.delete(d.keys().next().value);
        let u = Math.max(4.5, Math.min(16, t.text.split(/\s+/).length * 0.42 + 1.5));
        return (
          r(c, tr(t.text), { hold: u }),
          (y = b + u),
          (x = b + Math.min(u, 9)),
          t.speak && !a() ? O(t.speak, c, tr(t.text), u) : a() && C(),
          !0
        );
      } catch {
        return r(c, null), s?.(`They did not seem to hear you.`), !1;
      } finally {
        u.busy = !1;
      }
    }),
    (u.hush = () => {
      try {
        g?.pause();
      } catch {}
      (u.with = null), e.hold(null);
    }),
    u
  );
}

export { yl };
