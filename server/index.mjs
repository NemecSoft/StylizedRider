/**
 * Colyseus server + 静态站点 + 排行榜 + 局域网发现。
 */
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import net from "node:net";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import express from "express";
import QRCode from "qrcode";
import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { NightRoom, rooms, roomCodes, cleanCode } from "./room.mjs";
import { createLeaderboard } from "./leaderboard.mjs";
import { createProfiles } from "./profiles.mjs";
import { createAssets } from "./assets.mjs";
import { startDiscovery, lanUrls, lanAddresses } from "./lan.mjs";

const ROOM_NAME = "nightrider";

function cleanId(value) {
  return String(value ?? "").slice(0, 32);
}

function clampInt(value, lo, hi) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

function roomSummary(room) {
  if (!room) return null;
  // 房间摘要里带上“已经被占的颜色槽位”，加入房间的界面据此只显示还空着的颜色。
  const taken = [];
  try {
    room.state?.players?.forEach?.((p) => {
      const slot = Number(p?.slot);
      if (Number.isFinite(slot) && slot >= 0) taken.push(slot);
    });
  } catch {}
  return {
    roomId: room.roomId,
    code: room.roomCode || "",
    name: room.displayName || "Night ride",
    mode: room.roomMode || "multi",
    host: room.hostName || "",
    players: room.state?.players?.size || 0,
    max: room.maxClients || 16,
    taken,
    createdAt: room.createdAt || 0,
  };
}

function localRoomList() {
  return [...rooms]
    .filter((room) => room.roomVisible !== false)
    .map((room) => roomSummary(room))
    .filter(Boolean);
}

async function freePort(preferred) {
  for (let p = preferred; p < preferred + 12; p++) {
    const ok = await new Promise((resolve) => {
      const s = net.createServer();
      s.once("error", () => resolve(false));
      s.once("listening", () => s.close(() => resolve(true)));
      s.listen(p, "0.0.0.0");
    });
    if (ok) return p;
  }
  return preferred;
}

function openBrowser(url) {
  try {
    if (process.platform === "win32") {
      spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
    } else if (process.platform === "darwin") {
      spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
    } else {
      spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    }
  } catch {}
}

/** 谁在路上：沿用旧接口，HUD 右下角的小胶囊。 */
const presence = new Map();
function presenceCount() {
  const now = Date.now();
  for (const [id, p] of presence) if (now - p.t > 30_000) presence.delete(id);
  return presence.size;
}

async function makeHostPage(port, lan) {
  const urls = lanUrls(port);
  const primary = urls[0]?.url || `http://127.0.0.1:${port}/`;
  const qr = await QRCode.toDataURL(primary, {
    margin: 1,
    width: 360,
    color: { dark: "#f3e7cf", light: "#101018" },
  });
  const rows = urls.map((u) => `<li><code>${u.url}</code></li>`).join("");
  return `<!doctype html><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Nightrider · 联机大厅</title>
<style>
:root{color-scheme:dark}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:radial-gradient(circle at 50% 20%,#232441,#0a0a12 70%);color:#f0e6d2;font:16px/1.5 system-ui,sans-serif}
main{display:flex;gap:40px;align-items:center;flex-wrap:wrap;justify-content:center;padding:32px}
img{width:min(360px,80vw);border-radius:18px;box-shadow:0 20px 60px #0009}
h1{margin:0 0 6px;font-size:30px;letter-spacing:.04em}
p{margin:4px 0 14px;color:#a9a5bd}
ul{margin:0;padding-left:18px} li{margin:6px 0}
code{background:#ffffff12;padding:3px 8px;border-radius:6px}
a{color:#ffd58a}
.peers{margin-top:18px;font-size:14px;color:#a9a5bd}
</style>
<main>
<div><img src="${qr}" alt="扫码加入"></div>
<div style="max-width:380px">
<h1>Starlight Road</h1>
<p>手机扫码，或在同一 Wi‑Fi 下打开下面任一地址。</p>
<ul>${rows || "<li>没有检测到局域网地址，请检查 Wi‑Fi</li>"}</ul>
<p class="peers">本机：<a href="http://127.0.0.1:${port}/">http://127.0.0.1:${port}/</a></p>
<p class="peers">让朋友连同一个 Wi‑Fi，扫码或用上面的地址打开就能进同一局。</p>
</div>
</main>`;
}

