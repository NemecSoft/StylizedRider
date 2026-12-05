/**
 * main —— 入口。所有东西在这里被造出来、串起来、然后开转。
 *
 * 顺序不能乱：
 *   1. 建 renderer 和 canvas（#gl），按 env 定分辨率
 *   2. 装载画作与天空贴图
 *   3. 造世界（城镇、天空、植被、地标）
 *   4. 造骑手与自行车，接上输入
 *   5. 接上 UI（HUD / 小地图 / 排行榜 / 对话）
 *   6. 进主循环：每帧 update(dt) → render
 *
 * 主循环里 dt 有上限（防止切回标签页时一帧跳几秒，把物理弹飞）。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 21590–22785 行（已把 three 的压缩名还原）。
 */


import { ClampToEdgeWrapping, LinearFilter, LinearMipmapLinearFilter, LinearSRGBColorSpace, PerspectiveCamera, Scene, Vector3, Vector4, WebGLRenderer } from "../vendor/three.module.js";
import { angleDiff, clamp, damp, lerp, smootherstep, smoothstep } from "./lib/mathx.js";
import { warpX, warpZ } from "./lib/warp.js";
import { Ct as c, St as _e, Z as Ne, bt as V, nt as mt, xt as Vt, yr as Wt, yt as Gt } from "./world/kitlib.js";
import { wc } from "./audio/synth.js";
import { vo } from "./boot/env.js";
import { Vs, Xs } from "./game/landmarks.js";
import { Al } from "./game/portal.js";
import { yl } from "./game/talk.js";
import { Qa, la, so, wa, za, applyStyle } from "./lib/core.js";
import { getName, setName, tu } from "./net/leaderboard.js";
import { al, nl } from "./net/presence.js";
import { netDebug } from "./net/debug.js";
import { netInvite } from "./net/invite.js";
import { netLobby } from "./net/lobby.js";
import { initMenus } from "./ui/menus.js";
import { initI18n, tr } from "./i18n.js";
import { active as activeProfile, syncProfiles, localizeDefaultName, update as updateProfile, addOrbs, addDelivery, addDistance, startRide as startProfileRide } from "./game/profile.js";
import { SLOTS as RIDER_SLOTS, paintNeutral, cssOf } from "../shared/riderPalette.mjs";
import { initProfileUI, profileSelectedSlot, closeProfiles } from "./ui/profile-ui.js";
import { initSettings, isSettingsOpen, closeSettings, syncTime, syncColors, bindColorPicker, settings as readSettings } from "./ui/settings.js";
import { dayFactor, twilightFactor } from "./game/tod.js";
import { unlockMusic, setMusicMode, setMuted, suspend as suspendMusic, resume as resumeMusic } from "./audio/music.js";
import { fo, uo } from "./render/brushMaterial.js";
import { CameraRig } from "./render/camera.js";
import { _s } from "./ride/bike.js";
import { Bs } from "./ride/input.js";
import { Es, Ls, vs } from "./ride/physics.js";
import { ho } from "./shaders/brush.js";
import { Ic, Rc, riderColors } from "./ui/guide.js";
import { Fc } from "./ui/map.js";
import { Yl } from "./util/misc.js";
import { Co } from "./world/chunk.js";
import { yc } from "./world/foliage.js";
import { createSunflowers } from "./world/sunflowers.js";
import { su } from "./world/sky.js";
import { CYCLE, CROP_SUN, addCrop, countOf, easeTod, newCycle, stageOf } from "../shared/cycle.mjs";

initI18n();
await syncProfiles();
localizeDefaultName();

var cu = new URLSearchParams(location.search),
  Y = (e) => document.getElementById(e),
  lu = `/`;

// 联机房间：和页面同源。file:// 打开时没有服务器，url 传 null，presence 会安静地只当单人游戏。
var wsURL =
  location.protocol === `file:`
    ? null
    : `${location.protocol === `https:` ? `wss:` : `ws:`}//${location.host}/ws`;

function setHue(e) {
  try {
    localStorage.setItem(`nightrider-hue`, String(e));
  } catch {}
}

/**
 * 骑手颜色：16 个槽位（8 色相 × 深浅两档），和服务器 shared/riderPalette.mjs 同一份。
 * 主界面只是“我想要这个色”，真正分配到哪个槽位由服务器裁决（同房互斥）。
 */
const SLOTS = RIDER_SLOTS;
let chosenSlot = profileSelectedSlot();

function swatchLight(tone) {
  return tone ? `70%` : `44%`;
}

function paintSwatch(b, slot) {
  const s = SLOTS[slot];
  b.style.setProperty(`--hue`, String(s.hue));
  b.style.setProperty(`--lit`, swatchLight(s.tone));
  paintNeutral(b, s.tone); // 纯白/纯黑：把饱和度压到 0，明度拉满/压暗
  b.dataset.slot = String(slot);
}

function initColorPicker() {
  const wrap = Y(`swatches`);
  if (!wrap) return;
  wrap.textContent = ``;
  SLOTS.forEach((s, slot) => {
    const b = document.createElement(`button`);
    b.type = `button`;
    b.className = `swatch`;
    paintSwatch(b, slot);
    b.title = tr(`Rider colour`);
    b.setAttribute(`role`, `radio`);
    b.setAttribute(`aria-checked`, slot === chosenSlot ? `true` : `false`);
    b.classList.toggle(`on`, slot === chosenSlot);
    b.addEventListener(`click`, () => {
      chosenSlot = slot;
      setHue(s.hue);
      updateProfile({ slot });
      syncColorPicker(slot);
    });
    wrap.appendChild(b);
  });
}

function syncColorPicker(slot = chosenSlot) {
  const wrap = Y(`swatches`);
  if (!wrap) return;
  for (const el of wrap.querySelectorAll(`.swatch`)) {
    const on = Number(el.dataset.slot) === slot;
    el.classList.toggle(`on`, on);
    el.setAttribute(`aria-checked`, on ? `true` : `false`);
  }
}

/** 玩家的名字：第一次开游戏时生成一个，之后一直用这个（头顶名牌和星星榜都靠它）。 */
function riderName() {
  const p = activeProfile();
  if (p?.name) {
    try { setName(p.name); } catch {}
    return p.name;
  }
  let e = getName();
  if (e) return e;
  e = `${tr("Rider")} ${Math.floor(Math.random() * 90) + 10}`;
  try {
    setName(e);
  } catch {}
  return e;
}

riderName();

function uu(e) {
  let t = Y(`fatal`);
  (t.textContent = e), t.classList.remove(`hidden`), Y(`loading`).classList.add(`done`);
}

var du = Y(`gl`),
  fu;

try {
  fu = new WebGLRenderer({
    canvas: du,
    antialias: !1,
    alpha: !1,
    depth: !1,
    stencil: !1,
    powerPreference: `high-performance`,
  });
} catch (e) {
  throw (uu(`This painting needs WebGL 2 — your browser could not start it.`), e);
}

(fu.outputColorSpace = LinearSRGBColorSpace), (fu.autoClear = !1), fu.setClearColor(0, 1);

// ---------------------------------------------------------------- GPU 计时
// 帧率角标只能说明"这一帧慢了"，说不清是显卡画不完，还是浏览器合成器/浏览器进程那边卡住。
// 这里直接问显卡：EXT_disjoint_timer_query_webgl2 会告诉我们"这一帧 GPU 到底跑了多久"。
// 每帧一条查询，两三帧后取回结果，把毫秒数记进掉帧日志（gpu 字段）和 F3 面板。
var _gqExt = null,
  _gqPend = [],
  gpuMs = 0;
try {
  _gqExt = fu.getContext().getExtension(`EXT_disjoint_timer_query_webgl2`);
} catch {}
function gpuBegin() {
  if (!_gqExt) return null;
  try {
    const gl = fu.getContext(),
      q = gl.createQuery();
    return gl.beginQuery(_gqExt.TIME_ELAPSED_EXT, q), q;
  } catch {
    return null;
  }
}
function gpuEnd(q) {
  if (!q) return;
  try {
    const gl = fu.getContext();
    gl.endQuery(_gqExt.TIME_ELAPSED_EXT), _gqPend.push(q);
    while (_gqPend.length) {
      const f = _gqPend[0];
      if (!gl.getQueryParameter(f, gl.QUERY_RESULT_AVAILABLE)) break;
      gpuMs = gl.getQueryParameter(f, gl.QUERY_RESULT) / 1e6;
      _gqPend.shift(), gl.deleteQuery(f);
    }
    for (; _gqPend.length > 6; ) gl.deleteQuery(_gqPend.shift());
  } catch {}
}

var pu = la(),
  mu = new Scene(),
  hu = new PerspectiveCamera(60, 1, 0.25, 2600);

// 风格管理器：?style=cel（赛璐璐）| ink1（彩墨写意）| ink2（卷轴淡墨）| ink3（千里江山青绿）| 缺省=原作。
// applyStyle 通过单例 STYLE 一次设置 uStyle/uCel/uInk/uInkMode 与全部风格参数（三套水墨调色板），
// 所有材质、合成器、glow 共享同一引用 → 全场同步，不再有脱钩副本。
applyStyle(cu.get(`style`));

hu.rotation.order = `YXZ`;

var gu = wa(pu);

mu.add(gu.mesh);

// ---------------------------------------------------------------- 昼夜时间
// 参考 D:\AI\aigames\painted-valley-sunset：小时 → 太阳高度 → 天空/雾/主光色。
// 这里保留夜景与白天两套基准色，按 dayFactor 连续插值，黎明/黄昏再叠一层暖光。
const LIGHT_NIGHT = {
  fog: [0.034, 0.06, 0.17],
  fogRange: [165, c.hillRadius - 8],
  sun: [0.34, 0.50, 0.95],
  ambSky: [0.06, 0.12, 0.36],
  ambGround: [0.05, 0.045, 0.11],
  warm: [1.0, 0.56, 0.16],
  glow: 1.0,
};
const LIGHT_DAY = {
  fog: [0.24, 0.35, 0.50],
  fogRange: [220, c.hillRadius - 8],
  sun: [0.72, 0.68, 0.58],
  ambSky: [0.16, 0.23, 0.35],
  ambGround: [0.09, 0.09, 0.08],
  warm: [0.50, 0.46, 0.38],
  glow: 0.85, // 只管发光体（散星/棱镜/火花），白天不能跟着灯一起灭
};

function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

let todHour = 10.5;
let todLocal = 10.5;
let todHost = false;
let todUiT = 0;

/**
 * 把当前小时应用到整片天空、远山、城镇和主光。
 * 所有量都是连续的，房主拖时间不会出现整块跳色。
 */
function applyTod(hour) {
  const d = dayFactor(hour);
  const tw = twilightFactor(hour);
  let fog = mix3(LIGHT_NIGHT.fog, LIGHT_DAY.fog, d);
  let fogRange = mix3(LIGHT_NIGHT.fogRange, LIGHT_DAY.fogRange, d);
  let sun = mix3(LIGHT_NIGHT.sun, LIGHT_DAY.sun, d);
  let ambSky = mix3(LIGHT_NIGHT.ambSky, LIGHT_DAY.ambSky, d);
  let ambGround = mix3(LIGHT_NIGHT.ambGround, LIGHT_DAY.ambGround, d);
  let warm = mix3(LIGHT_NIGHT.warm, LIGHT_DAY.warm, d);
  // uGlow 只管发光体（光球/散星/棱镜/火花），白天仍要看得见，所以不跟着灯走；
  // 房屋的灯（路灯、窗、洒在街上的窗光）单独由 uLamp 控制：夜里 1、黄昏半亮、白天熄灭。
  let glow = LIGHT_NIGHT.glow + (LIGHT_DAY.glow - LIGHT_NIGHT.glow) * d;
  // 黎明/黄昏权重：tw 是高斯，峰值在 6:25 与 18:85。这里再收一下腰，
  // 让正午/深夜是干净的 0，只在太阳贴近地平线的那一段整片换成黄昏色表。
  let dk = Math.min(1, Math.max(0, (tw - 0.04) / 0.8));
  dk = dk * dk * (3 - 2 * dk);
  let lamp = 1 - 0.94 * d;
  // 日出/日落：天空走第三套色表（粉紫→橙金），雾/主光/环境光同步往暖色偏。
  if (dk > 0.001) {
    fog = mix3(fog, [0.52, 0.37, 0.31], dk * 0.36);
    sun = mix3(sun, [1.18, 0.66, 0.28], dk * 0.52);
    ambSky = mix3(ambSky, [0.34, 0.27, 0.27], dk * 0.30);
    ambGround = mix3(ambGround, [0.16, 0.12, 0.10], dk * 0.24);
    lamp = Math.max(lamp, 0.55 * dk); // 黄昏/黎明：灯先亮起来
  }
  pu.uDay.value = d;
  pu.uDusk.value = dk;
  pu.uFogColor.value.setRGB(fog[0], fog[1], fog[2]);
  pu.uFogRange.value.set(fogRange[0], fogRange[1]);
  pu.uMoonCol.value.setRGB(sun[0], sun[1], sun[2]);
  pu.uAmbSky.value.setRGB(ambSky[0], ambSky[1], ambSky[2]);
  pu.uAmbGround.value.setRGB(ambGround[0], ambGround[1], ambGround[2]);
  pu.uWarmCol.value.setRGB(warm[0], warm[1], warm[2]);
  pu.uGlow.value = glow;
  pu.uLamp.value = lamp;
  // 夜里才把原作画布扫描叠回来；日出后只留笔触。黄昏同样不叠——那是夜里的画。
  if (gu.material?.uniforms?.uScan) gu.material.uniforms.uScan.value = 0.8 * (1 - Math.max(d, dk));
}

// 设置面板拖时间：单人直接改本地太阳；联机时只有房主会生效，服务器是唯一权威。
window.addEventListener("nr:tod-set", (ev) => {
  const h = Number(ev?.detail);
  if (!Number.isFinite(h)) return;
  if (Pu.on && Pu.setTod) {
    // 不在这里判断房主——服务器才是权威；客人发来的 tod 会被服务器丢弃。
    Pu.setTod(h);
    todHour = h;
  } else {
    localCycle.tod = h;
    localCycle.manual = true;
    todHour = h;
  }
  applyTod(todHour);
});

