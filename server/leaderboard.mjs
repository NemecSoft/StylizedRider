/**
 * 全站星星榜：data/leaderboard.json（和旧版接口兼容）。
 *
 * 存档规则同 profiles.mjs：整数 version、原子写 + .bak、读失败可见、flush() 立即落盘。
 *
 * 防刷（这一版才真的生效）：
 *   · 交成绩必须先 POST {action:"start"} 领一张令牌（30 分钟内有效）；
 *   · submit 校验令牌存在、未过期、用过不超过 3 次（客户端失败重试够用）；
 *   · 每个来源 IP 每 10 分钟最多领 20 张令牌、最多提交 60 次。
 * 令牌没法证明「这个分数是真打出来的」，但把"一个 curl 循环刷满榜"变成了"必须先跑一局"。
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

/** 当前存档版本。 */
export const LEADERBOARD_VERSION = 2;

const TOKEN_TTL = 30 * 60 * 1000;
const TOKEN_MAX_USES = 3;
const ISSUE_WINDOW = 10 * 60 * 1000;
const ISSUE_MAX = 20;
const SUBMIT_WINDOW = 60 * 1000;
const SUBMIT_MAX = 10;

function cleanName(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

function clampInt(value, lo, hi) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function cleanEntry(e) {
  const name = cleanName(e?.name);
  if (!name) return null;
  return { name, score: clampInt(e?.score, 0, 50_000_000), hue: clampInt(e?.hue, 0, 360), at: clampInt(e?.at, 0, 9e15) };
}

/** 老存档补齐版本号（v1 是裸 {entries}）。 */
function migrate(raw, from) {
  if (from < 2) return { entries: Array.isArray(raw?.entries) ? raw.entries : [] };
  return raw;
}

export function createLeaderboard(dataDir) {
  const file = path.join(dataDir, "leaderboard.json");
  const bak = `${file}.bak`;
  const tmp = `${file}.tmp`;
  fs.mkdirSync(dataDir, { recursive: true });

  let entries = [];
  let warning = "";

  const adopt = (raw, source) => {
    const from = Math.max(1, Math.floor(Number(raw?.version) || 1));
    if (from > LEADERBOARD_VERSION) {
      warning = `排行榜存档来自更新的版本（v${from}），已停止读取以免覆盖。`;
      return false;
    }
    const data = migrate(raw, from);
    entries = (Array.isArray(data?.entries) ? data.entries : []).map(cleanEntry).filter(Boolean);
    if (source === "bak") warning = "主排行榜读不出来，已用 .bak 备份顶上。";
    return true;
  };

  if (fs.existsSync(file) || fs.existsSync(bak)) {
    let ok = false;
    try {
      ok = adopt(JSON.parse(fs.readFileSync(file, "utf8")), "main");
    } catch (err) {
      warning = `排行榜读取失败：${err.message}`;
    }
    if (!ok && !warning.includes("更新的版本")) {
      try {
        adopt(JSON.parse(fs.readFileSync(bak, "utf8")), "bak");
      } catch (err) {
        warning = `排行榜与备份都读不出来（${err.message}）。旧文件保留为 .bad。`;
        try {
          if (fs.existsSync(file)) fs.renameSync(file, `${file}.bad`);
        } catch {}
      }
    }
    if (warning) console.error("[leaderboard]", warning);
  }

  function flush() {
    try {
      fs.writeFileSync(tmp, JSON.stringify({ version: LEADERBOARD_VERSION, entries }, null, 2));
      if (fs.existsSync(file)) {
        try { fs.copyFileSync(file, bak); } catch {}
      }
      fs.renameSync(tmp, file);
      return true;
    } catch (err) {
      console.error("could not save the leaderboard:", err.message);
      return false;
    }
  }

  let saveTimer = 0;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      saveTimer = 0;
      flush();
    }, 400);
  }

  function top(n = 25) {
    return entries
      .slice()
      .sort((a, b) => b.score - a.score || a.at - b.at)
      .slice(0, n)
      .map((e) => ({ name: e.name, score: e.score, hue: e.hue, at: e.at }));
  }

  // ---- 令牌与限流 ----
  const tokens = new Map(); // token → { at, uses, ip }
  const issueLog = new Map(); // ip → number[]（签发时间）
  const submitLog = new Map(); // ip → number[]（提交时间）

  const prune = (map, window) => {
    const now = Date.now();
    for (const [k, list] of map) {
      const keep = list.filter((t) => now - t < window);
      if (keep.length) map.set(k, keep);
      else map.delete(k);
    }
  };
  const recent = (map, ip, window) => {
    const now = Date.now();
    return (map.get(ip) || []).filter((t) => now - t < window);
  };
  const push = (map, ip, window) => {
    const list = recent(map, ip, window);
    list.push(Date.now());
    map.set(ip, list);
  };

  function issueToken(ip = "") {
    const now = Date.now();
    for (const [k, v] of tokens) if (now - v.at > TOKEN_TTL) tokens.delete(k);
    if (issueLog.size > 512) prune(issueLog, ISSUE_WINDOW);
    if (recent(issueLog, ip, ISSUE_WINDOW).length >= ISSUE_MAX) {
      return { ok: false, code: 429, message: "Too many rides started from this machine. Try again later." };
    }
    push(issueLog, ip, ISSUE_WINDOW);
    const t = crypto.randomBytes(16).toString("hex");
    tokens.set(t, { at: now, uses: 0, ip });
    return { ok: true, token: t };
  }

  function submit(body, ip = "") {
    prune(issueLog, ISSUE_WINDOW);
    if (submitLog.size > 512) prune(submitLog, SUBMIT_WINDOW);
    if (recent(submitLog, ip, SUBMIT_WINDOW).length >= SUBMIT_MAX) {
      return { ok: false, code: 429, message: "Too many posts from this machine. Wait a minute." };
    }

    const name = cleanName(body?.name ?? body?.handle);
    if (!name) return { ok: false, code: 400, message: "Give your rider a name (1–16 characters)." };

    const token = String(body?.token ?? "");
    const rec = token ? tokens.get(token) : null;
    if (!rec) return { ok: false, code: 403, message: "This ride was not registered. Start the ride again, then post." };
    if (Date.now() - rec.at > TOKEN_TTL) {
      tokens.delete(token);
      return { ok: false, code: 403, message: "This ride's ticket expired. Start the ride again." };
    }
    if (rec.uses >= TOKEN_MAX_USES) {
      return { ok: false, code: 429, message: "This ride has already been posted. Start a new ride." };
    }
    rec.uses += 1;
    push(submitLog, ip, SUBMIT_WINDOW);

    const score = clampInt(body?.score, 0, 50_000_000);
    const hue = clampInt(body?.hue, 0, 360);
    const key = name.toLowerCase();
    let entry = entries.find((e) => cleanName(e.name).toLowerCase() === key);

    if (entry) {
      if (score > entry.score) {
        entry.score = score;
        entry.hue = hue;
        entry.at = Date.now();
      }
    } else {
      entry = { name, score, hue, at: Date.now() };
      entries.push(entry);
    }

    entries.sort((a, b) => b.score - a.score || a.at - b.at);
    if (entries.length > 300) entries.length = 300;
    saveSoon();

    const list = top();
    const rank = list.findIndex((e) => e.name.toLowerCase() === key) + 1;
    return {
      ok: true,
      handle: entry.name,
      best: entry.score,
      rank: rank || list.length + 1,
      top: list,
      count: entries.length,
    };
  }

  function best() {
    return entries.reduce((m, e) => Math.max(m, Number(e.score) || 0), 0);
  }

  return {
    version: LEADERBOARD_VERSION,
    top,
    issueToken,
    submit,
    best,
    flush() {
      clearTimeout(saveTimer);
      saveTimer = 0;
      return flush();
    },
    get count() { return entries.length; },
    get warning() { return warning || undefined; },
  };
}
