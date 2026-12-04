/**
 * 玩家档案与本地存档。
 *
 * 一个玩家可以有多个档案：名字、颜色、等级、星星、里程、送达数、每日目标。
 * 全部存在 localStorage，不依赖服务器；换电脑可以用导出/导入（后续设置页留了口子）。
 *
 * 设计原则：
 *   · 任何一次写入都立刻落盘，崩溃/断线不丢进度；
 *   · 旧版只有 nightrider-hue / nightrider-name 的玩家，第一次启动自动迁移成一个档案；
 *   · 每日目标按本地日期重置，完成一项只发一次 XP，不重复领。
 */
import { tr } from "../i18n.js";
import { SLOTS, SLOT_COUNT, slotOf, slotFor } from "../../shared/riderPalette.mjs";

const STORE = "nightrider-profiles-v1";
const STORE_BAK = "nightrider-profiles-v1.bak";
const ACTIVE = "nightrider-active-profile";
/** 存档版本。数组格式是老版（v1），对象格式从 v2 开始带版本号。 */
const STORE_VERSION = 2;
/** 旧接口：只关心色相的调用方（CSS 圆点等）用它取 16 个槽位的色相。 */
export const HUES = SLOTS.map((s) => s.hue);
export { SLOTS, SLOT_COUNT };

export function hueOf(slot) {
  const i = slotOf(slot);
  return SLOTS[i < 0 ? 0 : i].hue;
}

export function toneOf(slot) {
  const i = slotOf(slot);
  return SLOTS[i < 0 ? 0 : i].tone;
}

const TITLES = [
  { level: 1, key: "Night Rider" },
  { level: 3, key: "Star Gatherer" },
  { level: 5, key: "Steeple Courier" },
  { level: 8, key: "Sky Wanderer" },
  { level: 12, key: "Painter of the Night" },
];

const GOALS = [
  { id: "orbs", target: 20, xp: 20 },
  { id: "deliveries", target: 5, xp: 35 },
  { id: "distance", target: 2000, xp: 30 },
];

let all = [];
let activeId = "";
let listeners = new Set();
let saveTimer = 0;
let pushTimer = 0;
let synced = false;
let hadLocal = false;

function nowId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function cleanName(value) {
  const s = String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
  return s || tr("Rider");
}

function defaultGoals(date = today()) {
  return { date, orbs: 0, deliveries: 0, distance: 0, claimed: { orbs: false, deliveries: false, distance: false } };
}

/** 档案里存的是槽位号（0..15），hue/tone 只是展开出来的显示值，不参与判定。 */
function slotFrom(p) {
  const s = slotOf(p?.slot);
  if (s >= 0) return s;
  return slotFor(Number(p?.hue) || 0, Number(p?.tone) || 0);
}

function makeProfile(name, slot) {
  const id = nowId();
  const s = slotOf(slot) >= 0 ? slotOf(slot) : 0;
  return {
    id,
    name: cleanName(name),
    slot: s,
    hue: SLOTS[s].hue,
    tone: SLOTS[s].tone,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    xp: 0,
    stars: 0,
    orbs: 0,
    deliveries: 0,
    distance: 0,
    rides: 0,
    bestDelivery: 0,
    goals: defaultGoals(),
    autoName: true,
  };
}

function normalize(p) {
  const slot = slotFrom(p);
  const base = makeProfile(p?.name, slot);
  const out = {
    ...base,
    ...p,
    id: String(p?.id || base.id),
    name: cleanName(p?.name),
    slot,
    hue: SLOTS[slot].hue,
    tone: SLOTS[slot].tone,
    xp: Math.max(0, Number(p?.xp) || 0),
    stars: Math.max(0, Number(p?.stars) || 0),
    orbs: Math.max(0, Number(p?.orbs) || 0),
    deliveries: Math.max(0, Number(p?.deliveries) || 0),
    distance: Math.max(0, Number(p?.distance) || 0),
    rides: Math.max(0, Number(p?.rides) || 0),
    bestDelivery: Math.max(0, Number(p?.bestDelivery) || 0),
    autoName: p?.autoName === true,
  };
  out.goals = p?.goals?.date === today()
    ? {
        date: today(),
        orbs: Math.max(0, Number(p.goals.orbs) || 0),
        deliveries: Math.max(0, Number(p.goals.deliveries) || 0),
        distance: Math.max(0, Number(p.goals.distance) || 0),
        claimed: { ...defaultGoals().claimed, ...(p.goals.claimed || {}) },
      }
    : defaultGoals();
  return out;
}

