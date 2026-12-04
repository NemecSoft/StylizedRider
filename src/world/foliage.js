/**
 * world/foliage —— 草、花、灌木、树，按地块撒出去。
 *
 * 用确定性随机（hash3 + 坐标做种子）在每块地上撒点，避开道路和建筑，
 * 然后按到相机的距离合并：远处整片草变成几撮，近处才长出单根。
 *
 * 这是全场景里顶点数最大的一块，也是掉帧的第一嫌疑。
 * 调密度的时候记得同时看小屏（-s）路径，它用的是另一套参数。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 18398–18743 行（已把 three 的压缩名还原）。
 */


import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh } from "../../vendor/three.module.js";
import { hash3, seededRandom, smoothstep } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { $ as e, W as De, it as nt, nt as mt } from "../world/kitlib.js";
import { bc } from "../audio/synth.js";
import { $s, Qs, Ys, Zs, ac, cc, dc, ec, gc, hc, ic, lc, oc, rc, uc, vc } from "../game/landmarks.js";
import { cellItems, resetTaken } from "../game/orbfield.js";

/**
 * t   —— 光球用的发光方片材质（加色混合）
 * net —— { enabled(), claim(key, meta) }：联网时才把拾取交给服务器仲裁
 * sun —— world/sunflowers.js 的向日葵批次（不透明材质，白天用）
 */
