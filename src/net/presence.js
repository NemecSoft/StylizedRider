/**
 * net/presence —— 同一时刻还有谁在路上（Colyseus 版）。
 *
 * 房间状态由服务器权威维护（server/schema.mjs）：每个骑手一条 Player，
 * 位置/颜色/星星都通过 Colyseus 的 schema 补丁下发。客户端只发三类小消息：
 *   pose  20 Hz 的位置包
 *   me    1 Hz 的名字/总星数
 *   hit   撞人抢星
 *
 * 这里把 schema 补丁重新喂给原来的插值/模型逻辑，所以画面表现和上一版一致，
 * 但不再手写 WebSocket 协议。连接失败时安静地退回单人游戏。
 */
import { Client, getStateCallbacks } from "../../vendor/colyseus.js";
import { Vector3, Vector4 } from "../../vendor/three.module.js";
import { TICK_RATE } from "../../shared/tick.mjs";
import { SLOTS, SLOT_COUNT, slotOf, paintNeutral, cssOf } from "../../shared/riderPalette.mjs";
import { angleDiff, clamp } from "../lib/mathx.js";
import { tr } from "../i18n.js";
import { warpX, warpZ } from "../lib/warp.js";
import { _s } from "../ride/bike.js";
import { Bc, Gc, Hc, Jc, Kc, Uc, Vc, Wc, qc, riderColors } from "../ui/guide.js";
import { Do } from "../world/chunk.js";

const ROOM = "nightrider";

/** 把 ws://host/ws 归一成 Colyseus Client 需要的 http(s)://host。 */
function endpoint(raw) {
  try {
    const u = new URL(raw, location.href);
    u.protocol = u.protocol === "wss:" ? "https:" : "http:";
    u.pathname = "";
    u.search = "";
    u.hash = "";
    return u.toString().replace(/\/$/, "");
  } catch {
    return raw;
  }
}

