/**
 * mesh —— 几何累积器（MeshBuilder）。
 *
 * 原作 kit 里的 `to` / 导出名 `J`（index 侧别名 `D`）。整个游戏**没有一个建模文件**，
 * 房子、树、人、自行车、地面全部由这个类一顶点一顶点吐出来。
 *
 * 为什么这么干：所有表面共用同一个笔触着色器，靠顶点属性里的
 * `aData = (surfaceKind, seed, param1, param2)` 决定这一笔长什么样。
 * 也就是说「造型」和「画法」在这里是同一件事——顶点自带它的画法标记。
 *
 * 顶点格式（7 个属性，与 shaders/brush.* 严格对应，改这里必须改那边）：
 *   position  vec3
 *   normal    vec3
 *   color     vec3   线性空间
 *   uv        vec2   米制！笔触密度按米算，不是按 UV 0..1
 *   aData     vec4   (kind, seed, p1, p2)
 *   aLamp     vec4   (x, y, z, power)  最近一盏灯
 *   aLamp2    vec4   (x, y, z, power)  第二近的灯（补光，避免暗面死黑）
 *
 * 容量不够会翻倍扩容：世界是流式构建的，单块顶点数事先不知道。
 *
 * 依赖：three（BufferGeometry/BufferAttribute）、lib/warp、lib/mathx。
 */

import { BufferGeometry, BufferAttribute } from "../../vendor/three.module.js";
import { warpX, warpZ } from "./warp.js";

/**
 * 表面种类。数值直接进 GLSL 的 if-else 链（shaders/brush.frag.js），
 * **改数值等于改画法**，不要重排。
 * 原作 kit 里的 `H`（index 侧别名 `Ae`）。
 */
export const Surface = {
  PLAIN: 0, // 通用
  WALL: 1, // 灰泥/涂料墙
  ROOF: 2, // 瓦
  COBBLE: 3, // 卵石路
  DIRT: 4, // 土路
  GRASS: 5, // 草
  WHEAT: 6, // 麦
  PAVING: 7, // 石板铺装
  CYPRESS: 8, // 柏树（短促的火焰状笔触）
  LEAF: 9, // 阔叶
  GLOW: 10, // 自发光（窗、灯罩）
  STONE: 11, // 石砌
  CLOTH: 12, // 布（帆布、遮阳篷）
  GARDEN: 13, // 菜园/花圃
  FIGURE: 14, // 人（细腻、顺形体、月光勾边）
  WATER: 19, // 水
  ROAD: 20, // 主路面
};

/** 4096 米一格：点坐标是相对这个网格取整的，用于 chunk 局部化。原作 `eo`。 */
const GRID = 4096;

export class MeshBuilder {
  constructor(vcap = 32768) {
    this.vcap = vcap;
    this.icap = vcap * 2;
    this.alloc();

    // 控制点池：p() 写入、quad()/tri() 读出来。256 个环形，够一个几何原语用。
    this.pts = new Float64Array(768);
    this.pi = 0;

    this.ox = 0; // 原点偏移（世界坐标 → 本地坐标）
    this.oz = 0;

    this.r = 1; // 当前颜色（线性）
    this.g = 1;
    this.b = 1;

    this.kind = 0; // aData
    this.seed = 0;
    this.p1 = 0;
    this.p2 = 0;

    // 灯光：顶点发出时把「最近/次近」两盏灯的坐标写进属性，
    // 片元着色器据此算局部光照。这样一盏灯能照亮它周围的所有笔触，
    // 而不需要真的做光照贴图或实时阴影。
    this.lx = 0;
    this.ly = -999;
    this.lz = 0;
    this.li = 0;
    this.mx = 0;
    this.my = -999;
    this.mz = 0;
    this.mi = 0;
    this.lamps = null;

    this.reset(0, 0, 0, 0);
  }

  alloc() {
    this.pos = new Float32Array(this.vcap * 3);
    this.nrm = new Float32Array(this.vcap * 3);
    this.col = new Float32Array(this.vcap * 3);
    this.uv = new Float32Array(this.vcap * 2);
    this.dat = new Float32Array(this.vcap * 4);
    this.lmp = new Float32Array(this.vcap * 4);
    this.lmp2 = new Float32Array(this.vcap * 4);
    this.idx = new Uint32Array(this.icap);
  }

