/** 全站星星榜：data/leaderboard.json（和旧版接口兼容）。 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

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

export function createLeaderboard(dataDir) {
  const file = path.join(dataDir, "leaderboard.json");
  fs.mkdirSync(dataDir, { recursive: true });

  let entries = [];
  try {
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(raw?.entries)) entries = raw.entries.filter((e) => e && cleanName(e.name));
  } catch {}

  let saveTimer = 0;
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try {
        const tmp = file + ".tmp";
        fs.writeFileSync(tmp, JSON.stringify({ entries }, null, 2));
        fs.renameSync(tmp, file);
      } catch (err) {
        console.error("could not save the leaderboard:", err.message);
      }
    }, 400);
  }

  function top(n = 25) {
    return entries
      .slice()
      .sort((a, b) => b.score - a.score || a.at - b.at)
      .slice(0, n)
      .map((e) => ({ name: e.name, score: e.score, hue: e.hue, at: e.at }));
  }

  const tokens = new Map();
  function issueToken() {
    const t = crypto.randomBytes(16).toString("hex");
    const now = Date.now();
    for (const [k, at] of tokens) if (now - at > 30 * 60 * 1000) tokens.delete(k);
    tokens.set(t, now);
    return t;
  }

  function submit(body) {
    const name = cleanName(body?.name ?? body?.handle);
    if (!name) return { ok: false, code: 400, message: "Give your rider a name (1–16 characters)." };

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

  return { top, issueToken, submit, best, get count() { return entries.length; } };
}
