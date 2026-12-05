/**
 * NightRoom —— 一个房间就是一条夜路。
 *
 * 【服务端权威】位置不来自客户端，而是服务器自己算出来的：
 *   1. 客户端只用 room.input() 发「意图」（油门/转向/跳跃/模式位），从不发坐标；
 *   2. 服务器的 setFixedTimestep 每 1/30 秒对每辆车调用一次
 *      src/ride/physics.js 的 Ls.update()（与客户端同一份代码、同一个 dt）；
 *   3. 算完把 x/z/y/heading/speed/flags/... 写进 schema，补丁下发给所有人。
 * 所以「服务器知道每个角色的位置」是字面意义上的：它本来就是唯一的产生者。
 *
 * 协议（客户端 → 服务器）：
 *   输入包（Colyseus 0.18 Input API，30 Hz，见 shared/bikeInput.mjs）
 *   me    { name, total, carried }        // 名字 / 总星数（1 秒一次）
 *   hit   { id }                         // 撞到谁（抢星）
 *   orb   { key, gx, gz, y }             // 抢光球：先到先得，服务器记归属
 *   say   { text }                       // 聊天
 *
 * 服务器 → 客户端：
 *   状态补丁（Colyseus schema，约 20 Hz）——玩家位置、颜色、分数都在这里
 *   said  { id, name, hue, tone, text }
 *   bump  { a, v }
 *   lost  { n, hue }   /  knocked { n, hue }
 *   orbTaken { key, id } / orbDenied { key } / orbSnapshot { keys }
 */
import { Room } from "@colyseus/core";
import { NightState, Player } from "./schema.mjs";
import { BikeInput, TICK_RATE, PATCH_MS, commandOf, applyModes } from "../shared/bikeInput.mjs";
import { SLOTS, SLOT_COUNT, slotOf, slotFor } from "../shared/riderPalette.mjs";
import { CROP_SUN, addCrop, cropOfKey, easeTod, newCycle, stageOf, countOf } from "../shared/cycle.mjs";
import { makeBike, getSpawn, hasBike, cellOf } from "./bikeHost.mjs";

/** 作物 key：`s:格i:格j:边:k` / `o:…`。服务器要用它核对「这人是不是真的在那一格」。 */
const CROP_KEY_RE = /^([so]):(-?\d+):(-?\d+):([a-z]+):(\d+)$/;

/** 拾取允许跨几格。客户端只扫自己周围 ±2 格，取 ±1 已经足够宽容。 */
const CROP_CELL_SLACK = 1;

/** 同一瞬间能认领几个作物：正常人一帧最多碰上一两株，25/s 是极宽的上限。 */
const CROP_CLAIMS_PER_SEC = 25;

/** 撞人判定距离（客户端是 1.7 m，这里给到 6 m 兜住延迟和外推）。 */
const BUMP_REACH = 6;

/** 每秒最多能涨多少星（防止一条消息把 total 直接写成 5000 万）。 */
const STARS_PER_SEC = 400;

/** 调试面板用：当前进程里活着的房间（本地绿色版通常只有一个）。 */
export const rooms = new Set();

/** 短房间码 → Colyseus roomId。HTTP 接口用它把「ABCD12」换成 joinById。 */
export const roomCodes = new Map();

const MAX_CLIENTS = 16;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeCode() {
  for (let tries = 0; tries < 80; tries++) {
    let code = "";
    for (let i = 0; i < 6; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    if (!roomCodes.has(code)) return code;
  }
  return `R${Date.now().toString(36).slice(-5).toUpperCase()}`;
}

export function cleanCode(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "").slice(0, 6);
}

/** 把槽位的色相/色调写进玩家，客户端只读这三个数就能上色。 */
function applySlot(player, slot) {
  const s = SLOTS[slot] || SLOTS[0];
  player.slot = slot;
  player.hue = s.hue;
  player.tone = s.tone;
}

function cleanName(value) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 16);
}

function num(value, fallback = 0, lo = -1e6, hi = 1e6) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(lo, Math.min(hi, n));
}

function int(value, fallback = 0, lo = 0, hi = 1e9) {
  return Math.floor(num(value, fallback, lo, hi));
}

