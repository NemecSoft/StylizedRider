# 星夜骑手 · Starry Nightrider

> 在梵高《星月夜》里骑自行车。多人联机，捡向日葵与光球，把整座小镇的昼夜推着往前走。

致敬文森特·梵高《星月夜》（1889）。不是梵高博物馆的官方作品，是一群人在那幅画里修了条路。

![主界面](docs/screenshot-menu.jpg)

![骑行](docs/screenshot-ride.jpg)

## 这是什么

一辆自行车、一片会呼吸的麦田、一座长着尖顶教堂的小镇。街道是一条条 68 米见方的格子，
每个格子上长什么、长在哪，由服务器决定——所以所有玩家看到的是同一株向日葵、同一颗光球。

玩法不是"刷分"，是**一起把天推亮**：

| 阶段 | 街上长什么 | 攒够多少 | 天变成 |
| --- | --- | --- | --- |
| 白天 | 向日葵 | 500 朵 | 黄昏，房屋的灯开始亮 |
| 黄昏 | 向日葵 | 1000 朵 | 夜晚 |
| 夜晚 | 光球 | 500 颗 | 清晨 |
| 清晨 | 光球 | 1000 颗 | 白天，房屋的灯熄灭 |

计数是**整个房间共享的一个总数**，谁捡的都算进去。一个人推不动，四个人刚刚好。
路边的散星、屋顶的星光、画廊和夜间咖啡馆里的棱镜，是顺手捡的小确幸。

抢星：靠近别的骑手按 E，能把他身上还没送达的星抢过来——距离超过 6 米服务器不认。

![路上](docs/screenshot-road.jpg)

## 联机

- 房间上限 16 人，服务器预制 16 种差异很大的骑手颜色，**一色一人**；进来的颜色被占了，服务器分你一个空着的，进房后也能换（互斥）。
- 16 色 = 7 个色相家族 × 深浅两档 + **纯白 + 纯黑**。原来最接近的橙色和金色在 Lab 里只有 ΔE 18，两档橙色让位给黑白后，全表最近的一对拉开到 ΔE 33.9（`npm test` 会算）。
- 建房拿到 4~12 位房间码，发给朋友就能进；同一 Wi-Fi 下也能直接发现局域网房间，或者扫码用手机加入。
- **服务端权威**：客户端只发"油门 / 转向 / 跳跃 / 模式"这些操作意图（64 Hz），位置、朝向、速度、腾空全部由服务器按 1/64 秒固定步进算出来，状态也按 64 Hz 下发给所有人。客户端没有上报坐标的地方。
- 作物的归属也由服务器仲裁：一株向日葵只有第一个碰到的人能拿到，其余人画面上它立刻消失，不会重复加分。
- 昼夜的主时钟在主机手里：主机拖时间滑块，客机跟着看；客机不强制被拉到主机身边，可以自由行动。
- 出生点是**世界出生点**，只按自己颜色槽位散开 1.4 m。房主骑出去多远，后来的人都在出生点落地，不会被丢到房主身边。
- 同步不按距离筛选：房间里每个人的状态每 15.6 ms（64 Hz）发给所有人；客户端为了省 GPU，只给**最近的 8 个**骑手画完整模型，其余只在小地图上打点，名字牌 70 m 内显示。远处（≥35 m）骑手用 0.3 s 延迟插值，20 m 内直接外推到当前时刻，**20–35 m 之间连续过渡**（硬切会让队友跨 20 m 时前后跳一米多）。
- 断线会自动回主界面，不会卡在半空中。
- **关窗即关服**：图形界面关闭时，本机服务会先走一次存档收尾再退出；窗口被强杀时，服务端心跳看门狗（10 s）也会把房间散掉，客机收到 `hostLeft` 自动退房——和多台真机一样能测"房主走了"。`scripts/test-host-leave.mjs` 覆盖这条链路。
- 卡顿优化：近景地块构建按帧切片（`src/world/chunk.js` 的 `stepNear` 相位化，每帧最多两步）、小地图底图（街道/房屋多边形）改成缓存后贴图，只在位移超过 0.75 m 或缩放变化时重画。两个客户端同房实测 30 s：p95 16.8 ms、最大帧 33 ms（之前最大 66 ms）。

## 操作

| 键 | 作用 |
| --- | --- |
| W / ↑ | 前进 |
| S / ↓ | 刹车、倒车 |
| A D / ← → | 左右 |
| Shift | 冲刺 |
| 空格 | 跳跃；空中连按可**展翅飞翔**（按住维持） |
| E | 捡向日葵 / 捡光球 / 送达 / 抢星 |
| C | 特技（前空翻、后空翻、转把……落地结算加分） |
| F | 下车步行 / 上车 |
| T | 剧场模式（藏起界面，只看画） |
| Enter | 跟附近的骑手说话 |
| Tab | 切换目标 |
| M | 声音开关 |
| Esc | 设置 / 回主界面 |

手柄：A 跳跃（连按 3 次起飞）· RT 踩踏 · LT 刹车 · X 特技 · B 下车。