function nl({
  scene: e,
  shared: t,
  paintMat: n,
  glowMat: r,
  url: i,
  models: a = 8,
  groundAt: o,
  lampAt: s,
  onCount: c,
  status: l = () => ({}),
  onLost: u,
  onKnocked: d,
  onGot: f,
  onBump: p,
  onBumped: m,
  onSaid: h,
  onUnsaid: g,
  camera: cam = null,
  tagLayer: tags = null,
  onMe: me = null,
  onBoard: boardCb = null,
  name: myName = "rider",
  onRoom: roomCb = null,
  onDisconnect: disconnectCb = null,
}) {
  const _ = {
    me: null,
    count: 0,
    board: [],
    others: new Map(),
    dots: [],
    loose: [],
    on: false,
    roomCode: "",
    roomMeta: null,
    mode: "auto",
    update() {},
    start() {},
    close() {},
    say() { return true; },
    score() {},
    where() { return null; },
    netTime() { return null; },
    time() { return null; },
    cycle() { return null; },
    setTod() { return false; },
    setSlot() { return false; },
    palette() { return []; },
    onHueDenied() {},
    claimOrb() { return false; },
    onOrb() {},
    onPhase() {},
    debug: {
      connected: false,
      roomId: "",
      sessionId: "",
      endpoint: "",
      ping: 0,
      patches: 0,
      messages: 0,
      sent: 0,
      bytesIn: 0,
      bytesOut: 0,
      trace: [],
      clear() { this.trace.length = 0; },
      snapshot() {
        const rows = [];
        room?.state?.players?.forEach?.((p, id) => {
          rows.push({ id, name: p.name, hue: p.hue, x: p.x, z: p.z, y: p.y, heading: p.heading, total: p.total, carried: p.carried, world: p.world });
        });
        return rows;
      },
    },
  };

  if (!i) return _;

  const names = new Map();
  const v = new Map(); // loose orbs（旧服务器的彩蛋，保留接口）
  let client = null;
  let room = null;
  let connecting = false;
  let nextTry = 0;
  let backoff = 1;
  let pingT = 0;
  let boardT = 0;
  let clockSkew = null;
  let O = null;
  let w = false;
  // 服务端权威改版后唯一的出站通道：输入包。
  let input = null;      // room.input() 句柄
  let inputAcc = 0;      // 按 30 Hz 攒时间，攒够一步发一包
  let inputSeq = 1;
  let ctl = null;        // 本帧的原始操作（由主循环每帧塞进来）
  let joinEnabled = true;
  let disconnectNotified = false;
  let hueDeniedCb = null;
  const lostConnection = (code, reason) => {
    if (!joinEnabled || disconnectNotified) return;
    disconnectNotified = true;
    joinEnabled = false;
    try { disconnectCb?.(code, reason); } catch {}
  };
  let join = { mode: "auto", endpoint: null, roomId: null, code: null, hue: null, slot: null };
  // 进场握手：服务器确认"你是谁、什么颜色、站哪"之后才 resolve。
  // 客户端拿它来决定车什么时候出现在画面里——先问清楚再出现，就不会出现
  // "先按本地猜的配色/坐标出现，收到第一个状态包再跳一下、换个颜色"。
  let readySettle = [];
  let readyDone = null;
  function armEntry() {
    // 已经有结论就直接给：同一次进场可能被两处代码同时等（大厅启动 + 入场动画）
    if (readyDone) return Promise.resolve(readyDone);
    if (_.on && _.me) {
      readyDone = entryOf(_.me);
      return Promise.resolve(readyDone);
    }
    return new Promise((resolve) => {
      readySettle.push(resolve);
      trace("in", "entry:arm", { n: readySettle.length });
      // 服务器不在/连不上时不能把玩家卡在门口：到点就放行，走本地兜底。
      setTimeout(() => settleEntry({ ok: false, reason: "timeout" }), 8000);
    });
  }
  function entryOf(rec) {
    const p = room?.state?.players?.get?.(rec.id);
    return {
      ok: true,
      id: rec.id,
      hue: rec.hue,
      tone: rec.tone,
      slot: rec.slot,
      x: Number(p?.x) || 0,
      z: Number(p?.z) || 0,
      y: Number(p?.y) || 0,
      heading: Number(p?.heading) || 0,
    };
  }
  function settleEntry(v) {
    trace("in", "entry:settle", { ok: !!v?.ok, n: readySettle.length, why: v?.reason || "" });
    if (!readyDone) readyDone = v;
    const list = readySettle;
    readySettle = [];
    for (const fn of list) fn(readyDone);
  }
  let roomSig = "";
  const dirty = new Set();
  let pendingSay = null;
  let pendingScore = null;
  let lastTraceAt = 0;
  let orbCb = null;
  let phaseCb = null;

  function trace(dir, type, data) {
    lastTraceAt = performance.now();
    let size = 0;
    try { size = JSON.stringify(data)?.length || 0; } catch {}
    _.debug.trace.push({ t: Date.now(), dir, type, size, data });
    if (_.debug.trace.length > 160) _.debug.trace.shift();
    if (dir === "in") {
      _.debug.bytesIn += size;
      _.debug.messages++;
    } else {
      _.debug.bytesOut += size;
      _.debug.sent++;
    }
  }

  function sendMsg(type, data) {
    if (!room) return false;
    try {
      room.send(type, data);
      trace("out", type, data);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 服务器权威的当前小时。
   * 天时由共享池推进、服务器 30 Hz 滑动着下发，所以这里**不再做本地外推**——
   * 外推是按「一天 15 分钟」算的，现在太阳不走钟，只走玩家攒的向日葵和光球。
   * 返回 null 表示不在房间里，主循环走本地兜底。
   */
  _.time = () => {
    if (!room || !w) return null;
    const st = room.state;
    if (!st) return null;
    const h = Number(st.tod);
    if (!Number.isFinite(h)) return null;
    return {
      hour: ((h % 24) + 24) % 24,
      host: String(st.hostId || "") === room.sessionId,
      dayLength: Number(st.dayLength) || 900,
      raw: h,
      manual: !!st.manual,
    };
  };

  /**
   * 房间共享池：现在路上长什么、攒了多少、总数量多少。
   * 不在房间里返回 null，主循环用本地兜底的那一份。
   */
  _.cycle = () => {
    const st = room?.state;
    if (!st || !w) return null;
    const crop = st.crop === "sun" ? "sun" : "orb";
    return {
      crop,
      sun: Number(st.sun) || 0,
      orb: Number(st.orb) || 0,
      pool: Number(st.pool) || 0,
      manual: !!st.manual,
    };
  };

  /** 只有房主会真正生效；服务器会丢弃客人的 tod 消息。 */
  _.setTod = (hour) => {
    const n = Number(hour);
    if (!Number.isFinite(n)) return false;
    return sendMsg("tod", { hour: ((n % 24) + 24) % 24 });
  };

  /** 换色：只发槽位号，占没占用由服务器裁决（服务器是唯一权威）。 */
  _.setSlot = (slot) => {
    const n = slotOf(slot);
    if (n < 0 || !room) return false;
    return sendMsg("hue", { slot: n });
  };

  /** 16 个槽位的占用情况：给设置面板画色板用；不在房里就全部算空。 */
  _.palette = () => {
    const rows = [];
    for (let i = 0; i < SLOT_COUNT; i++) rows.push({ slot: i, ...SLOTS[i], owner: "", mine: false });
    room?.state?.players?.forEach?.((p, id) => {
      const i = slotOf(p.slot);
      if (i < 0) return;
      rows[i].owner = String(p.name || "rider");
      rows[i].mine = id === room.sessionId;
    });
    return rows;
  };

  _.onHueDenied = (fn) => { hueDeniedCb = typeof fn === "function" ? fn : null; };

  function snapshot(p) {
    return [
      p.x, p.z, p.y, p.heading, p.speed, p.steer, p.lean,
      p.flags, p.spin, p.flip, p.pose, p.carried, p.world, p.act, p.flap,
    ];
  }

  function record(rec, p, recvAt) {
    const s = snapshot(p);
    // 关键：样本时间不能直接用“收到补丁的时间”。pose 是 20 Hz、补丁也是
    // 20 ms 一帧，网络一到就按到达时间记，会把均匀的移动记成忽快忽慢。
    // 优先用客户端写入的 p.pt（采样时的 performance 秒），每个骑手各自
    // 估一个钟差映射到本机；老格式没有 pt 时才退回服务器 p.at。
    let at = recvAt;
    const sentPt = Number(p.pt) > 0 ? Number(p.pt) : 0;
    if (sentPt > 0) {
      const raw = recvAt - sentPt;
      rec.skew = rec.skew == null ? raw : rec.skew + (raw - rec.skew) * 0.04;
      at = sentPt + rec.skew;
    } else {
      const sentAt = Number(p.at) > 0 ? Number(p.at) / 1e3 : 0;
      if (sentAt > 0) {
        const raw = recvAt - sentAt;
        clockSkew = clockSkew == null ? raw : clockSkew + (raw - clockSkew) * 0.04;
        at = sentAt + clockSkew;
      }
    }
    const last = rec.snaps[rec.snaps.length - 1];
    if (last && at <= last.t + 0.012) {
      // 同一个采样时刻被重复补丁带下来，只更新内容，不新增样本。
      last.s = s;
      last.t = Math.max(last.t, at);
      rec.hue = p.hue;
      rec.tone = p.tone;
      rec.slot = p.slot;
      rec.world = s[12];
      rec.heardT = recvAt;
      return;
    }
    rec.snaps.push({ t: at, s });
    if (rec.snaps.length > Wc) rec.snaps.shift();
    rec.hue = p.hue;
    rec.tone = p.tone;
    rec.slot = p.slot;
    rec.world = s[12];
    rec.heardT = recvAt;
  }

  function publishRoom() {
    if (!room) return;
    const meta = {
      roomId: room.roomId,
      code: room.state?.code || "",
      mode: room.state?.mode || join.mode,
      name: room.state?.roomName || "",
      host: room.state?.host || "",
    };
    const sig = `${meta.roomId}:${meta.code}:${meta.mode}:${meta.name}`;
    if (sig === roomSig) return;
    roomSig = sig;
    _.roomMeta = meta;
    _.roomCode = meta.code;
    roomCb?.(meta);
  }

  function connect() {
    if (!joinEnabled || connecting || room) return;
    connecting = true;
    _.debug.endpoint = endpoint(join.endpoint || i);
    trace("in", "connect", { mode: join.mode, at: _.debug.endpoint });
    const spawn = O ? [O.gx, O.gz, O.y, O.heading, Number(l().world) || 0] : [0, 0, 0, 0, 0];
    const name = String(myName || "rider").slice(0, 16);
    const r = new Client(_.debug.endpoint);
    const options = {
      name,
      spawn,
      slot: join.slot ?? null,
      hue: join.hue,
      tone: join.tone ?? null,
      // 服务器据此决定这个房间上不上列表、上限几人：
      // 公开＝局域网可见、最多 16 人；不公开＝私密房、上限 1 人（"单机"）。
      public: join.public !== false,
      title: join.title || `${name}'s room`,
    };
    let request;
    if (join.mode === "create" || join.mode === "solo") {
      request = r.create(ROOM, { ...options, solo: join.mode === "solo" || join.public === false });
    } else if (join.mode === "join" && join.roomId) {
      request = r.joinById(join.roomId, options);
    } else {
      request = r.joinOrCreate(ROOM, options);
    }
    request
      .then((joined) => {
        room = joined;
        connecting = false;
        _.on = true;
        disconnectNotified = false;
        backoff = 1;
        _.debug.connected = true;
        _.debug.roomId = room.roomId;
        _.debug.sessionId = room.sessionId;
        trace("in", "join", { roomId: room.roomId, sessionId: room.sessionId });
        publishRoom();

        // 输入通道：服务器在 onCreate 里 defineInput() 过，握手时会把输入
        // schema 反射下来，所以这里不需要传 type，直接拿句柄即可。
        try {
          input = room.input();
          inputAcc = 0;
          inputSeq = 1;
          trace("in", "input-ready", { step: TICK_RATE });
        } catch (err) {
          input = null;
          trace("in", "input-error", { message: String(err?.message || err) });
        }

        room.onMessage("said", (msg) => {
          trace("in", "said", msg);
          if (typeof msg?.text === "string") h?.(msg.id, msg.hue, msg.text, msg.id === _.me?.id, { tone: Number(msg.tone) || 0 });
        });
        room.onMessage("bump", (msg) => {
          trace("in", "bump", msg);
          M(msg.a, msg.v);
        });
        room.onMessage("lost", (msg) => {
          trace("in", "lost", msg);
          u?.(msg.n, msg.hue);
        });
        room.onMessage("knocked", (msg) => {
          trace("in", "knocked", msg);
          d?.(msg.n, msg.hue);
        });
        room.onMessage("orbTaken", (msg) => {
          trace("in", "orbTaken", msg);
          if (typeof msg?.key === "string") orbCb?.(msg.key, msg.id === room.sessionId, "taken");
        });
        room.onMessage("orbDenied", (msg) => {
          trace("in", "orbDenied", msg);
          if (typeof msg?.key === "string") orbCb?.(msg.key, false, "denied");
        });
        room.onMessage("orbSnapshot", (msg) => {
          const keys = Array.isArray(msg?.keys) ? msg.keys : [];
          trace("in", "orbSnapshot", { count: keys.length });
          for (const key of keys) if (typeof key === "string") orbCb?.(key, false, "snapshot");
        });
        room.onMessage("hueDenied", (msg) => {
          trace("in", "hueDenied", msg);
          hueDeniedCb?.(Number(msg?.slot) || 0, String(msg?.name || ""));
        });
        room.onMessage("phase", (msg) => {
          trace("in", "phase", msg);
          phaseCb?.({
            crop: msg?.crop === "sun" ? "sun" : "orb",
            stage: String(msg?.stage || ""),
            pool: Number(msg?.pool) || 0,
            cleared: Number(msg?.cleared) || 0,
          });
        });
        room.onMessage("*", (type, payload) => {
          if (type !== "said" && type !== "bump" && type !== "lost" && type !== "knocked") trace("in", String(type), payload);
        });

        room.onError((code, message) => trace("in", "error", { code, message }));
        room.onDrop((code, reason) => {
          _.debug.connected = false;
          _.on = false;
          trace("in", "drop", { code, reason });
          lostConnection(code, reason);
        });
        room.onLeave((code, reason) => {
          _.debug.connected = false;
          _.on = false;
          _.me = null;
          room = null;
          input = null;
          roomSig = "";
          _.roomCode = "";
          _.roomMeta = null;
          _.debug.roomId = "";
          nextTry = performance.now() / 1e3 + backoff;
          backoff = Math.min(30, backoff * 2);
          trace("in", "leave", { code, reason });
          lostConnection(code, reason);
        });

        // 服务器每秒推进一次 tick，把这条也记下来：玩家静止时状态补丁仍然在流动
        let lastTick = -1;
        room.onStateChange((state) => {
          publishRoom();
          if (state.tick !== lastTick) {
            lastTick = state.tick;
            // 玩家都在动的时候补丁已经够了；静止超过 2.5 秒才用 tick 当“还活着”的证据
            if (performance.now() - lastTraceAt > 2500) trace("in", "state:tick", { tick: state.tick });
          }
        });

        const $ = getStateCallbacks(room);
        const $$ = $(room.state).players;
        const orbMap = $(room.state).orbs;
        orbMap?.onAdd((owner, key) => orbCb?.(key, owner === room.sessionId, "state"), true);

        // "我是谁、什么颜色、站哪"——服务器在第一个完整状态里就给了。
        // 这里主动去读，不依赖 schema 的 onAdd 回调：那玩意只在订阅之后"新增"时可靠，
        // 而我们自己这条记录在订阅之前就已经在 state 里了（这正是玩家要先被改色、被挪一下的根源）。
        let meBound = false;
        const bindMe = () => {
          if (meBound) return false;
          const p = room.state?.players?.get?.(room.sessionId);
          if (!p) return false;
          meBound = true;
          const id = room.sessionId;
          _.me = { id, hue: p.hue, tone: p.tone, slot: p.slot };
          _.joinSnap = true;
          me?.(_.me);
          settleEntry(entryOf(_.me));
          // 换色后服务器会把 slot/hue/tone 一起改掉，监听一次就够
          try {
            $(p).listen("slot", () => {
              _.me = { id, hue: p.hue, tone: p.tone, slot: p.slot };
              me?.(_.me);
            });
          } catch {}
          buildBoard();
          return true;
        };
        bindMe();
        room.onStateChange(bindMe);

        $$.onAdd((p, id) => {
          if (id === room.sessionId) {
            bindMe();
            return;
          }
          const rec = {
            id, hue: p.hue, tone: p.tone, slot: p.slot,
            snaps: [], heardT: 0, wheel: 0, crank: 0,
            stride: 0, flap: 0, park: null, model: null, d: 0, dead: false, skew: null,
          };
          rec.off = $(p).onChange(() => dirty.add(id));
          record(rec, p, performance.now() / 1e3);
          _.others.set(id, rec);
          buildBoard();
        }, true);
        $$.onRemove((_p, id) => {
          const rec = _.others.get(id);
          if (rec) rec.dead = true;
          dirty.delete(id);
          buildBoard();
        });

        if (pendingSay) {
          const text = pendingSay.text;
          pendingSay = null;
          sendMsg("say", { text });
        }
        sendScore();
      })
      .catch((err) => {
        connecting = false;
        _.debug.connected = false;
        nextTry = performance.now() / 1e3 + backoff;
        backoff = Math.min(30, backoff * 2);
        trace("in", "connect-error", { message: String(err?.message || err) });
        // 连不上就别让"等服务器说话"一直挂着：放行，走本地兜底。
        settleEntry({ ok: false, reason: "error" });
      });
  }

  let k = (e, t, n, r, i) => ((r - e) * -Math.sin(n) + (i - t) * Math.cos(n) >= 0 ? 1 : -1),
    A = (e) => {
      const last = e.snaps[e.snaps.length - 1];
      if (!last) return { gx: e.gx || 0, gz: e.gz || 0, h: e.h || 0 };
      const s = last.s;
      return e.gx === void 0 ? { gx: s[0], gz: s[1], h: s[3] } : { gx: e.gx, gz: e.gz, h: e.h };
    };

  function ee(e, t, n) {
    const r = A(e);
    e.shoveT = 0.5;
    e.shoveSide = k(r.gx, r.gz, r.h, t, n);
  }

  function j(e, t, n) {
    const r = A(e);
    const i = r.gx - t;
    const a = r.gz - n;
    const o = Math.hypot(i, a) || 1;
    e.wobbleT = 0.9;
    e.knockT = Jc;
    e.knockX = i / o;
    e.knockZ = a / o;
  }

  function M(e, t) {
    const n = _.me ? _.me.id : null;
    if (e === n || !O) return;
    const r = _.others.get(e);
    const i = _.others.get(t);
    if (t === n) {
      if (!r) { m?.(1); return; }
      const s = A(r);
      ee(r, O.gx, O.gz);
      m?.(k(O.gx, O.gz, O.heading, s.gx, s.gz));
    } else if (i) {
      const s = A(r || i);
      if (r) ee(r, A(i).gx, A(i).gz);
      j(i, s.gx, s.gz);
    }
  }

  const N = [];
  const te = new Vector4();

  function ne() {
    for (const e of N) if (!e.rider) return e;
    if (N.length >= a) return null;
    const bike = _s(t, n, r);
    bike.root.visible = false;
    e.add(bike.root);
    const slot = { bike, rider: null, who: -1 };
    N.push(slot);
    return slot;
  }

  const P = Array(15);
  function re(e, now) {
    const n = e.snaps;
    if (!n.length) return null;
    let r = n[0], i = n[0];
    for (let k2 = 0; k2 < n.length; k2++) {
      if (n[k2].t <= now && (r = n[k2]), n[k2].t >= now) { i = n[k2]; break; }
      i = n[k2];
    }
    const a = i.t - r.t;
    const o = a > 1e-4 ? clamp((now - r.t) / a, 0, 1) : 1;
    for (let k2 = 0; k2 < 15; k2++) {
      const t0 = r.s[k2], n0 = i.s[k2];
      if (k2 === 3 || k2 === 8 || k2 === 9) P[k2] = t0 + angleDiff(t0, n0) * o;
      else if (k2 === 7 || k2 === 10 || k2 === 12 || k2 === 13) P[k2] = o < 0.5 ? t0 : n0;
      else P[k2] = t0 + (n0 - t0) * o;
    }
    const s2 = Math.min(Uc, now - i.t);
    if (s2 > 0 && P[7] & 1) {
      P[0] += Math.cos(P[3]) * P[4] * s2;
      P[1] += Math.sin(P[3]) * P[4] * s2;
    }
    return P;
  }

  /**
   * 发一包输入：只有意图，没有任何坐标。
   * 服务器收到后自己跑物理算位置——这就是"服务端权威"的全部含义。
   */
  function sendInput(e, c) {
    if (!room || !input) return;
    try {
      const st = l() || {};
      c = c || EMPTY;
      const d = input.data;
      d.seq = (inputSeq = (inputSeq + 1) >>> 0);
      d.steer = clamp(Number(c.steer) || 0, -1, 1);
      d.throttle = Number(c.throttle) > 0 ? 1 : 0;
      d.brake = Number(c.brake) > 0 ? 1 : 0;
      // bit0 按住跳跃，bit1 本帧按下
      d.jump = (c.jump ? 1 : 0) | (c.jumpPressed ? 2 : 0);
      d.trick = Math.max(0, Math.min(7, Math.round(Number(c.trick) || 0)));
      d.trickPress = c.trickPressed ? 1 : 0;
      d.walk = e.walking ? 1 : 0;
      d.wings = e.wings ? 1 : 0;
      d.auto = e.auto ? 1 : 0;
      d.autoSpeed = Math.max(0, Math.min(40, Number(e.autoSpeed) || 0));
      d.world = Math.max(0, Math.min(32, Number(st.world) || 0));
      // 动作位：1 欢呼，2 摔倒，4 左手抓，8 右手抓，16 爬墙，32 振翅爬升
      d.act = +!!st.cheer | (+!!st.bail) << 1 | ((st.grab || 0) < 0 ? 4 : 0) | ((st.grab || 0) > 0 ? 8 : 0) |
        (+!!st.scramble) << 4 | (+!!st.climb) << 5;
      input.send();
      _.debug.sent++;
    } catch (err) {
      trace("out", "input-error", { message: String(err?.message || err) });
      input = null;
    }
  }

  const EMPTY = { steer: 0, throttle: 0, brake: 0, jump: false, jumpPressed: false, trick: 0, trickPressed: false };

  function sendScore() {
    if (pendingScore && room) {
      sendMsg("me", pendingScore);
    }
  }

  _.score = (name, total, carried) => {
    pendingScore = {
      name: String(name || "rider").slice(0, 16),
      total: Math.max(0, Math.round(total) || 0),
      carried: Math.max(0, Math.round(carried) || 0),
    };
    sendScore();
  };

  // 别人的名字牌
  const tagEls = new Map();
  const tagV = new Vector3();
  function tagFor(e) {
    let t0 = tagEls.get(e);
    if (t0) return t0;
    if (!tags) return null;
    const el = document.createElement("div");
    const dot = document.createElement("i");
    const span = document.createElement("span");
    el.className = "tag";
    el.append(dot, span);
    tags.appendChild(el);
    t0 = { el, txt: span, name: "", hue: -1, on: false };
    tagEls.set(e, t0);
    return t0;
  }

  function tagsUpdate(on) {
    if (!cam || !tags) return;
    const W = window.innerWidth, H = window.innerHeight;
    const bend = t.uBend.value;
    for (const [id, a2] of tagEls) {
      if (!_.others.has(id)) { a2.el.remove(); tagEls.delete(id); }
    }
    for (const [id, a2] of _.others) {
      const tag = tagFor(id);
      if (!tag) continue;
      const hide = !on || !a2.model || !a2.model.bike.root.visible;
      if (hide) {
        if (tag.on) { tag.on = false; tag.el.style.display = "none"; }
        continue;
      }
      const c = a2.model.bike.root.position;
      const dx = c.x - cam.position.x, dz = c.z - cam.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 70) {
        if (tag.on) { tag.on = false; tag.el.style.display = "none"; }
        continue;
      }
      const info = names.get(id);
      const nm = info ? info.name : "rider";
      const shown = `${tr("Teammate")} · ${nm}`;
      if (tag.name !== shown) { tag.name = shown; tag.txt.textContent = shown; }
      if (tag.hue !== a2.hue) { tag.hue = a2.hue; tag.el.style.setProperty("--hue", a2.hue); paintNeutral(tag.el, a2.tone); }
      tagV.set(c.x, c.y + 2.05 + bend * (dx * dx + dz * dz), c.z).project(cam);
      if (tagV.z < -1 || tagV.z > 1 || Math.abs(tagV.x) > 1.15 || Math.abs(tagV.y) > 1.15) {
        if (tag.on) { tag.on = false; tag.el.style.display = "none"; }
        continue;
      }
      const px = (tagV.x * 0.5 + 0.5) * W;
      const py = (-tagV.y * 0.5 + 0.5) * H;
      const sc = Math.max(0.55, Math.min(1, 12 / Math.max(dist, 1)));
      tag.on = true;
      tag.el.style.display = "";
      tag.el.style.transform = `translate(-50%,-100%) translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    }
  }

  function buildBoard() {
    const list = [];
    const state = room?.state;
    state?.players?.forEach?.((p, id) => {
      list.push({ id, name: String(p.name || "rider"), hue: p.hue, tone: Number(p.tone) || 0, stars: Number(p.total) || 0, carried: Number(p.carried) || 0 });
    });
    list.sort((a2, b2) => b2.stars - a2.stars || b2.carried - a2.carried || String(a2.id).localeCompare(String(b2.id)));
    const sig = list.map((x) => `${x.id}:${x.name}:${x.stars}`).join("|") + "#" + list.length;
    if (sig === _.board.sig) return;
    _.board = list;
    _.board.sig = sig;
    for (const row of list) names.set(row.id, row);
    for (const id of names.keys()) if (!list.some((x) => x.id === id)) names.delete(id);
    boardCb?.(list);
  }

  _.update = (dt, player, active) => {
    const now = performance.now() / 1e3;
    O = player;
    w = active;

    if (!room && w && now >= nextTry) connect();
    if (room && w && now - pingT > 3) {
      pingT = now;
      try { room.ping((ms) => { _.debug.ping = ms; }); } catch {}
    }

    // 输入泵：按服务器的固定步进频率（30 Hz）发意图。攒够一步发一包，
    // 一帧最多补两包，掉帧严重时直接丢弃积压，不会让服务器"快进"。
    //
    // 注意：画廊/剧场里也要继续发（带自动骑位 auto + autoSpeed）。
    // 否则服务器不知道你在自动骑，会按"最后一次输入"继续往前滑，
    // 等你真正上路时就差了十几米——那正是之前"位置不一致"的来源之一。
    if (room && input) {
      inputAcc += Math.min(dt, 0.1);
      const h = 1 / TICK_RATE;
      let sent = 0;
      while (inputAcc >= h && sent < 2) {
        inputAcc -= h;
        sendInput(player, w ? ctl : EMPTY);
        sent++;
      }
      if (inputAcc > h * 6) inputAcc = 0;
    } else {
      inputAcc = 0;
    }
    _.debug.active = w;

    const delay = now - Hc;
    const cand = [];

    // 把这一帧收到的补丁合成为一条插值样本
    if (room) {
      let patched = 0;
      const changed = new Set();
      for (const id of [...dirty]) {
        const rec = _.others.get(id);
        const p = room.state.players.get(id);
        dirty.delete(id);
        if (!rec || !p) continue;
        record(rec, p, now);
        changed.add(id);
        patched++;
      }
      if (patched) {
        _.debug.patches++;
        const rows = [];
        for (const id of changed) {
          const rec = _.others.get(id);
          const s = rec?.snaps[rec.snaps.length - 1];
          if (s) rows.push({ id, hue: rec.hue, ...Object.fromEntries([
            ["x", s.s[0]], ["z", s.s[1]], ["y", s.s[2]], ["heading", s.s[3]], ["speed", s.s[4]],
            ["flags", s.s[7]], ["pose", s.s[10]], ["carried", s.s[11]], ["world", s.s[12]],
          ]) });
        }
        trace("in", "state:patch", { players: rows });
      }
    }

    for (const e2 of _.others.values()) {
      // 站着不动时服务器不会发新位置；用当前值补一条心跳样本，别让名字牌 3 秒后消失
      if (room && now - e2.heardT > 0.4) {
        const p2 = room.state.players.get(e2.id);
        if (p2) record(e2, p2, now);
      }
      const last = e2.snaps[e2.snaps.length - 1];
      const stale = !last || now - e2.heardT > Gc || e2.dead || !w;
      if (stale) {
        if (e2.model) { e2.model.rider = null; e2.model.bike.root.visible = false; e2.model = null; }
        if (e2.dead) _.others.delete(e2.id);
        continue;
      }
      e2.d = Math.hypot(last.s[0] - player.gx, last.s[1] - player.gz);
      if (last.s[12] !== (Number(l().world) || 0)) {
        if (e2.model) { e2.model.rider = null; e2.model.bike.root.visible = false; e2.model = null; }
        continue;
      }
      cand.push(e2);
    }
    cand.sort((x, y2) => x.d - y2.d);
    _.dots.length = 0;
    for (const e2 of cand) {
      const last = e2.snaps[e2.snaps.length - 1];
      if (!last) continue;
      e2.dot ||= { wx: 0, wz: 0, color: cssOf(e2.hue, e2.tone) };
      e2.dot.color = cssOf(e2.hue, e2.tone);
      e2.dot.wx = e2.model ? e2.model.bike.root.position.x : warpX(last.s[0], last.s[1]);
      e2.dot.wz = e2.model ? e2.model.bike.root.position.z : warpZ(last.s[0], last.s[1]);
      _.dots.push(e2.dot);
    }

    for (let idx = a; idx < cand.length; idx++) {
      const rec = cand[idx];
      if (rec.model) { rec.model.rider = null; rec.model.bike.root.visible = false; rec.model = null; }
    }
    for (let idx = 0; idx < Math.min(a, cand.length); idx++) {
      const rec = cand[idx];
      if (!rec.model) {
        const slot = ne();
        if (!slot) break;
        slot.rider = rec;
        rec.model = slot;
        rec.smoothX = undefined;
        rec.smoothZ = undefined;
        rec.smoothY = undefined;
        rec.smoothYaw = undefined;
      }
      if (rec.model.who !== rec.id || rec.model.paint !== rec.slot) {
        rec.model.who = rec.id;
        rec.model.paint = rec.slot;
        rec.model.bike.setColors(riderColors(rec.id, rec.hue, rec.tone));
      }
      // 近处队友直接外推到“现在”，和自机使用同一个渲染时刻；
      // 不再把远端固定在 0.3 s 前，否则两边都会觉得自己比对方靠前。
      // 20 / 35 m 之间做连续过渡：硬切会让队友在跨过 20 m 时瞬间前后跳一米多，
      // 追车时正是“一卡一卡”的来源。
      const nearK = Math.min(1, Math.max(0, (rec.d - 20) / 15));
      rec.nearK = rec.nearK == null ? nearK : rec.nearK + (nearK - rec.nearK) * Math.min(1, dt * 3);
      const dly = rec.nearK >= 0.999 ? delay : now + 0.02 + (delay - (now + 0.02)) * rec.nearK;
      oe(rec, re(rec, dly), dt, player);
    }

    // 撞人 / 抢星
    const st = w && room ? l() : null;
    if (st && !st.theater) {
      const goingDown = !player.grounded && player.vy < 0;
      for (const rec of cand) {
        if (rec.d > 6 || now < (rec.bumpT || 0)) continue;
        const s2 = re(rec, delay);
        if (!s2 || s2[7] & 16) continue;
        const dist = Math.hypot(s2[0] - player.gx, s2[1] - player.gz);
        if (dist > Kc || Math.abs(s2[2] - player.y) > 2.2) continue;
        const nx = (s2[0] - player.gx) / (dist || 1);
        const nz = (s2[1] - player.gz) / (dist || 1);
        const mine = (Math.cos(player.heading) * nx + Math.sin(player.heading) * nz) * player.speed;
        const theirs = -(Math.cos(s2[3]) * nx + Math.sin(s2[3]) * nz) * s2[4];
        if (!(goingDown || (player.speed > 3.2 && mine + theirs > 3 && mine >= theirs - 0.5))) continue;
        rec.bumpT = now + 1.5;
        sendInput(player, w ? ctl : EMPTY);
        sendMsg("hit", { id: rec.id });
        j(rec, player.gx, player.gz);
        const mx = (player.gx + s2[0]) / 2, mz = (player.gz + s2[1]) / 2;
        p?.(k(player.gx, player.gz, player.heading, s2[0], s2[1]), { x: warpX(mx, mz), y: player.y + 1, z: warpZ(mx, mz) });
      }
    }

    // room 存在但 state 还没到（刚 join/刚 leave 的那一刻）是正常的，
    // 这里要挡一下：以前直接读 room.state.players.size 会抛异常，整帧就不走了。
    const state = room?.state;
    if (state?.players) {
      const n = state.players.size;
      if (n !== _.count) { _.count = n; (_.onCount || c)?.(n); }
      boardT -= dt;
      if (boardT <= 0) { boardT = 0.25; buildBoard(); }
    }

    if (N.length) n.uniforms.uDynLamp.value.copy(s(player.gx, player.gz, te));
    tagsUpdate(w);
  };

  function oe(e2, t2, n2, r2) {
    if (!t2) return;
    const [i2, a2, s2, c2, l2, u2, d2, f2, p2, m2, h2, _carried, _world, a3, f3] = t2;
    const g2 = !!(f2 & 1);
    const _2 = !!(f2 & 2);
    const vx = warpX(i2, a2);
    const vz = warpZ(i2, a2);
    const bx = Math.cos(c2), bz = Math.sin(c2);
    const dx = warpX(i2 + bx * 0.5, a2 + bz * 0.5) - vx;
    const dz = warpZ(i2 + bx * 0.5, a2 + bz * 0.5) - vz;
    const yaw = Math.atan2(dz, dx);

    e2.wheel += (l2 * n2) / Do;
    if (!_2 && g2 && l2 > 0.3) e2.crank += clamp(l2 * 0.62, 2, 9) * n2;
    if (_2 && g2) e2.stride += (l2 * n2 * (Math.PI / 2)) / Math.min(0.34, 0.2 + 0.03 * l2);
    if (f2 & 8) e2.flap += n2 * 4;

    if (_2 && !e2.park) {
      e2.park = { x: vx - (dz / Math.hypot(dx, dz)) * 0.55, y: s2, z: vz + (dx / Math.hypot(dx, dz)) * 0.55, yaw: -yaw, snap: true };
    } else if (!_2) e2.park = null;

    const bike = e2.model.bike;
    e2.gx = i2; e2.gz = a2; e2.h = c2;
    e2.shoveT = Math.max(0, (e2.shoveT || 0) - n2);
    e2.wobbleT = Math.max(0, (e2.wobbleT || 0) - n2);
    e2.knockT = Math.max(0, (e2.knockT || 0) - n2);

    const knock = e2.knockT > 0 ? 0.75 * Math.sin(Math.PI * (1 - e2.knockT / Jc)) : 0;
    bike.root.visible = true;
    // 插值已经按服务器时间轴走；这里再加一层很短的临界阻尼，专门吃掉
    // 补丁到达抖动和离散转向。阈值只用于传送/重生/跨 warp，不会误判正常骑行。
    // 补丁现在是 64 Hz（15.6 ms 一个样本），阻尼时间常数从 83 ms 收到 50 ms：
    // 再慢就会明显"队友慢半拍"，再快则会把 16 ms 的抖动直接抖到画面上。
    const ease = 1 - Math.exp(-Math.min(n2, 0.12) * 20);
    if (
      e2.smoothX === undefined ||
      Math.abs(vx - e2.smoothX) > 30 ||
      Math.abs(vz - e2.smoothZ) > 30
    ) {
      e2.smoothX = vx;
      e2.smoothZ = vz;
      e2.smoothY = s2;
      e2.smoothYaw = -yaw;
    } else {
      e2.smoothX += (vx - e2.smoothX) * ease;
      e2.smoothZ += (vz - e2.smoothZ) * ease;
      e2.smoothY += (s2 - e2.smoothY) * ease;
      e2.smoothYaw += angleDiff(e2.smoothYaw, -yaw) * Math.min(1, n2 * 45);
    }
    bike.root.position.set(e2.smoothX + (e2.knockX || 0) * knock, e2.smoothY, e2.smoothZ + (e2.knockZ || 0) * knock);
    bike.root.rotation.y = e2.smoothYaw;

    const grab = a3 & 4 ? -1 : a3 & 8 ? 1 : e2.shoveT > 0 ? e2.shoveSide : 0;
    const ground = o(i2, a2);
    bike.pose({
      wheel: e2.wheel, crank: e2.crank, steer: u2, lean: d2, pitch: 0, bob: 0,
      air: +!g2, speed: Math.abs(l2), dt: n2,
      wings: f2 & 4 ? 1 : 0, flying: !!(f2 & 8), flap: f3 || e2.flap,
      spin: p2, flip: m2, trickPose: h2,
      cheer: !!(a3 & 1), bail: e2.wobbleT > 0 || !!(a3 & 2),
      grab,
      scramble: !!(a3 & 16), climb: !!(a3 & 32),
      walk: _2, stride: e2.stride, park: e2.park,
    });
    if (e2.park) e2.park.snap = false;
    bike.shadow.position.y = g2 ? 0.03 : -(s2 - ground) + 0.03;
  }

  _.onOrb = (fn) => { orbCb = typeof fn === "function" ? fn : null; };

  /** 服务器换季 / 跨过 500 时的广播：{ crop, stage, pool, cleared }。 */
  _.onPhase = (fn) => { phaseCb = typeof fn === "function" ? fn : null; };

  /**
   * 自己的位姿以本地物理为准，服务器那份只用来做兜底（跑偏 1.2 m 以上慢漂移、
   * 被传送时硬对齐）。2026-12 实测：旧版每帧对账会让 57% 的帧都挪 0.8 cm，
   * 在每帧位移上叠出 32 Hz 的方波，观感就是"网络延迟式的一顿一顿"。
   *
   * 朝向以前也要对账：位置服务器算、转向本地积分，两边 dt 不同会漂到 180°，
   * 出现倒骑。现在位置和朝向都归本地，这条问题自然消失。
   */
  // 默认：本地物理说了算，服务器只做极端兜底。按 F8 可切回"每帧对账"做对照。
  _.trustLocal = true;
  _.reconcile = (player, dt = 0.016) => {
    const p = room?.state?.players?.get?.(room.sessionId);
    if (!p || Number(p.world) !== Number((l().world || 0))) return;
    const age = clamp((Date.now() - Number(p.at || 0)) / 1e3, 0, 0.35);
    const srvH = Number(p.heading) || 0;
    const srvS = Math.abs(Number(p.speed) || 0);
    const ax = Number(p.x) + Math.cos(srvH) * srvS * age;
    const az = Number(p.z) + Math.sin(srvH) * srvS * age;
    const step = Math.min(dt, 0.1);
    const dx = ax - player.gx;
    const dz = az - player.gz;
    const err = Math.hypot(dx, dz);

    // 被传送（换世界 / 复活 / 掉线十几秒）才是硬对齐唯一该出现的地方。
    if (_.joinSnap || err > 25) {
      _.joinSnap = false;
      player.gx = ax;
      player.gz = az;
      player.heading = srvH;
      player.speed = srvS;
      player.vy = 0;
      player.grounded = true;
      player.syncWorld();
      return;
    }

    // 平时位置/朝向/速度全信本地物理；只有真跑偏超过 1.2 m，才用 0.35 m/s 的慢漂移
    // 拉回来（一帧最多 6 mm）。实测旧逻辑 57% 的帧都在挪 0.8 cm，单帧看着小，
    // 但每秒 32 次挪动会在每帧位移上叠出一层方波——那就是"网络延迟式一顿一顿"。
    if (_.trustLocal) {
      if (err > 1.2) {
        const pull = Math.min(err - 1.2, 0.35 * step);
        player.gx += (dx / err) * pull;
        player.gz += (dz / err) * pull;
        player.syncWorld();
      }
      return;
    }
    let moved = false;

    // 朝向：一律用"限速追"的方式吸附，不再一超阈值就直接对齐服务器——
    // 那一帧玩家看到的是车头"啪"地跳一下，和网络延迟一个观感。
    const dh = angleDiff(player.heading, srvH);
    if (Math.abs(dh) > 0.002) {
      const maxTurn = step * (Math.abs(dh) > 0.35 ? 9 : 14); // rad/s 上限
      player.heading += Math.sign(dh) * Math.min(Math.abs(dh), maxTurn);
      moved = true;
    }
    // 速度：同样限速追，避免本地油门预测被服务器一把拽回去。
    const dv = srvS - Math.abs(player.speed);
    if (Math.abs(dv) > 0.05) {
      const capped = Math.sign(dv) * Math.min(Math.abs(dv), step * 12);
      player.speed = (player.speed < 0 ? -1 : 1) * (Math.abs(player.speed) + capped);
      moved = true;
    }

    // 位置：小误差平滑吸附；中等误差限速追。真被传送的情况上面已经处理。
    if (err > 0.08) {
      const k = 1 - Math.exp(-Math.min(dt, 0.1) * 5);
      let sx = dx * k;
      let sz = dz * k;
      // 每帧修正量不超过"本帧该跑距离"的 0.6 倍：追上服务器但不改变玩家读到的速度感。
      const cap = Math.max(0.12, srvS * Math.min(dt, 0.1) * 0.6);
      const mag = Math.hypot(sx, sz);
      if (mag > cap) {
        sx = (sx / mag) * cap;
        sz = (sz / mag) * cap;
      }
      player.gx += sx;
      player.gz += sz;
      moved = true;
    }
    if (moved) player.syncWorld();
  };

  /** 最近的另一名玩家，用于 HUD 显示队友真实相对位置。 */
  _.matePose = () => {
    const state = room?.state;
    const me = state?.players?.get?.(room.sessionId);
    if (!me) return null;
    let best = null;
    state.players.forEach((p, id) => {
      if (id === room.sessionId) return;
      const dx = Number(p.x) - Number(me.x);
      const dz = Number(p.z) - Number(me.z);
      const dist = Math.hypot(dx, dz);
      if (!best || dist < best.dist) {
        best = { id, name: p.name || "rider", hue: p.hue, tone: Number(p.tone) || 0, dx, dz, dist };
      }
    });
    return best;
  };

  /** 自己在本房间里的服务端权威位置（出生点由服务器记录）。 */
  _.selfPose = () => {
    const p = room?.state?.players?.get?.(room.sessionId);
    if (!p) return null;
    return { x: p.x, z: p.z, y: p.y, heading: p.heading, speed: p.speed, flags: p.flags, world: p.world, at: p.at };
  };

  /**
   * 主循环每帧把原始操作塞进来（键盘/手柄的意图对象）。
   * 服务器只需要这一份意图，位置不需要也不接受。
   */
  _.ctl = (obj) => { ctl = obj || null; };

  /** 房间共享时基：世界、NPC 行走和光球呼吸都从同一个起点开始。 */
  _.netTime = () => {
    const started = Number(room?.state?.startedAt) || 0;
    return started ? Math.max(0, (Date.now() - started) / 1e3) : null;
  };

  _.claimOrb = (key, meta = {}) => {
    if (!room || !w || typeof key !== "string" || !key) return false;
    const payload = {
      key: key.slice(0, 96),
      gx: Number(meta.gx) || 0,
      gz: Number(meta.gz) || 0,
      y: Number(meta.y) || 0,
    };
    return sendMsg("orb", payload);
  };

  _.say = (text) => {
    text = String(text).slice(0, 200);
    if (room && O) sendMsg("say", { text });
    else pendingSay = { text };
    return true;
  };

  _.where = (id, target) => {
    const rec = _.others.get(id);
    if (!rec || !rec.snaps.length) return null;
    if (rec.model && rec.model.bike.root.visible) {
      const p = rec.model.bike.root.position;
      return target.set(p.x, p.y + 2.25, p.z);
    }
    const s2 = rec.snaps[rec.snaps.length - 1].s;
    return target.set(warpX(s2[0], s2[1]), s2[2] + 2.25, warpZ(s2[0], s2[1]));
  };

  /** 进房前可以临时改名字（加入房间面板里填的名字优先于档案名）。 */
  _.setName = (value) => {
    const s = String(value ?? "").replace(/[\u0000-\u001f\u007f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 16);
    if (s) myName = s;
    return myName;
  };

  _.start = (opts = {}) => {
    // 新的进场：把上一局的结论清掉，重新等服务器回执
    readyDone = null;
    readySettle = [];
    const entry = armEntry();
    join = {
      mode: opts.mode || "create",
      // 「公开」关掉＝同一台服务器上的私密房（不上列表、上限 1 人），端口不换。
      public: opts.public !== false,
      title: String(opts.title || "").replace(/\s+/g, " ").trim().slice(0, 24) || null,
      endpoint: opts.endpoint || null,
      roomId: opts.roomId || null,
      code: opts.code || null,
      hue: Number.isFinite(Number(opts.hue)) ? Number(opts.hue) : null,
      tone: Number.isFinite(Number(opts.tone)) ? Number(opts.tone) : null,
      slot: slotOf(opts.slot) >= 0 ? slotOf(opts.slot) : null,
    };
    _.mode = join.mode;
    _.roomCode = "";
    _.roomMeta = null;
    roomSig = "";
    joinEnabled = true;
    disconnectNotified = false;
    nextTry = 0;
    backoff = 1;
    if (room) {
      const old = room;
      room = null;
      try { old.leave(); } catch {}
    }
    _.on = false;

    // 立刻连，不等 update() 第一次带 active 进来：
    // 车要等服务器说"你是什么颜色、站哪"才出现，而入场动画（dive）阶段
    // 之前是不会驱动 update() 的，等下去只会等到超时兜底。
    connect();
    return entry;
  };

  _.close = () => {
    joinEnabled = false;
    w = false;
    if (room) {
      try { room.leave(); } catch {}
      room = null;
    }
    roomSig = "";
    _.roomCode = "";
    _.roomMeta = null;
    _.on = false;
    _.debug.connected = false;
  };

  return _;
}

var rl = 6.5,
  il = 10;

function al({ box: e, layer: t, camera: n, shared: r, where: i, send: a, onOpen: o, onMute: s }) {
  let c = e.querySelector(`input`),
    l = new Map(),
    u = new Set(),
    d = new Vector3(),
    f = { open: !1, muted: u },
    p = c.placeholder,
    m = null;
  f.show = (t, n = null) => {
    t && ((m = n), (c.placeholder = n?.hint || p)),
      (f.aside = t && !!n),
      f.open !== t &&
        ((f.open = t),
        e.classList.toggle(`on`, t),
        t ? ((c.value = ``), c.focus({ preventScroll: !0 })) : c.blur(),
        o?.(t));
  };
  for (let e of [`keydown`, `keyup`, `keypress`])
    c.addEventListener(e, (t) => {
      t.stopPropagation(), e === `keydown` && t.key === `Escape` && (t.preventDefault(), f.show(!1));
    });
  return (
    e.addEventListener(`submit`, (e) => {
      e.preventDefault();
      let t = c.value.trim();
      t && (m?.send || a)(t), f.show(!1);
    }),
    c.addEventListener(`blur`, () => {
      f.open && f.show(!1);
    }),
    (f.heard = (e, n, r, i = !1, a = {}) => {
      if (u.has(e)) return;
      let o = l.get(e);
      if (r === null) o && (o.el.remove(), l.delete(e));
      else {
        if (((i ||= !!a.plain), !o)) {
          if (l.size >= il) {
            let [e, t] = l.entries().next().value;
            t.el.remove(), l.delete(e);
          }
          let n = document.createElement(`button`);
          (n.type = `button`),
            (n.className = `bubble`),
            i
              ? n.classList.add(`mine`)
              : ((n.title = `Click to stop hearing this rider`),
                n.addEventListener(`click`, () => {
                  u.add(e), n.remove(), l.delete(e), s?.();
                })),
            t.appendChild(n),
            paintNeutral(n, a?.tone), // 纯白/纯黑骑手的气泡描边也跟着变灰
            (o = { el: n, t: 0 }),
            l.set(e, o);
        }
        if (o.el.textContent !== r) {
          o.el.textContent = r;
          let e = o.el.style.transform;
          (o.el.style.transform = `none`), (o.el.style.width = ``);
          let t = document.createRange();
          t.selectNodeContents(o.el);
          let n = t.getBoundingClientRect().width,
            i = getComputedStyle(o.el);
          n > 0 &&
            (o.el.style.width = `${Math.ceil(n + parseFloat(i.paddingLeft) + parseFloat(i.paddingRight)) + 1}px`),
            (o.el.style.transform = e);
        }
        o.el.style.setProperty(`--hue`, n),
          o.el.classList.remove(`going`),
          o.el.classList.toggle(`waiting`, !!a.wait),
          (o.kept = !!a.plain && !a.passing),
          (o.t = a.hold || rl);
      }
    }),
    (f.refused = () => {}),
    (f.update = (e, t, a) => {
      for (let [o, s] of l) {
        if (((s.t -= e), s.t <= 0)) {
          s.el.remove(), l.delete(o);
          continue;
        }
        s.t < 0.6 && s.el.classList.add(`going`);
        let c = i(o, d);
        if (!c) {
          s.el.style.display = `none`;
          continue;
        }
        let u = c.x - n.position.x,
          f2 = c.z - n.position.z;
        c.y += r.uBend.value * (u * u + f2 * f2);
        let p2 = Math.hypot(u, f2);
        if ((c.project(n), (c.z > 1 || c.z < -1 || Math.abs(c.x) > 1.1 || Math.abs(c.y) > 1.1) && !s.kept)) {
          s.el.style.display = `none`;
          continue;
        }
        s.el.style.display = ``;
        let m2 = (c.x * 0.5 + 0.5) * t,
          h2 = (-c.y * 0.5 + 0.5) * a,
          g2 = Math.max(0.62, Math.min(1, 14 / Math.max(p2, 1)));
        s.kept &&
          ((c.z > 1 || c.z < -1) && ((m2 = t / 2), (h2 = a * 0.34)),
          (m2 = Math.max(150, Math.min(t - 150, m2))),
          (h2 = Math.max(96, Math.min(a * 0.72, h2))),
          (g2 = Math.max(g2, 0.9))),
          (s.el.style.transform = `translate(-50%, -100%) translate(${m2.toFixed(1)}px, ${h2.toFixed(1)}px) scale(${g2.toFixed(3)})`);
      }
    }),
    (f.clear = () => {
      for (let e of l.values()) e.el.remove();
      l.clear();
    }),
    f
  );
}

var ol = 6.5,
  sl = 16,
  cl = 12,
  ll = 17,
  ul = 8,
  dl = 2.5,
  fl = 0.6,
  pl = 11,
  ml = `/hails`,
  hl = 30,
  gl = {
    postman: `the postman`,
    waiter: `the waiter`,
    patron: `the café keeper`,
    painter: `the painter`,
    zouave: `a soldier`,
    gent: `a gentleman`,
    lady: `a lady`,
    arlesienne: `a lady of Arles`,
    worker: `a workman`,
  },
  _l = { lamplighting: `the lamplighter`, fiddling: `the fiddler`, selling: `a market seller` },
  vl = (e) => _l[e.doing] || gl[e.kind] || `someone`;

export { nl, rl, il, al, ol, sl, cl, ll, ul, dl, fl, pl, ml, hl, gl, _l, vl };