  growV() {
    const dbl = (a) => {
      const n = new Float32Array(a.length * 2);
      n.set(a);
      return n;
    };
    this.vcap *= 2;
    this.pos = dbl(this.pos);
    this.nrm = dbl(this.nrm);
    this.col = dbl(this.col);
    this.uv = dbl(this.uv);
    this.dat = dbl(this.dat);
    this.lmp = dbl(this.lmp);
    this.lmp2 = dbl(this.lmp2);
  }

  growI() {
    this.icap *= 2;
    const n = new Uint32Array(this.icap);
    n.set(this.idx);
    this.idx = n;
  }

  /** 重开一块。ox/oz 是本块原点，ux/uz 是 4096 对齐的网格原点（给 gu/gv 用）。 */
  reset(ox, oz, ux, uz) {
    this.nv = 0;
    this.ni = 0;
    this.ox = ox;
    this.oz = oz;
    this.ux = Math.floor((ux + GRID / 2) / GRID) * GRID;
    this.uz = Math.floor((uz + GRID / 2) / GRID) * GRID;
    this.minY = Infinity;
    this.maxY = -Infinity;
    this.lamps = null;
  }

  /** 设颜色（线性 RGB 数组），mul 是整体提亮/压暗。 */
  color(rgb, mul = 1) {
    this.r = rgb[0] * mul;
    this.g = rgb[1] * mul;
    this.b = rgb[2] * mul;
    return this;
  }

  rgb(r, g, b) {
    this.r = r;
    this.g = g;
    this.b = b;
    return this;
  }

  /** 设表面标记。seed 影响笔触抖动，p1/p2 的含义随 kind 变（粗糙度/透光/……）。 */
  data(kind, seed = 0, p1 = 0, p2 = 0) {
    this.kind = kind;
    this.seed = seed;
    this.p1 = p1;
    this.p2 = p2;
    return this;
  }

  /** 这一批顶点不参与灯光（铁件、剪影、纯发光体）。 */
  noLamp() {
    this.li = 0;
    this.ly = -999;
    this.mi = 0;
    this.my = -999;
    return this;
  }

  setLamps(list) {
    this.lamps = list;
  }