## 运行

### 直接玩（Windows）

绿色版在 `dist\StarryNightrider-Windows\`：双击 `StarryNightrider.exe` 就是桌面窗口，不跳浏览器；
`Nightrider.exe` 是内置服务端，必须和它放在同一个文件夹。构建产物不进仓库，需要自己打一次包（见下）。

只想最快看一眼：装好 Node 22+，在这个目录双击 `play.bat`，它会起服务并打开浏览器。

### 从源码跑

```bash
npm install
npm start          # 起服务并打开 http://127.0.0.1:8070/
```

其它入口：

```bash
npm run serve      # 只起服务，不自动开浏览器
npm run find       # 在局域网里找现成的房间直接连
node serve.mjs 8080            # 换端口
node serve.mjs --serve         # 强制开新房（忽略局域网已有房间）
```

### 打包成 exe

```bash
npm run build:exe  # → dist/Nightrider.exe（Node SEA 单文件，约 124 MB）
```

桌面外壳（Windows 窗口 + WebView2）在 `desktop/NightriderGui/`，.NET Framework 4.8 工程，用 `dotnet build` 或 VS 打开。

## 设置

Esc 打开设置（主界面右上角齿轮也是同一个面板）：

- **渲染比例**：标准 100% / 清晰 125% / 极清 150%。只往上加，游戏不会自己往下调——机器吃不消就留在 100%。
- **显示帧率**：右下角角标，显示帧率、每帧毫秒、峰值、画布尺寸×比例，默认关闭。
- **骑手颜色 / 昼夜时间 / 背景音乐**（三首：Starry Night、Song of Elune、Shadowglen）与音量、静音。
- 显示模式：窗口 / 全屏 / 无边框全屏。

存档放在 `data/`：`profiles.json`（名字、颜色、等级、里程）、`leaderboard.json`（星星榜）、`settings` 在浏览器本地。
所有存档都带 `version` 字段，写盘前先留一份 `.bak`；读到坏文件会自动回退 `.bak` 并在调试面板打一句 warning，不会悄悄清空。

## 多语言

简体中文 / 繁體中文 / English / Nederlands，四套完整文案（含 NPC 对话、任务提示、设置项）。
右上角切换，或用 `?lang=zh-CN`、`?lang=zh-TW`、`?lang=en`、`?lang=nl` 强制指定。

## 界面：整套 HUD 是画上去的

界面不是"深色玻璃 + 圆角"，而是一块块**颜料牌**，和《星月夜》用同一套颜色：

- `css/paint.css` —— 覆盖层，排在 `app.css` 之后，只换皮不动布局。
  米色的是画布牌（左下角的亮点清单、主界面的档案卡），
  深蓝的是夜空牌（房间号、坐标、天时、实时榜），铬黄是强调色（指针、任务条、主按钮）。
- `assets/paint/*.svg` —— 牌子边缘的毛边、牌面上的短笔触、小地图的画框。
  全部由 `node scripts/make-paint-assets.mjs` 生成：固定随机种子撒笔触，
  再用 `feTurbulence` 把直边位移成手撕的毛边。改配色就改脚本里的色值再跑一遍。
- `assets/fonts/` —— 两份开源手写体（SIL OFL）：Ma Shan Zheng 写中文，
  Caveat 写数字与拉丁文。授权与来源见 [THIRD-PARTY.md](THIRD-PARTY.md)。

小地图的底图按世界数据现画，暖调由一层静态颜料铺上去（不用 CSS `filter`，
否则画布每次重绘都要重跑滤镜链，骑起来会掉帧）。
## 技术栈

- 渲染：three.js r160，全部素材由 shader 与程序化几何生成（天空是手写的笔触 shader，不用贴图）
- 联机：[Colyseus](https://github.com/colyseus/colyseus)（房间 + schema 状态同步），WebSocket
- 服务端：Node 22 + Express，静态资源 + REST（档案、排行榜、健康检查）+ 房间模拟
- 桌面：.NET Framework 4.8 + WebView2，esbuild 打前端包，Node SEA 打服务端单文件

```
src/         前端：boot / game / net / render / ride / ui / world / audio / shaders / lib
server/      服务端：index.mjs（HTTP）、room.mjs（房间模拟与仲裁）、bikeHost.mjs（每房间一份物理）、
             profiles.mjs / leaderboard.mjs（存档，带 .bak 回退）
shared/      前后端共用的协议与常量
worlds/      世界数据（街道、房屋、地标）
hails/       NPC 语音（按角色编号）
desktop/     Windows 外壳工程
scripts/     构建、检查、冒烟测试
docs/        工程化自检、截图、协议笔记
```

## 给 AI 助手用的技能包

仓库里带着两个目录，是给写代码的 AI 助手看的「操作手册」，跟着项目一起走，换电脑 clone 下来就能用：

```
.agents/skills/colyseus/   给豆包 / Codex 这类读 .agents 的助手
.claude/skills/colyseus/   给 Claude Code 读 .claude 的那一套（内容相同）
```

里面是 Colyseus 0.18 的房间、Schema 状态同步、重连、预测的用法与坑（0.17 与 0.18 的 API 差别很大，
模型的记忆基本都是旧的，所以把它落在仓库里而不是留在某一台电脑上）。`docs/colyseus/` 是同一份文档的
可读副本，`docs/colyseus/AUDIT.md` 是本项目联机层的对照结论。

新电脑上第一次跑：

```bash
git clone <repo> && cd StylizedRider
npm install          # 依赖不进仓库
npm start
```

技能的发现路径：项目根目录的 `.agents/skills/` 会被直接识别；如果用的助手只看用户目录，
把 `.agents/skills/colyseus` 拷到 `~/.agents/skills/`（Windows 是 `%USERPROFILE%\.agents\skills\`）即可。

## 测试

```bash
npm test                        # 昼夜循环 / NPC 语音 / 调色板 / i18n 覆盖，四项全绿才算过
node scripts/test-economy.mjs 8070    # 作物认领距离、抢星距离（需要服务在跑）
node scripts/test-neutral-slots.mjs 8070  # 纯白/纯黑色槽位互斥、hue/tone 反查（需要服务在跑）
node scripts/test-authority.mjs 8070  # 服务端自己算位移（客户端一个坐标都不发）
node scripts/bench-room.mjs 8070 16 8 # 联机体检：16 个客户端同房，量补丁频率、ping、服务端 CPU
node scripts/probe-tick.mjs 8070 8    # 服务器真实 tick 频率（对比补丁频率，排查"卡"到底卡在哪）
node scripts/probe-timers.mjs         # Windows 定时器粒度实测（30 Hz 为什么会变成 21 Hz）
```

i18n 覆盖检查会扫 `src/`、`shared/`、`index.html` 里所有 `tr()` 与写进 DOM 的字面量，
用最小 DOM 桩把三种语言都问一遍，退出码非 0 就说明有漏翻。

## 端口不再写死

服务默认从 8070 起往后扫 12 个，全被占就交给系统分配；**真实端口**写在两处：

- 日志里一行 `NIGHTRIDER_PORT=<端口>`（GUI 直接读 stdout）；
- `%LOCALAPPDATA%\StarryNightrider\port.txt`（脚本、第二个窗口、`--no-server` 的客机都靠它对端口）。

所以 8070 被别的应用占了也不会再出现"服务在 8071、窗口连 8070"的错位：
`test-2-windows.bat` / `test-4-windows.bat` 会先问 port.txt，没有才起服务，起完再回读。
想强制某个端口：`set NR_PORT=8070` 后再跑脚本，或 `Nightrider.exe --serve --port 8070`。

## 卡顿怎么查

exe 跑在 WebView2 里，玩家手上没有 DevTools——所以卡顿现场由客户端自己落盘：

- 客户端每帧盯着计时，**超过 45 ms 记一条现场**（状态、坐标、地块构建耗时、近景/远景切片、
  我们自己的 JS 耗时、模拟/构建/绘制三段耗时、几何与纹理数、堆大小、同房人数），
  每 4 秒 POST 到 `/api/diag`；
- 服务端按行写 `data/diag-<端口>.jsonl`（超 4 MB 滚动成 `.1`），`GET /api/diag?limit=200` 读尾部。

```bash
# 让真实 exe 开一个可调试端口，然后采一段骑行帧时间 + 读回 diag
StarryNightrider.exe --port 8200 --debug-port 9221
node scripts/diag-ride.mjs 9221 8200 60   # 帧率/p50/p95/max + 最慢的掉帧现场
node scripts/diag-loaf.mjs 9221 8200 40   # Long Animation Frame：脚本/布局/谁在占主线程
```

已经靠这套手段定位并修掉的两个真凶（都在 `src/`）：

- `gl.getError()` 每 1.5 秒无条件调一次：它是同步的，会逼渲染进程等 GPU 跑完队列，
  实测每次钉住主线程 45~52 ms——就是"一卡一卡的"。现在只在画面真的停住时才去问错误码。
- 近景合并（把一格房子并成一个 mesh）曾经在任何预算里硬挤，单片 20~80 ms；
  现在切成"房 → 墙 → 合并"三段落，合并单独占一帧的头一段，且中途打断不会重复建网格。

## 已知限制

- 房间状态在内存里，服务端重启后房间就没了（玩家档案和排行榜是落盘的）。
- 只有局域网/直连，没有公网穿透与账号系统。
- 只有 Windows 绿色包，macOS / Linux 需要自己跑 `npm start`。
- 手柄支持是"能用"的程度，没有做重绑定。

## 版权

- 致敬作品：Vincent van Gogh, *The Starry Night*, 1889（公有领域）。
- 代码以 ISC 许可发布，见 `package.json`。
- 背景音乐为演示用途的占位曲目，版权归原作者，请勿商用；要商用请换成自己有授权的曲子。

