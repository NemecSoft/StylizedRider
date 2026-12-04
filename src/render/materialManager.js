/**
 * render/materialManager —— 材质生成管理器。
 *
 * 它不创建 WebGLMaterial，也不写 shader；shader 的共享 uniform 仍然由
 * lib/core.js 的 STYLE 统一管理。这里只做一件事：
 *
 *   风格编号 → 一套“几何顶点该带什么材质意图”的表
 *
 * 模型生成管理器拿这张表给 MeshBuilder.color()/data() 喂颜色和 surface kind，
 * 给 GlowQuads.add() 喂颜色和是否发光。这样新风格不用在世界生成代码里散 if。
 */
import { Surface } from "../lib/mesh.js";

/** sRGB 十六进制转线性 RGB，和 kitlib 的 U() 行为一致。 */
function srgbToLinear(hex) {
  const f = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [
    f(((hex >> 16) & 255) / 255),
    f(((hex >> 8) & 255) / 255),
    f((hex & 255) / 255),
  ];
}

/**
 * 三套水墨配色。角色名故意和房屋/街道几何对上：
 * wall 墙 / wood 木构 / roof 瓦 / ridge 正脊 / plinth 台基 /
 * window 窗纸 / lantern 灯笼 / street 铺地 / seam 缝 / moss 苔痕
 */
const TOWN_PALETTES = {
  // ①彩墨写意：粉墙黛瓦、暖木、朱砂灯、暖赭石板
  1: {
    wall: 0xf2ede1,
    wood: 0x6b4a32,
    roof: 0x354552,
    ridge: 0x4b4b45,
    plinth: 0x92806b,
    window: 0xffd98a,
    lantern: 0xff4b2e,
    street: 0xc98e5e,
    seam: 0x4a4038,
    moss: 0x5d7350,
    glow: true,
  },
  // ②卷轴淡墨：米黄宣纸、焦墨勾线、淡墨石板，几乎无光
  2: {
    wall: 0xece7d6,
    wood: 0x4a4136,
    roof: 0x2f3231,
    ridge: 0x242625,
    plinth: 0x8b8a7d,
    window: 0xd9d3bc,
    lantern: 0x8a4a3a,
    street: 0xb9b4a0,
    seam: 0x494a45,
    moss: 0x6b725f,
    glow: false,
  },
  // ③千里江山：石青石绿瓦、赭石台基、朱红木构、描金正脊
  3: {
    wall: 0xf4e8c8,
    wood: 0x9b3f25,
    roof: 0x2f7d71,
    ridge: 0xe8b84b,
    plinth: 0xb08a5b,
    window: 0xffd67a,
    lantern: 0xffb64a,
    street: 0x4e7fa3,
    seam: 0xd6a93f,
    moss: 0x3e8a63,
    glow: true,
  },
};

/** 每个角色用哪一类原作 surface kind —— 不新增 kind，笔触系统照旧工作。 */
const ROLE_KIND = {
  wall: Surface.WALL,
  wood: Surface.PLAIN,
  roof: Surface.ROOF,
  ridge: Surface.PLAIN,
  plinth: Surface.STONE,
  window: Surface.GLOW,
  lantern: Surface.GLOW,
  street: Surface.PAVING,
  seam: Surface.PLAIN,
  moss: Surface.GRASS,
};

/** 笔触参数 p1/p2 的微调，全部是 [PLACEHOLDER · 靠截图验证] */
const ROLE_PARAMS = {
  wall: [0.1, 0],
  wood: [0.6, 0],
  roof: [2.4, 0],
  ridge: [0.2, 0],
  plinth: [0.4, 0],
  window: [0, 0.15],
  lantern: [0, 0.8],
  street: [1.2, 0],
  seam: [0.3, 0],
  moss: [0.8, 0],
};

const CACHE = {};

/**
 * 取一套风格材质。mode=0 返回 null，调用方应走原逻辑。
 * 返回值 { role: { color, kind, p1, p2, glow } }，颜色是线性 RGB。
 */
export function getTownPalette(mode) {
  if (!mode || !TOWN_PALETTES[mode]) return null;
  if (CACHE[mode]) return CACHE[mode];
  const src = TOWN_PALETTES[mode];
  const out = {};
  for (const role of Object.keys(ROLE_KIND)) {
    const params = ROLE_PARAMS[role];
    out[role] = {
      color: srgbToLinear(src[role]),
      kind: ROLE_KIND[role],
      p1: params[0],
      p2: params[1],
      // 卷轴淡墨全局不发光；其他风格只有窗纸和灯笼发光
      glow: src.glow && (role === "window" || role === "lantern"),
    };
  }
  // ink2 的窗纸改成普通面，避免宣纸长卷里冒出彩窗
  if (mode === 2) out.window.kind = Surface.PLAIN;
  CACHE[mode] = out;
  return out;
}