export class NightRoom extends Room {
  constructor() {
    super();
    this.maxClients = MAX_CLIENTS;
    // patchRate 单位是毫秒。31.25 = 2 × 15.625（Windows 定时器粒度），
    // 会被量化成"刚好"而不会像 33.33 那样掉到 46.875 —— 那样只有 21 Hz。
    this.patchRate = PATCH_MS;
    this.maxMessagesPerSecond = 120;
    this.lastHit = new Map();
    // 每个玩家一份服务端自行车：位置的真身在这里，schema 只是它的投影。
    this.bikes = new Map();
    this.lastAt = new Map();
    // 防刷：作物认领的时间戳队列、上一次 me 消息的基线
    this.cropClaims = new Map();
    this.lastMe = new Map();
  }

  onCreate(options = {}) {
    rooms.add(this);
    this.setState(new NightState());
    this.roomCode = makeCode();
    // 公开/私密：不是"另一个端口、另一个程序"，就是同一个房间里两项参数的区别。
    //   public=true  → 房里最多 16 人，房间出现在局域网的房间列表上；
    //   public=false → 上限 1 人、不上列表，别人看不到也进不来（这就是"单机"）。
    // 无论哪种，物理、昼夜、光球全都在这台服务器上算，客户端只负责画。
    const isPublic = options?.public !== false && !options?.solo;
    this.roomMode = isPublic ? "multi" : "solo";
    this.roomVisible = isPublic;
    this.displayName = cleanName(options?.title) || `${cleanName(options?.name) || "rider"}'s room`;
    this.hostName = cleanName(options?.name) || "rider";
    this.createdAt = Date.now();
    this.maxClients = isPublic ? MAX_CLIENTS : 1;
    this.state.startedAt = this.createdAt;
    this.state.code = this.roomCode;
    this.state.mode = this.roomMode;
    this.state.roomName = this.displayName;
    this.state.host = this.hostName;
    // 服务器权威的昼夜：**不再按真实时间自动走**，由全房间共享的作物池推进。
    // 开局就是**夜晚 22:30**，路上长光球；光球攒到 500 转清晨、1000 天亮，
    // 天亮后路上换回向日葵，攒到 1000 又入夜。客人进房直接读这里的 tod/crop。
    this.state.dayLength = 900;
    this.cycle = newCycle();
    this.lastStage = stageOf(this.cycle.crop, 0);
    this.state.tod = this.cycle.tod;
    this.state.todAt = Date.now();
    this.state.crop = this.cycle.crop;
    this.state.sun = 0;
    this.state.orb = 0;
    this.state.pool = 0;
    this.state.manual = false;
    this.state.hostId = "";
    roomCodes.set(this.roomCode, this.roomId);

    // ---- 服务端权威的核心两行 ----
    // 1) 声明输入协议：客户端只能发这些「意图」字段，坐标没有任何入口。
    //    空包时沿用客户端最后一次输入（相当于"按住不放"），避免丢一个包就松油门。
    this.inputs = this.defineInput(BikeInput, {
      seqField: "seq",
      bufferMaxSize: 16,
      sanitize: {
        steer: [-1, 1],
        autoSpeed: [0, 40],
        trick: [0, 7],
        world: [0, 32],
      },
      idle: ({ latest }) => latest ?? true,
    });
    // 2) 固定步进 30 Hz：每个 tick 取走客户端缓存的输入，跑同一份物理。
    this.setFixedTimestep((ctx) => this.stepSim(ctx), TICK_RATE);

    this.onMessage("me", (client, msg) => this.applyMe(client, msg));
    this.onMessage("hit", (client, msg) => this.applyHit(client, msg));
    this.onMessage("orb", (client, msg) => this.applyOrb(client, msg));
    this.onMessage("tod", (client, msg) => this.applyTod(client, msg));
    this.onMessage("hue", (client, msg) => this.applyHue(client, msg));
    // 旧的 pose 通道已废弃：即使老客户端硬发坐标，服务器也只当没听见。
    this.onMessage("pose", () => {});
    this.onMessage("say", (client, msg) => {
      const player = this.state.players.get(client.sessionId);
      if (!player) return;
      const text = String(msg?.text ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
      if (!text) return;
      this.broadcast("said", {
        id: client.sessionId,
        name: player.name || "rider",
        hue: player.hue,
        tone: player.tone,
        text,
      });
    });

    // 心跳字段：让客户端知道服务器还活着（也方便调试面板看出补丁在流动）
    // 天时本身由 stepSim 里的 easeTod 推进（作物池 → 目标小时 → 匀速滑动）。
    this.clock.setInterval(() => {
      this.state.tick = (this.state.tick + 1) % 4_000_000_000;
      this.state.todAt = Date.now();
    }, 1000);
  }

  onJoin(client, options) {
    // 第一个进房的人是房主：只有他能调太阳；后来的人跟随。
    if (!this.state.hostId) {
      this.state.hostId = client.sessionId;
      this.state.host = cleanName(options?.name) || this.hostName;
    }
    const player = new Player();
    // 颜色由服务器发牌：想保留自己的颜色就传 slot，被占了就退到第一个空位。
    const want = slotOf(options?.slot) >= 0
      ? slotOf(options.slot)
      : options?.hue != null
        ? slotFor(options.hue, options.tone)
        : -1;
    const slot = this.pickSlot(want);
    player.name = cleanName(options?.name) || "rider";
    applySlot(player, slot);

    // 出生点固定是世界出生点，**不再跟着先到的人走**。
    // 以前后进来的人会被放到「第一个玩家侧后方 1.5 m」，房主已经骑出去 300 米时，
    // 新人一进门就被丢在 300 米外的野地里——这不是玩家要的自由行动。
    //
    // 进场动画是"从小丘上骑车冲下去"：所有人必须站在丘顶那条下坡路的中线上，
    // 朝着坡下，只是左右/前后错开一点，不能有人被摆到路边的草里、也不能有人
    // 面朝上坡。槽位 0 正好压在路中线（房主第一眼看到的就是这条下坡路）。
    const base = getSpawn();
    // 0 号先占路中线，之后左右各一格；一排三个，下一排往坡上退一点。
    const col = [0, -1, 1][slot % 3];
    const row = Math.floor(slot / 3);
    let sx = base.gx + col * 0.62;
    let sz = base.gz + row * 1.15;
    let sh = base.heading;
    player.x = sx;
    player.z = sz;
    player.heading = sh;
    player.world = 0;
    player.pt = 0;
    player.at = Date.now();

    const bike = makeBike(sx, sz, sh);
    if (bike) {
      player.y = bike.y;
      player.flags = 1;
      this.bikes.set(client.sessionId, bike);
    } else {
      player.y = 0;
    }

    this.state.players.set(client.sessionId, player);
    this.lastAt.set(client.sessionId, Date.now());

    // 晚进来的人先拿到已经被别人捡走的光球 key，避免看到一堆“还能捡”的残影。
    const keys = [];
    this.state.orbs.forEach((_owner, key) => keys.push(key));
    client.send("orbSnapshot", { keys });
  }

  onLeave(client) {
    const wasHost = this.state.hostId === client.sessionId;
    this.state.players.delete(client.sessionId);
    this.lastHit.delete(client.sessionId);
    this.bikes.delete(client.sessionId);
    this.lastAt.delete(client.sessionId);
    this.cropClaims.delete(client.sessionId);
    this.lastMe.delete(client.sessionId);
    // 房主关窗口 = 这一局结束（和多台真机一致：房主那台没了，房间就没了）。
    // 以前是把太阳移交给下一个人，客机留在空荡荡的房里继续骑；现在直接散场，
    // 客户端收到连接关闭会自动退回主界面。
    if (wasHost && this.roomMode !== "solo" && this.state.players.size > 0) {
      this.broadcast("hostLeft", { name: this.state.host || this.hostName });
      this.state.hostId = "";
      this.state.host = "";
      this.disconnect();
      return;
    }
    // 房主退出：把太阳交给还在房里的人，房间不会变成没人能调时间。
    if (wasHost) {
      const next = [...this.state.players.entries()][0];
      this.state.hostId = next ? next[0] : "";
      this.state.host = next ? (next[1].name || "") : "";
    }
  }

  onDispose() {
    rooms.delete(this);
    if (this.roomCode) roomCodes.delete(this.roomCode);
    this.lastHit.clear();
    this.bikes.clear();
    this.lastAt.clear();
    this.cropClaims.clear();
    this.lastMe.clear();
  }

  /**
   * 颜色发牌：16 个槽位，一个房间内互斥。
   * want 是玩家想要的槽位（-1 表示没指定）；被占了就给他第一个空位，
   * 都满了才退回 want（此时房间人数已超过 16，理论上进不来）。
   */
  pickSlot(want) {
    const used = new Set();
    this.state.players.forEach((p) => used.add(Number(p.slot) || 0));
    if (want >= 0 && !used.has(want)) return want;
    for (let i = 0; i < SLOT_COUNT; i++) if (!used.has(i)) return i;
    return want >= 0 ? want : 0;
  }

  /** 已经在房里的人换色：占用了就回一条 hueDenied，让客户端提示“这色有人了”。 */
  applyHue(client, msg) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    const slot = slotOf(msg?.slot);
    if (slot < 0) return;
    let owner = null;
    this.state.players.forEach((p, id) => {
      if (id !== client.sessionId && (Number(p.slot) || 0) === slot) owner = p.name || "rider";
    });
    if (owner) {
      client.send("hueDenied", { slot, name: owner });
      return;
    }
    applySlot(player, slot);
    client.send("hueOk", { slot });
  }

