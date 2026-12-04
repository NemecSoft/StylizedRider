/**
 * net/leaderboard —— 星星排行榜。
 *
 * 原作走 Vercel 函数（POST /api/leaderboard）。这里是本地服务器 serve.mjs 提供的同名接口：
 *   GET  /api/leaderboard          → { top:[{name,score,hue,at}], count }
 *   POST /api/leaderboard          → { name, score, hue } 交成绩（同名只留最高分）
 *
 * 名字存在 localStorage 的 nightrider-name 里：联机时头顶的名字牌、实时星星榜、
 * 这张全站榜用的是同一个名字。颜色（hue）也是同一个人同一套。
 *
 * 没有 X 账号、没有头像，每个人是一个带颜色的小圆点——和画里那个骑手是同一个颜色。
 */

import { tr } from "../i18n.js";
import { paintNeutral } from "../../shared/riderPalette.mjs";

var Xl = `/api/leaderboard`,
  NAME_KEY = `nightrider-name`,
  HUE_KEY = `nightrider-hue`,
  Zl = (e) => document.getElementById(e),
  $l = new Map();
function getName() {
  try {
    return localStorage.getItem(NAME_KEY) || ``;
  } catch {
    return ``;
  }
}

function setName(e) {
  try {
    localStorage.setItem(NAME_KEY, e);
  } catch {}
}

function getHue() {
  try {
    let e = Number(localStorage.getItem(HUE_KEY));
    return Number.isFinite(e) && e > 0 ? e : 205;
  } catch {
    return 205;
  }
}

function Ql(e) {
  return fetch(Xl, {
    method: `POST`,
    headers: { "content-type": `application/json` },
    body: JSON.stringify(e),
    cache: `no-store`,
  });
}