// ---------------------------------------------------------------- 共享池 → 昼夜
// 玩法：白天路上长向日葵，夜里路上长光球；全房间一起攒，攒够 500 换时段（黄昏/黎明）、
// 攒够 1000 换昼夜（入夜/天亮）。服务器是唯一权威（shared/cycle.mjs）；
// 没连上服务器时，本地用同一份规则兜底，所以断网也能玩。
const localCycle = newCycle();
let cropShown = "s";
let lastStage = stageOf(localCycle.crop, 0);
// 进房后的第一次同步只对账、不播报：开局本来就是白天，不该弹一句「天亮了」。
let cycleWarm = false;
let cycleUiT = 0;

const cropKind = (crop) => (crop === CROP_SUN ? "s" : "o");

/**
 * 现在路上长的东西叫什么。
 * 注意：拼进整句提示里必须用**英文原词**，让 i18n 的 PATTERNS 认出整句再翻译；
 * 直接塞已翻译的词会让正则匹配不上，出现「To 教堂 — follow the 向日葵」这种半英半中的句子。
 */
function cropWord() {
  return tr(localCycle.crop === CROP_SUN ? "sunflowers" : "orbs");
}

function cropWordEn() {
  return localCycle.crop === CROP_SUN ? "sunflowers" : "orbs";
}

/** 换季 / 跨过 500 时说一句话。 */
function announceStage(stage) {
  if (stage !== "day" && stage !== "dusk" && stage !== "night" && stage !== "dawn") return;
  const text =
    stage === "night"
      ? `Night falls — the lamps come on and orbs grow on the roads`
      : stage === "dusk"
        ? `Dusk — ${CYCLE.step} sunflowers gathered`
        : stage === "dawn"
          ? `Dawn — ${CYCLE.step} orbs gathered`
          : `Day breaks — the lamps go out and sunflowers grow on the roads`;
  _d(text, 5600, !0);
  paintBrief();
  paintCycle();
}

/** 服务器广播换季 / 跨过 500（真正的权威），这里只负责清场和说话。 */
function onPhase(m) {
  const kind = cropKind(m.crop);
  if (kind !== cropShown || Wu.crop !== kind) {
    if (kind !== cropShown) Wu.resetCrop(cropShown);
    Wu.setCrop(kind);
    cropShown = kind;
  }
  if (m.stage && m.stage !== lastStage) {
    lastStage = m.stage;
    if (cycleWarm) announceStage(m.stage);
  }
  cycleWarm = true;
}

/** 每帧：把共享池喂给作物场（换作物时清掉刚结束那种的「已被摘走」）。 */
function syncCycle(dt) {
  const cy = Z.state !== `title` ? Pu.cycle?.() : null;
  if (cy) {
    localCycle.crop = cy.crop;
    localCycle.sun = cy.sun;
    localCycle.orb = cy.orb;
    localCycle.pool = cy.pool;
    localCycle.manual = cy.manual;
  } else {
    easeTod(localCycle, dt);
  }
  const kind = cropKind(localCycle.crop);
  // Wu.crop 是「场上实际长的是什么」，cropShown 是「我们上次告诉它的是什么」。
  // 两者任何一处对不上都要重新下发，否则开局会停在光球上（向日葵一朵都不长）。
  if (kind !== cropShown || Wu.crop !== kind) {
    if (kind !== cropShown) Wu.resetCrop(cropShown);
    Wu.setCrop(kind);
    cropShown = kind;
  }
  const st = stageOf(localCycle.crop, countOf(localCycle));
  if (st !== lastStage) {
    lastStage = st;
    if (cycleWarm) announceStage(st);
  }
  cycleWarm = true;
}

/** 左上角的天时面板：现在长什么、攒了多少、房间总数量。 */
function paintCycle() {
  const el = Y(`cycle`);
  if (!el) return;
  const sun = localCycle.crop === CROP_SUN;
  const n = countOf(localCycle);
  const st = stageOf(localCycle.crop, n);
  const icon = Y(`cy-icon`);
  const stage = Y(`cy-stage`);
  const fill = Y(`cy-fill`);
  const count = Y(`cy-count`);
  const pool = Y(`cy-pool`);
  if (icon) icon.textContent = sun ? `✿` : `✦`;
  if (stage) stage.textContent = tr(st === "day" ? "Day" : st === "dusk" ? "Dusk" : st === "night" ? "Night" : "Dawn");
  if (fill) fill.style.transform = `scaleX(${Math.min(1, n / CYCLE.full)})`;
  if (count) count.textContent = `${n.toLocaleString()} / ${CYCLE.full.toLocaleString()}`;
  if (pool) pool.textContent = `${tr("Pool")} ${localCycle.pool.toLocaleString()}`;
  el.classList.toggle(`sun`, sun);
  el.classList.toggle(`late`, n >= CYCLE.step);
  el.classList.add(`on`);
}

/** 开场那句话：白天说向日葵，夜里说光球。 */
function paintBrief() {
  const el = document.querySelector(`#brief .lead`);
  if (!el) return;
  el.innerHTML =
    localCycle.crop === CROP_SUN
      ? `${tr("Sunflowers grow on the roads by day.")}<br />${tr("Gather 1000 together and the night comes.")}`
      : `${tr("Orbs grow on the roads by night.")}<br />${tr("Gather 1000 together and the day comes.")}`;
}

var _u = za(pu);

mu.add(_u.group), pu.uMoonDir.value.copy(gu.moonDir);

var vu = new so(fu),
  yu = new Wt(),
  bu = (e, { mips: t = !0 } = {}) =>
    new Promise((r, i) => {
      yu.load(
        lu + e,
        (e) => {
          (e.colorSpace = ``),
            (e.wrapS = e.wrapT = ClampToEdgeWrapping),
            (e.generateMipmaps = t),
            (e.minFilter = t ? LinearMipmapLinearFilter : LinearFilter),
            (e.magFilter = LinearFilter),
            (e.anisotropy = t ? fu.capabilities.getMaxAnisotropy() : 1),
            r(e);
        },
        void 0,
        () => i(Error(`could not load ${e}`)),
      );
    }),
  xu,
  wu;

try {
  [xu, wu] = await Promise.all([
    bu(vo.small ? `painting-s.webp` : `painting.webp`),
    bu(`cypress.png`),
  ]);
} catch (e) {
  throw (uu(`The canvas could not be loaded. Check your connection and reload.`), e);
}

(pu.tCanvas.value = xu), (vu.composite.uniforms.tPainting.value = xu);

var Eu = Qa(pu, xu, wu);

mu.add(Eu);

var Du = uo(pu),
  Ou = uo(pu, { dynamic: !0 }),
  ku = ho(pu),
  Au = uo(pu, { walker: !0 }),
  ju = new Co(mu, Du, ku, Au);

vu.depthMaterial = vo.touch ? null : fo(pu);

var X = new Ls(),
  Mu = _s(pu, Ou, ku);

mu.add(Mu.root);

var Nu = null,
  Pu = nl({
    scene: mu,
    shared: pu,
    glowMat: ku,
    paintMat: uo(pu, { dynamic: !0 }),
    url: wsURL,
    name: riderName(),
    models: vo.touch ? 5 : 8,
    camera: hu,
    tagLayer: Y(`tags`),
    onMe: (e) => {
      (Fu = e.id), setHue(e.hue), (Q.hue = e.hue), (Q.slot = e.slot), (Q.tone = e.tone);
      try {
        Mu.setColors(riderColors(e.id, e.hue, e.tone));
      } catch {}
    },
    onRoom: (e) => {
      const pill = Y(`room-pill`),
        code = Y(`room-code`);
      if (!pill || !code) return;
      if (!e?.code || e.mode === `solo`) {
        pill.classList.add(`hidden`);
        return;
      }
      code.textContent = e.code;
      pill.classList.remove(`hidden`);
      _d(`Room ${e.code} — share it, or tap the code to copy`, 4200);
    },
    onDisconnect: () => {
      forceGallery(tr(`Server connection lost — returned to the gallery.`));
    },
    onHueDenied: (slot, name) => {
      _d(`${tr(`Taken by`)} ${name || tr(`another rider`)}`, 2800);
      refreshColorPanel();
    },
    onBoard: (e) => {
      (Q.board = e), paintBoard(e);
    },
    groundAt: (e, t) => X.groundAt(e, t),
    lampAt: (e, t, n) => ju.nearestLamp(e, t, n),
    status: () => ({
      theater: Z.theater,
      carried: Q.points,
      world: Nu ? Nu.world : 0,
      cheer: $.cheerT > 0,
      bail: X.bail > 0,
      grab: $.grabT > 0 ? $.grabSide : 0,
      scramble: !!X.scramble,
      climb: !!X.climbing,
    }),
    onLost: (e, t) => {
      (Q.points = Math.max(0, Q.points - e)),
        Wu.burst(X.wx, X.y + 1.1, X.wz, 16),
        _d(`${Vu(t, !0)} rider stole ${e.toLocaleString()} stars — bump them back!`, 3800),
        Yl(`knocked_loose`, { n: e });
    },
    onKnocked: (e, t) => {
      (Q.points += e),
        ($.cheerT = 1.2),
        _d(`You stole ${e.toLocaleString()} stars from ${Vu(t).toLowerCase()} rider`, 3400),
        Yl(`knock`, { n: e });
    },
    onBump: (e, t) => {
      ($.grabT = 0.45),
        ($.grabSide = e),
        (Hu.shake = Math.max(Hu.shake, 0.5)),
        Gu.bump(9),
        Wu.burst(t.x, t.y, t.z, 9);
    },
    onBumped: (e) => {
      (X.bail = Math.max(X.bail, 0.8)),
        (X.speed *= 0.75),
        (X.heading -= e * 0.16),
        (Hu.shake = Math.max(Hu.shake, 0.85)),
        Gu.bail(),
        Wu.burst(X.wx, X.y + 1, X.wz, 12);
    },
    onSaid: (e, t, n, r) => {
      Iu.heard(r ? Fu : e, t, n, r), r || Gu.jump();
    },
    onUnsaid: () => _d(`That line was not passed on`, 2600),
    onGot: (e, t) => {
      Q.points += e;
      addOrbs(e);
      if (t && Number.isFinite(t.x) && Number.isFinite(t.z)) {
        const dx = t.x - X.wx,
          dz = t.z - X.wz;
        $.grabSide = dx * -X.fz + dz * X.fx > 0 ? 1 : -1;
      } else $.grabSide = 1;
      $.grabT = Math.max($.grabT, 0.55);
      let n = Y(`stars`);
      n.classList.add(`on`, `bump`),
        setTimeout(() => n.classList.remove(`bump`), 160),
        Gu.orb(++Q.streak),
        (Q.streakT = 3.4),
        t && Wu.burst(t.x, t.y, t.z, 7);
    },
  }),
  Fu = -1,
  Iu = al({
    box: Y(`chat`),
    layer: Y(`bubbles`),
    camera: hu,
    shared: pu,
    where: (e, t) =>
      e === Fu ? t.set(X.wx, X.y + 2.25, X.wz) : typeof e == `string` ? Bu.where(e, t) : Pu.where(e, t),
    send: (e) => {
      (Z.joined = !0), Pu.say(e) ? Yl(`chat`) : _d(`The other riders cannot be reached just now`, 2600);
    },
    onOpen: (e) => {
      if ((Y(`hud`).classList.toggle(`chatting`, e), !e)) Bu.leave();
      else {
        Uu.clear();
        for (let e of document.querySelectorAll(`#hint kbd.down`)) e.classList.remove(`down`);
      }
    },
    onMute: () => _d(`You will not hear that rider again this ride`, 3e3),
  }),
  Lu = [],
  Ru = new Vector3(),  zu = [`north`, `north-east`, `east`, `south-east`, `south`, `south-west`, `west`, `north-west`],
  Bu = yl({
    world: ju,
    time: () => Z.time,
    quiet: () => Gu.muted,
    town: () => {
      (Lu.length = 0), Xs(X.gx, X.gz, 5, Lu);
      for (let e of Lu) e._m = Math.hypot(e.wx - X.wx, e.wz - X.wz);
      return {
        sights: Lu.sort((e, t) => e._m - t._m)
          .slice(0, 5)
          .map((e) => ({
            name: e.name,
            type: e.type,
            m: Math.round(e._m),
            way: zu[Math.round(Math.atan2(e.wx - X.wx, -(e.wz - X.wz)) / (Math.PI / 4) + 8) % 8],
          })),
        going: Wu.target ? Wu.target.name : ``,
        carried: Math.round(Q.points),
        others: Math.max(0, Pu.count - 1),
      };
    },
    show: (e, t, n = {}) => Iu.heard(e, 42, t, !1, { ...n, plain: !0 }),
    onNear: (e) => {
      Y(`talk-tip`).classList.toggle(`on`, !1), e && (Y(`talk-who`).textContent = `talk to ${e}`);
    },
    onError: (e) => _d(e, 3e3),
    onUnheard: () => _d(`Sound is off — press M to hear the townsfolk`, 4200),
    seen: (e, t, n) => {
      let r = e - hu.position.x,
        i = n - hu.position.z;
      return (
        Ru.set(e, t + pu.uBend.value * (r * r + i * i), n).project(hu),
        Ru.z > -1 && Ru.z < 1 && Math.abs(Ru.x) < 0.86 && Ru.y > -0.9 && Ru.y < 0.8
      );
    },
  });

{
  (Y(`btn-chat`).style.display = `none`), document.querySelector(`#hint [data-code="Enter"]`)?.remove();
  let e = document.querySelector(`#hint [data-code="KeyR"]`);
  e && (e.classList.add(`blank`), delete e.dataset.code);
}

function Vu(e) {
  for (let [t, n] of [
    [15, `A red`],
    [40, `An orange`],
    [65, `A yellow`],
    [150, `A green`],
    [190, `A teal`],
    [250, `A blue`],
    [290, `A violet`],
    [335, `A pink`],
    [360, `A red`],
  ])
    if (e < t) return n;
  return `A red`;
}

