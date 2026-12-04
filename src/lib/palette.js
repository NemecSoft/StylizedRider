/**
 * palette —— 全站颜色。
 *
 * 原作 `wo` + `To` + `J`（index 第 15713–15744 行）。
 *
 * 关键点：**颜色在进入渲染管线之前就转成线性空间**（sRGB → linear），
 * three 的 `outputColorSpace = SRGB` 会在最后再转回去。
 * 如果这里不转，所有颜色会偏亮偏灰，笔触的明暗层次全糊在一起——
 * 这是原作画面「有厚度」的第一层原因。
 *
 * 每个颜色都是 `[r,g,b]`（线性，0..1），不是 three 的 Color 对象：
 * 因为 MeshBuilder 要按顶点写进 Float32Array，每帧几十万顶点，
 * 用对象会不断分配垃圾。
 *
 * 依赖：无。
 */

/** 单通道 sRGB → 线性。原作 `wo`，0.04045 是 sRGB 标准的线性段阈值。 */
export const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** 0xRRGGBB → [r,g,b] 线性。原作 `To`。 */
export const hexToLinear = (hex) => [
  srgbToLinear(((hex >> 16) & 255) / 255),
  srgbToLinear(((hex >> 8) & 255) / 255),
  srgbToLinear((hex & 255) / 255),
];

/**
 * 自行车、人物、花篮的调色板。
 * 名字就是原作里画的那件东西；数值是原作手挑的，不要「优化」。
 */
export const PALETTE = {
  frame: hexToLinear(0x1c2a52), // 车架：深靛蓝，夜空里偏冷
  tire: hexToLinear(0x10131c), // 轮胎：几乎黑，但要留着不被剪影吃掉
  rim: hexToLinear(0x8c9db8), // 轮圈/辐条：冷银，月光会沿它跳
  metal: hexToLinear(0x9aa8c6), // 五金：车把、铃、货架
  saddle: hexToLinear(0x3a2a26), // 皮座
  smock: hexToLinear(0x2f5f40), // 骑手的罩衫：墨绿，配黄边
  smockLight: hexToLinear(0x5d8f6c), // 罩衫受光面
  smockDark: hexToLinear(0x1f4030), // 罩衫暗面
  trousers: hexToLinear(0x9a7f56), // 裤子：土黄
  skin: hexToLinear(0xe2b28a),
  skinShade: hexToLinear(0xc98066),
  eye: hexToLinear(0x1a1a1a),
  eyeWhite: hexToLinear(0xd8d2c6),
  iris: hexToLinear(0x3f6f8a),
  hat: hexToLinear(0xedc87a), // 草帽
  hatShade: hexToLinear(0xc79a52),
  band: hexToLinear(0x24303a), // 帽带
  boot: hexToLinear(0x3a2a24),
  hair: hexToLinear(0xc45a2a), // 红发（原作骑手是红发，和夜空对比）
  leather: hexToLinear(0x7a5544),
  leatherDark: hexToLinear(0x4a3229),
  scarf: hexToLinear(0xe04a3c), // 围巾
  wicker: hexToLinear(0xb8874e), // 车筐藤条
  petal: hexToLinear(0xf2d06a), // 向日葵
  seed: hexToLinear(0x4a3229),
  stem: hexToLinear(0x3e6b34),
  feather: hexToLinear(0xf4ecd8),
  featherGold: hexToLinear(0xffd93c),
  featherBlue: hexToLinear(0xb8d2ff),
};

/**
 * 人物上色专用：`data()` 打 FIGURE 标记（kind 14），
 * 笔触走「顺着形体、细腻、月光勾边」那一支。
 * 原作 `Bo`，在 index 里被调用了几十次，所以单独拎出来。
 */
export const SURFACE_FIGURE = 14;