var NAME_RE = /^[\p{L}\p{N}_\-. ·']{1,16}$/u;

function eu(e) {
  let t = document.createElement(`span`);
  (t.className = `pic`),
    t.style.setProperty(`--hue`, Number.isFinite(+e.hue) ? +e.hue : 45),
    paintNeutral(t, Number(e.tone) || 0),
    (t.textContent = (String(e.name || `✦`).replace(/_/g, ``)[0] || `✦`).toUpperCase());
  return t;
}

function tu({ onAgain: e, onResume: t, onTop: n }) {
  let r = Zl(`board`),
    i = null,
    a = 0,
    o = `view`,
    s = ``,
    c = !1,
    l = -1e9,
    u = 0,
    v = 0;

  let h = getName();
  h && (Zl(`board-handle`).value = h);

  function d(e, t) {
    let r = Zl(`board-list`),
      i = getName().toLowerCase();
    (r.textContent = ``),
      (e || []).slice(0, 25).forEach((e, t) => {
        let n = document.createElement(`li`);
        i && String(e.name).toLowerCase() === i && (n.className = `me`);
        let a = document.createElement(`div`);
        (a.className = `row-link`),
          // 这一行在 #board-list 里，被 i18n 的 MutationObserver 跳过（怕翻玩家名），
          // 所以 tooltip 必须自己过一遍 tr()，否则永远是英文。
          (a.title = tr(`${e.name} — ${Number(e.score).toLocaleString()} stars`));
        let o = document.createElement(`span`);
        (o.className = `rank`), (o.textContent = String(t + 1));
        let s = document.createElement(`span`);
        (s.className = `who`), (s.textContent = e.name);
        let c = document.createElement(`span`);
        (c.className = `pts`), (c.textContent = Number(e.score).toLocaleString());
        a.append(o, eu(e), s, c), n.appendChild(a), r.appendChild(n);
      }),
      Zl(`board-empty`).classList.toggle(`hidden`, e.length > 0),
      (Zl(`board-count`).textContent = t > e.length ? `${t.toLocaleString()} riders on the board` : ``),
      e.length && n && n(Number(e[0].score));
  }

  async function f(e = !1) {
    if (!e && performance.now() - l < 15e3) return !0;
    try {
      let e = await fetch(Xl, { cache: `no-store` });
      if (!e.ok) return !1;
      let t = await e.json();
      return (l = performance.now()), d(t.top || [], t.count || 0), !0;
    } catch {
      return !1;
    }
  }

  function p(e, t = !1) {
    let n = Zl(`board-msg`);
    (n.textContent = e), n.classList.toggle(`bad`, t);
  }

  async function g() {
    let e = ++u;
    i = null;
    for (let t = 0; t < 3 && e === u; t++) {
      try {
        let t = await Ql({ action: `start` });
        if (t.ok) {
          let n = (await t.json()).token;
          n && e === u && (i = n);
        }
      } catch {}
      if (i) return;
      await new Promise((e) => setTimeout(e, 4e3));
    }
  }

  async function m() {
    if (c || o !== `finish`) return;
    let e = Zl(`board-handle`).value.trim().replace(/\s+/g, ` `);
    if (!NAME_RE.test(e)) {
      p(`A rider name is 1–16 letters, numbers, or Chinese characters.`, !0), Zl(`board-handle`).focus();
      return;
    }
    (c = !0), (Zl(`board-post`).disabled = !0), p(`Posting…`);
    try {
      i || (await g());
      let t = await Ql({ name: e, score: Math.round(a), hue: getHue(), token: i }),
        n = await t.json().catch(() => ({}));
      if (!t.ok || !n.ok) {
        p(n.message || `The stars could not be posted. Try again in a moment.`, !0);
        return;
      }
      (s = n.handle || e), setName(s), (Zl(`board-handle`).value = s), (l = performance.now()), d(n.top || [], n.count || 0);
      let i2 = n.best > a;
      p(
        i2
          ? `Posted. Your best stays ${Number(n.best).toLocaleString()} — number ${n.rank} on the board.`
          : `Posted — number ${n.rank} on the board with ${Number(a).toLocaleString()} stars.`,
      ),
        r.classList.add(`posted`);
    } catch {
      p(`The leaderboard could not be reached. Check your connection and try again.`, !0);
    } finally {
      (c = !1), (Zl(`board-post`).disabled = !1);
    }
  }

  let h2 = () => (o === `finish` ? t() : gClose());

  function gClose() {
    r.classList.add(`hidden`);
  }

  Zl(`board-form`).addEventListener(`submit`, (e) => {
    e.preventDefault(), m();
  }),
    Zl(`board-again`).addEventListener(`click`, () => {
      gClose(), e();
    }),
    Zl(`board-back`).addEventListener(`click`, h2),
    r.addEventListener(`click`, (e) => {
      e.target === r && o === `view` && gClose();
    }),
    Zl(`board-handle`).addEventListener(`keydown`, (e) => {
      e.stopPropagation(), e.key === `Escape` && h2();
    }),
    Zl(`board-handle`).addEventListener(`keyup`, (e) => e.stopPropagation());

  let g2 = {
    get open() {
      return !r.classList.contains(`hidden`);
    },
    start: g,
    refresh: f,
    show(e, t = 0) {
      (o = e),
        (a = Math.max(0, Math.floor(t))),
        r.classList.remove(`hidden`, `posted`),
        r.classList.toggle(`finish`, o === `finish`),
        (Zl(`board-score`).textContent = a.toLocaleString()),
        (Zl(`board-title`).textContent = o === `finish` ? `Ride complete` : `Star leaderboard`),
        (Zl(`board-back`).textContent = o === `finish` ? `Continue riding` : `Close`),
        p(o === `finish` && a > 0 ? `Add your stars to the night sky.` : ``),
        o === `finish` && (Zl(`board-handle`).value = getName()),
        f(!0),
        o === `finish` && setTimeout(() => Zl(`board-handle`).focus(), 60);
    },
    close: gClose,
  };

  return (
    f(),
    setInterval(() => {
      document.hidden || (g2.open && f());
    }, 12e4),
    g2
  );
}

export { Xl, Zl, Ql, $l, eu, tu, getName, setName, getHue };
