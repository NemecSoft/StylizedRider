/**
 * 设置：显示模式、背景音乐、语言。
 * 显示模式通过 WebView2 的 postMessage 交给 StarryNightrider.exe；
 * 在浏览器里退化为 document.fullscreen。
 */
import { setLang, currentLang, tr } from "../i18n.js";
import { setMusicMode, setVolume, setMuted, isMuted } from "../audio/music.js";
import { formatHour } from "../game/tod.js";
import { SLOTS } from "../../shared/riderPalette.mjs";

const KEY = "nightrider-settings-v1";
const DEFAULTS = { display: "window", music: true, volume: 0.55, muted: false, zoom: 1 };
let state = { ...DEFAULTS };
let bound = false;
let todHour = 10.5;
let todHost = false;
let todConnected = false;
// 换色：由 main 注入“现在谁穿什么”和“我要换成哪个”，设置面板只负责画。
let colorRows = () => [];
let colorPick = () => {};
let colorConnected = false;

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "{}");
    state = { ...DEFAULTS, ...(raw && typeof raw === "object" ? raw : {}) };
  } catch {
    state = { ...DEFAULTS };
  }
  if (!["window", "fullscreen", "borderless"].includes(state.display)) state.display = "window";
  state.volume = Math.max(0, Math.min(1, Number(state.volume) || DEFAULTS.volume));
  state.music = state.music !== false;
  state.muted = !!state.muted;
  state.zoom = Math.max(0.6, Math.min(2.4, Number(state.zoom) || 1));
}

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
}

export function settings() {
  return { ...state };
}

