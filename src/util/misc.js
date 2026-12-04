/**
 * util/misc —— 一串零碎工具 + Vercel 的访问统计 SDK。
 *
 * 统计部分（@vercel/analytics 2.0.1）是原样搬过来的，用于往 /_vercel/insights 上报页面与事件。
 * **重写版里没有启用它**：静态站没有 Vercel 边缘，那个路径永远 404，
 * 只会在控制台刷一行失败日志。注入点 `Jl()` 在 world/sky.js 里已被注释掉，
 * 要启用把那一行改回来即可（统计代码本身是完整的）。
 *
 * 其余是几个字符串/对象处理的小函数。Yl() 是 note(事件名, 属性) 的入口，
 * 关卡的埋点全走它，禁用后自然变成空操作。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 21128–21251 行（已把 three 的压缩名还原）。
 */


var jl = () => {
    window.va ||
      (window.va = function (...e) {
        window.vaq || (window.vaq = []), window.vaq.push(e);
      });
  },
  Ml = `@vercel/analytics`,
  Nl = `2.0.1`;

function Pl() {
  return typeof window < `u`;
}

function Fl() {
  return `production`;
}

function Il(e = `auto`) {
  e === `auto` ? (window.vam = Fl()) : (window.vam = e);
}

function Ll() {
  return (Pl() ? window.vam : Fl()) || `production`;
}

function Rl() {
  return Ll() === `production`;
}

function zl() {
  return Ll() === `development`;
}

function Bl(e, { [e]: t, ...n }) {
  return n;
}

function Vl(e, t) {
  if (!e) return;
  let n = e,
    r = [];
  for (let [i, a] of Object.entries(e)) typeof a == `object` && a && (t.strip ? (n = Bl(i, n)) : r.push(i));
  if (r.length > 0 && !t.strip)
    throw Error(
      `The following properties are not valid: ${r.join(`, `)}. Only strings, numbers, booleans, and null are allowed.`,
    );
  return n;
}

function Hl(e) {
  return e.scriptSrc
    ? Wl(e.scriptSrc)
    : zl()
      ? `https://va.vercel-scripts.com/v1/script.debug.js`
      : e.basePath
        ? Wl(`${e.basePath}/insights/script.js`)
        : `/_vercel/insights/script.js`;
}

function Ul(e, t) {
  let n = e;
  if (t)
    try {
      n = { ...JSON.parse(t)?.analytics, ...e };
    } catch {}
  Il(n.mode);
  let r = { sdkn: Ml + (n.framework ? `/${n.framework}` : ``), sdkv: Nl };
  return (
    n.disableAutoTrack && (r.disableAutoTrack = `1`),
    n.viewEndpoint && (r.viewEndpoint = Wl(n.viewEndpoint)),
    n.eventEndpoint && (r.eventEndpoint = Wl(n.eventEndpoint)),
    n.sessionEndpoint && (r.sessionEndpoint = Wl(n.sessionEndpoint)),
    zl() && n.debug === !1 && (r.debug = `false`),
    n.dsn && (r.dsn = n.dsn),
    n.endpoint ? (r.endpoint = n.endpoint) : n.basePath && (r.endpoint = Wl(`${n.basePath}/insights`)),
    { beforeSend: n.beforeSend, src: Hl(n), dataset: r }
  );
}

function Wl(e) {
  return e.startsWith(`http://`) || e.startsWith(`https://`) || e.startsWith(`/`) ? e : `/${e}`;
}

function Gl(e = { debug: !0 }, t) {
  var n;
  if (!Pl()) return;
  let { beforeSend: r, src: i, dataset: a } = Ul(e, t);
  if (
    (jl(),
    r && ((n = window.va) == null || n.call(window, `beforeSend`, r)),
    document.head.querySelector(`script[src*="${i}"]`))
  )
    return;
  let o = document.createElement(`script`);
  o.src = i;
  for (let [e, t] of Object.entries(a)) o.dataset[e] = t;
  (o.defer = !0),
    (o.onerror = () => {
      let e = zl()
        ? `Please check if any ad blockers are enabled and try again.`
        : `Be sure to enable Web Analytics for your project and deploy again. See https://vercel.com/docs/analytics/quickstart for more information.`;
      console.log(`[Vercel Web Analytics] Failed to load script from ${i}. ${e}`);
    }),
    document.head.appendChild(o);
}

function Kl(e, t, n) {
  var r, i;
  if (!Pl()) {
    let e =
      "[Vercel Web Analytics] Please import `track` from `@vercel/analytics/server` when using this function in a server environment";
    if (Rl()) console.warn(e);
    else throw Error(e);
  } else if (!t) (r = window.va) == null || r.call(window, `event`, { name: e, options: n });
  else
    try {
      let r = Vl(t, { strip: Rl() });
      (i = window.va) == null || i.call(window, `event`, { name: e, data: r, options: n });
    } catch (e) {
      e instanceof Error && zl() && console.error(e);
    }
}

var ql = !1;

function Jl() {
  if (!ql) {
    ql = !0;
    try {
      Gl();
    } catch {}
  }
}

function Yl(e, t) {
  if (ql)
    try {
      Kl(e, t);
    } catch {}
}

export { jl, Ml, Nl, Pl, Fl, Il, Ll, Rl, zl, Bl, Vl, Hl, Ul, Wl, Gl, Kl, ql, Jl, Yl };
