/**
 * world/chunk —— 城镇是"边骑边长出来"的，这里管按块生成。
 *
 * 世界被切成网格块（chunk），玩家所在块及周围一圈按需生成、走远了回收。
 * 每块的内容：地面高度、街道走向、沿街的联排房屋、路灯、篱笆、广场铺装。
 * 具体的房屋/屋顶/烟囱是 world/kitlib.js 里的手艺，这里只负责"在哪一块、放什么"。
 *
 * 生成是确定性的：同一个格子无论生成多少次，结果完全一样（靠 hash3 + 坐标）。
 * 所以回收再生成不会出现"房子换了个样子"。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 15376–15762 行（已把 three 的压缩名还原）。
 */


import { Group, Mesh, Vector3 } from "../../vendor/three.module.js";
import { warpX, warpZ } from "../lib/warp.js";
import { GlowQuads, MeshBuilder, Surface } from "../lib/mesh.js";
import { $ as e, Ct as c, F as h, G as v, I as w, L as M, M as ne, N as ie, P as I, R as pe, V as we, W as De, _ as Fe, at as ze, b as Be, g as qe, it as nt, j as rt, ot as _t, v as Ft, y as Ht, z as Kt } from "../world/kitlib.js";
import { vo } from "../boot/env.js";

var bo = 2,
  xo = vo.small ? 135 : 195,
  So = xo + 80,
  Co = class {
    constructor(e, t, n, r) {
      (this.scene = e),
        (this.paintMat = t),
        (this.glowMat = n),
        (this.walkerMat = r),
        (this.W = new Ft(16384)),
        (this.chunks = new Map()),
        (this.queue = []),
        (this.job = null),
        (this.B = new MeshBuilder(4e4)),
        (this.A = new MeshBuilder(16384)),
        (this.N = new MeshBuilder(65536)),
        (this.G = new GlowQuads(1024)),
        (this.nearQueue = []),
        (this.njob = null),
        (this.nearAt = { x: 1e9, z: 1e9 }),
        (this.nearDirty = !1),
        (this.group = new Group()),
        e.add(this.group),
        (this.focus = { ci: 1e9, cj: 1e9 }),
        (this.built = 0),
        (this.cool = 0),
        (this.heapCool = 0),
        (this._v = new Vector3()),
        (this._c = new Vector3());
    }
    chunkCentre(e, t) {
      return [(ze(e * bo) + ze(e * bo + bo)) / 2, (_t(t * bo) + _t(t * bo + bo)) / 2];
    }
    collectLamps(e, t, n, r) {
      let i = e * bo,
        a = t * bo,
        o = [],
        s = (e, t) => o.push({ wx: warpX(e.x, e.z) - n, wy: e.y, wz: warpZ(e.x, e.z) - r, power: t }),
        c = (e) => {
          for (let t of e.lamps) s(t, 1);
          if (e.arch) {
            let t = (e.arch.a0 + e.arch.a1) / 2;
            s(
              e.axis === `x`
                ? { x: e.c, z: t, y: e.arch.under + 0.35 }
                : { x: t, z: e.c, y: e.arch.under + 0.35 },
              0.9,
            );
          }
        };
      for (let e = i; e <= i + bo; e++) for (let t = a - 1; t <= a + bo; t++) c(v(`x`, e, t));
      for (let e = a; e <= a + bo; e++) for (let t = i - 1; t <= i + bo; t++) c(v(`z`, t, e));
      for (let e = i - 1; e <= i + bo; e++)
        for (let t = a - 1; t <= a + bo; t++) for (let n of De(e, t).lamps) s(n, n.power ?? 1.1);
      return o;
    }
    startJob(e, t) {
      let [n, r] = this.chunkCentre(e, t),
        i = warpX(n, r),
        a = warpZ(n, r);
      this.B.reset(i, a, n, r), this.A.reset(i, a, n, r), this.G.reset(i, a);
      let o = this.collectLamps(e, t, i, a);
      this.B.setLamps(o),
        this.A.setLamps(o),
        (this.job = { ci: e, cj: t, ox: i, oz: a, gx: n, gz: r, step: 0, lamps: o });
    }
    stepJob() {
      let e = this.job,
        t = this.B,
        n = this.G,
        r = e.step++;
      if (r < 4) {
        let i = e.ci * bo + (r % bo),
          a = e.cj * bo + Math.floor(r / bo),
          o = De(i, a);
        for (let e of o.houses) h(this.A, n, e, o);
        ne(this.A, n, o), I(t, n, o);
        for (let e of o.trees) Kt(t, e, o);
        for (let e of o.lamps) w(t, n, e, null);
        M(t, n, o);
        for (let e of [v(`x`, i, a), v(`z`, i, a)]) {
          for (let r of e.lamps) w(t, n, r, e);
          rt(t, n, e), pe(n, e);
        }
        return ie(t, i, a), !1;
      }
      let i = this.solid(t, e.ox, e.oz),
        a = this.A.nv > 0 ? this.solid(this.A, e.ox, e.oz) : null,
        o = null;
      n.n > 0 &&
        ((o = new Mesh(n.build(), this.glowMat)),
        o.position.copy(i.position),
        (o.frustumCulled = !0),
        (o.matrixAutoUpdate = !1),
        o.updateMatrix(),
        (o.renderOrder = 60));
      let s = {
        ci: e.ci,
        cj: e.cj,
        x: e.ox,
        z: e.oz,
        gx: e.gx,
        gz: e.gz,
        paint: i,
        arch: a,
        glow: o,
        folk: null,
        near: [],
        nearReady: !1,
        lamps: e.lamps,
        y: (t.minY + t.maxY) / 2,
      };
      return (
        this.group.add(i),
        a && this.group.add(a),
        (this.nearDirty = !0),
        o && this.group.add(o),
        this.chunks.set(e.ci * 65536 + e.cj, s),
        (this.job = null),
        this.built++,
        !0
      );
    }
    solid(e, t, n) {
      let r = new Mesh(e.build(), this.paintMat);
      return (
        r.position.set(t, 0, n),
        (r.frustumCulled = !0),
        (r.matrixAutoUpdate = !1),
        r.updateMatrix(),
        r.layers.enable(1),
        r
      );
    }
    dropNear(e) {
      for (let t of e.near) this.group.remove(t), t.geometry.dispose();
      (e.folk &&= (this.group.remove(e.folk), e.folk.geometry.dispose(), null)),
        (e.people = null),
        (e.near = []),
        (e.nearReady = !1),
        this.njob && this.njob.chunk === e && (this.njob = null);
    }
    updateNear(e, t) {
      let n = [];
      for (let r of this.chunks.values()) {
        let i = Math.hypot(r.gx - e, r.gz - t);
        i < xo
          ? !r.nearReady && !(this.njob && this.njob.chunk === r) && n.push({ c: r, d: i })
          : i > So &&
            (r.nearReady || r.near.length || (this.njob && this.njob.chunk === r)) &&
            this.dropNear(r);
      }
      n.sort((e, t) => e.d - t.d), (this.nearQueue = n.map((e) => e.c));
    }
    stepNear(e) {
      let t = this.njob,
        n = this.N,
        r = this.W,
        i = t.chunk;
      // 收尾：四格都铺完，只剩"把这一格并成一个 mesh"。合成本身可能吃掉几十毫秒，
      // 所以让它单独占一帧的头一段，而不是接在别的活儿后面硬挤。
      if (t.k >= 4) {
        if (r.nv > 0) {
          let e = new Mesh(r.build(), this.walkerMat);
          e.position.set(i.x, 0, i.z),
            (e.frustumCulled = !0),
            (e.matrixAutoUpdate = !1),
            e.updateMatrix(),
            (i.folk = e),
            this.group.add(e);
        }
        (i.people = r.census || []), (r.census = null), (i.nearReady = !0), (this.njob = null);
        return;
      }
      if (t.k === 0 && t.fresh) {
        r.reset(i.x, i.z, i.gx, i.gz), r.setLamps(i.lamps), (r.census = []);
        n.reset(i.x, i.z, i.gx, i.gz), n.setLamps(i.lamps), (t.fresh = !1);
      }
      let a = i.ci * bo + (t.k % bo),
        o = i.cj * bo + Math.floor(t.k / bo),
        s = De(a, o);
      if (!t.ph) {
        for (; t.hi < s.houses.length; ) if ((Fe(n, s.houses[t.hi++], s), performance.now() > e)) return;
        qe(n, s), we(n, s), (t.ph = 1);
      }
      if (performance.now() > e) return;
      // 送进光栅器的这组动作必须一次做完：中途被打断重来一次就多一块网格，
      // 堆积起来会把帧时间和内存同时拖垮（曾经就是这么炸的）。
      if (!t.sd) {
        if (n.nv > 0) {
          let e = this.solid(n, i.x, i.z);
          (e.visible = !1), i.near.push(e), this.group.add(e);
        }
        for (let e of [v(`x`, a, o), v(`z`, a, o)]) Be(r, e);
        t.sd = 1;
      }
      if (performance.now() > e) return;
      Ht(r, s), t.k++, (t.hi = 0), (t.ph = 0), (t.sd = 0), (t.fresh = !0);
    }
    retarget(t, n) {
      (this.nearDirty || Math.hypot(t - this.nearAt.x, n - this.nearAt.z) > 14) &&
        ((this.nearAt.x = t), (this.nearAt.z = n), (this.nearDirty = !1), this.updateNear(t, n));
      let r = Math.floor(e(t) / bo),
        i = Math.floor(nt(n) / bo);
      if (r === this.focus.ci && i === this.focus.cj) return;
      this.focus = { ci: r, cj: i };
      let a = Math.ceil((c.viewRadius + 60) / (c.pitch * bo)) + 1,
        o = [],
        s = new Set(),
        l = c.viewRadius + c.pitch * bo * 0.72;
      for (let e = r - a; e <= r + a; e++)
        for (let r = i - a; r <= i + a; r++) {
          let [i, a] = this.chunkCentre(e, r),
            c = Math.hypot(i - t, a - n);
          if (c > l) continue;
          let u = e * 65536 + r;
          s.add(u),
            !this.chunks.has(u) &&
              !(this.job && this.job.ci === e && this.job.cj === r) &&
              o.push({ ci: e, cj: r, d: c });
        }
      o.sort((e, t) => e.d - t.d), (this.queue = o);
      for (let [e, r] of this.chunks) {
        if (s.has(e)) continue;
        let [i, a] = this.chunkCentre(r.ci, r.cj);
        Math.hypot(i - t, a - n) < l + 150 ||
          (this.group.remove(r.paint),
          r.paint.geometry.dispose(),
          r.arch && (this.group.remove(r.arch), r.arch.geometry.dispose()),
          this.dropNear(r),
          r.glow && (this.group.remove(r.glow), r.glow.geometry.dispose()),
          this.chunks.delete(e));
      }
    }
    work(e) {
      // 上一帧建块超了预算（一块 12~25 MB 的几何 + 一次显存上传）就空一帧：
      // 连着建会把"单次卡顿"叠成"连续卡顿风暴"——用户说的"一卡一卡、一会又好了"。
      if (this.cool > 0) return (this.cool--, (this.lastSplit = [0, 0]));
      // 堆已经很高时先停手：让 V8 自己回收，比继续往里塞 400 MB 的 Float32Array
      // 触发一次 major GC（50~100 ms 全线程停顿）划算。最多连停 3 帧——
      // 加载阶段的 while(pending>0) 循环就靠这个上限保证一定会往前走，不会卡死。
      try {
        const mem = performance.memory;
        if (mem && mem.usedJSHeapSize > 800 * 1048576 && this.pending > 0 && this.heapCool < 3) {
          this.heapCool++;
          this.lastSplit = [-1, -1];
          return;
        }
      } catch {}
      this.heapCool = 0;
      let t = performance.now() + e,
        a0 = performance.now();
      // 先铺"眼皮底下的房子"（近景），再铺远处的画布：反过来会让远景吃掉全部预算，
      // 近景越堆越多，最后一次性砸下来变成可见的大卡顿。
      for (let e = 0; e < 2 && performance.now() < t - 1.2; e++) {
        if (!this.njob) {
          let e = this.nearQueue.shift();
          if (!e) break;
          if (e.nearReady || this.chunks.get(e.ci * 65536 + e.cj) !== e) continue;
          this.njob = { chunk: e, k: 0, hi: 0, ph: 0, sd: 0, fresh: !0 };
        }
        this.stepNear(t);
      }
      let n0 = performance.now();
      do {
        if (!this.job) {
          let e = this.queue.shift();
          if (!e) break;
          if (this.chunks.has(e.ci * 65536 + e.cj)) continue;
          this.startJob(e.ci, e.cj);
        }
        // 一帧最多提交一块：一块就是 12~25MB 的几何 + 一次显存上传，
        // 同一帧连交两三块，卡顿会从"50ms 一下"变成"100ms 一大下"。
        if (this.stepJob()) break;
      } while (performance.now() < t);
      // 分段耗时留给卡顿取证：知道是近景合并还是远景画布在花时间。
      this.lastSplit = [+(n0 - a0).toFixed(2), +(performance.now() - n0).toFixed(2)];
      // 预算 3.5 ms 却干了 12 ms 以上：说明撞上了一个不可分割的大步骤，下一帧让路。
      if (performance.now() - a0 > e + 8) this.cool = 2;
    }
    get pending() {
      return this.queue.length + +!!this.job + this.nearQueue.length + +!!this.njob;
    }
    cull(e) {
      let t = e.getWorldDirection(this._v),
        n = Math.hypot(t.x, t.z),
        r = n < 0.5,
        i = t.x / (n || 1),
        a = t.z / (n || 1),
        o = c.pitch * bo * 0.8,
        s = !r,
        l = 1;
      for (let t = 0; s && t < 4; t++) {
        let n = this._c
            .set(t & 1 ? 1 : -1, t & 2 ? 1 : -1, 0.5)
            .applyMatrix4(e.projectionMatrixInverse)
            .transformDirection(e.matrixWorld),
          r = Math.hypot(n.x, n.z),
          o = r > 1e-4 ? (n.x * i + n.z * a) / r : 0;
        o < 0.2 ? (s = !1) : o < l && (l = o);
      }
      let u = Math.sqrt(Math.max(0, 1 - l * l));
      for (let t of this.chunks.values()) {
        let n = t.x - e.position.x,
          c = t.z - e.position.z,
          d = n * i + c * a,
          f = r || d > -o;
        f && s && Math.abs(n * a - c * i) * l - d * u > o && (f = !1),
          (t.paint.visible = f),
          t.arch && (t.arch.visible = f && !t.nearReady);
        for (let e = 0; e < t.near.length; e++) t.near[e].visible = f && t.nearReady;
        t.glow && (t.glow.visible = f), t.folk && (t.folk.visible = f);
      }
    }
    personAt(e, t, n) {
      this.held && this.held.p === e && (t = this.held.t);
      let r = 0;
      if (e.mode === 1) {
        let n = Math.max(Math.hypot(e.bx - e.ax, e.bz - e.az), 0.001) / Math.max(e.speed, 0.05),
          i = e.p1,
          a = Math.abs(e.p2),
          o = 2 * n + i + a,
          s = t / o + e.phase,
          c = (s - Math.floor(s)) * o;
        r = c < n ? c / n : c < n + i ? 1 : c < 2 * n + i ? 1 - (c - n - i) / n : 0;
      }
      return (
        (n.x = e.ax + (e.bx - e.ax) * r),
        (n.y = e.ay + (e.by - e.ay) * r),
        (n.z = e.az + (e.bz - e.az) * r),
        n
      );
    }
    hold(e, t) {
      this.held = e ? { p: e, t } : null;
      let n = this.walkerMat.uniforms.uHold.value;
      e && ((n.x !== e.ax || n.y !== e.az) && (n.w = 0), (n.x = e.ax), (n.y = e.az), (n.z = t));
    }
    easeHold(e) {
      let t = this.walkerMat.uniforms.uHold.value,
        n = +!!this.held;
      (t.w += (n - t.w) * (1 - Math.exp(-(n ? 5 : 3.5) * e))), !n && t.w < 0.012 && (t.w = 0);
    }
    personNear(e, t, n, r, i, a = null) {
      let o = null,
        s = r,
        c = (this._at ||= { x: 0, y: 0, z: 0 });
      for (let l of this.chunks.values())
        if (!(!l.people || Math.hypot(l.x - e, l.z - t) > 140))
          for (let u = 0; u < l.people.length; u++) {
            let d = l.people[u];
            if (
              !d.kind ||
              d.kind === `boy` ||
              d.kind === `girl` ||
              d.mode === 4 ||
              d.mode === 9 ||
              (this.personAt(d, i, c), Math.abs(c.y - n) > 2.5)
            )
              continue;
            let f = Math.hypot(c.x - e, c.z - t);
            if (f >= r) continue;
            let p = `${l.ci}:${l.cj}:${u}`;
            (!a || a(p, c, f)) && f < s && ((s = f), (o = { p: d, cid: p, d: f }));
          }
      return o;
    }
    nearestLamp(t, n, r) {
      let i = e(t),
        a = nt(n),
        o = null,
        s = 784,
        c = (e) => {
          let r = (e.x - t) * (e.x - t) + (e.z - n) * (e.z - n);
          r < s && ((s = r), (o = e));
        };
      for (let e = i; e <= i + 1; e++) for (let t of v(`x`, e, a).lamps) c(t);
      for (let e = a; e <= a + 1; e++) for (let t of v(`z`, i, e).lamps) c(t);
      for (let e of De(i, a).lamps) c(e);
      return o ? (r.set(warpX(o.x, o.z), o.y, warpZ(o.x, o.z), 1), r) : (r.set(0, -999, 0, 0), r);
    }
  },
  wo = (e) => (e <= 0.04045 ? e / 12.92 : ((e + 0.055) / 1.055) ** 2.4),
  To = (e) => [wo(((e >> 16) & 255) / 255), wo(((e >> 8) & 255) / 255), wo((e & 255) / 255)],
  J = {
    frame: To(1845842),
    tire: To(1053468),
    rim: To(9214648),
    metal: To(10134710),
    saddle: To(3810326),
    smock: To(3103936),
    smockLight: To(6129372),
    smockDark: To(2047884),
    trousers: To(10122294),
    skin: To(14855042),
    skinShade: To(13208166),
    eye: To(1710626),
    eyeWhite: To(14275782),
    iris: To(4157306),
    hat: To(15582546),
    hatShade: To(13081140),
    band: To(2371674),
    boot: To(3810324),
    hair: To(12870186),
    leather: To(8014372),
    leatherDark: To(4860948),
    scarf: To(14699052),
    wicker: To(12093770),
    petal: To(15909424),
    seed: To(4860944),
    stem: To(4090410),
    feather: To(16054015),
    featherGold: To(16770720),
    featherBlue: To(12112127),
  },
  Eo = J,
  Do = 0.35,
  Oo = [-0.52, Do],
  ko = [0.56, Do],
  Ao = [0, 0.3],
  jo = [-0.19, 0.87],
  Mo = [0.38, 0.91],
  No = [0.43, 0.66],
  Po = 0.17,
  Fo = 0.13,
  Io = [-0.17, 0.985],
  Lo = 0.44,
  Ro = 0.47,
  zo = [Mo[0] - 0.075, Mo[1] + 0.135, 0.285],
  Bo = (e, t, n, r = 1) => e.color(t).data(Surface.FIGURE, n, r, 0);

export { bo, xo, So, Co, wo, To, J, Eo, Do, Oo, ko, Ao, jo, Mo, No, Po, Fo, Io, Lo, Ro, zo, Bo };