var Hu = new CameraRig(),
  Uu = Bs(du),
  Su = createSunflowers(pu),
  Wu = yc(
    ku,
    {
      enabled: () => !!Pu.on,
      claim: (key, meta) => Pu.claimOrb(key, meta),
    },
    Su,
  );

Pu.onOrb((key, own, kind) => Wu.orbResult(key, own, kind));
Pu.onPhase((m) => onPhase(m, true));

mu.add(Wu.mesh);
mu.add(Su.mesh);

var Gu = wc(),
  Ku = Ic(Ou);

mu.add(Ku.group);

var qu = su(pu);

mu.add(qu.group);

var Ju = Fc(Y(`map`), {
    onPick: (e) => Bd(e),
    onNext: () => {
      let e = Ju.cycle(Wu);
      e && Bd(e);
    },
  }),
  Z = {
    state: `title`,
    doneT: 0,
    time: 0,
    diveT: 0,
    rideT: 0,
    titleMix: 1,
    alive: 0,
    reveal: 0,
    quality: clamp(parseFloat(cu.get(`q`) || `1`), 0.4, 2),
    view: { W: 1, H: 1, hole: { cx: 0, cy: 0, w: 1, h: 1 } },
    loading: !0,
  },
  Yu = { pos: new Vector3(Ne.camWorld.x, Ne.camY, Ne.camWorld.z), yaw: 0, pitch: V.pitch };

Eu.position.copy(Yu.pos), (Eu.rotation.order = `YXZ`), Eu.rotation.set(Yu.pitch, Yu.yaw, 0);

var Xu = new Vector3(0, Math.sin(V.pitch), -Math.cos(V.pitch)),
  Zu = { gx: Ne.church.gx, gz: Ne.church.gz - 60 };

// 主界面当前是"左文右画"还是"画上铭牌下"——铭牌缩放逻辑要看这个。
var galleryWide = !1;

function Qu() {
  let e = window.innerWidth,
    t = window.innerHeight;
  (Z.view.W = e), (Z.view.H = t);
  // 正式游玩固定原生分辨率，不再按帧率自动降像素比（低画质只会让画面变糊）。
  // 只有显式 ?q= 调试参数才会改变；默认恒为 1。
  let r = Math.min(window.devicePixelRatio || 1, 2) * Z.quality;
  fu.setPixelRatio(r), fu.setSize(e, t, !1), vu.setSize(e * r, t * r);
  let pl = Y(`plaque`),
    nat = pl ? pl.offsetHeight : 0,
    // 主界面两条路：宽窗是"左文右画"（菜单贴左下），窄窗仍是"画在上、铭牌在下"
    wide = (galleryWide = e / t >= 1.12 && e >= 860),
    s = 0,
    o = 0,
    a = 0,
    u = 0,
    d = 0;
  if (wide) {
    a = Math.min(t * 0.84, t - 90);
    o = a * V.aspect;
    o > e * 0.56 && ((o = e * 0.56), (a = o / V.aspect));
    s = clamp(o * 0.03, 8, 26);
    // 画挂在右侧，左边这一列留给标题、档案卡和左下菜单
    u = Math.min(e * 0.635, e - o / 2 - s - 14);
    d = t * 0.5;
  } else {
    let i = clamp(t * 0.2, 128, 190);
    i = Math.max(i, Math.min(nat * 0.88, t * 0.62));
    a = Math.min(t * 0.95 - i, t * 0.78, t * 0.44);
    o = a * V.aspect;
    o > e * 0.86 && ((o = e * 0.86), (a = o / V.aspect));
    s = clamp(o * 0.034, 10, 34);
    (a -= 2 * s), (o = a * V.aspect);
    let c = a + 2 * s + i,
      l = Math.max(t * 0.03, (t - c) / 2);
    u = e / 2;
    d = l + s + a / 2;
  }
  (Z.view.hole = { cx: u, cy: d, w: o, h: a, b: s }),
    vu.composite.uniforms.uHole.value.set(
      (u - o / 2) / e,
      1 - (d + a / 2) / t,
      (u + o / 2) / e,
      1 - (d - a / 2) / t,
    );
  let f = (e) => `${e.toFixed(1)}px`,
    p = { l: u - o / 2 - s, t: d - a / 2 - s, w: o + 2 * s, h: a + 2 * s },
    m = Y(`frame`),
    h = Y(`frame-shadow`),
    g = Y(`frame-lip`),
    _ = Y(`wall`),
    v = Y(`plaque`);
  for (let e of [m, h])
    (e.style.left = f(p.l)), (e.style.top = f(p.t)), (e.style.width = f(p.w)), (e.style.height = f(p.h));
  (m.style.borderWidth = f(s)),
    (g.style.left = f(u - o / 2)),
    (g.style.top = f(d - a / 2)),
    (g.style.width = f(o)),
    (g.style.height = f(a)),
    (_.style.transformOrigin = `${f(u)} ${f(d)}`);
  let y = p.l + p.w,
    b = p.t + p.h;
  (_.style.clipPath = `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${f(p.l)} ${f(p.t)}, ${f(p.l)} ${f(b)}, ${f(y)} ${f(b)}, ${f(y)} ${f(p.t)}, ${f(p.l)} ${f(p.t)})`);
  if (wide) {
    // 宽窗：标题与档案卡在左上，左对齐，菜单另外贴在左下角
    (v.style.left = `${Math.round(e * 0.055)}px`),
      (v.style.top = `${Math.round(t * 0.105)}px`),
      (v.style.width = `${Math.round(Math.min(e * 0.30, 430))}px`),
      (v.style.textAlign = `left`),
      (v.style.transformOrigin = `0 0`);
    const room = t * 0.98 - parseFloat(v.style.top) - 12,
      k = nat > 0 ? Math.max(0.62, Math.min(1, room / nat)) : 1;
    v.style.transform = k < 0.999 ? `scale(${k.toFixed(3)})` : `none`;
  } else {
    (v.style.left = `50%`),
      (v.style.width = ``),
      (v.style.textAlign = `center`),
      (v.style.top = f(b + clamp(t * 0.026, 12, 28)));
    fitPlaque(v, t);
  }
  fitDock(t, wide);
}

/**
 * 左下角菜单跟着窗口高度缩放：矮窗口把整列等比缩小，别让「退出」掉到屏幕外。
 * 缩放锚在左下角，用 transform 不动布局。
 */
function fitDock(viewH, wide) {
  const el = Y(`menu-dock`);
  if (!el) return;
  // 左栏是一列：铭牌在上，今日目标 + 菜单接着往下排。
  // 原来是从窗口底部往上顶，窗口一矮就和铭牌压在一起（骑手档案被菜单盖住）。
  const plaque = Y(`plaque`);
  const pr = plaque ? plaque.getBoundingClientRect() : null;
  el.style.transformOrigin = `left top`;
  el.style.bottom = `auto`;
  if (pr) {
    el.style.left = Math.round(pr.left) + `px`;
    el.style.width = Math.round(pr.width) + `px`;
  }
  el.style.transform = `none`;
  const nat = el.offsetHeight || 1;
  const top = pr ? Math.max(0, Math.round(pr.bottom + 12)) : 0;
  el.style.top = top + `px`;
  const avail = Math.max(120, viewH - top - 36);
  const k = Math.max(0.5, Math.min(1, (avail / nat) * 0.94));
  el.style.transform = k < 0.999 ? `scale(${k.toFixed(3)})` : `none`;
  if (!wide) el.style.transform = `scale(${Math.min(k, 0.94).toFixed(3)})`;
  // 字体/图片加载完高度才会定下来，第一遍量到的 nat 偏小；下一帧再量一次。
  if (!el.__refit) {
    el.__refit = 1;
    requestAnimationFrame(() => {
      el.__refit = 0;
      fitDock(viewH, wide);
    });
  }
}

/**
 * 主界面也要缩放：铭牌（标题、玩家档案、色板、按钮、链接）按窗口剩下的高度整体等比缩小，
 * 窗口再矮也不让底部的「单机玩 / 创建房间 / 加入房间 / 局域网房间」被裁掉。
 * 缩放锚在顶部中央，横向依旧居中；用 transform 缩放不触发重排。
 */
function fitPlaque(el, viewH) {
  if (!el) return;
  // 宽窗是「左文右画」，铭牌不居中、也不做 -50% 位移；ResizeObserver 会反复调这里，
  // 不挡住的话它会把我排好的 left 又拉回去。
  if (galleryWide) { el.style.transform = `none`; return; }
  const top = parseFloat(el.style.top) || 0;
  const avail = viewH - top - 14;
  const nat = el.offsetHeight;
  const k = nat > 0 && avail > 0 ? Math.max(0.36, Math.min(1, avail / nat)) : 1;
  el.style.transformOrigin = `50% 0`;
  el.style.transform = `translate(-50%) scale(${k.toFixed(3)})`;
}

function $u(e, t) {
  let { W: n, H: r } = Z.view,
    i = 2 * Math.max(t, r - t);
  (hu.fov = (2 * Math.atan(i / 2 / e)) / Gt),
    (hu.aspect = n / i),
    Math.abs(i - r) < 0.5 ? hu.clearViewOffset() : hu.setViewOffset(n, i, 0, i / 2 - t, n, r),
    hu.updateProjectionMatrix();
}

var ed = () => Z.view.hole.h / 2 / V.tanV,
  td = (e) => Z.view.H / 2 / Math.tan((e * Gt) / 2);

// 窗口拖动/全屏切换时 resize 会连续触发几十次。每次都重建渲染目标容易让
// WebView2 的 swap-chain 和帧缓冲对不上，所以合并到下一帧只做一次。
let quQueued = false;
function queueQu() {
  if (quQueued) return;
  quQueued = true;
  requestAnimationFrame(() => {
    quQueued = false;
    Qu();
  });
}
window.addEventListener(`resize`, queueQu), Qu();

// 切换语言、档案或色板会让铭牌内容高度变化（按钮换行等），再量一次重新缩放。
// transform 不改变布局盒，所以这个观察器不会自激。
{
  const pl = Y(`plaque`);
  if (pl && window.ResizeObserver) new ResizeObserver(() => fitPlaque(pl, window.innerHeight)).observe(pl);
}

// 黑屏兜底：窗口切全屏/无边框、显卡驱动重置或 WebView2 合成器抽风时，
// 浏览器可能已经不再出帧，而 DOM HUD 还在动。这里检测“渲染帧号不再增长”，
// 给玩家一个明确的恢复提示并自动重载，而不是留一块黑画布。
let glFrame = -1,
  glFrameAt = performance.now(),
  glWarned = false,
  glReloadT = 0;
function glWarn(message) {
  if (glWarned) return;
  glWarned = true;
  try {
    uu(message);
  } catch {}
  clearTimeout(glReloadT);
  glReloadT = setTimeout(() => location.reload(), 6000);
}
function glClearWarn() {
  if (!glWarned) return;
  glWarned = false;
  clearTimeout(glReloadT);
  Y(`fatal`)?.classList.add(`hidden`);
}
// 如果颜色/深度附件又出现尺寸不一致（或已经报 INVALID_FRAMEBUFFER_OPERATION），
// 直接把这一帧的渲染目标作废，下一帧 three 会按当前尺寸重新创建。
function glRepairTargets(force = false) {
  try {
    const rt = vu.sceneRT;
    if (!rt) return;
    const d = rt.depthTexture;
    if (force || (d && (d.image.width !== rt.width || d.image.height !== rt.height))) {
      if (d) {
        d.image.width = rt.width;
        d.image.height = rt.height;
        d.dispose();
      }
      rt.dispose();
    }
  } catch {}
}
du.addEventListener(`webglcontextlost`, (e) => {
  e.preventDefault();
  glWarn(tr(`The 3D view was lost — restoring the painting…`));
});
du.addEventListener(`webglcontextrestored`, () => {
  glFrameAt = performance.now();
  glClearWarn();
  Qu();
});
// 画布保活看门狗。
// 坑：gl.getError() 是同步调用，会逼渲染进程等 GPU 把队列跑完——实测在 WebView2 里
// 每次能把主线程钉住 45~52ms，每 1.5 秒来一下，就是玩家嘴里"一卡一卡的"。
// 所以平时一次都不许碰 GL，只有"画面真的连续不更新"时才去问错误码。
setInterval(() => {
  if (document.hidden || Z.manual) return;
  const f = fu.info.render.frame;
  if (f !== glFrame) {
    glFrame = f;
    glFrameAt = performance.now();
    glClearWarn();
    return;
  }
  if (Z.state === `title`) return;
  const stalled = performance.now() - glFrameAt;
  if (stalled < 1200) return;
  const rt = vu.sceneRT,
    d = rt?.depthTexture;
  if (d && (d.image.width !== rt.width || d.image.height !== rt.height)) glRepairTargets();
  try {
    if (fu.getContext().getError() === 1286) glRepairTargets(true);
  } catch {}
  if (performance.now() - glFrameAt > 4000)
    glWarn(tr(`The 3D view stopped updating — reloading the painting…`));
}, 1000);

var nd = 0.15,
  rd = 8.2,
  id = 3,
  ad = 45;
// 一次进场只许走一遍：等服务器回执的那 1.x 秒里，玩家再点一次按钮不会开第二局。
var starting = !1;
// 大厅（加入房间面板）实例：主菜单那一行「加入游戏」调它的 open()。
var lobby = null;

