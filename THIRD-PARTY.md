# 第三方素材与授权

## 字体（都在 `assets/fonts/`，随游戏一起分发）

| 文件 | 字体 | 授权 | 来源 |
| --- | --- | --- | --- |
| `ma-shan-zheng.woff2` | Ma Shan Zheng（马善政毛笔楷书） | SIL Open Font License 1.1 | Google Fonts / 由 [Fontsource](https://fontsource.org/fonts/ma-shan-zheng) 打包 |
| `caveat-600.woff2` | Caveat | SIL Open Font License 1.1 | Impallari Type / 由 [Fontsource](https://fontsource.org/fonts/caveat) 打包 |

OFL 允许随软件一起分发、允许商用，要求保留版权声明、不得单独售卖字体本身。
如果只想要其中一份，去上面的来源页下载原始字体与 `OFL.txt`。

## 界面贴图（`assets/paint/`）

不是下载来的图片，是 `scripts/make-paint-assets.mjs` 用 SVG 现生成的：
底色 + 随机短笔触（带固定种子，可复现）+ `feTurbulence` 抖出来的毛边 + 画布颗粒。
要换配色改脚本里的色值重新生成即可，没有第三方授权问题。

## 3D 部分

引擎是 three.js（MIT）。世界本身是按梵高原作重画的程序化几何与着色器，
原画《星月夜》（1889）已进入公有领域。