  /**
   * 给一个顶点挑最近的两盏灯。距离用 (dx² + dy²/2 + dz²)：
   * y 方向压一半权重，等于说「同一层楼的灯更容易照到同一层楼的墙」，
   * 上下层之间不会串光。原作就是这个系数，别改。
   */
  lampFor(x, y, z) {
    const list = this.lamps;
    let best = -1;
    let second = -1;
    let bestD = 676; // 26 米以内才算
    let secondD = 676;
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        const dx = l.wx - x;
        const dy = l.wy - y;
        const dz = l.wz - z;
        const d = dx * dx + dy * dy * 0.5 + dz * dz;
        if (d < bestD) {
          secondD = bestD;
          second = best;
          bestD = d;
          best = i;
        } else if (d < secondD) {
          secondD = d;
          second = i;
        }
      }
    }
    if (best < 0) {
      this.li = 0;
      this.ly = -999;
    } else {
      const l = list[best];
      this.lx = l.wx;
      this.ly = l.wy;
      this.lz = l.wz;
      this.li = l.power;
    }
    if (second < 0) {
      this.mi = 0;
      this.my = -999;
    } else {
      const l = list[second];
      this.mx = l.wx;
      this.my = l.wy;
      this.mz = l.wz;
      this.mi = l.power;
    }
  }

  /**
   * 放一个控制点，坐标**先过 warp**（世界坐标）。返回点索引。
   * 这是绝大多数几何该用的：房子、路、树都跟着地形扭曲走。
   */
  p(x, y, z) {
    const i = this.pi;
    this.pi = (this.pi + 1) & 255;
    const k = i * 3;
    this.pts[k] = warpX(x, z) - this.ox;
    this.pts[k + 1] = y;
    this.pts[k + 2] = warpZ(x, z) - this.oz;
    return i;
  }

  /** 放控制点但**不过 warp**（本地/已扭曲坐标）。人物、自行车这类挂在局部坐标系里的东西用。 */
  pl(x, y, z) {
    const i = this.pi;
    this.pi = (this.pi + 1) & 255;
    const k = i * 3;
    this.pts[k] = x;
    this.pts[k + 1] = y;
    this.pts[k + 2] = z;
    return i;
  }

  px(i) {
    return this.pts[i * 3];
  }
  py(i) {
    return this.pts[i * 3 + 1];
  }
  pz(i) {
    return this.pts[i * 3 + 2];
  }

  /** 写一个顶点，返回索引。uv 是米制。shade 是该顶点的明暗乘子（做假 AO/假渐变）。 */
  vert(x, y, z, nx, ny, nz, u, v, shade = 1) {
    if (this.nv >= this.vcap) this.growV();
    const i = this.nv++;
    let k = i * 3;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.nrm[k] = nx;
    this.nrm[k + 1] = ny;
    this.nrm[k + 2] = nz;
    this.col[k] = this.r * shade;
    this.col[k + 1] = this.g * shade;
    this.col[k + 2] = this.b * shade;
    k = i * 2;
    this.uv[k] = u;
    this.uv[k + 1] = v;
    k = i * 4;
    this.dat[k] = this.kind;
    this.dat[k + 1] = this.seed;
    this.dat[k + 2] = this.p1;
    this.dat[k + 3] = this.p2;
    this.lmp[k] = this.lx;
    this.lmp[k + 1] = this.ly;
    this.lmp[k + 2] = this.lz;
    this.lmp[k + 3] = this.li;
    this.lmp2[k] = this.mx;
    this.lmp2[k + 1] = this.my;
    this.lmp2[k + 2] = this.mz;
    this.lmp2[k + 3] = this.mi;
    if (y < this.minY) this.minY = y;
    if (y > this.maxY) this.maxY = y;
    return i;
  }

  tri3(a, b, c) {
    if (this.ni + 3 > this.icap) this.growI();
    this.idx[this.ni++] = a;
    this.idx[this.ni++] = b;
    this.idx[this.ni++] = c;
  }

  /**
   * 四边面：用 4 个控制点铺两个三角形，法线由对角叉积算（平面就够，不做平滑）。
   * (u0,v0) 给 p0，(u1,v1) 给 p2 —— 即 UV 是**对角**给两端，另两个角插值。
   * 最后四个数是每个顶点的明暗乘子，用来在一面墙上做「上亮下暗」。
   */
  quad(p0, p1, p2, p3, u0, v0, u1, v1, s0 = 1, s1 = 1, s2 = 1, s3 = 1) {
    const P = this.pts;
    const ax = P[p0 * 3],
      ay = P[p0 * 3 + 1],
      az = P[p0 * 3 + 2];
    const bx = P[p1 * 3],
      by = P[p1 * 3 + 1],
      bz = P[p1 * 3 + 2];
    const cx = P[p2 * 3],
      cy = P[p2 * 3 + 1],
      cz = P[p2 * 3 + 2];
    const dx = P[p3 * 3],
      dy = P[p3 * 3 + 1],
      dz = P[p3 * 3 + 2];

    const tx = cx - ax,
      ty = cy - ay,
      tz = cz - az;
    const ux = dx - bx,
      uy = dy - by,
      uz = dz - bz;
    let nx = ty * uz - tz * uy;
    let ny = tz * ux - tx * uz;
    let nz = tx * uy - ty * ux;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;

    const i0 = this.vert(ax, ay, az, nx, ny, nz, u0, v0, s0);
    const i1 = this.vert(bx, by, bz, nx, ny, nz, u1, v0, s1);
    const i2 = this.vert(cx, cy, cz, nx, ny, nz, u1, v1, s2);
    const i3 = this.vert(dx, dy, dz, nx, ny, nz, u0, v1, s3);
    this.tri3(i0, i1, i2);
    this.tri3(i0, i2, i3);
  }

  /** quad 的变体：额外给每个顶点写 aData.w（用于逐顶点的透光/自发光权重）。 */
  quadW(p0, p1, p2, p3, u0, v0, u1, v1, s0, s1, s2, s3, w0, w1, w2, w3) {
    const base = this.nv;
    this.quad(p0, p1, p2, p3, u0, v0, u1, v1, s0, s1, s2, s3);
    this.dat[base * 4 + 3] = w0;
    this.dat[(base + 1) * 4 + 3] = w1;
    this.dat[(base + 2) * 4 + 3] = w2;
    this.dat[(base + 3) * 4 + 3] = w3;
  }

  /** 三角面，同样按三点算面法线。 */
  tri(p0, p1, p2, u0, v0, u1, v1, u2, v2, s0 = 1, s1 = 1, s2 = 1) {
    const P = this.pts;
    const ax = P[p0 * 3],
      ay = P[p0 * 3 + 1],
      az = P[p0 * 3 + 2];
    const bx = P[p1 * 3],
      by = P[p1 * 3 + 1],
      bz = P[p1 * 3 + 2];
    const cx = P[p2 * 3],
      cy = P[p2 * 3 + 1],
      cz = P[p2 * 3 + 2];
    const sx = bx - ax,
      sy = by - ay,
      sz = bz - az;
    const tx = cx - ax,
      ty = cy - ay,
      tz = cz - az;
    let nx = sy * tz - sz * ty;
    let ny = sz * tx - sx * tz;
    let nz = sx * ty - sy * tx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const i0 = this.vert(ax, ay, az, nx, ny, nz, u0, v0, s0);
    const i1 = this.vert(bx, by, bz, nx, ny, nz, u1, v1, s1);
    const i2 = this.vert(cx, cy, cz, nx, ny, nz, u2, v2, s2);
    this.tri3(i0, i1, i2);
  }

  /**
   * 轴对齐的盒子，**没有底面**（贴地的盒子看不见底，省 1/6 顶点）。
   * 参数顺序是 (x0,x1, z0,z1, y0,y1) —— 注意 z 和 y 是交叉的，原作如此。
   * top=false 时连顶面也不画（做墙裙、台阶这种贴着别的东西的块）。
   */
  box(x0, x1, z0, z1, y0, y1, top = true) {
    const a = this.p(x0, y0, z0);
    const b = this.p(x1, y0, z0);
    const c = this.p(x1, y0, z1);
    const d = this.p(x0, y0, z1);
    const e = this.p(x0, y1, z0);
    const f = this.p(x1, y1, z0);
    const g = this.p(x1, y1, z1);
    const h = this.p(x0, y1, z1);
    const wx = x1 - x0;
    const wz = z1 - z0;
    const wy = y1 - y0;
    // UV 用真实米数：笔触密度才跟实际尺寸挂钩，大墙不会拉花
    this.quad(a, b, f, e, 0, 0, wx, wy); // -z 面
    this.quad(b, c, g, f, 0, 0, wz, wy); // +x 面
    this.quad(c, d, h, g, 0, 0, wx, wy); // +z 面
    this.quad(d, a, e, h, 0, 0, wz, wy); // -x 面
    if (top) this.quad(e, f, g, h, 0, 0, wx, wz); // 顶面
  }

  /** 世界坐标 → 本块网格内的坐标（给需要按网格取整的地方用）。 */
  gu(x) {
    return x - this.ux;
  }
  gv(z) {
    return z - this.uz;
  }

  /** 吐成 BufferGeometry。顶点数超 65535 就必须用 32 位索引，否则会画错。 */
  build() {
    const g = new BufferGeometry();
    const n = this.nv;
    // 诊断：几何里出现 NaN 一定是调用方漏传了常量（原作不会有）。
    // 整条缓冲扫一遍等于每块多花 3~8ms，平时关掉，只有开 __nrDevCheck 才跑。
    const bad = globalThis.__nrDevCheck
      ? this.pos.subarray(0, n * 3).findIndex((v) => !Number.isFinite(v))
      : -1;
    if (bad >= 0) {
      console.warn(`[MeshBuilder] NaN 顶点 #${bad} 共 ${n} 个顶点 kind=${this.kind} seed=${this.seed}`, new Error().stack.split("\n")[2]);
    }
    g.setAttribute("position", new BufferAttribute(this.pos.slice(0, n * 3), 3));
    g.setAttribute("normal", new BufferAttribute(this.nrm.slice(0, n * 3), 3));
    g.setAttribute("color", new BufferAttribute(this.col.slice(0, n * 3), 3));
    g.setAttribute("uv", new BufferAttribute(this.uv.slice(0, n * 2), 2));
    g.setAttribute("aData", new BufferAttribute(this.dat.slice(0, n * 4), 4));
    g.setAttribute("aLamp", new BufferAttribute(this.lmp.slice(0, n * 4), 4));
    g.setAttribute("aLamp2", new BufferAttribute(this.lmp2.slice(0, n * 4), 4));
    g.setIndex(
      new BufferAttribute(n > 65535 ? this.idx.slice(0, this.ni) : Uint16Array.from(this.idx.subarray(0, this.ni)), 1),
    );
    return g;
  }
}

