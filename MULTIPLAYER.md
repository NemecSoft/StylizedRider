# 联机版说明（Colyseus）

Starry Nightrider 现在是一个真正的小型联机游戏：同一个 Wi‑Fi 下，电脑和手机进同一间房，互相看得见、撞得到、抢得到星星。

## 怎么跑

开发/本机：

```bash
npm install          # 第一次
npm start            # 起服务器 + 打开浏览器（默认 8070）
npm run serve        # 只起服务器
npm run find         # 在局域网里找已经开好的房间
```

或者双击 `play.bat`。

绿色 exe：

```bash
npm run build:exe
```

产物是 `dist/Nightrider.exe`（单文件，约 116 MB，内嵌全部网页资源）。把它和 `README.txt` 一起拷给朋友即可，不需要安装 Node，也不需要带 `src/` 文件夹。

- 双击 exe：先听 1.5 秒局域网；有人开局就直接进那局，没人就自己当房主。
- `Nightrider.exe --serve`：强制自己开新房。
- `Nightrider.exe --find`：只找现成的房间并打开。
- `--no-open`：只起服务，不开浏览器。
- 端口被占用会自动往后找（8070、8071…）。

原生桌面窗口（推荐发给玩家）：

- 源码在 `desktop/NightriderGui/`，.NET Framework 4.8 + WebView2，WinForms 窗口内嵌游戏。
- 构建：`dotnet publish desktop/NightriderGui/NightriderGui.csproj -c Release -p:DebugType=None -o dist/Nightrider-GUI`。
- 把 `dist/Nightrider.exe` 复制进 `dist/Nightrider-GUI/` 作为 sidecar；打包后的 zip 是 `dist/StarryNightrider-Windows.zip`。
- 双击 `Starry Nightrider.exe` 不会再打开浏览器。它会复用本机 8070 上已有的房间；没有就静默启动 `Nightrider.exe --serve --no-open`，关闭窗口时一并结束子进程。
- 需要 WebView2 Runtime（Win10/11 通常已带）；不需要装 Node。

## 三语界面

- 默认简体中文；支持 `zh-CN` / `zh-TW` / `en`。
- 词典与 DOM 翻译在 `src/i18n.js`：英文原文作 key，`tr()` 翻译文本/属性，`MutationObserver` 自动处理运行中弹出的排行榜、邀请、调试面板。
- 切换入口：画廊右上角 `#gallery-lang`（简体中文 / 繁體中文 / English），游戏内右下角 `#btn-lang`（简 / 繁 / EN）。
- 记忆键 `nightrider-lang`；也支持 `?lang=zh-CN`、`?lang=zh-TW`、`?lang=en`。
- 玩家名、聊天、成绩数字、调试数据不翻译；地标名与 HUD 会翻译，包括小地图画布上的当前目标。

## 房间与同步

服务端：`server/room.mjs`，Colyseus 0.18。

- 房间名 `nightrider`，最多 16 人，`patchRate = 60ms`（约 16 Hz 状态补丁）。
- 状态用 `@colyseus/schema` v5 的 `schema()/t.*` 定义（`server/schema.mjs`）：
  `players: MapSchema<Player>`，每个 Player 有
  `name / hue / x / z / y / heading / speed / steer / lean / flags / spin / flip / pose / carried / total / world / at`。
- 客户端**不发状态补丁**，只发小消息，服务器写状态、广播补丁：

| 客户端 → 服务器 | 内容 |
| --- | --- |
| `pose` | `[x,z,y,heading,speed,steer,lean,flags,spin,flip,pose,carried,world]`，10 Hz |
| `me` | `{name,total,carried}`，1 Hz |
| `hit` | `{id}`，撞到谁（1.2 秒冷却） |
| `say` | `{text}`，最多 160 字 |

| 服务器 → 客户端 | 内容 |
| --- | --- |
| state patch | 上面那些字段（Colyseus 自动编码） |
| `said` | `{id,name,hue,text}` |
| `bump` | `{a,v}`，撞击动画 |
| `lost` / `knocked` | `{n,hue}`，被抢/抢到多少星 |

**世界同步**：`world` 字段跟着 pose 一起上报；客户端只给同世界的骑手建模型、显示名字牌。进传送门/剧场时别人看不到你，出来自动恢复。