function sendHost(mode) {
  const msg = `nr:display:${mode}`;
  try {
    if (window.chrome?.webview?.postMessage) {
      window.chrome.webview.postMessage(msg);
      return true;
    }
  } catch {}
  // 浏览器：全屏/无边框都退化成页面全屏；窗口模式退出。
  try {
    if (mode !== "window" && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else if (mode === "window" && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  } catch {}
  return false;
}

export function applyDisplay(mode, { persist = true } = {}) {
  if (!["window", "fullscreen", "borderless"].includes(mode)) return;
  state.display = mode;
  if (persist) save();
  sendHost(mode);
  syncRadio();
}

function syncRadio() {
  for (const b of document.querySelectorAll("[data-display]")) {
    b.classList.toggle("on", b.dataset.display === state.display);
    b.setAttribute("aria-checked", b.dataset.display === state.display ? "true" : "false");
  }
}

function syncAudio() {
  const slider = document.getElementById("set-volume");
  if (slider) slider.value = String(Math.round(state.volume * 100));
  const m = document.getElementById("set-music");
  if (m) m.checked = state.music;
  const mute = document.getElementById("set-mute");
  if (mute) mute.checked = state.muted;
  const label = document.getElementById("set-volume-label");
  if (label) label.textContent = `${Math.round(state.volume * 100)}%`;
  setVolume(state.volume);
  setMuted(state.muted);
}

function syncView() {
  const slider = document.getElementById("set-zoom");
  const label = document.getElementById("set-zoom-label");
  if (slider && document.activeElement !== slider) slider.value = String(Math.round(state.zoom * 100));
  if (label) label.textContent = `${Math.round(state.zoom * 100)}%`;
  window.dispatchEvent(new CustomEvent("nr:viewzoom", { detail: state.zoom }));
}

function syncLang() {
  for (const b of document.querySelectorAll("[data-lang]")) {
    b.classList.toggle("on", b.dataset.lang === currentLang());
  }
}

/**
 * 主循环每 0.25 秒把服务器时间喂进来。
 * 联机时只有房主可拖；其他人看到同一个时间，滑杆只读。
 */
export function syncTime(hour, host = false, connected = false) {
  todHour = Number.isFinite(Number(hour)) ? ((Number(hour) % 24) + 24) % 24 : 10.5;
  todHost = !!host;
  todConnected = !!connected;
  const slider = document.getElementById("set-tod");
  const label = document.getElementById("set-tod-label");
  const note = document.getElementById("set-tod-note");
  if (slider) {
    const locked = todConnected && !todHost;
    slider.disabled = locked;
    if (document.activeElement !== slider) slider.value = String(Math.round(todHour * 60));
  }
  if (label) label.textContent = formatHour(todHour);
  if (note) {
    if (todConnected && !todHost)
      note.textContent = tr("The sun follows the shared pool: sunflowers by day, orbs by night. Only the host can drag it.");
    else if (todConnected)
      note.textContent = tr("The sun follows the shared pool. You can drag it — it holds until the next change of day or night.");
    else note.textContent = tr("No room yet: the sun follows what you gather. Drag to set it by hand.");
  }
}


export function openSettings(mode = "title") {
  const panel = document.getElementById("settings");
  if (!panel) return;
  panel.dataset.mode = mode;
  panel.classList.remove("hidden");
  syncRadio();
  syncAudio();
  syncLang();
  syncView();
  syncTime(todHour, todHost, todConnected);
  syncColors(colorRows(), colorConnected);
}

/**
 * 16 个颜色槽位：有人穿着的置灰并显示名字，自己的高亮。
 * rows 由 main 提供（联机时读服务器，单机时读本地选择）。
 */
export function syncColors(rows, connected = false) {
  colorConnected = !!connected;
  const wrap = document.getElementById("set-colors");
  if (!wrap) return;
  if (!wrap.childElementCount) {
    for (const [slot, s] of SLOTS.entries()) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "swatch";
      b.dataset.slot = String(slot);
      b.style.setProperty("--hue", String(s.hue));
      b.style.setProperty("--lit", s.tone ? "70%" : "44%");
      b.setAttribute("role", "radio");
      b.addEventListener("click", () => colorPick(slot));
      wrap.appendChild(b);
    }
  }
  const list = Array.isArray(rows) && rows.length
    ? rows
    : SLOTS.map((s, slot) => ({ slot, owner: "", mine: false }));
  for (const row of list) {
    const b = wrap.querySelector(`.swatch[data-slot="${row.slot}"]`);
    if (!b) continue;
    const busy = !!row.owner && !row.mine;
    b.disabled = busy;
    b.classList.toggle("on", !!row.mine);
    b.classList.toggle("taken", busy);
    b.setAttribute("aria-checked", row.mine ? "true" : "false");
    b.title = busy ? `${tr("Taken by")} ${row.owner}` : tr("Rider colour");
  }
  const note = document.getElementById("set-colors-note");
  if (note) {
    note.textContent = colorConnected
      ? tr("Sixteen colours, one rider each. A colour someone already wears belongs to them.")
      : tr("Sixteen colours. In a room each colour belongs to one rider; the server hands you a free one if yours is taken.");
  }
}

/** main 注入：rows() 返回 [{slot, owner, mine}]，pick(slot) 处理点击。 */
export function bindColorPicker({ rows, pick } = {}) {
  if (typeof rows === "function") colorRows = rows;
  if (typeof pick === "function") colorPick = pick;
  syncColors(colorRows(), colorConnected);
}

export function closeSettings() {
  document.getElementById("settings")?.classList.add("hidden");
}

export function isSettingsOpen() {
  return !document.getElementById("settings")?.classList.contains("hidden");
}

export function initSettings() {
  if (bound) return;
  bound = true;
  load();

  for (const b of document.querySelectorAll("[data-display]")) {
    b.addEventListener("click", () => applyDisplay(b.dataset.display));
  }
  for (const b of document.querySelectorAll("[data-lang]")) {
    b.addEventListener("click", () => {
      setLang(b.dataset.lang);
      syncLang();
    });
  }
  document.getElementById("set-volume")?.addEventListener("input", (e) => {
    state.volume = Math.max(0, Math.min(1, Number(e.target.value) / 100));
    const label = document.getElementById("set-volume-label");
    if (label) label.textContent = `${Math.round(state.volume * 100)}%`;
    setVolume(state.volume);
    save();
  });
  document.getElementById("set-zoom")?.addEventListener("input", (e) => {
    state.zoom = Math.max(0.6, Math.min(2.4, Number(e.target.value) / 100 || 1));
    const label = document.getElementById("set-zoom-label");
    if (label) label.textContent = `${Math.round(state.zoom * 100)}%`;
    syncView();
    save();
  });
  document.getElementById("set-tod")?.addEventListener("input", (e) => {
    const slider = e.target;
    if (slider.disabled) return;
    const hour = Math.max(0, Math.min(23.983, Number(slider.value) / 60));
    todHour = hour;
    const label = document.getElementById("set-tod-label");
    if (label) label.textContent = formatHour(hour);
    // 主循环负责真正应用：主机发服务器，单人本地直接改。
    window.dispatchEvent(new CustomEvent("nr:tod-set", { detail: hour }));
  });
  document.getElementById("set-music")?.addEventListener("change", (e) => {
    state.music = !!e.target.checked;
    if (state.music) {
      setMusicMode(document.getElementById("settings")?.dataset.mode || "title");
    } else {
      setMuted(true);
    }
    save();
  });
  document.getElementById("set-mute")?.addEventListener("change", (e) => {
    state.muted = !!e.target.checked;
    setMuted(state.muted);
    save();
  });
  document.getElementById("settings-close")?.addEventListener("click", closeSettings);
  document.getElementById("settings")?.addEventListener("click", (e) => {
    if (e.target.id === "settings") closeSettings();
  });
  for (const id of ["btn-settings", "gallery-settings"]) {
    document.getElementById(id)?.addEventListener("click", () => openSettings("title"));
  }

  setVolume(state.volume);
  setMuted(state.muted || !state.music);
  applyDisplay(state.display, { persist: false });
  syncLang();
  syncView();
  syncColors(colorRows(), colorConnected);
  window.addEventListener("nr:lang", syncLang);
}

export function setMusicEnabled(on) {
  state.music = !!on;
  if (state.music) setMuted(false);
  else setMuted(true);
  save();
}
