/**
 * ui/guide —— 那些"提示你该干什么"的小字。
 *
 * 关卡开始时的一句目标、操作按键的高亮、第一次遇到某物时的说明、
 * 以及 toast 式的短提示（"The river has the bicycle"）。
 *
 * 桌面和触屏两套文案，从 levels/loader.js 的 how / touch 字段取。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 19458–19588 行（已把 three 的压缩名还原）。
 */


import { Color, Group, Mesh, SRGBColorSpace } from "../../vendor/three.module.js";
import { MeshBuilder } from "../lib/mesh.js";
import { Eo } from "../world/chunk.js";

function Ic(e, t = 12) {
  let n = new MeshBuilder(64);
  n.reset(0, 0, 0, 0);
  let r = 0.46;
  n.rgb(1, 1, 1).data(18, 0.5, 1, 0).noLamp();
  let i = [
    [r, 0, 0],
    [0, 0, r],
    [-0.46, 0, 0],
    [0, 0, -0.46],
  ];
  for (let e = 0; e < 4; e++) {
    let t = i[e],
      r = i[(e + 1) % 4];
    n.tri(n.pl(r[0], 0, r[2]), n.pl(t[0], 0, t[2]), n.pl(0, 0.66, 0), 0, 0, 1, 0, 0.5, 1),
      n.tri(n.pl(t[0], 0, t[2]), n.pl(r[0], 0, r[2]), n.pl(0, -0.66, 0), 0, 0, 1, 0, 0.5, 1);
  }
  let a = n.build(),
    o = new Group(),
    s = [];
  for (let n = 0; n < t; n++) {
    let t = new Mesh(a, e);
    (t.frustumCulled = !1), (t.visible = !1), (t.rotation.order = `YXZ`), o.add(t), s.push(t);
  }
  return {
    group: o,
    update(e, t) {
      for (let n = 0; n < s.length; n++) {
        let r = s[n],
          i = e[n];
        (r.visible = !!i),
          i &&
            (r.position.set(i.wx, i.y, i.wz),
            r.rotation.set(0.1, t * 1.1 + i.phase, 0.07),
            r.scale.setScalar(1 + 0.06 * Math.sin(t * 2.2 + i.phase)));
      }
    },
  };
}

var Lc = 15e3;

function Rc(e) {
  let t = `/api/presence`,
    n = Math.random().toString(36).slice(2, 12).padEnd(10, `0`) + Date.now().toString(36).slice(-4),
    r = 0,
    i = [];
  async function a() {
    if (!document.hidden)
      try {
        let a = await fetch(t, {
          method: `POST`,
          headers: { "content-type": `application/json` },
          body: JSON.stringify({ id: n, haul: r }),
          cache: `no-store`,
        });
        if (!a.ok) return;
        let o = await a.json();
        if (typeof o.count != `number`) return;
        i.push(Math.max(1, o.count)),
          i.length > 2 && i.shift(),
          e({ count: Math.max(...i), best: Math.max(o.best || 0, r) });
      } catch {}
  }
  return (
    a(),
    setInterval(a, Lc),
    document.addEventListener(`visibilitychange`, () => {
      document.hidden || a();
    }),
    window.addEventListener(`pagehide`, () => {
      try {
        navigator.sendBeacon(t, JSON.stringify({ id: n, bye: !0 }));
      } catch {}
    }),
    {
      report(e) {
        e > r && ((r = Math.floor(e)), a());
      },
    }
  );
}

var zc = 1 / 10,
  Bc = 20,
  Vc = 2e3,
  Hc = 0.3,
  Uc = 0.18,
  Wc = 16,
  Gc = 3,
  Kc = 1.7,
  qc = 1.6,
  Jc = 0.55,
  Yc = new Color(),
  Xc = { h: 0, s: 0, l: 0 },
  Zc = (e, t, n) => (Yc.setHSL(e / 360, t, n, SRGBColorSpace), [Yc.r, Yc.g, Yc.b]);

function Qc(e, t, n = 1) {
  return Yc.setRGB(e[0], e[1], e[2]).getHSL(Xc, SRGBColorSpace), Zc(t, Math.min(1, Xc.s * n), Xc.l);
}

