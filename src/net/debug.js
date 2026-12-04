/**
 * 客户端联机调试面板。
 *
 * 按 F2（或点 HUD 右下角的 ▤）打开：
 *   · 每一条服务器发来的 state patch / 消息，带时间、方向、大小和内容
 *   · 客户端发出的 pose/me/hit/say
 *   · ping、房间号、sessionId、补丁/消息/字节速率
 *   · 每 2 秒向 /api/room 拉一次服务器侧权威状态，对照本地解码结果
 *
 * 真机调试：在网址后面加 ?debug 会自动打开。
 */
export function netDebug(net, { button = null } = {}) {
  const panel = document.createElement("div");
  panel.id = "net-debug";
  panel.className = "net-debug";
  panel.innerHTML = `
    <header>
      <b>COLYSEUS</b><span class="dbg-live" data-live>● live</span>
      <span class="dbg-room" data-room></span>
      <button type="button" data-copy title="Copy the whole trace as JSON">copy</button>
      <button type="button" data-pause title="Pause the stream">pause</button>
      <button type="button" data-clear title="Clear the trace">clear</button>
      <button type="button" data-close title="Close (F2)">×</button>
    </header>
    <div class="dbg-stats">
      <span>S→C <b data-in-rate>0</b>/s · <b data-in-bytes>0</b> B/s</span>
      <span>C→S <b data-out-rate>0</b>/s · <b data-out-bytes>0</b> B/s</span>
      <span>ping <b data-ping>–</b> ms</span>
      <span>players <b data-players>0</b></span>
    </div>
    <div class="dbg-server">
      <span data-server>server: –</span>
      <button type="button" data-snapshot title="Fetch /api/room now">server state</button>
    </div>
    <pre class="dbg-snapshot" data-snapshot-box hidden></pre>
    <ol class="dbg-rows" data-rows></ol>
    <footer>F2 close · S→C = server → client (decoded) · C→S = your messages</footer>
  `;
  document.body.appendChild(panel);

  const q = (sel) => panel.querySelector(sel);
  const rowsEl = q("[data-rows]");
  const liveEl = q("[data-live]");
  const roomEl = q("[data-room]");
  const snapshotBox = q("[data-snapshot-box]");
  const serverEl = q("[data-server]");
  let open = false;
  let paused = false;
  let lastRowsAt = 0;
  let lastTrace = "";
  let prev = null;
  let serverAt = 0;

  function toggle(value = !open) {
    open = !!value;
    panel.classList.toggle("on", open);
    if (open) refresh(true);
  }

  function autoOpen() {
    const params = new URLSearchParams(location.search);
    const hash = String(location.hash || "").toLowerCase();
    if (params.has("debug") || hash.includes("debug")) toggle(true);
  }

  button?.addEventListener("click", () => toggle());
  q("[data-close]").addEventListener("click", () => toggle(false));
  q("[data-clear]").addEventListener("click", () => {
    net.debug.clear();
    lastTrace = "";
    refresh(true);
  });
  q("[data-pause]").addEventListener("click", (e) => {
    paused = !paused;
    e.currentTarget.textContent = paused ? "resume" : "pause";
    e.currentTarget.classList.toggle("on", paused);
  });
  q("[data-copy]").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(net.debug.trace, null, 1));
      q("[data-copy]").textContent = "copied";
      setTimeout(() => (q("[data-copy]").textContent = "copy"), 1200);
    } catch {}
  });
  q("[data-snapshot]").addEventListener("click", () => fetchServer(true));

  async function fetchServer(force = false) {
    const now = performance.now();
    if (!force && now - serverAt < 2000) return;
    serverAt = now;
    try {
      const res = await fetch("/api/room", { cache: "no-store" });
      const data = await res.json();
      if (!data.ok) {
        serverEl.textContent = "server: no active room yet";
        return;
      }
      serverEl.textContent = `server: ${data.players}/${data.maxClients} players · ${data.stateSize || 0} B state`;
      if (force) {
        snapshotBox.hidden = false;
        snapshotBox.textContent = JSON.stringify(data.state, null, 2).slice(0, 6000);
      }
    } catch (err) {
      serverEl.textContent = "server: unreachable";
    }
  }

  function preview(ev) {
    const data = ev.data;
    if (ev.type === "state:patch" && data?.players) {
      return data.players.map((p) => `${String(p.id).slice(0, 5)} ${p.x}/${p.z} h${p.heading} ✦${p.total || 0}`).join("  ");
    }
    if (ev.type === "state:full") return `players=${data?.players} tick=${data?.tick}`;
    let text = "";
    try { text = JSON.stringify(data); } catch { text = String(data); }
    return text.length > 220 ? text.slice(0, 220) + "…" : text;
  }

  function paintRows(now) {
    const trace = net.debug.trace;
    const latest = trace.length ? `${trace.length}:${trace[trace.length - 1].t}` : "0";
    if (latest === lastTrace && now - lastRowsAt < 500) return;
    lastTrace = latest;
    lastRowsAt = now;
    if (paused) return;
    const slice = trace.slice(-80).reverse();
    const frag = document.createDocumentFragment();
    for (const ev of slice) {
      const li = document.createElement("li");
      li.className = ev.dir === "in" ? "in" : "out";
      const t = new Date(ev.t);
      const hh = String(t.getHours()).padStart(2, "0");
      const mm = String(t.getMinutes()).padStart(2, "0");
      const ss = String(t.getSeconds()).padStart(2, "0");
      const ms = String(t.getMilliseconds()).padStart(3, "0");
      li.innerHTML = `<time>${hh}:${mm}:${ss}.${ms}</time><i>${ev.dir === "in" ? "S→C" : "C→S"}</i><b>${ev.type}</b><s>${ev.size}B</s><span></span>`;
      li.querySelector("span").textContent = preview(ev);
      frag.appendChild(li);
    }
    rowsEl.replaceChildren(frag);
  }

  function refresh(force = false) {
    if (!open) return;
    const now = performance.now();
    if (!prev) prev = { at: now, patches: 0, msgs: 0, sent: 0, inb: 0, outb: 0 };
    const dt = Math.max(0.2, (now - prev.at) / 1000);
    const dbg = net.debug;
    const rates = {
      in: (dbg.messages - prev.msgs) / dt,
      out: (dbg.sent - prev.sent) / dt,
      inb: (dbg.bytesIn - prev.inb) / dt,
      outb: (dbg.bytesOut - prev.outb) / dt,
    };
    if (now - prev.at > 1000 || force) {
      q("[data-in-rate]").textContent = rates.in.toFixed(1);
      q("[data-in-bytes]").textContent = Math.round(rates.inb);
      q("[data-out-rate]").textContent = rates.out.toFixed(1);
      q("[data-out-bytes]").textContent = Math.round(rates.outb);
      q("[data-ping]").textContent = dbg.ping && dbg.ping < 1500 ? dbg.ping.toFixed(0) : "–";
      q("[data-players]").textContent = String(net.count || 0);
      prev = { at: now, patches: dbg.patches, msgs: dbg.messages, sent: dbg.sent, inb: dbg.bytesIn, outb: dbg.bytesOut };
    }
    liveEl.textContent = dbg.connected ? "● live" : "○ waiting";
    liveEl.classList.toggle("off", !dbg.connected);
    roomEl.textContent = dbg.roomId ? `${dbg.roomId} · ${String(dbg.sessionId).slice(0, 6)}` : (dbg.endpoint || "");
    paintRows(now);
    fetchServer(false);
  }

  window.addEventListener("keydown", (e) => {
    if (e.key === "F2" || (e.key === "`" && e.ctrlKey)) {
      e.preventDefault();
      toggle();
    }
    if (e.key === "Escape" && open) toggle(false);
  });

  const timer = setInterval(() => refresh(false), 250);
  window.addEventListener("pagehide", () => clearInterval(timer));
  autoOpen();
  return { toggle, get open() { return open; } };
}