  /**
   * 房主手动拨时间。服务器是唯一权威：客人的同名消息一律丢弃。
   * 拨过之后天时停在这个位置（manual），直到共享池跨过下一个阈值（换季）才交还。
   */
  applyTod(client, msg) {
    if (!client || client.sessionId !== this.state.hostId) return;
    const n = Number(msg?.hour);
    if (!Number.isFinite(n)) return;
    const hour = ((n % 24) + 24) % 24;
    this.cycle.tod = hour;
    this.cycle.manual = true;
    this.state.tod = hour;
    this.state.manual = true;
    this.state.todAt = Date.now();
  }

  /**
   * 固定步进 30 Hz：房间唯一的物理来源。
   *
   * 每个 tick 对每个玩家取走客户端缓存的输入（只取最新一条，多的丢掉，
   * 防止客户端发快了把模拟"加速"），跑一次 Ls.update(dt)，然后把结果写进
   * schema。服务器不需要"校验"客户端坐标——它从来就不接受坐标。
   */
  stepSim(ctx) {
    const dt = ctx.dt;
    // 天时：共享池 → 目标小时 → 匀速往前滑。30 Hz 推进，天空不会一顿一顿。
    // 放在物理前面：即使这台服务器没装物理（hasBike 假），昼夜也照常推进。
    const before = this.cycle.tod;
    easeTod(this.cycle, dt);
    if (this.cycle.tod !== before) {
      this.state.tod = Math.round(this.cycle.tod * 1000) / 1000;
      this.state.todAt = Date.now();
    }
    if (!hasBike()) return;
    // 先算一遍"谁跟谁靠得近"：靠近时关掉自动回车道中心，两人才骑得住并排。
    // 这个判断放在服务器上，客户端只从 flags 里读结果，两边物理才不会各算各的。
    const alive = [];
    for (const client of this.clients) {
      const bike = this.bikes.get(client.sessionId);
      if (bike) alive.push(bike);
    }
    for (const bike of alive) {
      let near = false;
      for (const other of alive) {
        if (other === bike) continue;
        if (Math.hypot(other.gx - bike.gx, other.gz - bike.gz) < 7) { near = true; break; }
      }
      bike.keepSide = near;
    }

    for (const client of this.clients) {
      const sid = client.sessionId;
      const player = this.state.players.get(sid);
      if (!player) continue;
      let bike = this.bikes.get(sid);
      if (!bike) {
        bike = makeBike(player.x, player.z, player.heading);
        if (!bike) continue;
        this.bikes.set(sid, bike);
      }
      const list = this.inputs.get(sid).drain();
      const inp = list.length ? list[list.length - 1] : null;
      if (!inp) continue;
      applyModes(bike, inp);
      bike.update(dt, commandOf(inp));
      player.act = int(inp.act, 0, 0, 255);
      const w = int(inp.world, 0, 0, 32);
      if (w !== player.world) player.world = w;
      this.syncPlayer(player, bike);
      player.at = Date.now();
      player.pt = (ctx.tick * ctx.dtMs) / 1000;
    }
  }