**颜色**：服务器从 12 个色相里挑当前用得最少的（205、32、132、276、48、172、330、96、12、240、64、300）。颜色是服务器权威，客户端拿到 `hue` 后给车、名字牌、榜单项染色。

**排行榜**：房间内 `total` 实时排序（`buildBoard()`，4 Hz），右上角显示前 5 名；全站历史榜仍然走 `/api/leaderboard`，存在 `data/leaderboard.json`。

## 局域网发现与手机加入

能做到的：

1. **UDP 广播**：服务器每 2 秒向 `255.255.255.255:41234` 和各网卡广播地址发 beacon（`server/lan.mjs`）。
2. **mDNS**：同时发布 `_starlight-rider._tcp` 服务（Bonjour）。
3. **exe 自动发现**：双击 exe 先听 1.5 秒，有现成房间就直接打开；第二台电脑不用手输 IP。
4. **二维码**：游戏里「Ride with friends」面板和 `/host` 页面显示二维码 + 局域网地址；手机扫码即进。
5. **手机全屏**：Chrome/Safari 分享菜单 →「添加到主屏幕」，下次像 App 一样打开。

浏览器本身的限制：**纯网页不能发 UDP，也不能扫描局域网**。所以手机上的“自动发现”实际是扫码/点链接一次；原生 exe 才有真正的自动发现。这一点没法用前端代码绕过。

首次启动 Windows 会弹防火墙，请允许「专用网络」，否则手机连不进来。

## 调试面板（看服务器发了什么）

游戏里按 `F2`，或网址加 `?debug`。面板在右下角：

- `S→C`：服务器发来的每一条 `state patch` / `said` / `bump` / `lost` 等，带时间、字节数、解码后的内容（玩家坐标、朝向、星星）。
- `C→S`：你发出去的 `pose`、`me`、`hit`、`say`。
- 顶部：补丁/消息/字节速率、ping、房间号、sessionId。
- `server state` 按钮：拉 `/api/room`，显示服务器侧权威状态（人数、state 字节数、完整 JSON），可以和本地解码结果对照。
- `copy` 把整段 trace 复制成 JSON；`pause` 暂停滚动；`clear` 清空。

服务端 `/api/room` 通过 `Room.getInspectorView()` 返回当前房间快照，仅供本机调试，没有鉴权。

## 手机 / APK

现在手机直接用浏览器玩（同一个 Wi‑Fi、扫码进入），这是最快路径。

APK 暂未实现，后续两条可行路线：

1. **PWA**：已有完整网页，补 `manifest.webmanifest` + 图标 + 可选 service worker，Android Chrome 可「添加到主屏幕」，体验接近 App。最省事。
2. **Capacitor/WebView 壳**：APK 里只放一个 WebView，启动时用 Android 的 `NsdManager`/UDP 发现房间，选一个后加载 `http://host:port/`。需要原生插件做发现；不能把 Colyseus 服务器塞进 APK（手机端不适合跑 Node 服务）。

如果要做“手机自己当房主”，只能走第 2 条并把服务器跑在电脑/树莓派上，手机作为客户端。

## 已验证

- Node 双客户端：同房、状态互见、`me/pose` 更新、`/api/room` 权威状态一致。
- 无头 Chrome + Node 假骑手（Ghost Rider）：右上角 2 行实时榜、名字牌、两种颜色、`#riders` 计数 2、无控制台错误。
- 打包后的 `dist/Nightrider.exe`：SEA 内嵌资源、`index.html`/`css`/`vendor`/`worlds`/`hails` 全部 200，扫码面板、调试面板、2 人联机均正常。
- `--find` 能在同一台机器上发现 8123/8124/8125 多个实例。

## 已知边界

- 单文件 exe 没有代码签名，SmartScreen 可能提示；「更多信息 → 仍要运行」。
- 所有成绩/名字都是客户端上报后服务器 clamp，适合朋友间玩，不适合公共排行榜防作弊。
- 房间不持久化：最后一个人离开后房间销毁，重进是新房间；全站星星榜仍然保留。
- 断线会自动重连（指数退避），但重连后是新 sessionId，旧模型会按 `onRemove` 消失。