function od(opts = {}) {
  if (Z.state !== `title` || Z.loading || starting) return;
  starting = !0;
  const slot = Number.isInteger(opts.slot) && SLOTS[opts.slot] ? opts.slot : chosenSlot;
  chosenSlot = slot;
  const hue = SLOTS[slot].hue;
  // 加入房间面板里填的名字：进房就用它，并写回当前档案，HUD 和排行榜一致。
  const wantName = String(opts.name ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (wantName && wantName !== (activeProfile()?.name || "")) {
    updateProfile({ name: wantName });
    Pu.setName?.(wantName);
  }
  // ── 进场完全由服务器驱动 ──
  // 点下按钮到服务器答话之前，画里**没有**这辆车：不按本地猜的颜色站着、
  // 也不按本地猜的坐标出现。颜色、槽位、出生点、朝向全部等服务器回执，
  // 回执到的那一帧直接落在最终位置上——所以没有"跳一下才接管"这回事。
  Mu.root.visible = !1;
  let e = Y(`gallery`);
  e.classList.add(`leaving`),
    clearTimeout(ld),
    (ld = setTimeout(() => {
      (Z.state === `dive` || Z.state === `ride`) && e.classList.add(`gone`);
      // 服务器一直没答话：把画廊放回来，别留一块黑屏。
      Z.state === `title` && e.classList.remove(`leaving`);
    }, 2100)),
    X.auto = !0,
    X.autoSpeed = 0,
    (profTrackX = 0),
    (profTrackBank = 0),
    (profTrackT = 0),
    startProfileRide(),
    setMusicMode(`ride`);
  const entry = Pu.start({
    mode: opts.mode || `create`,
    // 「公开」关掉＝同一台服务器上的私密房（不上列表、上限 1 人），不是另一个端口。
    public: opts.public !== false,
    title: String(opts.title || "").slice(0, 24) || null,
    endpoint: opts.endpoint || null,
    roomId: opts.roomId || null,
    code: opts.code || null,
    slot,
    hue,
    tone: SLOTS[slot]?.tone ?? 0,
  });
  // start 会重置连接状态，名字要在它之后设，确保这一次进房用的就是新名字。
  wantName && Pu.setName?.(wantName);
  yd();
  // 车什么时候"出现在画面里"，由服务器回执决定：
  // 颜色、槽位、出生点全部以它为准，落地那一刻就已经是最终的样子，
  // 不再出现"先按本地猜的站上去，收到状态包再跳一下、换个色"。
  let began = !1;
  const tEntry = performance.now();
  const begin = (tip) => {
    if (began) return;
    began = !0;
    // 闸门放开：这一次进场已经有结论了（成功或失败），下次还能再点。
    starting = !1;
    // 进场计时：服务端回执用了多久、是回执还是超时兜底。调试面板/取证能直接看到。
    try {
      Pu.debug.entry = { ms: Math.round(performance.now() - tEntry), ok: !!tip?.ok, why: tip?.reason || "join" };
    } catch {}
    if (!tip?.ok) {
      // 服务器没答话：门不开。退回画廊、断开这次连接，给一句人话。
      // 这里**不再**用本地出生点假进场——所有局都由服务器驱动，没有第二套逻辑。
      e.classList.remove(`leaving`);
      try { Pu.close(); } catch {}
      _d(tr(`No answer from the room server. Is the host still running?`), 5200);
      return;
    }
    X.placeAt(tip.x, tip.z, tip.heading),
      (Q.hue = tip.hue),
      (Q.slot = tip.slot),
      (Q.tone = tip.tone),
      (chosenSlot = tip.slot),
      setHue(tip.hue),
      syncColorPicker(tip.slot);
    try {
      Mu.setColors(riderColors(tip.id || Fu, tip.hue, tip.tone));
    } catch {}
    // 先把位置和颜色都摆好，再让车出现：第一帧就是终态。
    Mu.root.visible = !0;
    Hu.snap(X);
    (Z.state = `dive`), (Z.diveT = 0), (Z.joined = !1);
    Uu.clear(),
      Gu.start(),
      Gd.start(),
      Yl(`ride_start`, { device: vo.small ? `phone` : vo.touch ? `tablet` : `desktop` }),
      Wu.reset(),
      Wu.start({ gx: X.gx, gz: Dd, heading: X.heading }),
      (Y(`guide-label`).textContent = Wu.target.name);
  };
  entry?.then ? entry.then(begin) : begin(null);
  // 服务器 8 秒还没答话（连不上/房间没了），就按"没答话"处理，不放车进场。
  setTimeout(() => begin({ ok: !1, reason: "timeout" }), 8200);
}

var sd = 2.1,
  cd = { top: new Vector3(), far: !0, speed: 0, stage: 0 },
  ld = 0;

function ud() {
  if (Z.state === `ride` || Z.state === `done` || Z.state === `dive`) {
    if (
      (Gd.close(),
      pd(),
      Z.theater && Ld(!1),
      Y(`hud`).classList.add(`hidden`),
      clearTimeout(ld),
      Z.state === `dive`)
    )
      cd.top.copy(Yu.pos), (cd.far = !1), (cd.speed = 0);
    else {
      let e = X.gx,
        t = X.gz + 62;
      cd.top.set(warpX(e, t), Math.max(mt(e, t) + 20, X.y + 26), warpZ(e, t)),
        (cd.far = !0),
        (cd.speed = Math.min(X.speed, vs)),
        (Z.diveT = 8.35);
    }
    (cd.stage = 0), (X.auto = !0), Uu.clear(), (Z.state = `rise`);
    // 回画廊：车跟着人一起退出画面。下次进场再等服务器回执才出现。
    Mu.root.visible = !1;
  }
}

/**
 * 退出：桌面包里把窗口关掉（关窗=关服，和多台真机一样）；
 * 浏览器里 window.close() 对"手动打开的标签页"无效，就退一步告诉玩家怎么退。
 */
function menuQuit() {
  try {
    if (window.chrome?.webview?.postMessage) {
      window.chrome.webview.postMessage(`nr:quit`);
      return;
    }
  } catch {}
  try {
    window.close();
  } catch {}
  setTimeout(() => showGalleryNotice(tr(`Close this tab (Ctrl+W) to leave the gallery.`)), 60);
}

let noticeTimer = 0;
function showGalleryNotice(message) {
  const box = Y(`gallery-notice`);
  if (!box) return;
  box.textContent = message;
  box.classList.remove(`hidden`);
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => box.classList.add(`hidden`), 6200);
}

function forceGallery(message = ``) {
  if (profTrackBank > 0.5) addDistance(profTrackBank);
  profTrackBank = 0;
  profTrackX = 0;
  profTrackT = 0;
  Z.theater = false;
  Y(`hud`)?.classList.remove(`theater`);
  Y(`hud`)?.classList.add(`hidden`);
  try { Gd.close(); } catch {}
  closeSettings();
  closeProfiles();
  pd();
  dd();
  if (message) showGalleryNotice(message);
}

function dd() {
  if (profTrackBank > 0.5) addDistance(profTrackBank);
  (profTrackX = 0), (profTrackBank = 0), (profTrackT = 0);
  setMusicMode(`title`);
  (Z.state = `title`),
    (Z.titleMix = 1),
    (Z.alive = 0),
    (Z.reveal = 0),
    Y(`gallery`).classList.remove(`gone`, `leaving`),
    X.reset(),
    (X.auto = !0),
    (X.autoSpeed = 0),
    Uu.clear(),
    Wu.reset(),
    Pu.close(),
    Y(`room-pill`)?.classList.add(`hidden`),
    yd();
}

function fd() {
  ($.finishT = 14),
    ($.briefT = 0),
    Y(`brief`).classList.remove(`on`),
    (Y(`finish-score`).textContent = Q.banked.toLocaleString()),
    Y(`finish`).classList.add(`on`);
}

function pd() {
  ($.finishT = 0),
    Y(`finish`).classList.remove(`on`),
    document.activeElement && document.activeElement !== document.body && document.activeElement.blur();
}

function md() {
  Z.state === `ride` &&
    (Yl(`ride_finish`, { score: Math.round(Q.banked), minutes: Math.round(Z.rideT / 6) / 10 }),
    (Z.state = `done`),
    (Z.doneT = 0),
    (X.auto = !0),
    (X.autoSpeed = 0),
    Uu.clear(),
    pd(),
    Y(`hud`).classList.add(`hidden`),
    Gu.arrive(),
    Gd.show(`finish`, Q.banked));
}

function hd() {
  Gd.close(),
    Z.state === `done` &&
      ((Z.state = `ride`),
      (X.auto = !1),
      Uu.clear(),
      (Uu.lookYaw = Yd.lookYaw),
      (Uu.lookPitch = Yd.lookPitch),
      (Uu.lastLook = -10),
      Y(`hud`).classList.remove(`hidden`));
}

Y(`finish-yes`).addEventListener(`click`, md),
  Y(`finish-no`).addEventListener(`click`, pd),
  Y(`open-board`).addEventListener(`click`, () => Gd.show(`view`)),
  Y(`btn-gallery`).addEventListener(`click`, ud),
  Y(`room-pill`)?.addEventListener(`click`, async () => {
    const code = Y(`room-code`)?.textContent || ``;
    try {
      await navigator.clipboard.writeText(code);
      _d(`Room code copied`, 1800);
    } catch {
      _d(`Room code ${code}`, 2600);
    }
  }),
  initColorPicker(),
  initProfileUI({
    onChange: (p) => {
      chosenSlot = p.slot;
      syncColorPicker(p.slot);
      setName(p.name);
    },
  }),
  initSettings(),
  window.addEventListener(`nr:quality`, (e) => {
    // ?q= 是调试专用，写了就以 URL 为准，别被设置面板覆盖。
    if (cu.has(`q`)) return;
    const q = clamp(Number(e.detail) || 1, 0.6, 2);
    if (Math.abs(q - Z.quality) < 0.001) return;
    Z.quality = q;
    Qu(); // 画质就是像素比，重算一次视口即可，不需要重建任何资源
  }),
  // initSettings() 里那次 syncQuality 早于上面这行监听器，所以这里补发一次，
  // 让存档里的渲染比例在启动时就生效。
  window.dispatchEvent(new CustomEvent(`nr:quality`, { detail: readSettings().quality })),
  bindColorPicker({ rows: colorRowsNow, pick: pickRiderSlot }),
  window.addEventListener(`nr:profile`, (e) => {
    const p = e.detail;
    if (!p) return;
    chosenSlot = p.slot;
    syncColorPicker(p.slot);
    try { setName(p.name); } catch {}
  }),
  window.addEventListener(`nr:goal`, (e) => {
    const rows = e.detail || [];
    if (!rows.length) return;
    _d(`${tr(`Goal complete`)} · ${rows.map((r) => r.label).join(` · `)}  +XP`, 4600);
  }),
  (lobby = netLobby({
    joinButton: null,
    discoverButton: null,
    onStart: (opts) => od(opts),
    getSlot: () => chosenSlot,
    getHue: () => SLOTS[chosenSlot]?.hue ?? 0,
    getName: () => activeProfile()?.name || ``,
    slots: SLOTS,
  })),
  // 竖排主菜单：创建主机（公开/单机 + 颜色）、加入游戏、设置、关于、退出。
  initMenus({
    onHost: (o) => od({ mode: `create`, title: o.title, public: o.public, slot: o.slot }),
    onJoin: () => lobby?.open?.(),
    onSettings: () => Y(`gallery-settings`)?.click(),
    onQuit: () => menuQuit(),
    getName: () => activeProfile()?.name || ``,
    getSlot: () => chosenSlot,
  }),
  window.addEventListener(`keydown`, (e) => {
    if (isSettingsOpen()) {
      if (e.code === `Escape`) closeSettings();
      return;
    }
    Z.state === `realm`
      ? Nu && Nu.key(e) && e.preventDefault()
      : Gd.open
        ? e.code === `Escape` && (Z.state === `done` ? hd() : Gd.close())
        : (e.code === `Enter` && Z.state === `title`
            ? Y(`menu-host`)?.click()
            : e.code === `Enter` && Z.state === `ride` && $.finishT > 0 && md(),
          e.code === `Escape` && (Z.state === `ride` && $.finishT > 0 ? pd() : ud()));
  });

// 第一次点击/按键解锁背景音乐（WebView2 与浏览器都要求用户手势）。
const unlockAudioOnce = () => {
  unlockMusic();
  setMusicMode(Z.state === `ride` || Z.state === `done` ? `ride` : `title`);
};
window.addEventListener(`pointerdown`, unlockAudioOnce, { once: true, capture: true });
window.addEventListener(`keydown`, unlockAudioOnce, { once: true, capture: true });
// F8：开关"服务器位置修正"，用来对照卡顿是不是同步层拉位置拉出来的。
window.addEventListener(`keydown`, (e) => {
  if (e.code !== `F8` || e.repeat) return;
  const on = !Pu.trustLocal;
  Pu.trustLocal = on;
  _d(on ? `位置以本地为准（默认，推荐）` : `位置每帧对账（对照用，会一顿一顿）`, 2600);
});
setMusicMode(`title`);

var gd = 0;

function _d(e, t = 4200, n = !1) {
  if (Z.theater && !n) return;
  let r = Y(`toast`);
  (r.textContent = e),
    r.classList.add(`on`),
    clearTimeout(gd),
    (gd = setTimeout(() => r.classList.remove(`on`), t));
}

// 档案里程：每帧累计，约每秒落一次盘，避免每帧写 localStorage。
let profTrackX = 0, profTrackBank = 0, profTrackT = 0;

var Q = {    points: 0,
    shown: 0,
    banked: 0,
    bankShown: 0,
    caught: 0,
    streak: 0,
    streakT: 0,
    mult: 1,
    strayToast: !1,
    meter: 0,
    skyGain: 1,
    hue: SLOTS[chosenSlot]?.hue ?? 205,
    tone: SLOTS[chosenSlot]?.tone ?? 0,
    slot: chosenSlot,
    board: [],
    reportT: 0,
  },
  $ = { cheerT: 0, grabT: 0, grabSide: 0, look: 0, trickT: 0, briefT: 0, finishT: 0, hints: {} },
  vd = { fill: ``, mult: 0, dist: ``, hl: ``, board: `` };