function yc(t, net = null, sun = null) {
  let n = new Map(),
    r = new Set(),
    i = new Set(),
    // 光球场：每格只算一次，之后所有客户端拿到的都是同一份坐标。
    fcache = new Map(),
    a = (e, t) => {
      let r = e * 65536 + t,
        i = n.get(r);
      return i || (n.size > 600 && n.clear(), (i = lc(e, t)), n.set(r, i)), i;
    },
    o = new BufferGeometry(),
    s = new Float32Array(Zs * 12),
    c = new Float32Array(Zs * 8),
    l = new Float32Array(Zs * 16),
    u = new Float32Array(Zs * 12),
    f = new Uint16Array(Zs * 6);
  for (let e = 0; e < Zs; e++) {
    for (let t = 0; t < 4; t++) {
      let n = e * 4 + t;
      (c[n * 2] = t === 0 || t === 3 ? -1 : 1), (c[n * 2 + 1] = t < 2 ? -1 : 1);
    }
    f.set([e * 4, e * 4 + 1, e * 4 + 2, e * 4, e * 4 + 2, e * 4 + 3], e * 6);
  }
  let p = new BufferAttribute(s, 3),
    m = new BufferAttribute(l, 4),
    h = new BufferAttribute(u, 3);
  p.setUsage(DynamicDrawUsage),
    m.setUsage(DynamicDrawUsage),
    h.setUsage(DynamicDrawUsage),
    o.setAttribute(`position`, p),
    o.setAttribute(`aCorner`, new BufferAttribute(c, 2)),
    o.setAttribute(`aGlow`, m),
    o.setAttribute(`color`, h),
    o.setIndex(new BufferAttribute(f, 1));
  let g = new Mesh(o, t);
  (g.frustumCulled = !1), (g.renderOrder = 62);
  let _ = 0,
    v = (e, t, n, r, i, a, o, c) => {
      if (_ >= Zs) return;
      let d = _++;
      for (let f = 0; f < 4; f++) {
        let p = d * 4 + f;
        (s[p * 3] = e),
          (s[p * 3 + 1] = t),
          (s[p * 3 + 2] = n),
          (l[p * 4] = r),
          (l[p * 4 + 1] = c),
          (l[p * 4 + 2] = o),
          (l[p * 4 + 3] = a),
          (u[p * 3] = i[0]),
          (u[p * 3 + 1] = i[1]),
          (u[p * 3 + 2] = i[2]);
      }
    },
    y = [],
    b = (e, t, n, r, i = 3, a = !1) => {
      for (let o = 0; o < r; o++) {
        let r = Math.random() * 6.28,
          o = Math.random() * 2 - 0.3,
          s = a ? 0.6 + Math.random() * 1.6 : 2.5 + Math.random() * 4,
          c = a ? 0.16 + Math.random() * 0.16 : 0.34 + Math.random() * 0.26;
        y.push({
          x: e,
          y: t,
          z: n,
          vx: Math.cos(r) * s,
          vy: i + o * (a ? 1.2 : 4),
          vz: Math.sin(r) * s,
          life: c,
          life0: c,
          size: a ? 0.1 : 0.2,
        });
      }
    },
    x = {
      mesh: g,
      loose: [],
      burst: b,
      leg: 0,
      target: null,
      visited: i,
      chosen: !1,
      trail: [],
      progress: 0,
      lostFor: 0,
      arrivedFor: -1,
      pendingNext: null,
      lastDir: [0, -1],
      info: { dist: 0, bearing: 0 },
      prisms: [],
      prismTaken: new Set(),
      net,
      sun,
      remote: new Set(),
      claims: new Map(),
      /** 现在路上长的是哪种：'o' 光球（夜晚）/ 's' 向日葵（白天）。服务器权威。 */
      crop: "s",
      /** 换作物：白天 → 向日葵，夜晚 → 光球。 */
      setCrop(kind) {
        x.crop = kind === "s" ? "s" : "o";
      },
      /** 换季：刚结束的那种作物的「已被摘走」全部清掉（服务器同时清了 key）。 */
      resetCrop(kind) {
        const k = kind === "s" ? "s" : "o";
        resetTaken(k);
        for (const key of [...x.remote]) if (key.startsWith(`${k}:`)) x.remote.delete(key);
        for (const key of [...x.claims.keys()]) if (key.startsWith(`${k}:`)) x.claims.delete(key);
      },
      /** 服务端确认后才结算的奖励（散星、棱镜）。 */
      pending: { strays: 0, prisms: 0, prismAll: null },
      field(i, j, kind = "o") {
        const id = `${kind}:${i}:${j}`;
        let list = fcache.get(id);
        if (!list) {
          list = cellItems(i, j, kind);
          fcache.set(id, list);
          if (fcache.size > 900) fcache.clear();
        }
        return list;
      },
      awards: { orbs: 0, sun: 0, courseOrbs: 0, cleared: null, side: 0 },
      prismCount(e) {
        let t = 0;
        for (let n of cc(e)) x.prismTaken.has(n.key) && t++;
        return t;
      },
      emit(e, t, n, r = 1, i = 1) {
        b(e, t, n, r, i, !0);
      },
      course: null,
      cleared: new Set(),
      reset() {
        r.clear(),
          i.clear(),
          (y.length = 0),
          (x.course = null),
          x.cleared.clear(),
          x.prismTaken.clear(),
          x.remote.clear(),
          x.claims.clear(),
          (x.pending.strays = 0),
          (x.pending.prisms = 0),
          (x.pending.prismAll = null),
          (x.awards.orbs = 0),
          (x.awards.sun = 0),
          (x.awards.courseOrbs = 0),
          (x.awards.cleared = null),
          (x.leg = 0),
          (x.target = null),
          (x.trail = []),
          (x.progress = 0),
          (x.arrivedFor = -1),
          (x.lostFor = 0),
          (x.chosen = !1);
      },
      /** 服务端仲裁结果：own=true 才计数，其他客户端的占用只隐藏。 */
      orbResult(key, own, kind = "taken") {
        const c = x.claims.get(key);
        x.claims.delete(key);
        x.remote.add(key);
        if (!own || !c) return;
        if (c.type === "stray") {
          r.add(c.local);
          x.pending.strays++;
          b(c.wx, c.wy, c.wz, 16);
          return;
        }
        if (c.type === "prism") {
          x.prismTaken.add(c.local);
          x.pending.prisms++;
          b(c.wx, c.wy, c.wz, 26, 4);
          if (c.hall && x.prismCount(c.hall) === c.total) x.pending.prismAll = c.hall;
          return;
        }
        if (c.type === "course") {
          x.awards.courseOrbs++;
          if (c.orb && c.course) {
            c.orb.taken = true;
            c.course.got++;
            if (c.course.got === c.course.orbs.length) {
              x.cleared.add(c.course.hall.key);
              x.awards.cleared = c.course.hall.theme;
            }
          }
        } else if (key.startsWith("s:")) x.awards.sun++, (x.awards.side = c.side || 0);
        else x.awards.orbs++, (x.awards.side = c.side || 0);
        b(c.wx, c.y ?? c.wy ?? 0, c.wz, c.type === "course" ? 9 : 7, 2);
      },
      markRemote(key) {
        x.remote.add(key);
        x.claims.delete(key);
      },
      setTarget(e, t, n = !1) {
        let r = x.target;
        x.target = { ...e, blk: De(e.i, e.j), tx: e.gx, tz: e.gz, tipY: e.top, seen: i.has(e.key) };
        let a = r ? r.tx : t.gx,
          o = r ? r.tz : t.gz,
          s = Math.hypot(e.gx - a, e.gz - o) || 1;
        (x.lastDir = [(e.gx - a) / s, (e.gz - o) / s]), (x.arrivedFor = -1), x.reroute(t, n);
      },
      reroute(e, t = !1) {
        let n = seededRandom(hash3(Math.round(e.gx), Math.round(e.gz), 31 + x.leg)),
          r = t ? gc(x.target, e.gz) : hc(e.gx, e.gz, e.heading, x.target, n);
        (x.trail = vc(r)), (x.progress = 0), (x.lostFor = 0);
        // 光球必须有稳定的跨客户端 key，否则服务端无法仲裁“谁先捡到”。
        for (let o of x.trail)
          o.key ||= `trail:${Math.round(o.gx * 10)}:${Math.round(o.gz * 10)}`;
      },
      start(e) {
        x.leg++, (x.arrivedFor = -1), (x.chosen = !1);
        let t = Ys(bc[0], bc[1])[0];
        if (x.leg === 1) x.setTarget(t, e, !0), (x.lastDir = [0, -1]);
        else {
          let n = x.target ? x.target.type : null;
          x.setTarget(uc(e.gx, e.gz, x.lastDir[0], x.lastDir[1], i, n) || t, e);
        }
      },
      choose(e, t) {
        return x.target && x.target.key === e.key && x.arrivedFor < 0
          ? !1
          : (x.leg === 0 && (x.leg = 1), (x.chosen = !0), x.setTarget(e, t), !0);
      },
      update(t, n, s, c) {
        _ = 0;
        let l = {
          orbs: x.awards.orbs,
          sun: x.awards.sun,
          strays: x.pending.strays,
          arrived: !1,
          found: null,
          side: 0,
          prisms: x.pending.prisms,
          prismAll: x.pending.prismAll,
          courseOrbs: x.awards.courseOrbs,
        };
        x.pending.strays = 0;
        x.pending.prisms = 0;
        x.pending.prismAll = null;
        x.awards.orbs = 0;
        x.awards.sun = 0;
        x.awards.courseOrbs = 0;
        if (x.awards.side && !l.side) l.side = x.awards.side;
        x.awards.side = 0;
        if (x.awards.cleared) {
          l.course = { cleared: x.awards.cleared };
          x.awards.cleared = null;
        }
        let u = 2 + 3.4 * (s.hyperK || 0),
          d = u * u,
          f = Math.cos(s.heading),
          S = Math.sin(s.heading);
        g.position.set(s.wx, 0, s.wz);
        let C = s.gx,
          w = s.gz,
          T = s.y + 1,
          E = w,
          D = e(C),
          O = nt(w);

        // —— 屋顶点点的散星 —— 位置由格子决定，所有客户端一致；归属走服务器。
        for (let ci = D - 2; ci <= D + 2; ci++)
          for (let cj = O - 2; cj <= O + 2; cj++)
            for (let m of a(ci, cj)) {
              const mkey = `l:${m.key}`;
              if (r.has(m.key) || x.remote.has(mkey)) continue;
              let dx = m.gx - C,
                dz = m.gz - w,
                dd = dx * dx + dz * dz;
              if (dd > 22500) continue;
              let y = m.y + 0.16 * Math.sin(n * 1.7 + m.phase);
              if (c && dd < 3.24 && Math.abs(y - T) < 2.3) {
                const claim = x.claims.get(mkey);
                if (claim) {
                  if (n - claim.at < 1.6) continue;
                  x.claims.delete(mkey);
                }
                if (x.net && x.net.enabled?.()) {
                  const wx = warpX(m.gx, m.gz), wz = warpZ(m.gx, m.gz);
                  if (x.net.claim(mkey, { gx: m.gx, gz: m.gz, y })) {
                    x.claims.set(mkey, { type: "stray", wx, wy: y, wz, at: n, local: m.key });
                    continue;
                  }
                }
                r.add(m.key), l.strays++, b(warpX(m.gx, m.gz), y, warpZ(m.gx, m.gz), 16);
                continue;
              }
              v(warpX(m.gx, m.gz) - s.wx, y, warpZ(m.gx, m.gz) - s.wz, 1.5, $s, 2.4, 2, m.phase);
            }

        // —— 路上长的作物 —— 白天向日葵、夜晚光球。位置只由街道格子决定：两个客户端
        // 算出来的数量、坐标完全一致。谁先摘到由服务器按 key 仲裁，别人拿到后这边立刻消失。
        const isSun = x.crop === "s";
        // begin/end 每帧都要走：换季（白天→夜晚）那一帧之后不再 add，
        // 不重置的话上一帧的向日葵会一直留在画面上。
        if (x.sun) x.sun.begin(s.wx, s.wz);
        for (let ci = D - 2; ci <= D + 2; ci++)
          for (let cj = O - 2; cj <= O + 2; cj++)
            for (let r of x.field(ci, cj, x.crop)) {
              if (r.taken || x.remote.has(r.key)) continue;
              let a = r.gx - C,
                o = r.gz - w,
                dd = a * a + o * o;
              if (dd > 8100) continue;
              // 向日葵是立在地上的，不呼吸；光球上下浮动。
              let p = isSun ? r.y : r.y + 0.14 * Math.sin(n * 2.1 + r.phase);
              if (c && dd < d && Math.abs(p - T) < (r.air ? 1.55 : 2.4) + (u - 2)) {
                const claim = x.claims.get(r.key);
                if (claim) {
                  if (n - claim.at < 1.6) continue;
                  x.claims.delete(r.key);
                }
                if (x.net && x.net.enabled?.()) {
                  const wx = warpX(r.gx, r.gz), wz = warpZ(r.gx, r.gz);
                  if (x.net.claim(r.key, { gx: r.gx, gz: r.gz, y: p })) {
                    x.claims.set(r.key, {
                      type: "world",
                      wx,
                      wy: p,
                      wz,
                      at: n,
                      side: f * o - S * a > 0 ? 1 : -1,
                    });
                    continue;
                  }
                }
                (r.taken = !0),
                  isSun ? l.sun++ : l.orbs++,
                  (l.side = f * o - S * a > 0 ? 1 : -1),
                  b(warpX(r.gx, r.gz), p, warpZ(r.gx, r.gz), 7, 2);
                continue;
              }
              if (isSun) {
                if (x.sun) x.sun.add(warpX(r.gx, r.gz) - s.wx, r.y, warpZ(r.gx, r.gz) - s.wz, r.y - 1.25, r.phase);
              } else
                v(
                  warpX(r.gx, r.gz) - s.wx,
                  p,
                  warpZ(r.gx, r.gz) - s.wz,
                  (r.air ? 0.95 : 0.8) * (1 + 0.05 * Math.sin(n * 6 + r.phase)),
                  r.air ? rc : Qs,
                  r.air ? 2.4 : 2.1,
                  5,
                  r.phase,
                );
            }
        if (x.sun) x.sun.end();

        // —— 目标信标 —— 这是个人目标（不影响球的分布），只负责指方向。
        let k = x.target;
        if (k) {
          (x.info.dist = Math.hypot(k.tx - C, k.tz - w)),
            (x.info.bearing = Math.atan2(k.wz - s.wz, k.wx - s.wx));
          if (x.arrivedFor < 0) {
            if (c && dc(k, s, C, w)) {
              (l.arrived = !0), (x.arrivedFor = 0), i.add(k.key);
              for (let e = 2; e < k.tipY - k.y; e += 2.2) b(k.wx, k.y + e, k.wz, 5, 9);
            }
          } else x.arrivedFor += t;
        } else if (x.arrivedFor >= 0) x.arrivedFor += t;
        x.prisms.length = 0;
        for (let e = D - 2; e <= D + 2; e++)
          for (let t = O - 2; t <= O + 2; t++) {
            let r = Ys(e, t);
            for (let e = 0; e < r.length; e++) {
              let t = r[e],
                i = cc(t);
              for (let e = 0; e < i.length; e++) {
                let r = i[e];
                if (x.prismTaken.has(r.key) || x.remote.has(`c:${r.key}`)) continue;
                let a = r.gx - C,
                  o = r.gz - E,
                  u = a * a + o * o,
                  d = r.y + 0.18 * Math.sin(n * 1.5 + r.phase),
                  f = warpX(r.gx, r.gz),
                  p = warpZ(r.gx, r.gz);
                if (c && u < 2.3 * 2.3 && Math.abs(d - T) < 2.2) {
                  const ck = `c:${r.key}`;
                  const claim = x.claims.get(ck);
                  if (claim) {
                    if (n - claim.at < 1.6) continue;
                    x.claims.delete(ck);
                  }
                  if (x.net && x.net.enabled?.()) {
                    if (x.net.claim(ck, { gx: r.gx, gz: r.gz, y: d })) {
                      x.claims.set(ck, {
                        type: "prism",
                        wx: f,
                        wy: d,
                        wz: p,
                        at: n,
                        local: r.key,
                        hall: t,
                        total: i.length,
                      });
                      continue;
                    }
                  }
                  (x.prismTaken.add(r.key),
                    l.prisms++,
                    (l.prismAt = t),
                    b(f, d, p, 26, 4),
                    x.prismCount(t) === i.length && (l.prismAll = t));
                  continue;
                }
                u > 28900 ||
                  (x.prisms.push({ wx: f, y: d, wz: p, phase: r.phase }),
                  v(f - s.wx, d, p - s.wz, 2.2, oc, 1.25, 2, r.phase));
              }
            }
          }
        if (c)
          for (let e = D - 1; e <= D + 1; e++)
            for (let t = O - 1; t <= O + 1; t++) {
              let n = Ys(e, t);
              for (let e = 0; e < n.length; e++) {
                let t = n[e];
                !i.has(t.key) &&
                  dc(t, s, C, w) &&
                  (i.add(t.key), (l.found = t), b(t.wx, s.y + 2.2, t.wz, 14, 5));
              }
            }
        let A = c ? s.hall : null;
        if (A && (!x.course || x.course.hall !== A)) {
          let e = [];
          if (!x.cleared.has(A.key)) {
            let t = (A.x1 - A.x0) / 7.6;
            for (let n = 0; n < 7; n++) {
              let r = A.x0 + t * (n + 0.8),
                i = A.obstacles.find((e) => Math.abs(r - (e.x0 + e.x1) / 2) < t * 0.55);
              if (i)
                e.push({
                  key: `course:${A.key}:${n}`,
                  gx: (i.x0 + i.x1) / 2,
                  gz: (i.z0 + i.z1) / 2,
                  y: i.top + 1.25,
                  air: !0,
                  taken: !1,
                  phase: n,
                });
              else {
                let t = A.zc + (A.narrow && r < A.narrow ? 0 : n % 2 ? 2.4 : -2.4);
                e.push({
                  key: `course:${A.key}:${n}`,
                  gx: r, gz: t, y: mt(r, t) + 1.15, air: !1, taken: !1, phase: n,
                });
              }
            }
          }
          (x.course = { hall: A, orbs: e, got: 0 }), (l.course = { entered: A.theme, fresh: e.length > 0 });
        } else if (!A && x.course) {
          let e = x.course;
          e.orbs.length && (l.course = { left: e.hall.theme, got: e.got, total: e.orbs.length }),
            (x.course = null);
        }
        if (x.course) {
          let e = x.course,
            t = e.hall.theme === `cafe` ? ic : ac;
          for (let r of e.orbs) {
            if (r.taken || x.remote.has(r.key)) continue;
            let i = r.gx - C,
              a = r.gz - w,
              o = r.y + 0.12 * Math.sin(n * 2.4 + r.phase);
            if (i * i + a * a < 4 && Math.abs(o - T) < (r.air ? 1.6 : 2.4)) {
              const claim = x.claims.get(r.key);
              if (claim) {
                if (n - claim.at < 1.6) continue;
                x.claims.delete(r.key);
              }
              if (x.net && x.net.enabled?.()) {
                const wx = warpX(r.gx, r.gz), wz = warpZ(r.gx, r.gz);
                const sent = x.net.claim(r.key, { gx: r.gx, gz: r.gz, y: o });
                if (sent) {
                  x.claims.set(r.key, { type: "course", wx, wy: o, wz, orb: r, course: e, at: n });
                  continue;
                }
              }
              (r.taken = !0),
                e.got++,
                (l.courseOrbs = (l.courseOrbs || 0) + 1),
                b(warpX(r.gx, r.gz), o, warpZ(r.gx, r.gz), 9, 2),
                e.got === e.orbs.length &&
                  (x.cleared.add(e.hall.key), (l.course = { cleared: e.hall.theme }));
            } else v(warpX(r.gx, r.gz) - s.wx, o, warpZ(r.gx, r.gz) - s.wz, 0.9, t, 2.3, 5, r.phase);
          }
        }
        if (k) {
          let e = k.wx - s.wx,
            t = k.wz - s.wz,
            r = Math.hypot(e, t) || 1,
            i = Math.min(1, 380 / r),
            a = smoothstep(380, 760, r),
            o = (k.tipY + 3.5) * (1 - a) + (s.y + 150) * a,
            c = 1 + 0.12 * Math.sin(n * 2.3) + (x.arrivedFor >= 0 ? 1.5 * Math.exp(-x.arrivedFor * 1.2) : 0);
          v(e * i, o, t * i, (7 + 6 * a) * c, ec, 3.2 * c, 4, 0.3);
        }
        for (let e of x.loose) v(e.x - s.wx, e.y, e.z - s.wz, 0.65, Qs, 2, 5, e.phase);
        for (let e = y.length - 1; e >= 0; e--) {
          let n = y[e];
          if (((n.life -= t), n.life <= 0)) {
            y.splice(e, 1);
            continue;
          }
          (n.vy += 7 * t),
            (n.x += n.vx * t),
            (n.y += n.vy * t),
            (n.z += n.vz * t),
            (n.vx *= 1 - 2.5 * t),
            (n.vz *= 1 - 2.5 * t);
          let r = n.life / n.life0;
          v(n.x - s.wx, n.y, n.z - s.wz, n.size * (0.3 + 0.7 * r), Qs, 2.2 * Math.min(1, r * 1.5), 3, 0);
        }
        return (
          y.length > 220 && y.splice(0, y.length - 220),
          o.setDrawRange(0, _ * 6),
          (p.needsUpdate = !0),
          (m.needsUpdate = !0),
          (h.needsUpdate = !0),
          l
        );
      },
    };
  return x;
}

export { yc };
