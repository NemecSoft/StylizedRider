/**
 * 局域网自动发现。
 *
 * 浏览器本身不能发 UDP，所以这里做两件事：
 *   1. 服务器每隔 2 秒广播一个 UDP beacon（41234），同网段的另一个
 *      Nightrider 实例能看见它；exe 的 --find 模式就是靠这个自动打开网页。
 *   2. 同时发布 mDNS 服务（starlight-rider），供支持 Bonjour 的工具发现。
 * 手机端最终用大厅里的二维码 / 网址进入（扫码一次，之后浏览器会记住）。
 */
import dgram from "node:dgram";
import os from "node:os";
import Bonjour from "bonjour-service";

export const DISCOVERY_PORT = 41234;
export const APP_ID = "stylized-rider";

export function lanAddresses() {
  const out = [];
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const n of list || []) {
      if (n.family !== "IPv4" || n.internal) continue;
      out.push({ address: n.address, netmask: n.netmask });
    }
  }
  // 优先真实 Wi‑Fi/有线的私有地址；VPN 虚拟网卡（26.x）和 WSL 排在后面
  const score = (ip) => {
    if (ip.startsWith("192.168.")) return 0;
    if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return 1;
    if (ip.startsWith("10.")) return 2;
    if (ip.startsWith("169.254.")) return 9;
    return 5;
  };
  return out.sort((a, b) => score(a.address) - score(b.address));
}

export function lanUrls(port) {
  return lanAddresses().map((n) => ({
    url: `http://${n.address}:${port}/`,
    address: n.address,
    label: `http://${n.address}:${port}/`,
  }));
}

function broadcastTargets() {
  const targets = new Set(["255.255.255.255"]);
  for (const n of lanAddresses()) {
    const ip = n.address.split(".").map(Number);
    const mask = (n.netmask || "255.255.255.0").split(".").map(Number);
    const b = ip.map((v, i) => (v | (~mask[i] & 255)) >>> 0).join(".");
    targets.add(b);
  }
  return [...targets];
}

/**
 * 启动广播 + 监听。返回 { peers, stop }。
 * peers 是 Map<instanceId, {id,name,port,urls,at,address}>，8 秒没心跳就过期。
 */
export function startDiscovery({ port, instanceId, name = "Starlight Road", onPeer, onLog } = {}) {
  const peers = new Map();
  const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
  let timer = 0;
  let bonjour = null;
  let closed = false;

  const payload = () => JSON.stringify({
    app: APP_ID,
    id: instanceId,
    name,
    port,
    urls: lanUrls(port).map((u) => u.url),
    at: Date.now(),
  });

  function announce() {
    if (closed) return;
    const buf = Buffer.from(payload());
    for (const host of broadcastTargets()) {
      socket.send(buf, DISCOVERY_PORT, host, () => {});
    }
  }

  socket.on("error", (err) => onLog?.(`LAN broadcast unavailable: ${err.message}`));
  socket.on("message", (buf, rinfo) => {
    let msg;
    try {
      msg = JSON.parse(buf.toString("utf8"));
    } catch {
      return;
    }
    if (msg?.app !== APP_ID || !msg.id || msg.id === instanceId) return;
    const peer = {
      id: String(msg.id),
      name: String(msg.name || "Nightrider"),
      port: Number(msg.port) || 0,
      urls: Array.isArray(msg.urls) ? msg.urls : [],
      address: rinfo.address,
      at: Date.now(),
    };
    peers.set(peer.id, peer);
    onPeer?.(peer);
  });

  socket.bind(DISCOVERY_PORT, () => {
    try { socket.setBroadcast(true); } catch {}
    announce();
    timer = setInterval(() => {
      for (const [id, p] of peers) if (Date.now() - p.at > 8000) peers.delete(id);
      announce();
    }, 2000);
    timer.unref?.();
  });

  try {
    bonjour = new Bonjour({}, (err) => onLog?.(`mDNS: ${err.message}`));
    const service = bonjour.publish({
      name,
      type: "starlight-rider",
      port,
      txt: { app: APP_ID, id: instanceId },
    });
    service?.on?.("error", (err) => onLog?.(`mDNS publish: ${err.message}`));
  } catch (err) {
    onLog?.(`mDNS publish failed: ${err.message}`);
  }

  return {
    peers,
    stop() {
      closed = true;
      clearInterval(timer);
      try { socket.close(); } catch {}
      try { bonjour?.destroy(); } catch {}
    },
  };
}

/** --find 模式：只听 4 秒，收集同网段的房间，然后退出。 */
export function discoverFor(ms = 4000) {
  return new Promise((resolve) => {
    const found = new Map();
    const socket = dgram.createSocket({ type: "udp4", reuseAddr: true });
    const done = () => {
      try { socket.close(); } catch {}
      resolve([...found.values()]);
    };
    socket.on("error", done);
    socket.on("message", (buf, rinfo) => {
      try {
        const msg = JSON.parse(buf.toString("utf8"));
        if (msg?.app !== APP_ID || !msg.id || !msg.port) return;
        found.set(msg.id, {
          id: msg.id, name: msg.name || "Nightrider", port: msg.port,
          urls: Array.isArray(msg.urls) ? msg.urls : [],
          address: rinfo.address,
        });
      } catch {}
    });
    socket.bind(DISCOVERY_PORT, () => {
      try { socket.setBroadcast(true); } catch {}
      setTimeout(done, ms).unref?.();
    });
  });
}