/** 右上角的实时星星榜：同一房间里的每个人一行，颜色和车一致，自己是高亮那行。 */
function paintBoard(e) {
  let t = Y(`scores-list`);
  if (!t) return;
  let all = Array.isArray(e) ? e : [],
    n = all.slice(0, 5),
    r = n.map((e) => `${e.id}:${e.name}:${e.stars}`).join(`|`) + `#${all.length}`;
  if (r === vd.board) return;
  vd.board = r;
  for (let e = t.firstChild; e; ) {
    let n = e.nextSibling;
    e.remove(), (e = n);
  }
  for (let r = 0; r < n.length; r++) {
    let i = n[r],
      a = document.createElement(`li`);
    a.className = i.id === Fu ? `me` : ``;
    let o = document.createElement(`span`);
    (o.className = `rk`), (o.textContent = String(r + 1));
    let s = document.createElement(`i`);
    (s.className = `chip`), s.style.setProperty(`--hue`, i.hue), paintNeutral(s, i.tone);
    let c = document.createElement(`span`);
    (c.className = `nm`), (c.textContent = i.name || `rider`);
    let l = document.createElement(`span`);
    (l.className = `st`), (l.textContent = `✦ ${Number(i.stars || 0).toLocaleString()}`);
    a.append(o, s, c, l), t.appendChild(a);
  }
  (Y(`scores-count`).textContent = all.length > 1 ? `${all.length}` : `1`),
    (Y(`scores-note`).textContent =
      all.length > 1 ? `` : `Open the game on another device on the same Wi-Fi to share the sky.`);
}

function yd() {
  Object.assign(Q, {
    points: 0,
    shown: 0,
    banked: 0,
    bankShown: 0,
    caught: 0,
    streak: 0,
    streakT: 0,
    mult: 1,
    meter: 0,
  }),
    (Y(`star-count`).textContent = `0`),
    (Y(`bank-count`).textContent = `0`),
    (vd.mult = 0),
    (vd.board = ``),
    (Y(`scores-list`).textContent = ``);
  for (let e of [`stars`, `mult`, `guide`, `bank`, `hyper`, `trick`, `brief`, `finish`])
    Y(e).classList.remove(`on`, `live`);
  ($.finishT = 0), bd();
}

function bd() {
  let e = Math.min(Q.caught, 160);
  (Q.skyGain = 1 + e * 0.0045), (pu.uGlow.value = 1 + e * 0.002);
}

function xd(e) {
  Q.points += Math.round(e * (X.hyper > 0 ? 2 : 1));
  let t = Y(`stars`);
  t.classList.add(`on`, `bump`), setTimeout(() => t.classList.remove(`bump`), 160);
}

function Sd(e) {
  X.hyper <= 0 && (Q.meter = Math.min(1, Q.meter + e));
}

function Cd(e, t, n = ``) {
  let r = Y(`trick`);
  (Y(`trick-name`).textContent = e),
    (Y(`trick-points`).textContent = t),
    (r.className = `on ${n}`),
    ($.trickT = n === `live` ? 0.25 : 2.6);
}

/** 特技名（Double Superman 之类）按四语拆开翻译，四语界面不再留英文。 */
function trickName(name) {
  const s = String(name || "");
  const m = s.match(/^(Double |Triple |Quad )?(.*)$/);
  const head = tr(m?.[1] || "");
  const tail = tr(m?.[2] || s);
  // 中文前缀后面多余的空格（“双重 前空翻”）去掉
  return /[\u4e00-\u9fff]/.test(head) ? `${head}${tail}` : head + tail;
}
function trickList(names) {
  return names.map(trickName).join(" + ");
}

function wd(e, t, n) {
  $.hints[e] || (($.hints[e] = !0), _d(t, n));
}

function Td(e, t) {
  let n = Q.points;
  (Q.banked += n + t),
    (Q.points = 0),
    addDelivery(n + t, Q.banked),
    Y(`bank`).classList.add(`on`),
    Gu.deliver(),
    ($.cheerT = 1.8),
    Wd.report(Q.banked);
  let r = e.home ? `the steeple of the Starry Night` : `the steeple of ${e.name}`;
  _d(
    n > 0
      ? `${n.toLocaleString()} delivered to ${r}${t ? `  +${t}` : ``}`
      : `${r[0].toUpperCase()}${r.slice(1)}${t ? `  +${t}` : ``}`,
    5600,
  );
}

function Ed() {
  Y(`btn-sound`).classList.toggle(`off`, Gu.muted);
}

Y(`btn-sound`).addEventListener(`click`, () => {
  Gu.toggle(),
    setMuted(Gu.muted),
    Ed();
}),
  window.addEventListener(`keydown`, (e) => {
    e.code === `KeyM` && (Gu.toggle(), setMuted(Gu.muted), Ed());
  }),
  window.addEventListener(`keydown`, (e) => {
    e.code === `Enter` &&
      !e.repeat &&
      !e.metaKey &&
      !e.ctrlKey &&
      !e.altKey &&
      Z.state === `ride` &&
      $.finishT <= 0 &&
      !Gd.open &&
      e.preventDefault();
  }),
  Y(`btn-chat`).addEventListener(`pointerdown`, (e) => e.preventDefault()),
  window.addEventListener(`keydown`, (e) => {
    e.code !== `KeyR` || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.preventDefault();
  }),
  Y(`talk-tip`).addEventListener(`pointerdown`, (e) => e.preventDefault()),
  Y(`talk-tip`).addEventListener(`click`, () => void 0),
  Y(`btn-chat`).addEventListener(`click`, () => {
    Iu.open && Iu.show(!1);
  });

{
  let e = {
      ArrowUp: `KeyW`,
      ArrowLeft: `KeyA`,
      ArrowDown: `KeyS`,
      ArrowRight: `KeyD`,
      ShiftLeft: `KeyE`,
      ShiftRight: `KeyE`,
    },
    t = new Map();
  for (let e of document.querySelectorAll(`#hint [data-code]`)) t.set(e.dataset.code, e);
  let n = (n, r) => {
    if (r && Iu.open) return;
    let i = t.get(e[n.code] || n.code);
    i && i.classList.toggle(`down`, r);
  };
  window.addEventListener(`keydown`, (e) => {
    n(e, !0),
      e.code !== `KeyH` ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        Z.state !== `ride` ||
        (clearTimeout(Zd), Y(`hint`).classList.toggle(`faded`));
  }),
    window.addEventListener(`keyup`, (e) => n(e, !1)),
    window.addEventListener(`blur`, () => {
      for (let e of t.values()) e.classList.remove(`down`);
    });
}

Ed();

var Dd = 10,
  Od = [],
  kd = 0;

function Ad() {
  if (Z.state !== `ride` || X.wings || X.walking) return;
  let e = performance.now();
  for (Od.push(e); Od.length && e - Od[0] > 1100; ) Od.shift();
  Od.length >= 3 &&
    ((Od.length = 0),
    (X.wings = !0),
    X.takeOff(11),
    Gu.wings(),
    Yl(`wings`),
    _d(`Wings!  Hold SPACE to fly`, 5200));
}

window.addEventListener(`keydown`, (e) => {
  e.code === `Space` && !e.repeat && Ad();
}),
  Y(`pad-jump`).addEventListener(`pointerdown`, () => Ad()),
  (Uu.onLeap = () => {
    Z.state === `title` && !Gd.open ? od() : Ad();
  });

var jd = !1;

function Md() {
  jd ||
    Z.state !== `ride` ||
    ((jd = !0),
    Yl(`controller`),
    _d(`Controller — A leap (×3 fly) · RT pedal · LT brake · X tricks · B walk · Y theater`, 6500, !0));
}

window.addEventListener(`gamepadconnected`, () => Md());

var Nd = new Vector3(),
  Pd = !1;

function Fd() {
  Z.state !== `ride` ||
    Gd.open ||
    $.finishT > 0 ||
    (X.setWalking(!X.walking) &&
      (Y(`btn-walk`).classList.toggle(`on`, X.walking),
      X.walking &&
        !Pd &&
        ((Pd = !0),
        Yl(`on_foot`),
        _d(
          vo.touch
            ? tr(`On foot — the same button to ride again`)
            : tr(`On foot — E runs · leap at a wall and hold W to climb it · F to ride again`),
          4600,
        ))));
}

window.addEventListener(`keydown`, (e) => {
  e.code !== `KeyF` || e.repeat || e.metaKey || e.ctrlKey || e.altKey || Fd();
}),
  Y(`btn-walk`).addEventListener(`click`, (e) => {
    Fd(), e.currentTarget.blur();
  });

var Id = 0;

function Ld(e) {
  (Z.theater = e),
    Y(`hud`).classList.toggle(`theater`, e),
    Y(`btn-theater`).classList.toggle(`on`, e),
    (Wu.mesh.visible = Su.mesh.visible = Ku.group.visible = qu.group.visible = !e),
    e
      ? (pd(),
        ($.briefT = 0),
        Y(`brief`).classList.remove(`on`),
        Yl(`theater`),
        _d(
          vo.touch
            ? `Theater mode — tap the moon to bring the game back`
            : `Theater mode — T to bring the game back`,
          3200,
          !0,
        ))
      : Y(`toast`).classList.remove(`on`);
}

function Rd() {
  Z.state === `ride` && !Gd.open && Ld(!Z.theater);
}

window.addEventListener(`keydown`, (e) => {
  e.code !== `KeyT` || e.repeat || e.metaKey || e.ctrlKey || e.altKey || Gd.open || Rd();
}),
  Y(`btn-theater`).addEventListener(`click`, (e) => {
    Rd(), e.currentTarget.blur();
  }),
  window.addEventListener(`mousemove`, () => {
    Z.theater &&
      (Y(`hud`).classList.add(`peek`),
      clearTimeout(Id),
      (Id = setTimeout(() => Y(`hud`).classList.remove(`peek`), 2200)));
  });

var zd = (e) => (e.type === `steeple` && !e.home ? `the steeple of ${e.name}` : e.name);

function Bd(e) {
  Z.state === `ride` &&
    Wu.choose(e, X) &&
    ((Y(`guide-label`).textContent = e.name), _d(`To ${zd(e)} — follow the ${cropWordEn()}`, 3400), Gu.jump());
}

window.addEventListener(`keydown`, (e) => {
  if (e.code !== `Tab` || Gd.open || (e.preventDefault(), Z.state !== `ride` || e.repeat)) return;
  let t = Ju.cycle(Wu);
  t && Bd(t);
});

