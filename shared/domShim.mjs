// 服务端/客户端共用的 DOM 垫片：让 world/kitlib 与 ride/physics 能在无浏览器环境加载。
// 只在 Node 里被 import；浏览器端不会走到这里。
const noop = () => {};
const fakeEl = () => ({
  style: {},
  classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  appendChild: noop,
  removeChild: noop,
  setAttribute: noop,
  getContext: () => null,
  addEventListener: noop,
  removeEventListener: noop,
  getBoundingClientRect: () => ({ width: 1920, height: 1080, left: 0, top: 0 }),
});

export function installDomShim() {
  if (typeof globalThis.document !== "undefined") return;
  globalThis.location = { href: "http://localhost/", search: "", hostname: "localhost", protocol: "http:", port: "" };
  globalThis.window = globalThis;
  globalThis.addEventListener = noop;
  globalThis.removeEventListener = noop;
  // Node 22 的 navigator 是只读 getter，用 defineProperty 覆盖。
  try {
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { maxTouchPoints: 0, userAgent: "node" },
    });
  } catch {}
  globalThis.matchMedia = () => ({ matches: false, addEventListener: noop, removeEventListener: noop, addListener: noop });
  try {
    Object.defineProperty(globalThis, "screen", { configurable: true, value: { width: 1920, height: 1080 } });
  } catch {}
  globalThis.devicePixelRatio = 1;
  globalThis.document = {
    createElement: fakeEl,
    createElementNS: fakeEl,
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop,
    documentElement: { classList: { add: noop, toggle: noop }, style: {} },
    body: { appendChild: noop, classList: { add: noop }, style: {} },
    head: { appendChild: noop },
  };
  globalThis.localStorage = {
    _v: new Map(),
    getItem(k) { return this._v.has(k) ? this._v.get(k) : null; },
    setItem(k, v) { this._v.set(k, String(v)); },
    removeItem(k) { this._v.delete(k); },
  };
  if (typeof globalThis.requestAnimationFrame !== "function") {
    globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(Date.now()), 16);
    globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  }
  if (typeof globalThis.performance === "undefined") globalThis.performance = { now: () => Date.now() };
  globalThis.AudioContext = globalThis.AudioContext || class { constructor() { this.state = "suspended"; } createGain() { return { connect: noop, gain: { value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop } }; } };
  globalThis.HTMLCanvasElement = globalThis.HTMLCanvasElement || class {};
  globalThis.Image = globalThis.Image || class {};
}