function $c(e, t) {
  let n = Math.imul(e ^ 2654435769, 2246822507) ^ Math.imul(t + 1, 3266489909);
  return (
    (n ^= n >>> 15),
    (n = Math.imul(n, 739982445)),
    (n ^= n >>> 12),
    (n = Math.imul(n, 695872825)),
    (n ^= n >>> 15),
    (n >>> 0) / 4294967296
  );
}

var el = [
  [34, 1],
  [28, 0.6],
  [215, 0.35],
  [20, 0.25],
  [45, 0.8],
];

function tl(e, t) {
  let n = $c(e, 1) * 360,
    r = (n + 120 + $c(e, 2) * 120) % 360,
    i = $c(e, 3) < 0.75 ? 38 + $c(e, 4) * 18 : 20 + $c(e, 4) * 15,
    [a, o] = el[Math.floor($c(e, 5) * el.length)],
    s = i < 36 ? 0.55 : 1;
  return {
    frame: Zc(t, 0.72, 0.5),
    smock: Qc(Eo.smock, n),
    smockLight: Qc(Eo.smockLight, n),
    smockDark: Qc(Eo.smockDark, n),
    scarf: Qc(Eo.scarf, r),
    hat: Qc(Eo.hat, i, s),
    hatShade: Qc(Eo.hatShade, i, s),
    trousers: Qc(Eo.trousers, a, o),
  };
}

/**
 * 联机时每个人分到一种颜色：车架、罩衫、围巾、帽子都跟着这个 hue 走，
 * 远处一眼就能分清谁是谁。名字牌和 HUD 里的小圆点也用同一个 hue。
 * tone=0 深色、1 亮色：同一色相给两档明度，16 个槽位才拉得开。
 */
const NEUTRAL_LIT = {
  // 纯白骑手：整套衣服都是灰阶，靠明度差把罩衫/围巾/帽子分开，不然会糊成一团白。
  2: { frame: 0.9, smock: 0.93, smockLight: 0.99, smockDark: 0.8, scarf: 0.86, hat: 0.97, hatShade: 0.84, trousers: 0.88, feather: 0.97, featherGold: 1, featherBlue: 0.84 },
  // 纯黑骑手：比夜里最暗的地方还暗一点，远处就是一个剪影——这就是要的效果。
  3: { frame: 0.12, smock: 0.07, smockLight: 0.15, smockDark: 0.03, scarf: 0.18, hat: 0.1, hatShade: 0.05, trousers: 0.07, feather: 0.13, featherGold: 0.22, featherBlue: 0.05 },
};

function riderColors(e, t, tone) {
  const grey = NEUTRAL_LIT[tone];
  let n = tl(e, grey ? 0 : t);
  if (grey) {
    // 纯白/纯黑不看色相，饱和度直接 0。
    for (const [k, lit] of Object.entries(grey)) n[k] = Zc(0, 0, lit);
    return n;
  }
  const v = tone ? 0.63 : 0.38; // 罩衫明度
  return (
    (n.smock = Zc(t, 0.58, v)),
    (n.smockLight = Zc(t, 0.62, Math.min(0.9, v + 0.15))),
    (n.smockDark = Zc(t, 0.66, Math.max(0.12, v - 0.15))),
    (n.scarf = Zc(t, 0.7, tone ? 0.7 : 0.56)),
    (n.hat = Zc(t, 0.5, tone ? 0.76 : 0.6)),
    (n.hatShade = Zc(t, 0.55, tone ? 0.58 : 0.44)),
    (n.trousers = Zc(t, 0.22, tone ? 0.5 : 0.38)),
    // 翅膀骨和羽毛也吃同一个 hue：蓝衣配蓝翅，红衣配红翅。
    // 三档明度只负责让翅骨有层次，不再混入固定的金色/冷蓝色。
    (n.feather = Zc(t, 0.34, 0.9)),
    (n.featherGold = Zc(t, 0.82, 0.66)),
    (n.featherBlue = Zc(t, 0.6, 0.46)),
    n
  );
}

export { Ic, Lc, Rc, zc, Bc, Vc, Hc, Uc, Wc, Gc, Kc, qc, Jc, Yc, Xc, Zc, Qc, $c, el, tl, riderColors };