function Vd(e) {
  let t = Z.state === `ride` && !Z.theater,
    n = Wu.update(e, Z.time, X, t);
  if (n.sun) {
    // 向日葵：和光球一样算分、涨连击、伸手去摘；只是白天路上长的是它。
    for (let e = 0; e < n.sun; e++)
      Q.streak++,
        (Q.mult = Math.min(5, 1 + Math.floor(Q.streak / 6))),
        xd(10 * Q.mult),
        Gu.orb(Q.streak),
        Q.streak % 12 == 0 && ($.cheerT = 0.9);
    (Q.caught += n.sun), (Q.streakT = 3.4), Sd(0.014 * n.sun), ($.grabT = 0.55), ($.grabSide = n.side || 1), bd();
    addOrbs(n.sun);
  }
  if (n.orbs) {
    for (let e = 0; e < n.orbs; e++)
      Q.streak++,
        (Q.mult = Math.min(5, 1 + Math.floor(Q.streak / 6))),
        xd(10 * Q.mult),
        Gu.orb(Q.streak),
        Q.streak % 12 == 0 && ($.cheerT = 0.9);
    (Q.caught += n.orbs), (Q.streakT = 3.4), Sd(0.014 * n.orbs), ($.grabT = 0.55), ($.grabSide = n.side || 1), bd();
    addOrbs(n.orbs);
  }
  // 没连上服务器时，本地自己推进共享池（连上时服务器才是唯一权威，不能两边都加）。
  if (!Pu.on && (n.sun || n.orbs)) {
    if (n.sun) addCrop(localCycle, CROP_SUN, n.sun);
    if (n.orbs) addCrop(localCycle, "orb", n.orbs);
  }
  if (
    (n.strays &&
      (xd(50 * Q.mult * n.strays),
      (Q.caught += 3 * n.strays),
      (Q.streak += 2),
      (Q.streakT = 3.4),
      Sd(0.07 * n.strays),
      Gu.star(),
      bd(),
      Q.strayToast || ((Q.strayToast = !0), _d(`A stray star from the rooftops  +50`))),
    n.prisms &&
      (xd(150 * Q.mult * n.prisms),
      (Q.caught += 5 * n.prisms),
      (Q.streakT = 3.4),
      Sd(0.16 * n.prisms),
      Gu.prism(),
      ($.cheerT = 0.8),
      bd(),
      n.prismAll
        ? (xd(400), _d(`${n.prismAll.name} — all three prisms  +400`, 4200))
        : _d(`A prism  +${150 * Q.mult}`, 2400)),
    n.arrived)
  ) {
    let e = Wu.target,
      t = e.seen ? 0 : e.type === `steeple` ? 500 * Math.min(Wu.leg, 6) : 250;
    (Q.caught += 12),
      bd(),
      Gu.arrive(),
      e.type === `steeple`
        ? Td(e, t)
        : (t && xd(t), ($.cheerT = 1.4), _d(t ? `${e.name}  +${t}` : e.name, 4600));
  }
  if (n.found) {
    let e = n.found;
    (Q.caught += 4),
      bd(),
      Gu.star(),
      e.type === `steeple`
        ? Td(e, 250)
        : (xd(150), e.type !== `cafe` && e.type !== `gallery` && _d(`${e.name} — found  +150`, 3600));
  }
  let r = qu.update(e, X);
  if (
    (t && r.entered && (Q.points > 0 && Td(r.at, 0), Q.banked > 0 && fd()),
    $.finishT > 0 &&
      (($.finishT -= e), r.near && ($.finishT = Math.max($.finishT, 1.5)), ($.finishT <= 0 || !t) && pd()),
    n.courseOrbs)
  ) {
    for (let e = 0; e < n.courseOrbs; e++)
      Q.streak++, (Q.mult = Math.min(5, 1 + Math.floor(Q.streak / 6))), xd(25 * Q.mult), Gu.orb(Q.streak);
    (Q.caught += n.courseOrbs), (Q.streakT = 3.4), Sd(0.02 * n.courseOrbs), bd();
  }
  if (n.course) {
    let e = (e) => (e === `cafe` ? `The Night Café` : e === `church` ? `The nave` : `The Gallery`);
    n.course.entered && n.course.fresh && !n.arrived
      ? _d(`${e(n.course.entered)} — interior course unlocked`, 3600)
      : n.course.cleared && (xd(300), Gu.star(), _d(`${e(n.course.cleared)} cleared  +300`, 4200));
  }
  if (Wu.arrivedFor > 4.2 && t) {
    Wu.start(X);
    let e = Wu.target;
    (Y(`guide-label`).textContent = e.name), _d(`Next: ${zd(e)} — carry your ${cropWordEn()} there`);
  }
  if (X.trick && Z.theater) X.trick.clean ? Gu.trick(X.trick.points) : Gu.bail(), (X.trick = null);
  else if (X.trick) {
    let e = X.trick;
    e.clean
      ? (xd(e.points),
        Sd(e.points / 430 + 0.05 * e.combo),
        Cd(
          trickList(e.names),
          `+${(e.points * (X.hyper > 0 ? 2 : 1)).toLocaleString()}`,
          e.combo > 1 ? `combo` : ``,
        ),
        Gu.trick(e.points),
        ($.cheerT = 1.1))
      : (Cd(e.names.length ? `${trickList(e.names)} — ${tr("Bailed")}` : tr("Bailed"), ``, `bail`), Gu.bail()),
      (X.trick = null);
  } else if (t && !X.grounded && !X.wings && X.airTime > 0.3) {
    let e = X.peek();
    e.length && Cd(trickList(e), ``, `live`);
  }
  $.trickT > 0 && (($.trickT -= e), $.trickT <= 0 && Y(`trick`).classList.remove(`on`)),
    t &&
      Q.meter >= 1 &&
      X.hyper <= 0 &&
      X.grounded &&
      !X.hall &&
      !X.walking &&
      ((Q.meter = 0), (X.hyper = Es), Gu.hyper());
  {
    let n = Y(`hyper`),
      r = X.hyper > 0;
    n.classList.toggle(`on`, t && (r || Q.meter > 0.03)), n.classList.toggle(`live`, r);
    let i = `scaleX(${(r ? X.hyper / Es : Q.meter).toFixed(3)})`;
    i !== vd.fill && ((vd.fill = i), (Y(`hyper-fill`).style.transform = i)),
      r &&
        X.grounded &&
        X.speed > 6 &&
        Math.random() < e * 34 &&
        Wu.emit(X.wx - X.fx * 0.75, X.y + 0.12 + Math.random() * 0.3, X.wz - X.fz * 0.75, 1, 0.3);
  }
  if (
    (($.cheerT = Math.max(0, $.cheerT - e)),
    ($.grabT = Math.max(0, $.grabT - e)),
    ($.look = 0),
    t && Wu.trail.length && Wu.arrivedFor < 0)
  ) {
    let e = Wu.trail[Math.min(Wu.trail.length - 1, Wu.progress + 1)],
      t = e.gx - X.gx,
      n = e.gz - X.gz;
    if (t * t + n * n < 2025) {
      let e = Math.atan2(n, t) - X.heading;
      $.look = Math.atan2(Math.sin(e), Math.cos(e));
    }
  }
  t &&
    X.onRoof &&
    !X.hall &&
    wd(`roof`, `Tonight the rooftops are streets too — leap off them:  W/S flip · A/D spin · E style`, 6500),
    t &&
      $.briefT > 0 &&
      (($.briefT -= e),
      ($.briefT <= 0 || ($.briefT < 6.5 && (Uu.jumpPressed || Uu.throttle > 0))) &&
        (($.briefT = 0), Y(`brief`).classList.remove(`on`))),
    Q.streakT > 0 && ((Q.streakT -= e), Q.streakT <= 0 && ((Q.streak = 0), (Q.mult = 1)));
  let i = Y(`mult`);
  if (
    (i.classList.toggle(`on`, Q.mult > 1),
    Q.mult > 1 && Q.mult !== vd.mult && ((vd.mult = Q.mult), (i.textContent = `×${Q.mult}`)),
    Q.shown !== Q.points)
  ) {
    let t = Q.points - Q.shown;
    (Q.shown += t > 0 ? Math.ceil(t * Math.min(1, e * 9)) : Math.floor(t * Math.min(1, e * 5))),
      (Y(`star-count`).textContent = Q.shown.toLocaleString());
  }
  Z.state === `ride` &&
    ((Q.reportT -= e),
    Q.reportT <= 0 &&
      ((Q.reportT = 1), Pu.score(riderName(), Math.round(Q.banked + Q.points), Math.round(Q.points))));
  Q.bankShown !== Q.banked &&
    ((Q.bankShown += Math.ceil((Q.banked - Q.bankShown) * Math.min(1, e * 5))),
    (Y(`bank-count`).textContent = Q.bankShown.toLocaleString()));
  let a = Y(`guide`);
  if ((a.classList.toggle(`on`, t && !!Wu.target), t && Wu.target)) {
    hu.getWorldDirection(Nd);
    let e = Wu.info.bearing - Math.atan2(Nd.z, Nd.x);
    (e = Math.atan2(Math.sin(e), Math.cos(e))),
      (Y(`guide-arrow`).style.transform = `rotate(${e.toFixed(3)}rad)`);
    let t = Wu.arrivedFor >= 0 ? `reached` : `${Math.round(Wu.info.dist)} m`;
    t !== vd.dist && ((vd.dist = t), (Y(`guide-dist`).textContent = t));
    let n = Vs[Wu.target.type].color;
    n !== vd.hl && ((vd.hl = n), a.style.setProperty(`--hl`, n));
  }
  if (t) {
    // 坐标以出生点为 (0, 0)：北 = +Y，南 = -Y，东 = +X，西 = -X；
    // Z 是离地高度（骑在地面上为 0，跳起/飞起来为正）。数值取服务端权威位置。
    const sp = Pu.selfPose?.();
    const ox = sp ? sp.x : X.gx;
    const oz = sp ? sp.z : X.gz;
    const oy = sp ? sp.y : X.y;
    const grounded = sp ? !!(Number(sp.flags || 0) & 1) : !!X.grounded;
    const cx = Number(ox) - Ne.bike.gx;
    const cy = -(Number(oz) - Ne.bike.gz);
    let cz = Number(oy) - X.groundAt(Number(ox), Number(oz));
    if (!Number.isFinite(cz) || grounded || X.onRoof || Math.abs(cz) < 0.05) cz = 0;
    const sig = `${cx.toFixed(1)}|${cy.toFixed(1)}|${cz.toFixed(1)}`;
    if (vd.coord !== sig) {
      vd.coord = sig;
      Y(`coord-x`).textContent = cx.toFixed(1);
      Y(`coord-y`).textContent = cy.toFixed(1);
      Y(`coord-z`).textContent = cz.toFixed(1);
    }
    Y(`coords`)?.classList.remove(`hidden`);
    // 队友只用服务端坐标：这样即使附近有 NPC 骑手，也不会被当成队友。
    const mp = Pu.matePose?.();
    const mate = Y(`mate`);
    if (mp) {
      const fwd = mp.dx * Math.cos(X.heading) + mp.dz * Math.sin(X.heading);
      const side = fwd >= 0 ? tr(`Ahead`) : tr(`Behind`);
      const label = `${side} ${mp.dist.toFixed(1)} m`;
      const sigM = `${mp.id}|${label}`;
      if (vd.mate !== sigM) {
        vd.mate = sigM;
        Y(`mate-name`).textContent = mp.name;
        Y(`mate-dist`).textContent = label;
        Y(`mate-arrow`).textContent = fwd >= 0 ? `↑` : `↓`;
        mate.style.setProperty(`--hl`, cssOf(mp.hue, mp.tone));
      }
      mate.classList.remove(`hidden`);
    } else {
      mate.classList.add(`hidden`);
    }
  } else {
    Y(`coords`)?.classList.add(`hidden`);
    Y(`mate`)?.classList.add(`hidden`);
  }
  if (
    (Ju.show(t),
    t && (hu.getWorldDirection(Nd), Ju.update(e, Z.time, X, Wu, Nd.x, Nd.z, Pu.dots)),
    Ku.update(Wu.prisms, Z.time),
    Gu.update(X, Z.alive),
    X.landed && Gu.land(X.landed),
    X.bump && Gu.bump(X.bump),
    (X.jumped || X.launched) && Gu.jump(),
    X.flying && X.climbing)
  ) {
    let e = Math.floor(X.flap / (Math.PI * 2));
    e !== kd && ((kd = e), Gu.flapSound());
  }
  X.wingsFolded && Gu.fold();
}

var Hd = { page: 0, riding: 0 };

function Ud() {
  // 联机时以房间实际人数为准；page 计数只用于单机/本地展示，
  // 否则 reload 后旧的 page 值会把 1 人房间显示成 2 人。
  let e = Pu.on ? Hd.riding : Math.max(Hd.page, Hd.riding);
  e &&
    (Y(`riders`).classList.add(`on`),
    (Y(`riders-count`).textContent = e.toLocaleString()),
    (Y(`riders-label`).textContent = e === 1 ? `rider in the painting` : `riders in the painting`));
}

netInvite({ buttons: [Y(`open-invite`), Y(`btn-invite`)] });
netDebug(Pu, { button: Y(`btn-debug`) });

Pu.onCount = (e) => {
  (Hd.riding = e), Ud();
};

var Wd = Rc(({ count: e }) => {
    (Hd.page = e), Ud();
  }),
  Gd = tu({
    onAgain: () => ud(),
    onResume: () => hd(),
    onTop: (e) => {
      Y(`riders-best`).textContent = e > 0 ? `top score ${e.toLocaleString()}` : ``;
    },
  }),
  Kd = { steer: 0, throttle: 0, brake: 1, jump: 0, jumpPressed: !1, trick: 0, trickPressed: !1 },
  qd = { lookYaw: 0, lookPitch: 0.05, zoom: 1, on: !1 },
  Jd = { x: 0, y: 0, z: 0 },
  Yd = { lookYaw: 0, lookPitch: 0.1, zoom: 1.2 };

function Xd(e) {
  Pu.ctl?.(Kd, X), X.update(e, Kd),
    X.grounded && (X.speed *= Math.exp(-7 * e)),
    lf(e),
    Hu.update(e, X, Uu),
    hu.position.set(Hu.pos.x, Hu.pos.y, Hu.pos.z),
    hu.lookAt(Hu.target.x, Hu.target.y, Hu.target.z),
    $u(td(Hu.fov), Z.view.H / 2);
}

Vt &&
  (Nu = Al({
    scene: mu,
    camera: hu,
    shared: pu,
    post: vu,
    game: Z,
    player: X,
    bike: Mu,
    chase: Hu,
    input: Uu,
    audio: Gu,
    glowMat: ku,
    paintMat: Du,
    walkerMat: Au,
    toast: _d,
    note: Yl,
    setProjection: $u,
    rideFocal: td,
    layout: Qu,
    townView: Xd,
    award: (e, t) => {
      (Q.points += e),
        Y(`stars`).classList.add(`on`),
        Gu.star(),
        _d(`${e.toLocaleString()} orbs from ${t.title} — carry them to a steeple`, 5200, !0);
    },
  }));

var Zd = 0;

function Qd() {
  if (
    (Y(`hud`).classList.remove(`hidden`),
    (Z.joined = !0),
    Y(`scores`).classList.add(`on`),
    Y(`brief`).classList.add(`on`),
    paintBrief(),
    paintCycle(),
    ($.briefT = 11),
    Y(`hint`).classList.remove(`faded`),
    Uu.pad && setTimeout(Md, 1500),
    clearTimeout(Zd),
    (Zd = setTimeout(() => {
      Y(`hint`).classList.add(`faded`);
    }, 16e3)),
    vo.touch)
  ) {
    let e = 0;
    try {
      e = Number(localStorage.getItem(`nightrider-stick-shown`)) || 0;
    } catch {}
    if (e < 3) {
      try {
        localStorage.setItem(`nightrider-stick-shown`, String(e + 1));
      } catch {}
      let t = Y(`stick-demo`);
      clearTimeout($d),
        ($d = setTimeout(() => {
          Z.state === `ride` &&
            (t.classList.add(`on`), ($d = setTimeout(() => t.classList.remove(`on`), 7e3)));
        }, 900));
    }
  }
}

var $d = 0,
  ef = new Vector3(),
  tf = new Vector3(),
  nf = new Vector3(),
  rf = new Vector3(),
  af = new Vector3(),
  of = new Vector3(),
  sf = new Vector4();

function cf(e, t, n, r, i, a) {
  let o = 1 - a,
    s = o * o * o,
    c = 3 * o * o * a,
    l = 3 * o * a * a,
    u = a * a * a;
  return e.set(
    t.x * s + n.x * c + r.x * l + i.x * u,
    t.y * s + n.y * c + r.y * l + i.y * u,
    t.z * s + n.z * c + r.z * l + i.z * u,
  );
}

function lf(e = 0.016) {
  Mu.root.position.set(X.wx, X.y, X.wz),
    (Mu.root.rotation.y = -X.worldHeading),
    pose_({
      wheel: X.wheel,
      crank: X.crank,
      steer: X.steer,
      lean: X.lean,
      pitch: X.pitch,
      bob: X.bob,
      air: X.grounded ? 0 : Math.min(4, X.airTime * 3),
      speed: X.speed,
      dt: e,
      wings: X.wings,
      flying: X.flying,
      climb: X.climbing,
      flap: X.flap,
      sprint: X.sprinting,
      squash: X.squash,
      hyper: X.hyperK,
      spin: X.spin,
      flip: X.flip,
      whip: X.whip,
      trickPose: X.pose,
      bail: X.bail > 0,
      look: $.look,
      cheer: $.cheerT > 0,
      grab: $.grabT > 0 ? $.grabSide : 0,
      walk: X.walking,
      stride: X.stride,
      park: X.park,
      flipV: X.flipV,
      spinV: X.spinV,
      scramble: X.scramble,
    }),
    (Mu.shadow.position.y = X.grounded ? 0.03 : -(X.y - X.groundAt(X.gx, X.gz)) + 0.03),
    Mu.setLamp(ju.nearestLamp(X.gx, X.gz, sf)),
    pu.uHeadPos.value.set(X.wx + X.fx * 0.7, X.y + 0.85, X.wz + X.fz * 0.7),
    pu.uHeadDir.value.set(X.fx, -0.16, X.fz).normalize(),
    (pu.uHeadPower.value = 2.4 * Z.alive);
}

