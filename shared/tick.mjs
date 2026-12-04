/**
 * 客户端与服务端共用的时间基常数。
 *
 * 服务器 setFixedTimestep 用这个频率跑物理，客户端按同一个频率采样输入，
 * 两边一步就是一步，不会因为"客户端 60 fps、服务器 30 Hz"而互相追。
 */
export const TICK_RATE = 30;
export const TICK_STEP = 1 / TICK_RATE;
