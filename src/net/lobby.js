/**
 * 大厅：加入游戏（两栏）——左边房间列表，右边房间码。
 *
 * 布局照现代游戏的做法：
 *   · 左边大块：这个 Wi‑Fi 下正在开的房间，一行一个，底下是「加入所选房间」；
 *   · 右边小块：手输房间码 + 骑手名 + 空闲颜色，底下是「用房间码加入」。
 *
 * 颜色只列**这个房间还空着**的：16 色、1 人房剩 15 种，2 人房剩 14 种……
 * 一个都不剩就说明服务器满了，加入按钮直接不可用。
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
        <h2 data-title>Join game</h2>
        <button class="screen-back" type="button" data-close title="Back">← 返回</button>
      </header>
      <div class="lobby-grid">
        <section class="lobby-left">
          <div class="lobby-list-head">
            <span>Rooms on this Wi‑Fi</span>
            <button type="button" data-scan>Refresh</button>
          </div>
          <ul class="lobby-rooms" data-rooms></ul>
          <div class="lobby-actions">
            <button type="button" data-join class="primary">Join selected room</button>
          </div>
        </section>
        <aside class="lobby-right">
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
              <span>Free colours</span>
              <b data-colors-count></b>
            </div>
            <div class="color-grid lobby-swatches" data-swatches></div>
            <p class="lobby-colors-note" data-colors-note></p>
          </div>
          <div class="lobby-actions">
            <button type="button" data-join-code class="primary">Join with code</button>
          </div>
          <p class="lobby-status" data-status></p>
          <div class="page-tips">
            <b>How joining works</b>
            <ul>
              <li>Room codes are 4–12 characters. The host sends you one; type it here.</li>
              <li>On the same Wi‑Fi the room shows up in the list on the left — no code needed.</li>
              <li>16 riders per room, one colour each. The board only shows colours still free.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  `;
  document.body.appendChild(panel);

  const q = (s) => panel.querySelector(s);
  let open = false;
  let timer = 0;
  let rooms = [];
  let busy = false;
  /** 列表里选中的房间（没有就按右边手输的房间码走）。 */
  let chosen = null;
  /** 当前选中的颜色槽位：默认沿用自己档案里的颜色。 */
  let picked = Number(getSlot?.() ?? 0) || 0;
  /** 这个房间已经被占用的槽位；null 表示还没查（房间码不完整）。 */
  let taken = null;
  let full = false;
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

  /** 只画空着的颜色：有人穿着的直接不出现，而不是画一个灰点占位。 */
  function renderColors() {
    const wrap = q("[data-swatches]");
    const list = slotList();
    wrap.textContent = "";
    const free = [];
    for (let i = 0; i < list.length; i++) if (isFree(i)) free.push(i);
    if (taken && !free.includes(picked) && free.length) picked = free[0];

    for (const i of free) {
      const s = list[i];
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.dataset.slot = String(i);
      b.style.setProperty("--hue", String(s.hue));
      b.style.setProperty("--lit", s.tone ? "63%" : "44%");
      paintNeutral(b, s.tone);
      b.title = tr("Pick this colour");
      b.classList.toggle("on", i === picked);
      b.setAttribute("aria-checked", i === picked ? "true" : "false");
      b.addEventListener("click", () => {
        picked = i;
        renderColors();
      });
      wrap.appendChild(b);
    }

    const total = list.length;
    const left = taken ? Math.max(0, total - taken.length) : total;
    q("[data-colors-count]").textContent = `${left} / ${total}`;
    const note = q("[data-colors-note]");
    const codeBtn = q("[data-join-code]");
    const listBtn = q("[data-join]");
    const blocked = (taken !== null && (full || left === 0));
    if (taken === null) {
      note.textContent = tr("Enter a room code to see which colours are still free.");
    } else if (blocked) {
      note.textContent = tr("This server is full ({max}/{max}). Try another room.").replaceAll("{max}", String(roomMax));
    } else {
      note.textContent = tr("{n} of {max} colours still free in this room.")
        .replace("{n}", String(left))
        .replaceAll("{max}", String(roomMax));
    }
    if (codeBtn) codeBtn.disabled = blocked;
    if (listBtn) listBtn.disabled = !!chosen && blocked;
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
    probeTimer = setTimeout(() => probe(CLEAN(q("[data-code]").value)), 300);
  };

  /** 还没拿到列表时先摆一行字，别留一块空黑。 */
  function renderPlaceholder(text) {
    const list = q("[data-rooms]");
    list.textContent = "";
    const li = document.createElement("li");
    li.className = "lobby-empty";
    li.textContent = tr(text);
    list.appendChild(li);
  }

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
      li.classList.toggle("sel", chosen && chosen.code === room.code);
      const info = document.createElement("div");
      const name = document.createElement("b");
      name.textContent = room.name || "Night ride";
      const meta = document.createElement("span");
      const where = room.remote ? ` · ${room.server || "LAN"}` : "";
      meta.textContent = `${room.code || "—"} · ${Number(room.players) || 0}/${Number(room.max) || 16}${where}${isFull ? ` · ${tr("Full")}` : ""}`;
      info.append(name, meta);
      const tag = document.createElement("i");
      tag.className = "lobby-badge";
      tag.textContent = isFull ? tr("Full") : tr("Open");
      li.append(info, tag);
      li.addEventListener("click", () => selectRoom(room));
      li.addEventListener("dblclick", () => {
        selectRoom(room);
        joinChosen();
      });
      list.appendChild(li);
    }
  }

  /** 选中列表里的一个房间：填房间码、查它还空着哪些颜色。 */
  function selectRoom(room) {
    chosen = room;
    q("[data-code]").value = room.code || "";
    if (Array.isArray(room.taken)) {
      taken = room.taken.map(Number).filter((n) => n >= 0);
      full = Number(room.players) >= Number(room.max) && Number(room.max) > 0;
      roomMax = Number(room.max) || SLOT_TOTAL(slots);
      if (!isFree(picked)) {
        const alt = firstFree();
        if (alt >= 0) picked = alt;
      }
      renderColors();
    } else {
      probe(room.code || "");
    }
    renderRooms();
    if (full) setStatus("That room is full.", "full");
    else setStatus("");
  }

  async function loadRooms({ announce = false } = {}) {
    if (busy) return;
    busy = true;
    if (announce) setStatus("Scanning the Wi‑Fi…", "scanning");
    try {
      const res = await fetch("/api/rooms/all", { cache: "no-store" });
      const data = await res.json();
      rooms = Array.isArray(data.rooms) ? data.rooms : [];
      // 选中的房间可能已经关了：清掉高亮，但房间码留着，玩家还能手动试。
      if (chosen && !rooms.some((r) => r.code === chosen.code)) chosen = null;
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

  /** 真正进房：颜色、槽位、出生点由服务器裁决，这里只提交“想坐哪”。 */
  async function startWithRoom(room, code) {
    if (!room) {
      setStatus("No room with that code.", "missing");
      return;
    }
    if (full) {
      setStatus("That room is full.", "full");
      return;
    }
    if (!isFree(picked)) {
      const alt = firstFree();
      if (alt < 0) {
        setStatus("That room is full.", "full");
        return;
      }
      picked = alt;
    }
    const name = cleanName(q("[data-name]").value) || getName() || "rider";
    close();
    onStart({
      mode: "join",
      endpoint: room.endpoint || null,
      roomId: room.roomId,
      code: room.code || code || "",
      slot: picked,
      hue: slotList()[picked]?.hue ?? getHue(),
      name,
    });
  }

  async function findRoom(code) {
    let room = rooms.find((r) => (r.code || "").toUpperCase() === code) || null;
    if (!room) {
      try {
        const res = await fetch(`/api/rooms/find?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const data = await res.json();
        room = data?.room || null;
      } catch {}
    }
    return room;
  }

  /** 左边：加入列表里选中的那个房间。 */
  async function joinChosen() {
    if (!chosen) {
      setStatus("Pick a room on the left first.", "missing");
      return;
    }
    await probe(chosen.code || "");
    if (full) {
      setStatus("That room is full.", "full");
      return;
    }
    await startWithRoom(chosen, chosen.code);
  }

  /** 右边：用手输的房间码加入。 */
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
    const room = await findRoom(code);
    await startWithRoom(room, code);
  }

  function openPanel(scan = true) {
    open = true;
    panel.classList.add("on");
    q("[data-title]").textContent = tr("Join game");
    q("[data-code]").value = "";
    q("[data-name]").value = getName() || "";
    picked = Number(getSlot?.() ?? 0) || 0;
    taken = null;
    full = false;
    chosen = null;
    renderColors();
    setStatus("");
    clearInterval(timer);
    // 先摆一行"正在扫"，列表接口（还要问同网段的其他机器）回来之前不留空白。
    renderPlaceholder("Scanning the Wi‑Fi…");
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
  q("[data-join]").addEventListener("click", joinChosen);
  q("[data-join-code]").addEventListener("click", joinCode);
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
    chosen = null;
    renderRooms();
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

