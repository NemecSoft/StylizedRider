/**
 * boot/env —— 开机先量一次环境，后面所有画质和 UI 决策都用这份结果。
 *
 * 量的是：屏幕物理尺寸、DPR、是否触屏、是否"小屏"（手机）。
 * 结果是一份只读配置（vo），渲染分辨率、贴图档位（-s 后缀）、
 * 操作说明用哪套文案（how 还是 touch）、HUD 布局全部读它。
 *
 * 为什么单独一个模块：原作在 Vite 里也是先跑这一段再挂载，因为
 * 触屏和桌面走的是两条几乎不同的输入路径，越早分流越省事。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 15362–15375 行（已把 three 的压缩名还原）。
 */


var go = new URLSearchParams(location.search),
  _o = typeof matchMedia == `function` && matchMedia(`(hover: none), (pointer: coarse)`).matches,
  vo = { touch: go.has(`touch`) || ((navigator.maxTouchPoints || 0) > 0 && _o), small: !1 };

vo.small = vo.touch && Math.min(window.screen.width, window.screen.height) < 820;

var yo = document.documentElement;

yo.classList.toggle(`touch`, vo.touch),
  vo.touch ||
    window.addEventListener(
      `touchstart`,
      () => {
        (vo.touch = !0), yo.classList.add(`touch`);
      },
      { once: !0, passive: !0 },
    );

export { go, _o, vo, yo };