/** 设置面板的色板数据：联机读服务器（谁穿哪个色），单机读本地选择。 */
function colorRowsNow() {
  if (Pu.on) return Pu.palette();
  return SLOTS.map((s, slot) => ({ slot, hue: s.hue, tone: s.tone, owner: "", mine: slot === chosenSlot }));
}

function refreshColorPanel() {
  syncColors(colorRowsNow(), !!Pu.on);
}

/**
 * 换色：房间里由服务器裁决（同房互斥，被占就回 hueDenied），
 * 单机/未联机时直接换自己的模型，不用等服务器。
 */
function pickRiderSlot(slot) {
  const i = Number(slot);
  if (!SLOTS[i]) return;
  chosenSlot = i;
  setHue(SLOTS[i].hue);
  updateProfile({ slot: i });
  syncColorPicker(i);
  (Q.slot = i), (Q.hue = SLOTS[i].hue), (Q.tone = SLOTS[i].tone);
  if (Pu.on) {
    Pu.setSlot(i);
  } else {
    try {
      Mu.setColors(riderColors(Fu >= 0 ? Fu : `me`, SLOTS[i].hue, SLOTS[i].tone));
    } catch {}
  }
  refreshColorPanel();
}

/** 把每帧的姿势参数转给骑手模型，同时留一份给调试面板看（window.__pose）。 */
function pose_(o) {
  if (window.__nr) window.__pose = o;
  Mu.pose(o);
}

/** 设置里的“画面缩放”：1 = 默认距离，>1 拉远看得更广，<1 拉近看清骑手。 */
let viewZoom = 1;
function setViewZoom(v) {
  viewZoom = Math.max(0.6, Math.min(2.4, Number(v) || 1));
  return viewZoom;
}
window.addEventListener(`nr:viewzoom`, (e) => setViewZoom(e.detail));

/**
 * 落地/卡住自救：人已经在地上、油门也踩着，却一直不走，
 * 说明有状态粘住了（飞行落地后最常见）。清掉下车/花式残留并给一点初速，
 * 保证“飞完落下来还能正常往前骑”。
 */
let stuckT = 0;
function recoverRide(e, paused) {
  const want = !paused && Uu.throttle > 0;
  if (!(X.grounded && want && X.speed < 0.8)) {
    stuckT = 0;
    return;
  }
  stuckT += e;
  if (stuckT < 1.1) return;
  stuckT = 0;
  if (X.walking) X.setWalking(false);
  (X.pose = 0), (X.poseCount = 0), (X.poseHeld = [0, 0, 0, 0]);
  (X.scramble = !1), (X.bail = 0), (X.hyper = 0);
  X.speed = Math.max(X.speed, 4.5);
}

function uf(e) {
  const tp0 = performance.now();
  // 昼夜：联机时服务器权威；单人/断线时本地用同一份共享池规则兜底。
  syncCycle(e);
  const ti = Z.state !== `title` ? Pu.time?.() : null;
  if (ti) {
    todHour = ti.hour;
    todLocal = ti.hour;
    todHost = !!ti.host;
  } else {
    todHour = localCycle.tod;
    todLocal = todHour;
    todHost = false;
  }
  applyTod(todHour);
  todUiT += e;
  if (todUiT >= 0.25) {
    todUiT = 0;
    syncTime(todHour, todHost, !!ti);
    paintCycle();
  }
  // 联机时用房间的共享时基驱动世界和 NPC；单人仍用本地累计时间。
  const nt = Z.state !== `title` ? Pu.netTime() : null;
  if (nt != null) Z.time = nt;
  else Z.time += e;
  (pu.uTime.value = Z.time), Uu.update(Z.time);
  let t = Zu.gx,
    n = Zu.gz,
    r = 0;
  if (Z.state === `title`)
    hu.position.copy(Yu.pos),
      hu.rotation.set(Yu.pitch, Yu.yaw, 0),
      $u(ed(), Z.view.hole.cy),
      X.update(e, Uu),
      lf(e),
      Wu.update(e, Z.time, X, !1);
  else if (Z.state === `dive` || Z.state === `rise`) {
    let i = Z.state === `rise`;
    Z.diveT += i ? -e * sd : e;
    let a = Math.max(Z.diveT, 0);
    (Z.titleMix = 1 - smootherstep(0, 1.4, a)), (Z.alive = smootherstep(0.1, 2.4, a));
    let o = smootherstep(0, 1, (a - nd) / rd);
    (Z.reveal = smootherstep(0.5, 4.6, a)),
      (r = c.bend * smoothstep(0.2, 0.95, o)),
      (X.autoSpeed = i ? cd.speed : a > 2.2 ? vs * 0.9 : 0),
      X.update(e, Uu),
      lf(e),
      Vd(e),
      Hu.update(e, X, Uu);
    let s = i ? cd.top : Yu.pos,
      l = rf.set(Hu.pos.x, Hu.pos.y, Hu.pos.z);
    of.set(Hu.target.x, Hu.target.y, Hu.target.z);
    let u = ef.subVectors(l, of);
    (u.y = 0), u.normalize();
    let d = nf.copy(l).addScaledVector(u, 20);
    d.y += 8.5;
    let f = tf.set(s.x + 2.6, s.y - 2.2, s.z - 30);
    cf(hu.position, s, f, d, l, o), af.copy(s).addScaledVector(Xu, 300);
    let p = af.lerp(of, smootherstep(0.05, 0.92, o));
    hu.lookAt(p);
    let m = Math.log(ed()),
      h = Math.log(td(Hu.fov));
    $u(Math.exp(lerp(m, h, o)), lerp(Z.view.hole.cy, Z.view.H / 2, o));
    let g = i && cd.far;
    if (((t = g ? X.gx : lerp(Zu.gx, X.gx, o)), (n = g ? X.gz : lerp(Zu.gz, X.gz, o)), i)) {
      let e = Y(`gallery`);
      cd.stage === 0 && a < 1.95 * sd
        ? (e.classList.remove(`gone`), (cd.stage = 1))
        : cd.stage === 1 && (e.offsetWidth, e.classList.remove(`leaving`), (cd.stage = 2)),
        Z.diveT <= 0 && dd();
    } else a >= 8.35 && ((Z.state = `ride`), (Z.rideT = 0), (X.auto = !1), Qd());
  } else if (Z.state === `ride`) {
    (Z.rideT += e),
      (Z.titleMix = 0),
      (Z.alive = 1),
      (Z.reveal = 1),
      (r = c.bend),
      cu.has(`wings`) && Z.rideT < 0.05 && !X.wings && ((X.wings = !0), (X.vy = 9), (X.grounded = !1));
    let i = Iu.aside || Bu.engaged();
    // 位置完全由服务端模拟，本机只做预测（同一份物理、同一个 30 Hz 步长），
    // 再按服务端位置做很小的回收修正。
    // 并排时关掉"回车道中心"这件事也由服务器判定，再从 flags bit5 读回来，
    // 这样两个窗口的物理输入完全一样，不会各算各的。
    X.pace = 0;
    X.keepSide = !!(Number(Pu.selfPose?.()?.flags || 0) & 32);
    // 累计真实骑行里程（世界坐标），每秒写一次档案。
    if (X.distance > profTrackX) {
      const dm = X.distance - profTrackX;
      if (dm < 30) profTrackBank += dm;
      profTrackX = X.distance;
    }
    profTrackT += e;
    if (profTrackT >= 1) {
      profTrackT = 0;
      if (profTrackBank >= 0.5) {
        addDistance(profTrackBank);
        profTrackBank = 0;
      }
    }
    if (
      (Pu.ctl?.(i ? Kd : Uu, X),
      X.update(e, i ? Kd : Uu),
      Pu.reconcile?.(X, e),
      i && X.grounded && (X.speed *= Math.exp(-7 * e)),
      recoverRide(e, i),
      lf(e),
      Vd(e),
      Nu && Nu.town(e, !Z.theater && !Gd.open && $.finishT <= 0 && !i),
      ju.easeHold(e),
      i && Bu.facing(Jd))
    ) {
      let t = angleDiff(X.worldHeading, Math.atan2(Jd.z - X.wz, Jd.x - X.wx));
      X.grounded && Math.abs(t) > 0.3 && (X.heading += clamp(t - Math.sign(t) * 0.3, -2.4 * e, 2.4 * e)),
        ($.look = clamp(t, -1.1, 1.1)),
        (qd.lookYaw = damp(qd.lookYaw, t * 0.55, 4, e)),
        (qd.on = !0);
    } else
      qd.on
        ? ((qd.lookYaw = damp(qd.lookYaw, 0, 3, e)), (Math.abs(qd.lookYaw) < 0.02 || Uu.looking) && (qd.on = !1))
        : (qd.lookYaw = Uu.lookYaw);
    // 玩家自己设定的画面缩放（设置里的滑杆）叠在滚轮缩放上：
    // 滚轮随时微调，设置里的值决定“基准远近”，两者都算数。
    (qd.zoom = Uu.zoom * viewZoom),
      Hu.update(e, X, qd.on ? qd : Uu),
      X.landed > 6 && (Hu.shake = Math.min(1, X.landed / 14)),
      hu.position.set(Hu.pos.x, Hu.pos.y, Hu.pos.z),
      hu.lookAt(Hu.target.x, Hu.target.y, Hu.target.z),
      hu.rotateZ(Hu.roll),
      $u(td(Hu.fov), Z.view.H / 2),
      (t = X.gx),
      (n = X.gz);
  } else if (Z.state === `done`)
    (Z.doneT += e),
      (Z.titleMix = 0),
      (Z.alive = 1),
      (Z.reveal = 1),
      (r = c.bend),
      Pu.ctl?.(Kd, X),
      X.update(e, Kd),
      lf(e),
      Vd(e),
      (Yd.lookYaw = 0.55 * Math.sin(Z.doneT * 0.22)),
      Hu.update(e, X, Yd),
      hu.position.set(Hu.pos.x, Hu.pos.y, Hu.pos.z),
      hu.lookAt(Hu.target.x, Hu.target.y, Hu.target.z),
      $u(td(Hu.fov), Z.view.H / 2),
      (t = X.gx),
      (n = X.gz);
  else if (Z.state === `realm`)
    (Z.alive = 1), (Z.reveal = 1), Nu.step(e), (r = Nu.scene ? 0 : c.bend), (t = X.gx), (n = X.gz);
  else if (Z.state === `free`) {
    let e = Z.free;
    hu.position.set(e.x, e.y, e.z),
      hu.rotation.set(e.pitch * Gt, e.yaw * Gt, 0),
      $u(td(e.fov), Z.view.H / 2),
      (r = e.bend),
      (t = e.gx ?? e.x),
      (n = e.gz ?? e.z),
      lf();
  }
  Z.director && Z.director(e);
  let i = Z.state === `ride` ? X.hyperK : 0;
  const dayD = dayFactor(todHour);
  (vu.composite.uniforms.uRush.value = i * smoothstep(7, 19, X.speed)),
    (vu.composite.uniforms.uBloom.value = 0.7 + 0.3 * i),
    (vu.composite.uniforms.uExposure.value = 1 - 0.14 * dayD),
    (vu.composite.uniforms.uSaturation.value = 1.18 - 0.20 * dayD + 0.14 * i),
    (gu.material.uniforms.uStarGain.value = Q.skyGain * (1 + 0.5 * i)),
    Z.state === `ride` &&
      !Z.joined &&
      (Z.joined = Z.rideT > id || Math.hypot(X.gx - Ne.bike.gx, X.gz - Ne.bike.gz) > ad),
    Pu.update(e, X, Z.state === `ride` && Z.joined),
    Z.state !== `ride` && Iu.open && Iu.show(!1),
    Bu.update(e, X, Z.state === `ride` && !Z.theater && !X.flying, Iu.open),
    Iu.update(e, Z.view.W || window.innerWidth, Z.view.H || window.innerHeight),
    (Wu.loose = Z.theater ? [] : Pu.loose),
    (pu.uBend.value = r),
    (pu.uAlive.value = Z.alive),
    (pu.uHillReveal.value = Z.reveal),
    _u.setReveal(Z.reveal),
    (vu.composite.uniforms.uTitleMix.value = Z.titleMix),
    (pu.uSkyLift.value = Math.atan(r * c.hillRadius - Math.max(0, hu.position.y - Yu.pos.y) / c.hillRadius)),
    pu.uBendCenter.value.copy(hu.position),
    (pu.uPixel.value =
      (2 * Math.tan((hu.fov * Gt) / 2)) /
      (vu.height * (hu.view && hu.view.enabled ? hu.view.fullHeight / hu.view.height : 1)));
  let a = Nu ? Nu.scene : null;
  const tp1 = performance.now();
  if (!a) {
    // 记一下这一帧花在地块流式构建上的时间：掉帧时它就是头号嫌疑人。
    let c0 = performance.now();
    ju.retarget(t, n), ju.work(Z.loading ? 24 : Z.manual ? 10 : vo.touch ? 2.5 : 3.5), ju.cull(hu);
    chunkMs = performance.now() - c0;
  }
  const tp2 = performance.now();
  hu.updateMatrixWorld(),
    gu.update(hu);
  // 帧内两段的细分：世界矩阵同步（updateMatrixWorld 走整棵场景树）与天空更新
  const tpm1 = performance.now();
  vu.split = vu.split || {};
  vu.split.mwu = +(tpm1 - tp2).toFixed(1);
  vu.split.sky = +(performance.now() - tpm1).toFixed(1);
  let o = Z.state === `title` && Z.titleMix >= 0.999 && !Z.loading;
  // 建块那一帧把 AO 让出去（见 lib/core.js 的 skipAO）；上一帧 GPU 已经超预算时也先让一帧。
  vu.skipAO = chunkMs > 0.5 || Z.loading || (frameParts ? frameParts[2] > 13 : !1);
  // 深度预通道是整场景的第二趟绘制（1.8M 三角形），建块帧上传已经堵着了，
  // 这一帧就别再叠一趟——AO 这帧本来就跳过，深度不对也看不出来。
  vu.skipDepth = chunkMs > 0.5 || Z.loading;
  const gq = gpuBegin();
  Z.blind || vu.render(a || mu, hu, Z.time, o);
  gpuEnd(gq);
  // 三段耗时：模拟/世界更新、地块流式构建、绘制提交。掉帧时按段就能定位。
  const tp3 = performance.now();
  frameParts = [+(tp1 - tp0).toFixed(1), +(tp2 - tp1).toFixed(1), +(tp3 - tp2).toFixed(1)];
}