/**
 * 读存档。三种格式都认：
 *   v1 裸数组（老版本）→ 直接当 profiles；
 *   v2 { version, profiles, activeId }；
 *   更高版本 → 不读，返回 null 让上层决定（不覆盖）。
 * 主键读坏了就退到 .bak；两个都坏才返回空。
 */
function readStore(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return { version: 1, profiles: parsed, activeId: "" };
    if (parsed && typeof parsed === "object") {
      const v = Math.floor(Number(parsed.version) || 1);
      if (v > STORE_VERSION) {
        console.warn(`[profiles] 本地存档版本 v${v} 高于本程序（v${STORE_VERSION}），已停止读取`);
        return { version: v, profiles: null, activeId: "" };
      }
      return { version: v, profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [], activeId: String(parsed.activeId || "") };
    }
  } catch (err) {
    console.warn(`[profiles] 读取 ${key} 失败：`, err?.message || err);
  }
  return null;
}

function load() {
  let store = readStore(STORE);
  if (store && store.profiles === null) {
    // 更新的版本写的存档：不要覆盖它，只在本会话里用空档案兜底。
    store = null;
  }
  if (!store || !store.profiles?.length) {
    const bak = readStore(STORE_BAK);
    if (bak?.profiles?.length) {
      store = bak;
      console.warn("[profiles] 主存档为空或损坏，已用备份恢复");
    }
  }
  all = (store?.profiles || []).map(normalize);
  hadLocal = all.length > 0;
  if (!all.length) {
    let name = "";
    let slot = 0;
    try {
      name = localStorage.getItem("nightrider-name") || "";
      const h = Number(localStorage.getItem("nightrider-hue"));
      if (Number.isFinite(h)) slot = slotFor(h);
    } catch {}
    const p = makeProfile(name || `Rider ${Math.floor(Math.random() * 90) + 10}`, slot);
    all = [p];
  }
  try {
    activeId = localStorage.getItem(ACTIVE) || "";
  } catch {}
  if (!all.some((p) => p.id === activeId)) activeId = all[0].id;
  save();
}

function writeNow() {
  try {
    const prev = localStorage.getItem(STORE);
    if (prev) {
      try { JSON.parse(prev); localStorage.setItem(STORE_BAK, prev); } catch {}
    }
    localStorage.setItem(STORE, JSON.stringify({ version: STORE_VERSION, profiles: all, activeId }));
    localStorage.setItem(ACTIVE, activeId);
    const p = active();
    if (p) {
      localStorage.setItem("nightrider-name", p.name);
      localStorage.setItem("nightrider-hue", String(p.hue));
    }
    return true;
  } catch {
    return false;
  }
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    writeNow();
    queuePush();
  }, 0);
}

/**
 * 立即落盘（不等 setTimeout）。关窗 / 切后台 / 进剧场前调用，
 * 避免「刚攒的里程还在 0 ms 定时器里，进程就没了」。
 */
export function flush() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  return writeNow();
}

// 关窗 / 切到别的窗口：把还压在 0 ms 定时器里的那次写立刻落盘。
// WebView2 关闭窗口时 pagehide 一定会来，比靠定时器可靠。
try {
  window.addEventListener("pagehide", () => flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
} catch {}

/** 把档案同步到 exe 旁边的 data/profiles.json；失败不影响本地游玩。 */
function queuePush() {
  if (!synced) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    try {
      await fetch("/api/profiles", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ activeId, profiles: all }),
      });
    } catch {}
  }, 600);
}

/** 启动时拉取服务器档案，与本地按 id 合并（经验高的那份优先）。 */
export async function syncProfiles() {
  try {
    const r = await fetch("/api/profiles", { cache: "no-store" });
    if (!r.ok) return;
    const data = await r.json();
    if (data?.warning) console.warn("[profiles] 服务器存档告警：", data.warning);
    const remote = Array.isArray(data?.profiles) ? data.profiles.map(normalize) : [];
    if (remote.length) {
      if (!hadLocal) {
        all = remote;
        activeId = remote.some((p) => p.id === data.activeId) ? data.activeId : remote[0].id;
      } else {
        const byId = new Map(all.map((p) => [p.id, p]));
        for (const p of remote) {
          const local = byId.get(p.id);
          if (!local) all.push(p);
          else if (p.xp > local.xp || (p.xp === local.xp && p.updatedAt > local.updatedAt)) {
            // 保留本地 id，合并服务器上更完整的进度。
            Object.assign(local, p, { id: local.id });
          }
        }
        if (!all.some((p) => p.id === activeId)) activeId = remote[0].id;
      }
    }
    synced = true;
    save();
    for (const fn of listeners) {
      try { fn(active(), all); } catch {}
    }
  } catch {}
}

