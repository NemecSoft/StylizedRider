/**
 * shared/cycle —— 昼夜由「全房间一起攒的向日葵 / 光球」推进。
 *
 * 服务器是唯一权威：客户端只读 state.crop / state.sun / state.orb / state.pool / state.tod。
 * 这份文件同时被服务器和客户端 import（客户端只在断线/没房间时用它跑本地兜底），
 * 所以阈值、时段映射必须只写在这里，两边不许各写一份。
 *
 * 规则（玩家的说法）：
 *   · 白天路上长向日葵，夜里路上长光球；
 *   · 向日葵攒到 500 → 黄昏，攒到 1000 → 夜晚（房屋的灯亮起来）；
 *   · 光球攒到 500 → 早上（黎明），攒到 1000 → 白天（灯熄灭）；
 *   · 服务器有一个总数量 = 所有人采到的向日葵 + 光球。
 *
 * 天时不是瞬间跳变：服务器把 tod 朝目标小时**匀速往前滑**（rate 小时/秒），
 * 所以「攒够 1000」之后天空会用两秒左右从黄昏滑进夜晚，雾、灯一起连续过渡。
 */

export const CYCLE = {
  /** 第一个阈值：500 → 换时段（黄昏 / 黎明）。 */
  step: 500,
  /** 第二个阈值：1000 → 换昼夜（入夜 / 天亮），当前作物的计数清零。 */
  full: 1000,
  /** 天时滑动的速度：小时 / 秒。 */
  rate: 1.6,
};

export const CROP_SUN = "sun"; // 白天：向日葵
export const CROP_ORB = "orb"; // 夜晚：光球

/** 作物 key 的前缀：服务器靠它判断「这一下采的是不是现在正在长的东西」。 */
export function cropPrefix(crop) {
  return crop === CROP_SUN ? "s:" : "o:";
}

/** 从 key 认出作物；不是这两种（散星 / 棱镜 / 室内赛道）返回 null。 */
export function cropOfKey(key) {
  if (typeof key !== "string") return null;
  if (key.startsWith("s:")) return CROP_SUN;
  if (key.startsWith("o:")) return CROP_ORB;
  return null;
}

/**
 * 当前作物攒到 n 个时，太阳应该在几点。
 *
 * 太阳段（向日葵）：0..500 走白天 11:00 → 15:30；500..1000 走黄昏 17:36 → 19:36。
 * 光球段（光球）  ：0..500 走夜晚 22:30 → 04:30；500..1000 走黎明 05:36 → 07:24。
 *
 * 这四段都落在 tod.js 的 dayFactor / twilightFactor 里「天是干净的白天/夜晚」或
 * 「正在黄昏/黎明」的位置上，所以玩家看到的永远是三套天空之一，不会出现半吊子。
 */
export function hourFor(crop, n) {
  const k = Math.min(1, Math.max(0, (Number(n) || 0) / CYCLE.full));
  if (crop === CROP_SUN) return k <= 0.5 ? 11 + (k / 0.5) * 4.5 : 17.6 + ((k - 0.5) / 0.5) * 2.0;
  return k <= 0.5 ? 22.5 + (k / 0.5) * 6.0 : 5.6 + ((k - 0.5) / 0.5) * 1.8;
}

/** 当前作物处在哪一段：给 HUD 和提示用。 */
export function stageOf(crop, n) {
  const late = (Number(n) || 0) >= CYCLE.step;
  if (crop === CROP_SUN) return late ? "dusk" : "day";
  return late ? "dawn" : "night";
}

/**
 * 一份新的共享池状态。
 *
 * 每一局都从**夜晚**开始：路上先长光球，攒到 500 转清晨、攒到 1000 天亮；
 * 天亮之后路上改长向日葵，攒到 500 转黄昏、1000 入夜——就这么循环。
 * 所以服务器的初始 tod 是 22:30，而不是中午。
 */
export function newCycle() {
  return { crop: CROP_ORB, sun: 0, orb: 0, pool: 0, tod: 22.5, manual: false };
}

/**
 * 把 n 个作物加进共享池。
 * 只认「现在正在长的那种」——另一种此时路上根本没有，服务器直接不认。
 * 返回 { accepted, changed, stage }：changed=true 表示跨过了 1000，昼夜要换了。
 */
export function addCrop(state, crop, n) {
  const amount = Math.max(0, Math.floor(Number(n) || 0));
  if (!state || amount <= 0 || crop !== state.crop) return { accepted: 0, changed: false, stage: stageOf(state?.crop, 0) };
  state.pool += amount;
  if (crop === CROP_SUN) state.sun += amount;
  else state.orb += amount;
  const count = crop === CROP_SUN ? state.sun : state.orb;
  let changed = false;
  if (count >= CYCLE.full) {
    const rest = count - CYCLE.full;
    if (crop === CROP_SUN) {
      state.sun = rest;
      state.orb = 0;
      state.crop = CROP_ORB;
    } else {
      state.orb = rest;
      state.sun = 0;
      state.crop = CROP_SUN;
    }
    // 房主手动拨的时间在换季这一刻交还给共享池。
    state.manual = false;
    changed = true;
  }
  return { accepted: amount, changed, stage: stageOf(state.crop, state.crop === CROP_SUN ? state.sun : state.orb) };
}

/** 当前作物已经攒了多少。 */
export function countOf(state) {
  return state?.crop === CROP_SUN ? Number(state.sun) || 0 : Number(state.orb) || 0;
}

/** 目标小时：手动拨过就停在手动位置，否则跟着共享池走。 */
export function targetHour(state) {
  return state?.manual ? Number(state.tod) || 0 : hourFor(state?.crop, countOf(state));
}

/**
 * 把 tod 朝目标小时**只往前**滑。dt 是秒。
 * 目标只会往前走（白天→黄昏→夜晚→黎明→白天），所以不需要处理「往回绕」。
 */
export function easeTod(state, dt) {
  if (!state || state.manual) return state?.tod ?? 0;
  const target = targetHour(state);
  let diff = (((target - state.tod) % 24) + 24) % 24;
  if (diff > 23.5) diff = 0; // 已经到位（浮点误差），别再绕一整圈
  const step = Math.min(diff, CYCLE.rate * Math.max(0, Number(dt) || 0));
  state.tod = (state.tod + step) % 24;
  return state.tod;
}
