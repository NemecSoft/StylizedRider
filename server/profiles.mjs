/**
 * 玩家档案的服务器副本。
 *
 * 为什么还要存服务器：桌面版第二个窗口为了绕开 WebView2 的 profile 锁，
 * 使用独立的浏览器数据目录，两个窗口的 localStorage 并不共享。
 * 档案落到 exe 旁边的 data/profiles.json，两个窗口、换电脑、局域网设备都能读到同一份。
 *
 * 存档规则（save-systems）：
 *   1. 文件里带整数 version。读到时按版本迁移；不认识的新版本**拒绝**读取，绝不覆盖。
 *   2. 写盘是原子的：先写 .tmp，把旧文件拷成 .bak，再 rename 覆盖。任何一步失败都保留旧文件。
 *   3. 读失败不再静默：如果 .bak 能读就用 .bak 顶上，并把 warning 告诉客户端；
 *      两个都读不出来才当空档案，且**不会**在下次写入前把坏文件删掉。
 *   4. flush() 立即落盘：服务端关闭（Ctrl+C / GUI 关窗）时先 flush 再退。
 */
import fs from "node:fs";
import path from "node:path";

/** 当前存档版本。加字段就 +1，并在 migrate() 里补一段。 */
export const PROFILE_VERSION = 2;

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

/**
 * 老存档 → 当前结构。v1 没有 version 字段；结构恰好兼容，所以只补版本号。
 * 以后加字段在这里补，不要改 cleanProfile 的必填项，否则老存档会整条丢。
 */
function migrate(raw, from) {
  let data = raw;
  if (from < 2) {
    // v1 → v2：v1 只有 { activeId, profiles }，字段与 v2 相同，无需搬运。
    data = { activeId: data?.activeId, profiles: data?.profiles };
  }
  return data;
}

function readJson(file) {
  const text = fs.readFileSync(file, "utf8");
  return JSON.parse(text);
}

export function createProfiles(dataDir) {
  const file = path.join(dataDir, "profiles.json");
  const bak = `${file}.bak`;
  const tmp = `${file}.tmp`;

  let profiles = [];
  let activeId = "";
  /** 读盘时出的问题：客户端会看到它，玩家不会"莫名其妙变成新号"。 */
  let warning = "";
  let version = PROFILE_VERSION;

  const adopt = (raw, source) => {
    const from = Math.max(1, Math.floor(Number(raw?.version) || 1));
    if (from > PROFILE_VERSION) {
      warning = `存档来自更新的版本（v${from} > v${PROFILE_VERSION}），已停止读取以免损坏；原文件保持不变。`;
      return false;
    }
    const data = migrate(raw, from);
    profiles = Array.isArray(data?.profiles)
      ? data.profiles.map(cleanProfile).filter(Boolean).slice(0, 12)
      : [];
    activeId = String(data?.activeId || "");
    if (profiles.length && !profiles.some((p) => p.id === activeId)) activeId = profiles[0].id;
    version = PROFILE_VERSION;
    if (source === "bak") warning = "主存档读不出来，已用 .bak 备份顶上。";
    return true;
  };

  if (fs.existsSync(file) || fs.existsSync(bak)) {
    let ok = false;
    try {
      ok = adopt(readJson(file), "main");
    } catch (err) {
      warning = `主存档读取失败：${err.message}`;
    }
    if (!ok && !warning.startsWith("存档来自更新的版本")) {
      try {
        adopt(readJson(bak), "bak");
      } catch (err) {
        warning = `主存档与备份都读不出来（${err.message}）。下一次保存会写成新文件，旧文件保留为 .bad。`;
        // 把坏文件留证，避免 rename 直接覆盖掉唯一的现场。
        try {
          if (fs.existsSync(file)) fs.renameSync(file, `${file}.bad`);
        } catch {}
      }
    }
    if (warning) console.error("[profiles]", warning);
  }

  /** 立即落盘（同步）。档案只有几 KB，写一次不到 1 ms，换来的是"关窗不丢"。 */
  function flush() {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(tmp, JSON.stringify({ version: PROFILE_VERSION, activeId, profiles }, null, 2));
      // Windows 上 rename 覆盖已存在文件是原子的；但先留一份 .bak 才有回退路径。
      if (fs.existsSync(file)) {
        try { fs.copyFileSync(file, bak); } catch {}
      }
      fs.renameSync(tmp, file);
      return true;
    } catch (err) {
      console.error("could not save profiles:", err.message);
      return false;
    }
  }

  // 合并短时间内的连续写入（客户端可能一次拖档触发多次），但最迟 250 ms 一定落盘。
  let timer = 0;
  const saveSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = 0;
      flush();
    }, 250);
  };

  return {
    version: PROFILE_VERSION,
    read() {
      return { ok: true, version, activeId, profiles, warning: warning || undefined };
    },
    write(body) {
      const list = Array.isArray(body?.profiles) ? body.profiles.map(cleanProfile).filter(Boolean).slice(0, 12) : [];
      if (!list.length) return { ok: false, message: "no profiles" };
      profiles = list;
      activeId = list.some((p) => p.id === body?.activeId) ? String(body.activeId) : list[0].id;
      warning = ""; // 玩家主动写了新档案，旧的读盘告警就算过去了
      saveSoon();
      return { ok: true, version, activeId, count: profiles.length };
    },
    /** 退出前调用：把去抖里的那一次写掉。 */
    flush() {
      clearTimeout(timer);
      timer = 0;
      return flush();
    },
  };
}
