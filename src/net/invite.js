/**
 * 联机大厅：把「怎么让手机进来」做成一个能点开的面板。
 * 数据来自 /api/lan（服务器知道自己的局域网地址并生成了二维码）。
 */
export function netInvite({ buttons = [] } = {}) {
  const panel = document.createElement("div");
  panel.id = "invite";
  panel.className = "invite";
  panel.innerHTML = `
    <div class="invite-card">
      <header><h2>Ride with friends</h2><button type="button" data-close title="Close">×</button></header>
      <div class="invite-body">
        <div class="invite-qr"><img data-qr alt="Scan to join" /><span data-qr-note>same Wi‑Fi</span></div>
        <div class="invite-info">
          <p class="invite-lead">Scan with a phone, or open this address on another computer.</p>
          <p class="invite-url"><code data-url>…</code><button type="button" data-copy>copy</button></p>
          <ul data-urls></ul>
          <p class="invite-peers" data-peers></p>
          <p class="invite-actions">
            <a data-host href="/host" target="_blank" rel="noopener">Open lobby screen ↗</a>
            <span>Phones: share → Add to Home Screen for a full-screen ride.</span>
          </p>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const q = (s) => panel.querySelector(s);
  let timer = 0;
  let open = false;

  async function load() {
    try {
      const res = await fetch("/api/lan", { cache: "no-store" });
      const data = await res.json();
      q("[data-qr]").src = data.qr || "";
      q("[data-url]").textContent = data.primary || "";
      const urls = (data.urls || []).map((u) => `<li><code>${u.url}</code></li>`).join("");
      q("[data-urls]").innerHTML = urls || "<li>No LAN address found — check Wi‑Fi.</li>";
      const peers = data.peers || [];
      q("[data-peers]").innerHTML = peers.length
        ? "Nearby rooms: " + peers.map((p) => `<a href="${p.urls?.[0] || "#"}">${p.name}</a>`).join(" · ")
        : "No other Nightrider on this Wi‑Fi yet.";
      q("[data-host]").href = "/host";
    } catch {
      q("[data-qr-note]").textContent = "server offline";
      q("[data-url]").textContent = "Start the Nightrider server to invite friends.";
      q("[data-urls]").textContent = "";
      q("[data-peers]").textContent = "";
    }
  }

  function toggle(value = !open) {
    open = !!value;
    panel.classList.toggle("on", open);
    clearInterval(timer);
    if (open) {
      load();
      timer = setInterval(load, 3000);
    }
  }

  q("[data-close]").addEventListener("click", () => toggle(false));
  panel.addEventListener("click", (e) => {
    if (e.target === panel) toggle(false);
  });
  q("[data-copy]").addEventListener("click", async () => {
    const text = q("[data-url]").textContent;
    if (!text || text.startsWith("Start")) return;
    try {
      await navigator.clipboard.writeText(text);
      q("[data-copy]").textContent = "copied";
      setTimeout(() => (q("[data-copy]").textContent = "copy"), 1200);
    } catch {}
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) toggle(false);
  });
  for (const b of buttons) b?.addEventListener("click", () => toggle());
  return { toggle, get open() { return open; } };
}
