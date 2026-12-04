/**
 * 玩家档案的服务器副本。
 *
 * 为什么还要存服务器：桌面版第二个窗口为了绕开 WebView2 的 profile 锁，
 * 使用独立的浏览器数据目录，两个窗口的 localStorage 并不共享。
 * 档案落到 exe 旁边的 data/profiles.json，两个窗口、换电脑、局域网设备都能读到同一份。
 *
 * 这里只存 UI 层需要的最小字段，并且做了长度/数值清洗，避免坏存档把界面打崩。
 */
import fs from "node:fs";
import path from "node:path";

const clampInt = (v, min, max) => Math.max(min, Math.min(max, Number(v) || 0));

function cleanName(v) {
  return String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
}

function cleanProfile(p) {
  if (!p || typeof p !== "object") return null;
  const name = cleanName(p.name);
  if (!name) return null;
  return {
    id: String(p.id || "").slice(0, 40),
    name,
    hue: clampInt(p.hue, 0, 359),
    createdAt: clampInt(p.createdAt, 0, 9e15),
    updatedAt: clampInt(p.updatedAt, 0, 9e15),
    xp: Math.min(9e9, Math.max(0, Number(p.xp) || 0)),
    stars: clampInt(p.stars, 0, 9e9),
    orbs: clampInt(p.orbs, 0, 9e9),
    deliveries: clampInt(p.deliveries, 0, 9e9),
    distance: Math.min(9e9, Math.max(0, Number(p.distance) || 0)),
    rides: clampInt(p.rides, 0, 9e9),
    bestDelivery: clampInt(p.bestDelivery, 0, 9e9),
    goals: {
      date: String(p.goals?.date || "").slice(0, 10),
      orbs: clampInt(p.goals?.orbs, 0, 9e9),
      deliveries: clampInt(p.goals?.deliveries, 0, 9e9),
      distance: Math.min(9e9, Math.max(0, Number(p.goals?.distance) || 0)),
      claimed: {
        orbs: !!p.goals?.claimed?.orbs,
        deliveries: !!p.goals?.claimed?.deliveries,
        distance: !!p.goals?.claimed?.distance,
      },
    },
  };
}

export function createProfiles(dataDir) {
  const file = path.join(dataDir, "profiles.json");
  let profiles = [];
  let activeId = "";
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    profiles = Array.isArray(raw?.profiles) ? raw.profiles.map(cleanProfile).filter(Boolean).slice(0, 12) : [];
    activeId = String(raw?.activeId || "");
  } catch {}

  let timer = 0;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        fs.mkdirSync(dataDir, { recursive: true });
        const tmp = `${file}.tmp`;
        fs.writeFileSync(tmp, JSON.stringify({ activeId, profiles }, null, 2));
        fs.renameSync(tmp, file);
      } catch (err) {
        console.error("could not save profiles:", err.message);
      }
    }, 250);
  };

  return {
    read() {
      return { ok: true, activeId, profiles };
    },
    write(body) {
      const list = Array.isArray(body?.profiles) ? body.profiles.map(cleanProfile).filter(Boolean).slice(0, 12) : [];
      if (!list.length) return { ok: false, message: "no profiles" };
      profiles = list;
      activeId = list.some((p) => p.id === body?.activeId) ? String(body.activeId) : list[0].id;
      save();
      return { ok: true, activeId, count: profiles.length };
    },
  };
}
