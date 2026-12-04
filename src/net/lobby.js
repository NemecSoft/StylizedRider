/**
 * 主界面大厅：加入房间 / 局域网自动发现。
 * 创建房间和单机由 main.js 直接开始；这里只负责需要选房间的那一步。
 *
 * 加入房间这一步是玩家进游戏前的最后一道门，所以按正式流程做完整：
 *   1. 写自己的骑手名字（进房就用这个名字，同时写回档案）；
 *   2. 选颜色 —— 只列出**这个房间还空着**的颜色槽位（16 色，1 人房里剩 15 种，
 *      2 人房剩 14 种……），已经被别人穿上的颜色直接置灰不可选；
 *   3. 房间满 16 人时明确提示“服务器已满”，加入按钮不可用。
 */
import { tr } from "../i18n.js";
import { paintNeutral } from "../../shared/riderPalette.mjs";

const CLEAN = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
const SLOT_TOTAL = (slots) => (Array.isArray(slots) ? slots.length : 16);

export function netLobby({
  joinButton = null,
  discoverButton = null,
  onStart = () => {},
  getSlot = null,
  getHue = () => null,
  getName = () => "",
  slots = null,
} = {}) {
  const panel = document.createElement("div");
  panel.id = "lobby";
  panel.className = "lobby";
  panel.innerHTML = `
    <div class="lobby-card">
      <header>
        <h2 data-title>Join a room</h2>
        <button type="button" data-close title="Close">×</button>
      </header>
      <div class="lobby-body">
        <label class="lobby-code">
          <span>Room code</span>
          <input data-code maxlength="6" autocomplete="off" spellcheck="false" placeholder="ABCD12" />
        </label>
        <label class="lobby-code lobby-name">
          <span>Rider name</span>
          <input data-name maxlength="16" autocomplete="off" spellcheck="false" />
        </label>
        <div class="lobby-colors">
          <div class="lobby-colors-head">
            <span data-colors-title>Free colours</span>
            <b data-colors-count></b>
          </div>
          <div class="color-grid lobby-swatches" data-swatches></div>
          <p class="lobby-colors-note" data-colors-note></p>
        </div>
        <div class="lobby-actions">
          <button type="button" data-join class="primary">Join</button>
          <button type="button" data-scan>Scan LAN again</button>
        </div>
        <p class="lobby-status" data-status></p>
        <ul class="lobby-rooms" data-rooms></ul>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const q = (s) => panel.querySelector(s);
  let open = false;
  let timer = 0;
  let rooms = [];
  let busy = false;
  /** 当前选中的颜色槽位：默认沿用自己档案里的颜色。 */
  let picked = Number(getSlot?.() ?? 0) || 0;
  /** 这个房间已经被占用的槽位；null 表示还没查（房间码不完整）。 */
  let taken = null;
  let full = false;
  /** 这个房间的上限人数（多人房 16，单机房 1），用于“满了”的文案。 */
  let roomMax = SLOT_TOTAL(slots);
  let probeSeq = 0;
  let probeTimer = 0;

  const setStatus = (text, key = "") => {
    const el = q("[data-status]");
    el.textContent = text ? tr(text) : "";
    el.dataset.key = key;
  };

  const slotList = () => (Array.isArray(slots) && slots.length ? slots : Array.from({ length: 16 }, (_, i) => ({ hue: 0, tone: i >= 8 ? 1 : 0 })));
  const isFree = (i) => !taken || !taken.includes(i);

  function firstFree() {
    const n = slotList().length;
    for (let i = 0; i < n; i++) if (isFree(i)) return i;
    return -1;
  }

  function renderColors() {
    const wrap = q("[data-swatches]");
    const list = slotList();
    wrap.textContent = "";
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.dataset.slot = String(i);
      b.style.setProperty("--hue", String(s.hue));
      b.style.setProperty("--lit", s.tone ? "63%" : "44%");
      paintNeutral(b, s.tone);
      const free = isFree(i);
      if (!free) {
        b.disabled = true;
        b.classList.add("taken");
        b.title = tr("Taken by another rider");
      } else {
        b.title = tr("Pick this colour");
      }
      b.classList.toggle("on", i === picked);
      b.setAttribute("aria-checked", i === picked ? "true" : "false");
      b.addEventListener("click", () => {
        if (!isFree(i)) return;
        picked = i;
        renderColors();
      });
      wrap.appendChild(b);
    }

    const total = list.length;
    const left = taken ? Math.max(0, total - taken.length) : total;
    q("[data-colors-count]").textContent = `${left} / ${total}`;
    const note = q("[data-colors-note]");
    const joinBtn = q("[data-join]");
    if (taken === null) {
      note.textContent = tr("Enter a room code to see which colours are still free.");
      joinBtn.disabled = false;
    } else if (full || left === 0) {
      note.textContent = tr("This server is full ({max}/{max}). Try another room.").replaceAll("{max}", String(roomMax));
      joinBtn.disabled = true;
    } else {
      note.textContent = tr("{n} of {max} colours still free in this room.")
        .replace("{n}", String(left))
        .replaceAll("{max}", String(roomMax));
      joinBtn.disabled = false;
    }
  }

  /** 查这个房间现在还剩哪些颜色；房间码不完整时按“都空着”显示。 */
  async function probe(code) {
    const seq = ++probeSeq;
    if (!code || code.length < 6) {
      taken = null;
      full = false;
      renderColors();
      return;
    }
    let nextTaken = [];
    let nextFull = false;
    let nextMax = SLOT_TOTAL(slots);
    try {
      const res = await fetch(`/api/rooms/find?code=${encodeURIComponent(code)}`, { cache: "no-store" });
      const data = await res.json();
      if (data?.room) {
        nextTaken = Array.isArray(data.room.taken) ? data.room.taken.map(Number).filter((n) => n >= 0) : [];
        nextFull = Number(data.room.players) >= Number(data.room.max);
        nextMax = Number(data.room.max) || SLOT_TOTAL(slots);
      }
    } catch {
      nextTaken = [];
    }
    if (seq !== probeSeq) return; // 有更新的查询了，旧结果丢弃
    taken = nextTaken;
    full = nextFull;
    roomMax = nextMax;
    if (!isFree(picked)) {
      const alt = firstFree();
      if (alt >= 0) picked = alt;
    }
    renderColors();
  }

  const scheduleProbe = () => {
    clearTimeout(probeTimer);
    probeTimer = setTimeout(() => probe(CLEAN(q("[data-code]").value)), 320);
  };

  function renderRooms() {
    const list = q("[data-rooms]");
    list.textContent = "";
    if (!rooms.length) {
      const li = document.createElement("li");
      li.className = "lobby-empty";
      li.textContent = tr("No rooms found on this Wi‑Fi yet.");
      list.appendChild(li);
      return;
    }
    for (const room of rooms) {
      const li = document.createElement("li");
      li.className = "lobby-room";
      const isFull = Number(room.players) >= Number(room.max) && Number(room.max) > 0;
      li.classList.toggle("full", isFull);
      const info = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = room.name || "Night ride";
      const meta = document.createElement("span");
      meta.textContent = `${room.code || "—"} · ${Number(room.players) || 0}/${Number(room.max) || 16}${room.remote ? ` · ${room.server || "LAN"}` : ""}${isFull ? ` · ${tr("Full")}` : ""}`;
      info.append(name, meta);
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = tr("Select");
      button.addEventListener("click", (e) => {
        e.stopPropagation();
        selectRoom(room);
      });
      li.append(info, button);
      li.addEventListener("click", () => selectRoom(room));
      list.appendChild(li);
    }
  }

  /** 选中局域网里的一个房间：填房间码并查它还剩哪些颜色，最终由“加入”按钮统一提交。 */
  function selectRoom(room) {
    q("[data-code]").value = room.code || "";
    if (Array.isArray(room.taken)) {
      taken = room.taken.map(Number).filter((n) => n >= 0);
      full = Number(room.players) >= Number(room.max) && Number(room.max) > 0;
      if (!isFree(picked)) {
        const alt = firstFree();
        if (alt >= 0) picked = alt;
      }
      renderColors();
    } else {
      probe(room.code || "");
    }
    if (full) setStatus("That room is full.", "full");
    else setStatus("");
  }

  async function loadRooms({ announce = false } = {}) {
    if (busy) return;
    busy = true;
    if (announce) setStatus("Scanning the LAN…", "scanning");
    try {
      const res = await fetch("/api/rooms/all", { cache: "no-store" });
      const data = await res.json();
      rooms = Array.isArray(data.rooms) ? data.rooms : [];
      renderRooms();
      setStatus(rooms.length ? tr("Rooms found on this Wi‑Fi.") : "");
    } catch {
      rooms = [];
      renderRooms();
      setStatus("Local server is not running.", "offline");
    } finally {
      busy = false;
    }
  }

  function cleanName(v) {
    return String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
  }

  async function joinCode() {
    const code = CLEAN(q("[data-code]").value);
    if (code.length < 6) {
      setStatus("Enter the six-character room code.", "code");
      return;
    }
    q("[data-code]").value = code;
    // 提交前再查一次：房间可能刚好坐满，颜色也可能刚被人抢走。
    await probe(code);
    if (full) {
      setStatus("That room is full.", "full");
      return;
    }
    let free = isFree(picked);
    if (!free) {
      const alt = firstFree();
      if (alt < 0) {
        setStatus("That room is full.", "full");
        return;
      }
      picked = alt;
      free = true;
    }
    if (!free) return;
    renderColors();

    let room = rooms.find((r) => (r.code || "").toUpperCase() === code);
    if (!room) {
      try {
        const res = await fetch(`/api/rooms/find?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const data = await res.json();
        room = data?.room || null;
      } catch {}
    }
    if (!room) {
      setStatus("No room with that code.", "missing");
      return;
    }

    const name = cleanName(q("[data-name]").value) || getName() || "rider";
    close();
    onStart({
      mode: "join",
      endpoint: room.endpoint || null,
      roomId: room.roomId,
      code: room.code || "",
      slot: picked,
      hue: slotList()[picked]?.hue ?? getHue(),
      name,
    });
  }

  function openPanel(scan = true) {
    open = true;
    panel.classList.add("on");
    q("[data-title]").textContent = tr("Join a room");
    q("[data-code]").value = "";
    q("[data-name]").value = getName() || "";
    picked = Number(getSlot?.() ?? 0) || 0;
    taken = null;
    full = false;
    renderColors();
    setStatus("");
    clearInterval(timer);
    if (scan) {
      loadRooms({ announce: true });
      timer = setInterval(() => loadRooms(), 2500);
    }
    setTimeout(() => q("[data-code]").focus({ preventScroll: true }), 80);
  }

  function close() {
    open = false;
    panel.classList.remove("on");
    clearInterval(timer);
    timer = 0;
    clearTimeout(probeTimer);
  }

  q("[data-close]").addEventListener("click", close);
  q("[data-join]").addEventListener("click", joinCode);
  q("[data-scan]").addEventListener("click", () => loadRooms({ announce: true }));
  q("[data-code]").addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      joinCode();
    }
    if (e.key === "Escape") close();
  });
  q("[data-code]").addEventListener("input", () => {
    q("[data-code]").value = CLEAN(q("[data-code]").value);
    scheduleProbe();
  });
  q("[data-name]").addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      joinCode();
    }
    if (e.key === "Escape") close();
  });
  panel.addEventListener("click", (e) => {
    if (e.target === panel) close();
  });
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && open) close();
  });

  joinButton?.addEventListener("click", () => openPanel(true));
  discoverButton?.addEventListener("click", () => openPanel(true));

  renderColors();

  return { open: openPanel, close, get isOpen() { return open; } };
}
