/**
 * 档案/每日目标的界面层。
 * 数据在 game/profile.js，这里只负责渲染和交互。
 */
import { tr } from "../i18n.js";
import {
  active, profiles, select, create, update, levelInfo, title, goalRows, SLOTS, onProfileChange,
} from "../game/profile.js";
import { paintNeutral, neutralStyle } from "../../shared/riderPalette.mjs";

let current = null;
let changeCb = null;

function el(id) {
  return document.getElementById(id);
}

function hueColor(hue, s = 76, l = 59) {
  return `hsl(${hue}, ${s}%, ${l}%)`;
}

function profileCard(p) {
  const lv = levelInfo(p.xp);
  el("pf-avatar").style.setProperty("--hue", String(p.hue));
  el("pf-avatar").style.setProperty("--lit", p.tone ? "70%" : "46%");
  paintNeutral(el("pf-avatar"), p.tone);
  el("pf-name").textContent = p.name;
  el("pf-level").textContent = `${tr("Lv.")}${lv.level}`;
  el("pf-title").textContent = title(lv.level);
  el("pf-xp-fill").style.width = `${Math.round(lv.progress * 100)}%`;
  el("pf-xp-label").textContent = `${Math.round(lv.into)} / ${lv.span} ${tr("XP")}`;
  el("pf-stars").textContent = Math.round(p.stars).toLocaleString();
  el("pf-distance").textContent = `${(p.distance / 1000).toFixed(1)} ${tr("km")}`;
  el("pf-deliveries").textContent = Math.round(p.deliveries).toLocaleString();
}

function dailyCard() {
  const rows = goalRows();
  const wrap = el("daily-rows");
  if (!wrap) return;
  wrap.textContent = "";
  for (const row of rows) {
    const line = document.createElement("div");
    line.className = `daily-row${row.done ? " done" : ""}`;
    const pct = Math.min(100, Math.round((row.value / row.target) * 100));
    line.innerHTML = `
      <div class="daily-head"><span>${row.label}</span><b>${Math.min(row.value, row.target).toLocaleString()} / ${row.target.toLocaleString()}</b></div>
      <div class="daily-bar"><i style="width:${pct}%"></i></div>
    `;
    wrap.appendChild(line);
  }
}

function render() {
  current = active();
  const p = current;
  if (!p) return;
  profileCard(p);
  dailyCard();
  renderList();
  window.dispatchEvent(new CustomEvent("nr:profile", { detail: { ...p } }));
}

function renderHues() {
  const wrap = el("pf-hues");
  if (!wrap) return;
  wrap.textContent = "";
  // 16 个槽位＝8 色相 ×2 明度；档案里存槽位号，服务器也按槽位发牌。
  SLOTS.forEach((s, slot) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "swatch";
    b.dataset.slot = String(slot);
    b.style.setProperty("--hue", String(s.hue));
    b.style.setProperty("--lit", s.tone ? "70%" : "44%");
    paintNeutral(b, s.tone);
    b.title = tr("Rider colour");
    b.classList.toggle("on", Number(current?.slot) === slot);
    b.addEventListener("click", () => {
      update({ slot });
      for (const x of wrap.querySelectorAll(".swatch")) x.classList.toggle("on", Number(x.dataset.slot) === slot);
      render();
    });
    wrap.appendChild(b);
  });
}

function renderList() {
  const list = el("pf-list");
  if (!list) return;
  list.textContent = "";
  for (const p of profiles()) {
    const lv = levelInfo(p.xp);
    const row = document.createElement("button");
    row.type = "button";
    row.className = `pf-row${p.id === current?.id ? " on" : ""}`;
    row.innerHTML = `
      <span class="pf-dot" style="--hue:${p.hue};${neutralStyle(p.tone)}"></span>
      <span class="pf-row-main"><b>${escapeHtml(p.name)}</b><i>Lv.${lv.level} · ${title(lv.level)} · ${Math.round(p.stars).toLocaleString()} ✦</i></span>
      <span class="pf-row-use">${p.id === current?.id ? tr("Playing") : tr("Choose")}</span>
    `;
    row.addEventListener("click", () => {
      select(p.id);
      render();
      renderHues();
      changeCb?.(active());
      closeProfiles();
    });
    list.appendChild(row);
  }
}

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function openProfiles() {
  el("profiles")?.classList.remove("hidden");
  renderHues();
  renderList();
  el("pf-name")?.focus();
}

export function closeProfiles() {
  el("profiles")?.classList.add("hidden");
}

export function profileSelectedHue() {
  return active()?.hue ?? SLOTS[0].hue;
}

export function profileSelectedSlot() {
  return active()?.slot ?? 0;
}

export function initProfileUI({ onChange } = {}) {
  changeCb = onChange;
  render();
  renderHues();
  el("pf-switch")?.addEventListener("click", openProfiles);
  el("profiles-close")?.addEventListener("click", closeProfiles);
  el("profiles")?.addEventListener("click", (e) => {
    if (e.target.id === "profiles") closeProfiles();
  });
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape" && !el("profiles")?.classList.contains("hidden")) {
      e.stopPropagation();
      closeProfiles();
    }
  }, true);
  el("pf-create-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = el("pf-new-name")?.value || "";
    const slot = Number(el("pf-hues")?.querySelector(".swatch.on")?.dataset.slot) || 0;
    create(name, slot);
    render();
    renderHues();
    changeCb?.(active());
    closeProfiles();
  });
  onProfileChange(() => {
    render();
    renderHues();
  });
  window.addEventListener("nr:lang", () => {
    render();
    renderHues();
  });
}
