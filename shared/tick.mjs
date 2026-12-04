/**
 * 客户端与服务端共用的时间基常数。
 *
 * 服务器 setFixedTimestep 用这个频率跑物理，客户端按同一个频率采样输入，
 * 两边一步就是一步，不会因为"客户端 60 fps、服务器 30 Hz"而互相追。
 *
 * 为什么是 64 而不是 30（2026-12-05 实测，scripts/probe-timers.mjs）：
 *   Windows 的默认定时器粒度是 15.625 ms，Node 的 setInterval 会被量化到它的整数倍，
 *   而且「向上取整」：33.33 ms 直接掉到 46.875 ms —— 30 Hz 实际只跑出 21.3 Hz。
 *   实测各档：15.625 → 62.8 Hz，20/25/30 → ~31.7 Hz，33.33 → 21.2 Hz，50 → 15.9 Hz。
 *   一格 15.625 ms 是最细的、又刚好整除的选择：物理 64 Hz、补丁也是 64 Hz，
 *   补丁间隔从 46.9 ms 降到 15.9 ms，远端骑手的位置样本多了两倍，
 *   输入到服务器生效也从「最多等 47 ms」变成「最多等 16 ms」。
 */
export const TICK_RATE = 64;
export const TICK_STEP = 1 / TICK_RATE;
// 补丁周期（毫秒）＝一格 15.625 ms，与固定步进同频。
export const PATCH_MS = 15.625;