/**
 * 实例化 quad 池：给「光球、雾团、辉光、飞鸟」这类**永远面向相机的方片**用。
 * 原作 kit 的 `no`。
 *
 * 为什么不用 InstancedMesh：这些方片的大小/颜色/种子每个都不同，
 * 而且要在 CPU 侧跟着移动，直接把四个角写进一个大 buffer 更省事，
 * 一 draw call 画完。
 *
 * 属性（与 shaders/glow.js 对应）：aCorner(vec2)、aGlow(vec4: size, seed, kind, intensity)、color(vec3)。
 */
export class GlowQuads {
  constructor(cap = 2048) {
    this.cap = cap;
    this.pos = new Float32Array(cap * 4 * 3);
    this.corner = new Float32Array(cap * 4 * 2);
    this.glow = new Float32Array(cap * 4 * 4);
    this.col = new Float32Array(cap * 4 * 3);
    this.n = 0;
    this.ox = 0;
    this.oz = 0;
  }

  reset(ox, oz) {
    this.n = 0;
    this.ox = ox;
    this.oz = oz;
  }

  grow() {
    const dbl = (a) => {
      const n = new Float32Array(a.length * 2);
      n.set(a);
      return n;
    };
    this.cap *= 2;
    this.pos = dbl(this.pos);
    this.corner = dbl(this.corner);
    this.glow = dbl(this.glow);
    this.col = dbl(this.col);
  }

