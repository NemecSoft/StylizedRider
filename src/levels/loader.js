/**
 * levels/loader —— 四幅画的「入场券」。
 *
 * 原作里这一层干两件事：
 *   1) 给画廊 UI 提供关卡元数据：标题、年份、宽高比、玩法一句话、触屏版一句话、
 *      「补丁」（patches / small）决定进画面前往画布上盖哪些层的样式。
 *   2) 真正的代码分割：`load()` 返回一个 () => import(...) 的函数，
 *      由 Vite 在点击时才去下载对应的 chunk，并顺手预加载它依赖的 CSS。
 *
 * 重写版把 24 个模块打平成一个静态站点，所以第 2 件事退化成一个普通动态 import。
 * 原来那套 modulepreload / csp-nonce / `vite:preloadError` 派发全部不需要了
 * （它们服务于「多个分包 + 各自 CSS」的场景，我们只有一个主模块和一份 app.css）。
 * 元数据一字未改——那些文案就是原作写在游戏里的字。
 *
 * 字段说明（给后来改这里的人）：
 *   id       关卡标识，也是 URL 里的 ?portal=xxx
 *   title    画名（英文原文，别翻，游戏里显示的就是这个）
 *   year     梵高作画年份，画廊里当小字
 *   aspect   画布宽高比。相机与后处理按它决定取景，改错会让画面被裁
 *   game     这一关的玩法副标题
 *   place    true = 「落座」型关卡（café 那种坐着看景，不是骑车）
 *   enter    进入按钮上的字（缺省是 "Ride in" 之类，由 UI 兜底）
 *   patches  进画面前要预热的贴片层名，小写集合
 *   small    小尺寸（移动端）时只保留这几层
 *   how      桌面端操作说明，允许内嵌 <kbd>
 *   touch    触屏端操作说明
 *   load     返回动态 import 的函数
 */

import { Vector3 } from "../../vendor/three.module.js";

/** 关卡清单。顺序 = 画廊里从左到右的顺序，也是小地图/传送环的顺序。 */
export const LEVELS = [
  {
    id: `wheat`,
    title: `Wheatfield with Crows`,
    year: 1890,
    aspect: 2560 / 1218,
    game: `Fly with the Crows`,
    patches: [`plate`, `crows`],
    small: [`plate`],
    how: `His crows get up off the canvas and come down the wind at you. Hold <kbd>Space</kbd> to beat your wings and climb; let go and you sink. Gather the orbs, and keep clear of every crow.`,
    touch: `His crows get up off the canvas and come down the wind at you. Hold a thumb down to beat your wings and climb; let go and you sink. Gather the orbs, and keep clear of every crow.`,
    load: () => import(`./wheat.js`),
  },
  {
    id: `rhone`,
    title: `Starry Night Over the Rhône`,
    year: 1888,
    aspect: 2048 / 1587,
    game: `Ride the Reflections`,
    patches: [`ground`, `dark`],
    small: [`ground`],
    how: `The lamps’ reflections will bear a bicycle; the dark water will not. <kbd>A</kbd> <kbd>D</kbd> steer, <kbd>Space</kbd> leaps a gap — hold it for a long one — or across to the next streak, <kbd>W</kbd> pedals hard. The orbs know the way over to the town.`,
    touch: `The lamps’ reflections will bear a bicycle; the dark water will not. Steer with the left thumb; Leap clears a gap — hold it for a long one — or takes you across to the next streak. The orbs know the way over to the town.`,
    load: () => import(`./rhone.js`),
  },
  {
    id: `cypress`,
    title: `Road with Cypress and Star`,
    year: 1890,
    aspect: 1625 / 2048,
    game: `The Night Road`,
    patches: [`sky`, `ground`, `tree`],
    small: [`sky`, `ground`, `tree`],
    how: `Up his road past the great cypress, out round the wheat, and back to where he stood. <kbd>A</kbd> <kbd>D</kbd> steer, <kbd>W</kbd> pedals hard, <kbd>S</kbd> brakes, <kbd>Space</kbd> leaps. Everyone else on the road is coming the other way: go round them.`,
    touch: `Up his road past the great cypress, out round the wheat, and back to where he stood. Steer with the left thumb, push it up to pedal hard, and Leap for the stars. Everyone else on the road is coming the other way: go round them.`,
    load: () => import(`./cypress.js`),
  },
  {
    id: `cafe`,
    title: `Café Terrace at Night`,
    year: 1888,
    aspect: 1559 / 2048,
    game: `A Table on the Terrace`,
    /** 落座型：不骑车，坐下看景。UI 会因此换一套提示文案与按键。 */
    place: true,
    /** 进关按钮的字。其他关是默认的骑行动词。 */
    enter: `Take a seat`,
    patches: [`plate`],
    small: [`plate`],
    how: `A table on the café’s terrace and a glass of wine. Drag to look about, and <kbd>Space</kbd> raises your glass.`,
    touch: `A table on the café’s terrace and a glass of wine. Drag to look about, and Santé raises your glass.`,
    load: () => import(`./cafe.js`),
  },
];

/** 按 id 找关卡；找不到返回 undefined（URL 里写了不存在的名字时走这条路）。 */
export const findLevel = (id) => LEVELS.find((lv) => lv.id === id);

/**
 * 世界「上」方向。相机 lookAt 的第三个参数用它。
 * 单例常量的原因：每帧 lookAt 都要传，反复 new 会制造 GC 噪音。
 */
export const UP = new Vector3(0, 1, 0);

/**
 * GLSL 片段：把 sRGB 颜色转成线性。
 *
 * 为什么要有这个：梵高的颜色是在 sRGB 空间里挑的（他眼睛看到的样子），
 * 但光照计算必须在线性空间做，否则高光会灰、暗部会糊成一团。
 * 所有手写进 shader 的常量色，都要先过这个 dec()。
 * 注意 step(0.04045, c) 的分段——低亮度走除法近似，高亮度走幂函数，
 * 这是 sRGB 标准的定义，不能简化成单一 pow()。
 */
export const DEC_SRGB_GLSL = `vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }`;
