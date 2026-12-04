/**
 * world/modelManager —— 模型生成管理器。
 *
 * 职责：风格编号 → 房屋/街道几何构造器的路由表。
 * 它不读 URL（由 core.js 的 applyStyle 读），不碰 shader uniform，
 * 也不自己挑颜色（由 render/materialManager.js 给）。世界生成代码只调用本文件一次。
 *
 * 返回值是 boolean：true = 本管理器已接管，调用方立刻 return；
 * false = 原作逻辑兜底。orig/cel 永远走 false，保证 1:1 复刻不破。
 */
import { STYLE_SIGNAL } from "../lib/style-signal.js";
import { getTownPalette } from "../render/materialManager.js";

function setMat(b, palette, role, seed) {
  const m = palette[role];
  b.color(m.color).data(m.kind, seed, m.p1, m.p2);
  return m;
}

/** 某个立面取可变轴范围：N/S 沿 x，E/W 沿 z。 */
function faceSpan(h, face) {
  return face === "N" || face === "S" ? [h.x0, h.x1] : [h.z0, h.z1];
}

/** 在指定立面贴一个矩形；a0/a1 是沿可变轴的世界坐标。 */
function faceRectAbs(b, h, face, a0, a1, y0, y1, off = 0.06) {
  const { x0, x1, z0, z1 } = h;
  let p0, p1, p2, p3;
  if (face === "N") {
    p0 = b.p(a0, y0, z0 - off);
    p1 = b.p(a1, y0, z0 - off);
    p2 = b.p(a1, y1, z0 - off);
    p3 = b.p(a0, y1, z0 - off);
  } else if (face === "S") {
    p0 = b.p(a1, y0, z1 + off);
    p1 = b.p(a0, y0, z1 + off);
    p2 = b.p(a0, y1, z1 + off);
    p3 = b.p(a1, y1, z1 + off);
  } else if (face === "E") {
    p0 = b.p(x1 + off, y0, a0);
    p1 = b.p(x1 + off, y0, a1);
    p2 = b.p(x1 + off, y1, a1);
    p3 = b.p(x1 + off, y1, a0);
  } else {
    p0 = b.p(x0 - off, y0, a1);
    p1 = b.p(x0 - off, y0, a0);
    p2 = b.p(x0 - off, y1, a0);
    p3 = b.p(x0 - off, y1, a1);
  }
  b.quad(p0, p1, p2, p3, a0, y0, a1, y1);
}

/** 指定立面的世界坐标（放灯笼用）。 */
function facePoint(h, face, a, y, off = 0.65) {
  if (face === "N") return [a, y, h.z0 - off];
  if (face === "S") return [a, y, h.z1 + off];
  if (face === "E") return [h.x1 + off, y, a];
  return [h.x0 - off, y, a];
}