  /** 把服务端那辆车投影到 schema 上。客户端看到的一切位置都来自这里。 */
  syncPlayer(p, bike) {
    p.x = Math.round(bike.gx * 1000) / 1000;
    p.z = Math.round(bike.gz * 1000) / 1000;
    p.y = Math.round(bike.y * 1000) / 1000;
    p.heading = Math.round(bike.heading * 10000) / 10000;
    p.speed = Math.round(bike.speed * 1000) / 1000;
    p.steer = Math.round(bike.steer * 1000) / 1000;
    p.lean = Math.round((bike.lean || 0) * 1000) / 1000;
    p.spin = Math.round((bike.spin || 0) * 1000) / 1000;
    p.flip = Math.round((bike.flip || 0) * 1000) / 1000;
    p.pose = int(bike.pose, 0, 0, 255);
    p.flap = Math.round((bike.flap || 0) * 100) / 100;
    // bit0 着地 / bit1 走路 / bit2 翅膀 / bit3 飞行 / bit4 剧场 / bit5 并排（关掉回中线）
    p.flags =
      +!!bike.grounded | (+!!bike.walking << 1) | (+!!bike.wings << 2) | (+!!bike.flying << 3) |
      (p.act & 16) | (+!!bike.keepSide ? 32 : 0);
  }

