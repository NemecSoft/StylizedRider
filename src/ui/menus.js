/**
 * 主界面菜单：创建主机 / 加入游戏 / 设置 / 关于 / 退出。
 *
 * 设计上的两条硬规矩：
 *   1. 没有"单机版"这个分叉。所有局都由服务器驱动：
 *      「公开」关掉 = 在同一个服务器、同一个端口上开一个不上列表、上限 1 人的房间，
 *      别人看不到也进不来，你一个人骑。这样单机/联机走的是同一段代码，没有第二套逻辑。
 *   2. 菜单是竖排的行，不是一排胶囊按钮：主标题大、说明小，视线一路往下，
 *      和《星夜》那张画旁边的说明牌一个调子。
 */
import { tr } from "../i18n.js";

const q = (id) => document.getElementById(id);
const T = (text) => tr(text);

function cleanText(v, max = 24) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
}

export function initMenus({
  onHost,
  onJoin,
  onSettings,
  onQuit,
  getName = () => "rider",
  getSlot = () => 0,
} = {}) {
  const hostPanel = q("host-panel");
  const aboutPanel = q("about-panel");
  const title = q("host-title");
  const pub = q("host-public");
  const pubNote = q("host-public-note");
  const colorNote = q("host-color-note");
  const count = q("host-color-count");

  /** 面板开着的时候，画里的键盘（WASD/空格）不该继续吃按键。 */
  let openPanel = null;

  function syncPublicNote() {
    const on = !!pub.checked;
    pubNote.textContent = on
      ? T("Public: this room shows up on the Wi‑Fi list and takes up to 16 riders.")
      : T("Private: this room is not listed and only you can join — a solo ride that still runs on the server.");
    pubNote.dataset.mode = on ? "public" : "private";
  }

  function syncHostColors() {
    const wrap = q("swatches");
    const total = wrap ? wrap.childElementCount : 16;
    if (count) count.textContent = `${total}`;
    if (colorNote) colorNote.textContent = T("A colour someone already wears in a public room belongs to them. The server decides when you walk in.");
  }

  function show(panel) {
    if (!panel) return;
    panel.classList.remove("hidden");
    openPanel = panel;
  }

  function hide(panel) {
    if (!panel) return;
    panel.classList.add("hidden");
    if (openPanel === panel) openPanel = null;
  }

  function openHost() {
    if (title) title.value = `${cleanText(getName(), 16) || "rider"}’s room`;
    syncPublicNote();
    syncHostColors();
    show(hostPanel);
    setTimeout(() => title?.focus({ preventScroll: true }), 60);
  }

  function openAbout() {
    const v = q("about-version");
    if (v && !v.dataset.filled) {
      v.dataset.filled = "1";
      v.textContent = document.documentElement.dataset.version || "v1.0";
    }
    show(aboutPanel);
  }

  q("menu-host")?.addEventListener("click", () => (onHost ? openHost() : null));
  q("menu-join")?.addEventListener("click", () => onJoin?.());
  q("menu-settings")?.addEventListener("click", () => onSettings?.());
  q("menu-about")?.addEventListener("click", () => openAbout());
  q("menu-quit")?.addEventListener("click", () => onQuit?.());

  pub?.addEventListener("change", syncPublicNote);
  q("host-close")?.addEventListener("click", () => hide(hostPanel));
  q("host-cancel")?.addEventListener("click", () => hide(hostPanel));
  q("host-start")?.addEventListener("click", () => {
    const name = cleanText(title?.value, 24);
    const isPublic = !!pub.checked;
    hide(hostPanel);
    onHost?.({ title: name, public: isPublic, slot: getSlot() });
  });
  q("about-close")?.addEventListener("click", () => hide(aboutPanel));
  q("about-ok")?.addEventListener("click", () => hide(aboutPanel));

  // 点遮罩就关；Esc 也关（设置面板有自己的 Esc 逻辑，这里不抢）
  for (const panel of [hostPanel, aboutPanel]) {
    panel?.addEventListener("click", (e) => {
      if (e.target === panel) hide(panel);
    });
  }

  window.addEventListener("keydown", (e) => {
    if (e.code !== "Escape" || !openPanel) return;
    hide(openPanel);
  });

  return {
    openHost,
    openAbout,
    closeAll() {
      hide(hostPanel);
      hide(aboutPanel);
    },
    get isOpen() {
      return !!openPanel;
    },
  };
}