export async function startServer({
  port = Number(process.env.PORT || 8070),
  host = process.env.HOST || "0.0.0.0",
  root = process.cwd(),
  dataDir = path.join(root, "data"),
  open = false,
  log = console.log,
  /** >0：主机窗口每几秒打一次 /api/host-ping，超过这个毫秒数没声就自动收摊。 */
  idleExitMs = 0,
} = {}) {
  let api = null;
  let lastHostPing = 0;
  const shutdown = async (code = 0) => {
    try { await api?.close?.(); } catch {}
    setTimeout(() => process.exit(code), 120);
  };
  const actualPort = await freePort(port);
  const assets = await createAssets(root);
  const leaderboard = createLeaderboard(dataDir);
  const profileStore = createProfiles(dataDir);
  const instanceId = randomUUID();
  const httpServer = http.createServer();
  const transport = new WebSocketTransport({
    server: httpServer,
    pingInterval: 30_000,
    pingMaxRetries: 3,
  });

  let discovery = null;

  const game = new Server({
    transport,
    greet: false,
    express: (app) => {
      app.disable("x-powered-by");
      app.use(express.json({ limit: "32kb" }));

      app.get("/api/leaderboard", (_req, res) => {
        res.json({ top: leaderboard.top(), count: leaderboard.count, warning: leaderboard.warning });
      });

      app.post("/api/leaderboard", (req, res) => {
        const body = req.body || {};
        if (body?.action === "start") {
          const issued = leaderboard.issueToken(req.ip || "");
          if (!issued.ok) return res.status(issued.code || 429).json(issued);
          return res.json(issued);
        }
        const result = leaderboard.submit(body, req.ip || "");
        if (!result.ok) return res.status(result.code || 400).json(result);
        res.json(result);
      });

      app.get("/api/profiles", (_req, res) => {
        res.json(profileStore.read());
      });

      // 档案写入限流：正常客户端一秒最多写一两次（本地去抖 1 s），
      // 这里给到 30 次/分钟，够用；被刷时直接 429，不让人把所有人的档案反复覆盖。
      const profileWrites = new Map();
      app.post("/api/profiles", (req, res) => {
        const ip = req.ip || "";
        const now = Date.now();
        const list = (profileWrites.get(ip) || []).filter((t) => now - t < 60_000);
        if (list.length >= 30) return res.status(429).json({ ok: false, message: "too many profile writes" });
        list.push(now);
        profileWrites.set(ip, list);
        res.json(profileStore.write(req.body || {}));
      });

      app.post("/api/presence", (req, res) => {
        const body = req.body || {};
        const id = cleanId(body?.id);
        if (body?.bye) presence.delete(id);
        else if (id) presence.set(id, { t: Date.now(), haul: clampInt(body?.haul, 0, 1e9) });

        const tonight = [...presence.values()].reduce((m, p) => Math.max(m, p.haul || 0), 0);
        res.json({ count: presenceCount(), best: Math.max(tonight, leaderboard.best()) });
      });

      app.get("/api/presence", (_req, res) => {
        res.json({ count: presenceCount(), best: leaderboard.best() });
      });

      app.get("/api/lan", async (_req, res) => {
        const urls = lanUrls(actualPort);
        const primary = urls[0]?.url || `http://127.0.0.1:${actualPort}/`;
        let qr = "";
        try {
          qr = await QRCode.toDataURL(primary, { margin: 1, width: 320 });
        } catch {}
        res.json({
          port: actualPort,
          room: ROOM_NAME,
          primary,
          urls,
          qr,
          peers: [...(discovery?.peers?.values?.() || [])].map((p) => ({
            id: p.id, name: p.name, urls: p.urls, address: p.address,
          })),
        });
      });

      app.get("/api/rooms", (_req, res) => {
        res.json({ ok: true, rooms: localRoomList() });
      });

      app.get("/api/rooms/find", (req, res) => {
        const code = cleanCode(req.query?.code);
        const id = code ? roomCodes.get(code) : "";
        const room = id ? [...rooms].find((r) => r.roomId === id) : null;
        if (!room) return res.status(404).json({ ok: false, message: "room not found" });
        res.json({ ok: true, room: roomSummary(room) });
      });

      app.get("/api/rooms/all", async (_req, res) => {
        const local = localRoomList();
        const peers = [...(discovery?.peers?.values?.() || [])];
        const remoteResults = await Promise.allSettled(
          peers.map(async (peer) => {
            const base = (peer.urls?.[0] || `http://${peer.address}:${peer.port}/`).replace(/\/+$/, "");
            const r = await fetch(`${base}/api/rooms`, { signal: AbortSignal.timeout(1500) });
            if (!r.ok) throw new Error(`room list ${r.status}`);
            const data = await r.json();
            return (data.rooms || []).map((room) => ({
              ...room,
              endpoint: base,
              server: peer.name || peer.address || "LAN",
              remote: true,
            }));
          }),
        );
        const remote = remoteResults.flatMap((result) => (result.status === "fulfilled" ? result.value : []));
        res.json({ ok: true, rooms: [...local, ...remote], peers: peers.length });
      });

      app.get("/host", async (_req, res) => {
        res.type("html").send(await makeHostPage(actualPort, lanAddresses()));
      });

      app.get("/api/health", (_req, res) => res.json({ ok: true, room: ROOM_NAME, port: actualPort }));

      // 主机窗口的心跳。GUI 开着窗口时每 3 秒打一次；窗口被关掉/被强杀/崩溃，
      // 心跳断掉，服务就自己退出——和多台真机一样，主机没了这局就没了。
      // 网页直接打开（没有 GUI）时没人打心跳，lastHostPing 一直是 0，不会被误杀。
      app.post("/api/host-ping", (_req, res) => {
        lastHostPing = Date.now();
        res.json({ ok: true });
      });

      // 主机窗口正常关闭时先走这里：落盘、断客机、退进程，比被强杀干净。
      app.post("/api/shutdown", (_req, res) => {
        res.json({ ok: true });
        setImmediate(() => shutdown(0));
      });

      // 调试面板的「服务器那一侧」：当前房间里服务器真正持有的状态
      app.get("/api/room", (_req, res) => {
        const room = [...rooms][0];
        if (!room) return res.json({ ok: false, room: null, players: 0 });
        try {
          const view = room.getInspectorView();
          res.json({
            ok: true,
            roomId: view.roomId,
            name: view.name,
            players: view.clients,
            maxClients: view.maxClients,
            elapsedTime: view.elapsedTime,
            stateSize: view.stateSize,
            state: view.state,
          });
        } catch (err) {
          res.status(500).json({ ok: false, message: err.message });
        }
      });

      // 静态资源兜底（Colyseus 的 /matchmake 路由在这之前已经被 core 拦走）
      app.use((req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        const file = assets.read(req.path);
        if (!file) {
          if (req.path.startsWith("/api/")) return res.status(404).json({ ok: false, message: "no such api" });
          return res.status(404).type("text/plain").send("404 " + req.path);
        }
        res.set("content-type", file.mime);
        res.set("cache-control", "no-cache");
        if (req.method === "HEAD") return res.end();
        res.send(file.body);
      });
    },
  });

  game.define(ROOM_NAME, NightRoom);

  await game.listen(actualPort, host);

  discovery = startDiscovery({
    port: actualPort,
    instanceId,
    name: `Nightrider · ${os.hostname()} · ${actualPort}`,
    onLog: (msg) => log(`  ${msg}`),
  });

  const urls = lanUrls(actualPort);
  log(`Starry Nightrider  http://127.0.0.1:${actualPort}/`);
  if (host === "0.0.0.0" || host === "::") {
    for (const u of urls) log(`  同一 Wi-Fi 下的其它设备：${u.url}`);
    if (urls.length) log(`  大厅二维码：http://127.0.0.1:${actualPort}/host`);
  }
  log(`Colyseus 房间 "${ROOM_NAME}" · 星星榜 /api/leaderboard · Ctrl+C 停止`);

  if (open) openBrowser(`http://127.0.0.1:${actualPort}/`);

  // 主机窗口心跳看门狗：收到过心跳之后，超过 idleExitMs 没再收到就认为窗口已经没了。
  // 从没收到过心跳时给 30 秒宽限（窗口冷启动慢），之后同样按没有窗口处理——
  // 这样就算 GUI 因为别的原因发不出心跳，也不会留下一个没人认领的服务。
  if (idleExitMs > 0) {
    const startedAt = Date.now();
    const watch = setInterval(() => {
      const last = lastHostPing || (Date.now() - startedAt < 30_000 ? Date.now() : startedAt);
      if (Date.now() - last <= idleExitMs) return;
      clearInterval(watch);
      log("主机窗口已经不在（心跳中断），服务自动退出");
      shutdown(0);
    }, 1000);
    watch.unref?.();
  }

  return (api = {
    game,
    port: actualPort,
    instanceId,
    close: async () => {
      discovery.stop();
      // 先落盘再关网络：存档器有 250–400 ms 去抖，GUI 关窗若强杀进程会把这段写丢掉。
      try { profileStore.flush(); } catch {}
      try { leaderboard.flush(); } catch {}
      await game.gracefullyShutdown(false);
      httpServer.close();
    },
    /** 只落盘、不关服务（GUI 收到关闭请求时可以先把数据写稳）。 */
    flush: () => {
      try { profileStore.flush(); } catch {}
      try { leaderboard.flush(); } catch {}
    },
  });
}