  /**
   * 分数同步。total / carried 是客户端报的（星星榜要的是「这一局攒了多少」，
   * 服务器没有完整的经济模型，不好重算），但至少限住**涨得多快**：
   * 第一条消息当基线（老玩家带着几千星进来不算作弊），之后每秒最多涨 400。
   */
  applyMe(client, msg) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    const sid = client.sessionId;
    const name = cleanName(msg?.name);
    if (name) player.name = name;

    const now = Date.now();
    let base = this.lastMe.get(sid);
    const total = int(msg?.total, player.total, 0, 1e9);
    const carried = int(msg?.carried, player.carried, 0, 1e9);

    if (!base) {
      base = { total, carried, at: now };
      this.lastMe.set(sid, base);
    } else {
      const dt = Math.max(0.2, (now - base.at) / 1000);
      const capTotal = base.total + Math.ceil(STARS_PER_SEC * dt) + 50;
      const capCarried = base.carried + Math.ceil(STARS_PER_SEC * dt) + 50;
      player.total = Math.min(total, capTotal);
      player.carried = Math.min(carried, capCarried, player.total);
      base.total = Math.max(base.total, player.total);
      base.carried = player.carried;
      base.at = now;
      return;
    }
    player.total = total;
    player.carried = Math.min(carried, total);
  }

  /**
   * 这一株作物是不是「玩家此刻够得着」的。
   *
   * key 里带着格子号 (i, j)，服务器自己有一辆权威的车，所以能直接算出玩家在第几格。
   * 允许跨 ±1 格：客户端只扫自己周围 ±2 格、几何距离还要 ≤ ~5.4 m，正常游玩绝不会越界，
   * 但延迟和一次网络抖动的位移不会误杀。物理模块没装上（cellOf 返回 null）时放行，
   * 退化模式下不因为校验把玩法卡死。
   */
  canReachCrop(sid, key) {
    const m = CROP_KEY_RE.exec(key);
    if (!m) return true; // 散星 / 棱镜 / 赛道，走别的通道，这里不管
    const bike = this.bikes.get(sid);
    if (!bike) return false;
    const cell = cellOf(bike.gx, bike.gz);
    if (!cell) return true;
    const di = Math.abs(Number(m[2]) - cell.i);
    const dj = Math.abs(Number(m[3]) - cell.j);
    return di <= CROP_CELL_SLACK && dj <= CROP_CELL_SLACK;
  }

  /** 认领作物的频率上限：一秒钟认领几十株的一定不是手速。 */
  cropClaimAllowed(sid) {
    const now = Date.now();
    const list = (this.cropClaims.get(sid) || []).filter((t) => now - t < 1000);
    if (list.length >= CROP_CLAIMS_PER_SEC) {
      this.cropClaims.set(sid, list);
      return false;
    }
    list.push(now);
    this.cropClaims.set(sid, list);
    return true;
  }

  /**
   * 光球 / 向日葵归属：同一个 key 只有第一个请求者能拿走，其余人立刻收到拒绝。
   *
   * 只有「现在正在长的那种作物」才计入共享池——白天路上没有光球、
   * 夜里路上没有向日葵，别的 key（散星、棱镜、室内赛道）只是普通奖励，不推进昼夜。
   *
   * 校验（这一版新加的）：作物 key 必须落在玩家当前所在格的 ±1 格内，
   * 且一秒钟最多认领 25 株。以前只校验 key 唯一，一个客户端就能把整片地图的花远程摘光。
   */
  applyOrb(client, msg) {
    const player = this.state.players.get(client.sessionId);
    const key = String(msg?.key ?? "").trim().slice(0, 96);
    if (!player || !key) return;
    const isCrop = CROP_KEY_RE.test(key);
    if (isCrop) {
      if (!this.cropClaimAllowed(client.sessionId)) {
        client.send("orbDenied", { key });
        return;
      }
      if (!this.canReachCrop(client.sessionId, key)) {
        client.send("orbDenied", { key });
        return;
      }
    }
    if (this.state.orbs.has(key)) {
      client.send("orbDenied", { key });
      return;
    }
    // 归属只认 key，因此一颗球只能被一个人拿；位置由服务器模拟，所以
    // 真要做距离校验也不怕延迟，这里保留 key 唯一性这一条硬保证。
    this.state.orbs.set(key, client.sessionId);
    this.broadcast("orbTaken", { key, id: client.sessionId });

    const crop = cropOfKey(key);
    if (!crop || crop !== this.cycle.crop) return;
    const res = addCrop(this.cycle, crop, 1);
    if (!res.accepted) return;
    this.syncCycle();
    if (res.changed) this.switchCrop();
    else if (res.stage !== this.lastStage) {
      // 跨过 500：黄昏 / 黎明降临。天空自己会滑过去，这里只负责让 HUD 说一句话。
      this.lastStage = res.stage;
      this.broadcast("phase", { crop: this.cycle.crop, stage: res.stage, pool: this.cycle.pool, cleared: 0 });
    }
  }

  /** 把共享池的四个数字投影到 schema，客户端 HUD 只读这几个数。 */
  syncCycle() {
    this.state.crop = this.cycle.crop;
    this.state.sun = this.cycle.sun;
    this.state.orb = this.cycle.orb;
    this.state.pool = this.cycle.pool;
    this.state.manual = this.cycle.manual;
  }

  /**
   * 换季：1000 个攒够了，路上换一种作物。
   * 刚结束的那种作物的 key 全部清掉——下一轮它长出来时是满地都是，
   * 而不是「上一轮被人摘走的还空着」。
   */
  switchCrop() {
    const ended = this.cycle.crop === CROP_SUN ? "o:" : "s:";
    const dead = [];
    this.state.orbs.forEach((_owner, key) => {
      if (key.startsWith(ended)) dead.push(key);
    });
    for (const key of dead) this.state.orbs.delete(key);
    this.syncCycle();
    const stage = stageOf(this.cycle.crop, countOf(this.cycle));
    this.lastStage = stage;
    this.broadcast("phase", {
      crop: this.cycle.crop,
      stage,
      pool: this.cycle.pool,
      cleared: dead.length,
    });
  }

  /**
   * 抢星：只有真的撞在一起才算。
   *
   * 客户端在 1.7 m 内才发 hit，这里用服务器自己的两辆车量距离（6 m 兜住延迟）。
   * 以前不校验距离，一个客户端就能把全场人的星逐个抢一遍。
   */
  applyHit(client, msg) {
    const attacker = this.state.players.get(client.sessionId);
    const victimId = String(msg?.id ?? "");
    const victim = this.state.players.get(victimId);
    if (!attacker || !victim || attacker === victim) return;

    const a = this.bikes.get(client.sessionId);
    const v = this.bikes.get(victimId);
    const ax = a ? a.gx : attacker.x;
    const az = a ? a.gz : attacker.z;
    const vx = v ? v.gx : victim.x;
    const vz = v ? v.gz : victim.z;
    if (Math.hypot(vx - ax, vz - az) > BUMP_REACH) return;

    const now = Date.now();
    if (now - (this.lastHit.get(client.sessionId) || 0) < 1200) return;
    this.lastHit.set(client.sessionId, now);

    const stolen = Math.min(60, Math.floor((victim.carried || 0) * 0.2));
    this.broadcast("bump", { a: client.sessionId, v: String(msg.id) });

    if (stolen > 0) {
      // 不直接改 carried：受害者客户端会先扣本地数字，下一次 me 消息同步回来
      client.send("knocked", { n: stolen, hue: victim.hue });
      const victimClient = this.clients.find((c) => c.sessionId === String(msg.id));
      victimClient?.send("lost", { n: stolen, hue: attacker.hue });
    }
  }
}