  /** 世界坐标放一个（会过 warp）。 */
  add(x, y, z, size, color, intensity, kind = 0, seed = 0) {
    this.addLocal(warpX(x, z) - this.ox, y, warpZ(x, z) - this.oz, size, color, intensity, kind, seed);
  }

  /** 本地坐标放一个（不过 warp）。 */
  addLocal(x, y, z, size, color, intensity, kind = 0, seed = 0) {
    if (this.n >= this.cap) this.grow();
    const i = this.n++;
    for (let c = 0; c < 4; c++) {
      const v = i * 4 + c;
      this.pos[v * 3] = x;
      this.pos[v * 3 + 1] = y;
      this.pos[v * 3 + 2] = z;
      // 四个角：(−1,−1) (1,−1) (1,1) (−1,1)
      this.corner[v * 2] = c === 0 || c === 3 ? -1 : 1;
      this.corner[v * 2 + 1] = c < 2 ? -1 : 1;
      this.glow[v * 4] = size;
      this.glow[v * 4 + 1] = seed;
      this.glow[v * 4 + 2] = kind;
      this.glow[v * 4 + 3] = intensity;
      this.col[v * 3] = color[0];
      this.col[v * 3 + 1] = color[1];
      this.col[v * 3 + 2] = color[2];
    }
  }

  build() {
    const n = this.n;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.pos.slice(0, n * 12), 3));
    g.setAttribute("aCorner", new BufferAttribute(this.corner.slice(0, n * 8), 2));
    g.setAttribute("aGlow", new BufferAttribute(this.glow.slice(0, n * 16), 4));
    g.setAttribute("color", new BufferAttribute(this.col.slice(0, n * 12), 3));
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) {
      const v = i * 4;
      const k = i * 6;
      idx[k] = v;
      idx[k + 1] = v + 1;
      idx[k + 2] = v + 2;
      idx[k + 3] = v;
      idx[k + 4] = v + 2;
      idx[k + 5] = v + 3;
    }
    g.setIndex(new BufferAttribute(idx, 1));
    return g;
  }
}