/** 中国式四坡顶：檐口外挑，四角上翘，正脊独立着色。 */
function chineseRoof(b, h, palette, seed, mode) {
  const ext = mode === 2 ? 0.55 : 0.9; // 卷轴淡墨收一点，别太张扬
  const curl = mode === 2 ? 0.16 : 0.36;
  const eaveY = h.baseY + h.eave;
  const ridgeY = eaveY + h.rise * (mode === 2 ? 0.92 : 1.12);
  const x0 = h.x0 - ext;
  const x1 = h.x1 + ext;
  const z0 = h.z0 - ext;
  const z1 = h.z1 + ext;
  const xm = (x0 + x1) / 2;
  const zm = (z0 + z1) / 2;

  setMat(b, palette, "roof", seed);
  if ((h.ridge || "x") === "x") {
    const a = b.p(x0, ridgeY, zm);
    const m = b.p(xm, ridgeY, zm);
    const c = b.p(x1, ridgeY, zm);
    const sL = b.p(x0, eaveY + curl, z0);
    const sM = b.p(xm, eaveY, z0);
    const sR = b.p(x1, eaveY + curl, z0);
    const nL = b.p(x0, eaveY + curl, z1);
    const nM = b.p(xm, eaveY, z1);
    const nR = b.p(x1, eaveY + curl, z1);
    b.quad(a, m, sM, sL, 0, 0, xm - x0, ridgeY - eaveY);
    b.quad(m, c, sR, sM, 0, 0, x1 - xm, ridgeY - eaveY);
    b.quad(m, a, nL, nM, 0, 0, xm - x0, ridgeY - eaveY);
    b.quad(c, m, nM, nR, 0, 0, x1 - xm, ridgeY - eaveY);

    setMat(b, palette, "wall", seed + 1);
    b.tri(b.p(x0, eaveY, z0), b.p(x0, eaveY, z1), b.p(x0, ridgeY, zm), 0, 0, z1 - z0, 0, zm - z0, ridgeY - eaveY);
    b.tri(b.p(x1, eaveY, z1), b.p(x1, eaveY, z0), b.p(x1, ridgeY, zm), 0, 0, z1 - z0, 0, zm - z0, ridgeY - eaveY);
    setMat(b, palette, "ridge", seed + 2);
    b.box(x0 - 0.15, x1 + 0.15, zm - 0.13, zm + 0.13, ridgeY, ridgeY + 0.22);
  } else {
    const a = b.p(xm, ridgeY, z0);
    const m = b.p(xm, ridgeY, zm);
    const c = b.p(xm, ridgeY, z1);
    const wL = b.p(x0, eaveY + curl, z0);
    const wM = b.p(x0, eaveY, zm);
    const wR = b.p(x0, eaveY + curl, z1);
    const eL = b.p(x1, eaveY + curl, z0);
    const eM = b.p(x1, eaveY, zm);
    const eR = b.p(x1, eaveY + curl, z1);
    b.quad(m, a, wL, wM, 0, 0, zm - z0, ridgeY - eaveY);
    b.quad(c, m, wM, wR, 0, 0, z1 - zm, ridgeY - eaveY);
    b.quad(a, m, eM, eL, 0, 0, zm - z0, ridgeY - eaveY);
    b.quad(m, c, eR, eM, 0, 0, z1 - zm, ridgeY - eaveY);

    setMat(b, palette, "wall", seed + 1);
    b.tri(b.p(x0, eaveY, z0), b.p(x1, eaveY, z0), b.p(xm, ridgeY, z0), 0, 0, x1 - x0, 0, xm - x0, ridgeY - eaveY);
    b.tri(b.p(x1, eaveY, z1), b.p(x0, eaveY, z1), b.p(xm, ridgeY, z1), 0, 0, x1 - x0, 0, xm - x0, ridgeY - eaveY);
    setMat(b, palette, "ridge", seed + 2);
    b.box(xm - 0.13, xm + 0.13, z0 - 0.15, z1 + 0.15, ridgeY, ridgeY + 0.22);
  }
}