var df = performance.now();
var uiT = 0;

// ---------------------------------------------------------------- 卡顿取证
// exe 版跑在 WebView2 里，用户手上没有 DevTools。所以每次掉帧都把现场记一条，
// 每 4 秒 POST 到 /api/diag，服务端按行写进 data/diag-<port>.jsonl——
// 事后直接看文件就知道"哪一秒、掉多久、当时地块构建多少毫秒、堆多大、几个人在场"。
var chunkMs = 0;
var jsMs = 0;
var frameParts = null;
var diagBuf = [];
var diagFlushAt = 0;
var diagCount = 0;
var diagBoot = false;

function diagFlush(force) {
  if (!diagBuf.length) return;
  var now = performance.now() / 1e3;
  if (!force && now < diagFlushAt) return;
  diagFlushAt = now + 4;
  var events = diagBuf.splice(0, diagBuf.length);
  var body = JSON.stringify({ events: events });
  try {
    if (force && navigator.sendBeacon) {
      navigator.sendBeacon(`/api/diag`, new Blob([body], { type: `application/json` }));
      return;
    }
    fetch(`/api/diag`, {
      method: `POST`,
      headers: { "content-type": `application/json` },
      body: body,
      keepalive: true,
    }).catch(() => {});
  } catch {}
}

function diagPush(ev) {
  if (diagBuf.length > 300) diagBuf.shift();
  ev.at = Date.now();
  diagBuf.push(ev);
}

/** 掉帧现场：单位都是"人话"，看日志不用再换算。 */
function noteStall(dt) {
  diagCount++;
  var heap = 0;
  try {
    if (performance.memory) heap = Math.round(performance.memory.usedJSHeapSize / 1048576);
  } catch {}
  var m = fu.info.memory;
  diagPush({
    k: `stall`,
    ms: +(dt * 1e3).toFixed(1),
    st: Z.state,
    gx: +X.gx.toFixed(1),
    gz: +X.gz.toFixed(1),
    ch: +chunkMs.toFixed(1),
    sp: ju.lastSplit || null,
    js: jsMs,
    fp: frameParts,
    gpu: +gpuMs.toFixed(2),
    pend: ju.pending,
    built: ju.built,
    nchunks: ju.chunks ? ju.chunks.size : 0,
    nqueue: ju.queue ? ju.queue.length : 0,
    dc: vu.split ? vu.split.calls : 0,
    dtris: vu.split ? vu.split.tris : 0,
    dmain: vu.split ? vu.split.main : 0,
    dpost: vu.split ? vu.split.post : 0,
    dmwu: vu.split ? vu.split.mwu : 0,
    dsky: vu.split ? vu.split.sky : 0,
    geo: m.geometries,
    tex: m.textures,
    prog: fu.info.programs ? fu.info.programs.length : 0,
    calls: fu.info.render.calls,
    heap: heap,
    peers: Pu.others ? Pu.others.size : 0,
    patches: Pu.debug ? Pu.debug.patches : 0,
    q: +Z.quality.toFixed(2),
    hid: document.hidden ? 1 : 0,
  });
  diagFlush(false);
}

window.addEventListener(`pagehide`, () => diagFlush(true));

// 帧率读数：滚动 0.5 秒统计一次。只在设置里勾了「显示帧率」时才写 DOM，
// 但统计一直在跑——出问题时打开开关就能立刻看到，不用先重载一局。
var fpsFrames = 0;
var fpsElapsed = 0;
var fpsWorst = 0;

/**
 * 掉帧排查面板（F3 开关）。
 *
 * 帧率角标只回答"现在多少 fps"；真正难查的是"突然卡一下、过一会儿又好了"。
 * 所以这里按帧留 180 个样本画出条形图，再把每次长帧的现场记下来
 * （这一帧的 JS 耗时、区块构建、网络补丁数、堆大小），
 * 一眼能看出卡的是哪几帧、是渲染慢还是我们自己的代码慢。
 */
var perf = {
  on: !1,
  ring: new Float32Array(180),
  head: 0,
  hitches: [],
  lt: 0,
  ltMs: 0,
  p95: 0,
  lastDraw: 0,
};

function perfPush(ms) {
  perf.ring[perf.head] = ms;
  perf.head = (perf.head + 1) % perf.ring.length;
}

function perfHitch(sec) {
  perf.hitches.push({
    at: Date.now(),
    ms: +(sec * 1000).toFixed(1),
    js: jsMs,
    ch: +chunkMs.toFixed(1),
    st: Z.state,
    patches: Pu.debug ? Pu.debug.patches : 0,
  });
  if (perf.hitches.length > 12) perf.hitches.shift();
}

/** 排序取 p95：180 个样本，0.5 秒算一次不心疼。 */
function perfP95() {
  const a = [];
  for (let i = 0; i < perf.ring.length; i++) if (perf.ring[i] > 0) a.push(perf.ring[i]);
  if (!a.length) return 0;
  a.sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(a.length * 0.95))];
}

function perfDraw() {
  const cv = Y(`perf-graph`);
  const tx = Y(`perf-text`);
  if (!cv || !tx) return;
  const g = cv.getContext(`2d`);
  const W = cv.width,
    H = cv.height,
    n = perf.ring.length,
    bw = W / n;
  g.clearRect(0, 0, W, H);
  // 16.7ms / 33ms 两条参考线
  g.strokeStyle = `#7fd18f55`;
  g.beginPath();
  g.moveTo(0, H - (16.7 / 50) * H);
  g.lineTo(W, H - (16.7 / 50) * H);
  g.stroke();
  g.strokeStyle = `#ffb04a66`;
  g.beginPath();
  g.moveTo(0, H - (33 / 50) * H);
  g.lineTo(W, H - (33 / 50) * H);
  g.stroke();
  for (let i = 0; i < n; i++) {
    const v = perf.ring[(perf.head + i) % n];
    if (v <= 0) continue;
    const hh = Math.max(1, Math.min(H, (v / 50) * H));
    g.fillStyle = v >= 33 ? `#ff7a5c` : v >= 20 ? `#ffd166` : `#8fd6a5`;
    g.fillRect(i * bw, H - hh, Math.max(1, bw - 0.6), hh);
  }
  const fps = perf.p95 > 0 ? 1000 / perf.p95 : 0;
  const hs = perf.hitches.slice(-3).map((h) => `${h.ms.toFixed(0)}ms(j${Math.round(h.js || 0)}/c${Math.round(h.ch || 0)})`).join(` `);
  tx.textContent =
    `p95 ${perf.p95.toFixed(1)}ms · gpu ${gpuMs.toFixed(1)}ms · ${fps.toFixed(0)}fps 上限\n` +
    `长任务 ${perf.lt} 次 ${Math.round(perf.ltMs)}ms · 补丁 ${Pu.debug ? Pu.debug.patches : 0}\n` +
    `最近长帧 ${hs || `—`}`;
}

function perfToggle(force) {
  perf.on = typeof force === `boolean` ? force : !perf.on;
  document.body.classList.toggle(`show-perf`, perf.on);
  if (perf.on) perfDraw();
  return perf.on;
}
window.addEventListener(`keydown`, (e) => {
  if (e.key === `F3`) {
    e.preventDefault();
    perfToggle();
  }
});
try {
  // 长任务（>50ms 的主线程阻塞）：和掉帧日志一起发回服务端，事后能对上号。
  new PerformanceObserver((list) => {
    for (const en of list.getEntries()) {
      perf.lt++;
      perf.ltMs += en.duration;
      diagPush({ k: `longtask`, ms: +en.duration.toFixed(1), name: en.name || `` });
    }
  }).observe({ entryTypes: [`longtask`] });
} catch {}

function paintFps() {
  const el = Y(`fps`);
  if (!el || !document.body.classList.contains(`show-fps`)) return;
  const fps = fpsElapsed > 0 ? fpsFrames / fpsElapsed : 0;
  const ms = fps > 0 ? 1000 / fps : 0;
  const peak = fpsWorst > 0 ? ` · peak ${(fpsWorst * 1000).toFixed(0)}ms` : ``;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(Z.view.W * dpr * Z.quality);
  const h = Math.round(Z.view.H * dpr * Z.quality);
  // 长帧次数 + p95 一起报：平均 fps 好看但"一卡一卡"的时候，只有这两个数露馅。
  const recent = performance.now();
  const hit = perf.hitches.filter((x) => recent - x.at < 30000).length;
  // 纯数字读数，不掺任何要翻译的词：一个角标不该为了文案去改四份语言表。
  el.textContent =
    `${fps.toFixed(0)}fps ${ms.toFixed(1)}ms${peak}\n` +
    `p95 ${perf.p95.toFixed(1)}ms · hitch ${hit}/30s · F3\n` +
    `${w}×${h} ×${Z.quality.toFixed(2)}`;
}

function pf(e) {
  requestAnimationFrame(pf);
  let t = (e - df) / 1e3;
  df = e;
  // 计数放在所有提前 return 之前：暂停/贴图加载时也要能看出"没在跑"。
  if (t > 0) {
    fpsFrames++;
    fpsElapsed += t;
    if (t > fpsWorst && t < 1) fpsWorst = t;
    perfPush(t * 1000);
    if (t > 0.045 && t <= 1 && !Z.manual && Z.state === `ride`) perfHitch(t);
    if (fpsElapsed >= 0.5) {
      perf.p95 = perfP95();
      if (perf.on) perfDraw();
      paintFps();
      fpsFrames = 0;
      fpsElapsed = 0;
      fpsWorst = 0;
    }
    // 一帧超过 45 ms 记一次现场（约 22 fps 以下）。设置面板暂停世界时不算，
    // 那时掉帧是用户自己按的。t > 1 是切出去/最小化，单独记成 suspend。
    if (t > 0.045 && t <= 1 && !Z.manual && Z.state === `ride`) noteStall(t);
  }
  if (!diagBoot && Z.state === `ride`) {
    diagBoot = true;
    diagPush({
      k: `boot`,
      q: +Z.quality.toFixed(2),
      w: Z.view.W,
      h: Z.view.H,
      dpr: +(window.devicePixelRatio || 1).toFixed(2),
      cores: navigator.hardwareConcurrency || 0,
      mem: navigator.deviceMemory || 0,
      ua: navigator.userAgent.slice(0, 120),
    });
    diagFlush(false);
  }
  if (t <= 0 || Z.manual) return;
  // 设置面板打开时世界暂停（uf 收到 0），但色板这类界面数据还得刷新：
  // 别人换色/进房会让某个颜色变灰，玩家得当场看见。
  uiT += Math.min(t, 0.25);
  if (uiT >= 0.25) {
    uiT = 0;
    if (isSettingsOpen()) refreshColorPanel();
  }
  uf(isSettingsOpen() || !Y(`profiles`)?.classList.contains(`hidden`) ? 0 : Math.min(t, 0.05));
  // 这一帧我们自己的 JS 花了多久（模拟 + 场景更新 + 提交绘制）。
  // 掉帧时它能把"是我们的代码慢，还是浏览器/GPU 那边慢"一刀切开。
  jsMs = +(performance.now() - e).toFixed(1);
}

if (cu.has(`cam`)) {
  let [e, t, n, r, i, a, o] = cu.get(`cam`).split(`,`).map(Number);
  (Z.state = `free`),
    (Z.free = {
      x: e,
      y: t,
      z: n,
      yaw: r || 0,
      pitch: i || 0,
      fov: a || 75,
      bend: Number.isFinite(o) ? o : c.bend,
    }),
    (Z.titleMix = 0),
    (Z.alive = 1),
    (Z.reveal = 1),
    Y(`gallery`).classList.add(`gone`);
}

for (
  cu.has(`mix`) && (Z.titleMix = parseFloat(cu.get(`mix`))),
    cu.has(`alive`) && (Z.alive = parseFloat(cu.get(`alive`))),
    cu.has(`nogallery`) && Y(`gallery`).classList.add(`gone`),
    X.auto = !0,
    X.autoSpeed = 0,
    uf(0.001);
  ju.pending > 0;

)
  ju.work(40), await new Promise((e) => setTimeout(e, 0));

uf(0.001),
  (Z.loading = !1),
  Y(`loading`).classList.add(`done`),
  cu.has(`ride`) && (od(), (Z.diveT = 8.34)),
  (df = performance.now()),
  requestAnimationFrame(pf);

if (new URLSearchParams(location.search).has(`debug`))
  window.__nr = { Pu, X, Q, game: Z, room: Pu.debug, Mu, Wu, vu, fu, pu, gu, ju, tr, perf, perfToggle, refreshColors: refreshColorPanel, pickSlot: pickRiderSlot };

export { cu, Y, lu, uu, du, fu, pu, mu, hu, gu, _u, vu, yu, bu, xu, wu, Eu, Du, Ou, ku, Au, ju, X, Mu, Nu, Pu, Fu, Iu, Lu, Ru, zu, Bu, Vu, Hu, Uu, Wu, Gu, Ku, qu, Ju, Z, Yu, Xu, Zu, Qu, $u, ed, td, nd, rd, id, ad, od, sd, cd, ld, ud, dd, fd, pd, md, hd, gd, _d, Q, $, vd, yd, bd, xd, Sd, Cd, wd, Td, Ed, Dd, Od, kd, Ad, jd, Md, Nd, Pd, Fd, Id, Ld, Rd, zd, Bd, Vd, Hd, Ud, Wd, Gd, Kd, qd, Jd, Yd, Xd, Zd, Qd, $d, ef, tf, nf, rf, af, of, sf, cf, lf, uf, df, pf };






