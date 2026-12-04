/**
 * lib/style-signal —— 风格信号的纯数据中转站。
 *
 * 为什么要单独一个文件：core.js 已经 import 了 world/kitlib.js，
 * 如果 kitlib 反过来 import core.js 就会成环。这里只放两个数字，零依赖，谁都能读。
 *
 * 谁写：core.js 的 applyStyle()，和 STYLE uniform 同一次调用写入。
 * 谁读：world/modelManager.js，决定当前用哪套房屋/街道几何构造器。
 *
 * 约定：
 *   styleId  0 原作 / 1 赛璐璐 / 2 ink1 / 3 ink2 / 4 ink3
 *   inkMode  0 无 / 1 彩墨写意 / 2 卷轴淡墨 / 3 千里江山
 */
export var STYLE_SIGNAL = {
  styleId: 0,
  inkMode: 0,
};