/** 四面立面：檐带 + 格窗；朝街面额外开门和灯笼。 */
function facadeDetails(b, glows, h, palette, seed, mode) {
  const base = h.baseY + 0.2;
  const eave = h.baseY + h.eave;
  const faces = ["N", "S", "E", "W"];

  for (let fi = 0; fi < faces.length; fi++) {
    const face = faces[fi];
    const [a0, a1] = faceSpan(h, face);
    const span = a1 - a0;
    if (span < 2.5) continue;
    const mid = (a0 + a1) / 2;
    const fs = seed + fi * 17;
    const isFront = face === h.face;

    // 檐带：从街上抬头就能看到一条深色瓦檐，不是普罗旺斯红瓦
    setMat(b, palette, "roof", fs);
    faceRectAbs(b, h, face, a0 + 0.05, a1 - 0.05, eave - 0.12, eave + 0.1, 0.15);
    setMat(b, palette, "wood", fs + 1);
    faceRectAbs(b, h, face, a0 + 0.1, a1 - 0.1, eave - 0.42, eave - 0.2, 0.09);

    // 格窗：长墙 3 扇，短墙 2 扇
    const count = span > 9 ? 3 : 2;
    const winW = Math.min(1.5, Math.max(0.8, span / (count * 2.8)));
    const winY0 = base + Math.max(0.65, (eave - base) * 0.4);
    const winY1 = Math.min(eave - 0.55, winY0 + Math.max(0.8, (eave - base) * 0.3));
    if (winY1 - winY0 > 0.45) {
      for (let k = 0; k < count; k++) {
        const c = a0 + (span * (k + 0.5)) / count;
        setMat(b, palette, "wood", fs + 2);
        faceRectAbs(b, h, face, c - winW / 2 - 0.12, c + winW / 2 + 0.12, winY0 - 0.1, winY1 + 0.1, 0.085);
        setMat(b, palette, "window", fs + 3);
        faceRectAbs(b, h, face, c - winW / 2, c + winW / 2, winY0, winY1, 0.11);
        if (mode !== 2) {
          setMat(b, palette, "wood", fs + 4);
          faceRectAbs(b, h, face, c - 0.04, c + 0.04, winY0, winY1, 0.13);
          faceRectAbs(b, h, face, c - winW / 2, c + winW / 2, (winY0 + winY1) / 2 - 0.035, (winY0 + winY1) / 2 + 0.035, 0.13);
        }
      }
    }

    if (!isFront) continue;

    // 朝街面开门和门闩
    const doorW = Math.min(2.1, Math.max(1.3, span * 0.22));
    const doorTop = Math.min(base + 2.45, eave - 0.3);
    setMat(b, palette, "wood", fs + 5);
    faceRectAbs(b, h, face, mid - doorW / 2 - 0.14, mid + doorW / 2 + 0.14, base, doorTop + 0.12, 0.095);
    setMat(b, palette, "wood", fs + 6);
    faceRectAbs(b, h, face, mid - doorW / 2, mid + doorW / 2, base, doorTop, 0.115);
    if (doorTop - base > 1.2) {
      setMat(b, palette, "ridge", fs + 7);
      for (let k = 1; k <= 2; k++) {
        const y = base + ((doorTop - base) * k) / 3;
        faceRectAbs(b, h, face, mid - doorW / 2 + 0.08, mid + doorW / 2 - 0.08, y, y + 0.07, 0.135);
      }
    }

    // 灯笼：卷轴淡墨不发光
    if (palette.lantern.glow && glows) {
      const [lx, ly, lz] = facePoint(h, face, mid + doorW * 0.68, Math.min(eave - 0.35, base + 2.2));
      glows.add(lx, ly, lz, 0.75, palette.lantern.color, mode === 1 ? 1.15 : 0.9, 0, seed);
    }
  }
}

function buildInkHouse(b, glows, h, mode) {
  const palette = getTownPalette(mode);
  if (!palette) return false;
  const seed = Math.floor((h.seed || 0) * 997);
  const base = h.baseY;
  const eaveY = base + h.eave;

  // 台基
  setMat(b, palette, "plinth", seed);
  b.box(h.x0 - 0.16, h.x1 + 0.16, h.z0 - 0.16, h.z1 + 0.16, base - 0.4, base + 0.24, false);

  // 墙身
  setMat(b, palette, "wall", seed + 1);
  b.box(h.x0, h.x1, h.z0, h.z1, base + 0.2, eaveY, false);

  // 四角木柱
  setMat(b, palette, "wood", seed + 2);
  const t = 0.18;
  for (const x of [h.x0, h.x1 - t]) {
    for (const z of [h.z0, h.z1 - t]) {
      b.box(x, x + t, z, z + t, base + 0.18, eaveY - 0.04, false);
    }
  }

  chineseRoof(b, h, palette, seed, mode);
  facadeDetails(b, glows, h, palette, seed, mode);
  return true;
}

