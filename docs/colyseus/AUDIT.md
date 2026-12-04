# Colyseus 服务端权威审计

日期：2026-12-04

这份文档只回答一个问题：**我们现在到底是不是“服务器权威”？**

结论先说：**不是完整的服务器权威。当前实现是“客户端模拟 + 服务器做位移上限校验”，服务器保存的是客户端上报的位置，不是服务器自己算出来的位置。** 之前把它说成“服务器权威”，是不准确的。

---

## 1. 实际依赖版本

`package.json`：

- `@colyseus/core` `^0.18.30`，实际安装 `0.18.30`
- `@colyseus/schema` `^5.0.52`，实际安装 `5.0.52`
- `@colyseus/ws-transport` `0.18.5`
- 客户端 `@colyseus/sdk` `^0.18.10`

Colyseus 0.18 才提供官方的 `defineInput()`、`setFixedTimestep()`、`Predict` 预测/对账 API。我们当前没有使用这些 API。

---

## 2. 官方规则（原文）

官方首页对 Colyseus 的定义：

> Colyseus is an open-source Node.js framework for building **authoritative game servers**, with real-time state synchronization...
>
> https://docs.colyseus.io/

State Synchronization：

> **The server is responsible for mutating the state**, and the client listens for state changes...
> **Only the server can directly mutate the state.** Clients send messages to the server to request state changes.
>
> https://docs.colyseus.io/state

Netcode：

> The server runs the **authoritative simulation** at a fixed tick rate.
> The client predicts its own entity by running the same step function locally...
>
> https://docs.colyseus.io/netcode

Server Input & Fixed Timestep：

> Declare what input each client sends, consume it, and advance the **authoritative simulation** at a fixed tick rate.
>
> https://docs.colyseus.io/netcode/server-input

Client Prediction：

> Remote players: render **100ms in the past**, interpolated between snapshots.
> Local player: the input handle is the ONLY thing that stages + sends.
>
> https://docs.colyseus.io/netcode/client-prediction

官方 skill 已安装到：

`D:\AI\aigames\StylizedRider\.agents\skills\colyseus\SKILL.md`

完整参考文档已复制到：

- `docs\colyseus\netcode.md`
- `docs\colyseus\room.md`
- `docs\colyseus\schema.md`
- `docs\colyseus\client-sdk.md`

官方安装方式（已经执行过）：

```powershell
npx skills add colyseus/skill
```

---

## 3. 我们现在的实现

### 服务端

`server\room.mjs`：

- 第 101 行：`this.onMessage("pose", (client, msg) => this.applyPose(client, msg));`
- 第 226 行：`applyPose(client, msg)`，直接读取客户端发来的 `[x, z, y, heading, speed, ...]`
- 第 247–251 行：把这些客户端值写进 `player.x / player.z / player.heading / player.speed`
- 第 241–244 行：唯一的“权威”是 `maxStep` 位移上限，超过就退回上一次位置

也就是说：

1. 位置是**客户端算的**。
2. 服务端只做“这一步跳得是不是太远”的**合理性校验**。
3. 服务端没有 `defineInput()`，没有 `setFixedTimestep()`，没有在服务端跑 `step`。

这属于 **client-simulated + server-validated**，不是 **server-simulated authoritative**。

### 客户端

`src\net\presence.js`：

- 第 480 行：`poseArray(player)` 把本地物理位置打包
- 第 599、708 行：`sendMsg("pose", poseArray(player))`，20 Hz 上报完整位置
- 第 796 行：`reconcile()` 把自机往服务器保存的位置拉

客户端也没有使用 `room.input()` / `Predict.reconciler` / `predict.attachAll`。

---

## 4. 这解释了之前的现象，但也暴露了问题

- 服务器 HUD 上的 `X/Y/Z` 确实来自服务器保存的值，所以两个窗口读同一份数字时能一致。
- 但服务器保存的这份数字，本质上仍是各自客户端上报的；它不知道哪一个才是“真实”的。
- 当两个客户端的本地物理、帧率、按键时刻不同，它们上报的位置就会不同。服务器只能接受或拒绝“跳太远”，不能替它们重新模拟。
- 因此“4.4 米”不是渲染 bug，但也不能证明“服务器权威”。它只证明：服务器忠实地保存了两份不同的客户端自述。

**这正是你质疑的点，质疑成立。**

---

## 5. 正确的 0.18 架构

按官方文档，应该改成：

1. 定义输入 Schema（例如 `throttle / steer / brake / jump / wings / action`）。
2. 服务端 `defineInput(BikeInput)`，客户端 `room.input({ type: BikeInput })`。
3. 服务端 `setFixedTimestep(step, 30)`，在服务器固定步长里跑**唯一的 `step` 函数**，只由服务器改 `state.players` 的 `x/y/z/heading/speed`。
4. 客户端用同一份 `step` 做 `Predict.reconciler`，服务器状态到达后回滚、重放未确认输入。
5. 远端玩家用 `predict.attachAll("players", { mode: "lerp", delay: 100 })`，按服务器快照插值。
6. 出生点/编队槽位由服务器在 `onJoin` 写入，客户端只渲染服务器状态。

这样：
- 服务器知道每个人的位置，因为位置是它自己算的；
- 先到后到、1.5 米还是 15 米，都只是服务器状态里的值；
- 客户端不能靠上报坐标改变权威位置；
- 两个窗口对同一玩家的显示来自同一份服务器快照。

---

## 6. 迁移的真正难点

不是改几行消息名，而是**把骑行物理搬到服务端**：

- `src\ride\physics.js` 依赖 `src\world\kitlib.js`，当前在 Node 里直接 import 会报 `location is not defined`，还依赖浏览器/Three 环境。
- 服务端需要同一份世界碰撞/地面高度数据，才能跑和客户端一致的 `step`。
- 官方 determinism 要求客户端和服务端**同一份 step、同一个固定 dt、同一套世界数据**；否则预测会持续漂移。

所以正确的做法是：
1. 先把 `physics.js` 里纯数学部分拆成可在 Node 运行的 `shared/bikeStep.js`；
2. 把 `shut/groundAt/warp` 所需的世界数据做成无 DOM 的共享模块；
3. 服务端 `setFixedTimestep` 跑这份 step；
4. 客户端删掉 `pose` 上报，改用 `room.input` + `Predict`；
5. 再做双窗延迟/丢包测试。

这是一次真正的网络层重构，不是调插值参数。

---

## 7. 当前结论

- 之前“服务器权威”的说法：**不准确，已记录在此。**
- 当前代码：**服务器保存并校验客户端上报的位置**，不是服务器模拟。
- 下一步如果继续：按上面第 5、6 节迁移到 Colyseus 0.18 官方 netcode，不再用 `pose` 传坐标。