function emit() {
  const p = active();
  if (p) p.updatedAt = Date.now();
  save();
  for (const fn of listeners) {
    try { fn(active(), all); } catch {}
  }
}

export function onProfileChange(fn) {
  if (typeof fn !== "function") return () => {};
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function active() {
  return all.find((p) => p.id === activeId) || all[0] || null;
}

export function profiles() {
  return all.slice();
}

export function select(id) {
  if (!all.some((p) => p.id === id)) return false;
  activeId = id;
  emit();
  return true;
}

export function create(name, slot) {
  const p = makeProfile(name, slot);
  all.push(p);
  activeId = p.id;
  emit();
  return p;
}

export function update(patch = {}) {
  const p = active();
  if (!p) return null;
  if (patch.name !== undefined) {
    p.name = cleanName(patch.name);
    p.autoName = false;
  }
  const wantSlot = patch.slot !== undefined ? slotOf(patch.slot) : patch.hue !== undefined ? slotFor(patch.hue) : -1;
  if (wantSlot >= 0) {
    p.slot = wantSlot;
    p.hue = SLOTS[wantSlot].hue;
    p.tone = SLOTS[wantSlot].tone;
  }
  emit();
  return p;
}

export function remove(id) {
  if (all.length <= 1) return false;
  const i = all.findIndex((p) => p.id === id);
  if (i < 0) return false;
  all.splice(i, 1);
  if (activeId === id) activeId = all[0].id;
  emit();
  return true;
}

export function levelInfo(xp = active()?.xp || 0) {
  let level = 1;
  let floor = 0;
  while (xp >= floor + level * 100) {
    floor += level * 100;
    level++;
  }
  const span = level * 100;
  const into = xp - floor;
  return { level, into, span, next: span - into, progress: into / span };
}

export function title(level = levelInfo().level) {
  let key = TITLES[0].key;
  for (const t of TITLES) if (level >= t.level) key = t.key;
  return tr(key);
}

export function goalRows() {
  const p = active();
  if (!p) return [];
  if (p.goals.date !== today()) {
    p.goals = defaultGoals();
    save();
  }
  return GOALS.map((g) => ({
    ...g,
    label: tr(g.id === "orbs" ? "Collect sunflowers and orbs" : g.id === "deliveries" ? "Deliver to the steeple" : "Ride this far"),
    value: p.goals[g.id],
    done: p.goals[g.id] >= g.target,
    claimed: !!p.goals.claimed[g.id],
  }));
}

function claimGoals() {
  const p = active();
  if (!p) return [];
  const won = [];
  for (const row of goalRows()) {
    if (row.done && !row.claimed) {
      p.goals.claimed[row.id] = true;
      p.xp += row.xp;
      won.push(row);
    }
  }
  if (won.length) {
    emit();
    try { window.dispatchEvent(new CustomEvent("nr:goal", { detail: won })); } catch {}
  }
  return won;
}

export function addOrbs(n) {
  const p = active();
  n = Math.max(0, Number(n) || 0);
  if (!p || !n) return;
  p.orbs += n;
  p.xp += n * 3;
  if (p.goals.date !== today()) p.goals = defaultGoals();
  p.goals.orbs += n;
  claimGoals();
  emit();
}

export function addDistance(m) {
  const p = active();
  m = Math.max(0, Number(m) || 0);
  if (!p || m <= 0 || !Number.isFinite(m)) return;
  p.distance += m;
  p.xp += m * 0.2;
  if (p.goals.date !== today()) p.goals = defaultGoals();
  p.goals.distance += m;
  claimGoals();
  emit();
}

export function addDelivery(n, best = 0) {
  const p = active();
  n = Math.max(0, Number(n) || 0);
  if (!p || !n) return;
  p.deliveries += n;
  p.stars += n;
  p.xp += n * 25;
  p.bestDelivery = Math.max(p.bestDelivery, Number(best) || 0);
  if (p.goals.date !== today()) p.goals = defaultGoals();
  p.goals.deliveries += n;
  claimGoals();
  emit();
}

export function startRide() {
  const p = active();
  if (!p) return;
  p.rides++;
  emit();
}

export function resetToday() {
  const p = active();
  if (!p) return;
  p.goals = defaultGoals();
  emit();
}

/** 第一次启动的自动名字跟随界面语言（不碰玩家自己改过的名字）。 */
export function localizeDefaultName() {
  const p = active();
  if (!p || !p.autoName || p.xp > 0) return;
  const n = (p.name.match(/\d+$/) || [""])[0] || String(Math.floor(Math.random() * 90) + 10);
  p.name = `${tr("Rider")} ${n}`;
  p.autoName = false;
  emit();
}

load();