function thinRect(b, x0, x1, z0, z1, y) {
  b.quad(b.p(x0, y, z0), b.p(x1, y, z0), b.p(x1, y, z1), b.p(x0, y, z1), x0, z0, x1, z1);
}

/** 贴地铺装装饰：不改街道拓扑，只加一层可见的画意。 */
function buildInkStreet(b, tile, mode) {
  const palette = getTownPalette(mode);
  if (!palette) return false;
  if (tile.kind === "town" || tile.kind === "plaza") return false;
  const x0 = Math.min(tile.x0, tile.x1);
  const x1 = Math.max(tile.x0, tile.x1);
  const z0 = Math.min(tile.z0, tile.z1);
  const z1 = Math.max(tile.z0, tile.z1);
  const dx = x1 - x0;
  const dz = z1 - z0;
  if (dx < 2 || dz < 2) return false;
  const y = (tile.y00 + tile.y10 + tile.y01 + tile.y11) / 4 + 0.07;
  const seed = Math.floor((tile.seed || 0) * 131);
  const alongX = dx >= dz;

  let sx0, sx1, sz0, sz1;
  if (alongX) {
    sx0 = x0 + dx * 0.16;
    sx1 = x1 - dx * 0.16;
    sz0 = (z0 + z1) / 2 - dz * 0.19;
    sz1 = (z0 + z1) / 2 + dz * 0.19;
  } else {
    sx0 = (x0 + x1) / 2 - dx * 0.19;
    sx1 = (x0 + x1) / 2 + dx * 0.19;
    sz0 = z0 + dz * 0.16;
    sz1 = z1 - dz * 0.16;
  }

  setMat(b, palette, "street", seed);
  thinRect(b, sx0, sx1, sz0, sz1, y);

  setMat(b, palette, "seam", seed + 1);
  if (alongX) {
    thinRect(b, sx0, sx1, sz0 - 0.09, sz0 - 0.03, y + 0.012);
    thinRect(b, sx0, sx1, sz1 + 0.03, sz1 + 0.09, y + 0.012);
  } else {
    thinRect(b, sx0 - 0.09, sx0 - 0.03, sz0, sz1, y + 0.012);
    thinRect(b, sx1 + 0.03, sx1 + 0.09, sz0, sz1, y + 0.012);
  }

  if (mode === 3) {
    setMat(b, palette, "moss", seed + 2);
    if (alongX) {
      thinRect(b, sx0, sx1, sz0 - 0.2, sz0 - 0.11, y + 0.008);
      thinRect(b, sx0, sx1, sz1 + 0.11, sz1 + 0.2, y + 0.008);
    } else {
      thinRect(b, sx0 - 0.2, sx0 - 0.11, sz0, sz1, y + 0.008);
      thinRect(b, sx1 + 0.11, sx1 + 0.2, sz0, sz1, y + 0.008);
    }
  }
  return true;
}

/** 模型生成管理器对外唯一入口：房屋。 */
export function buildManagedHouse(builder, glows, house) {
  const mode = STYLE_SIGNAL.inkMode;
  if (!mode || house.church) return false; // 钟楼是玩法地标，保留原几何
  return buildInkHouse(builder, glows, house, mode);
}

/** 模型生成管理器对外唯一入口：街道铺装。 */
export function buildManagedStreetAccent(builder, tile) {
  const mode = STYLE_SIGNAL.inkMode;
  if (!mode) return false;
  return buildInkStreet(builder, tile, mode);
}

/**
 * 近景细节通道：水墨房屋已在 buildManagedHouse 里把门窗/木构/屋顶一次画完，
 * 原作近景通道再叠一遍就是红瓦烟囱雨篷穿帮。这里直接接管（什么都不画）。
 */
export function buildManagedNearHouse(house) {
  const mode = STYLE_SIGNAL.inkMode;
  return !!mode && !house.church;
}
