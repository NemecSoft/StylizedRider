/**
 * render/camera —— 相机跟随（第三人称）。
 *
 * 只管一件事：**每帧算出相机该在哪、看哪、多大的 FOV、偏多少度**。
 * 它是纯数据计算，不碰 three 的 Camera 对象；主循环把算出来的
 * `pos / target / fov / roll / shake` 抄给 `PerspectiveCamera`。
 *
 * 三种用法：
 *   - 跟骑（默认）：位置和朝向都做指数阻尼，所以转弯时镜头会"甩"一下、慢半拍才跟上。
 *   - 过场推镜：`snap()` 瞬间贴到骑手背后，之后靠 update 的阻尼自然过渡。
 *   - 落座（café 那关）：不跟随，只让玩家拖拽转头，这时代码不走 update 的跟骑分支。
 *
 * 两个必须知道的设计：
 *
 * 1. **相机会主动躲墙**。`probe()` 从骑手往相机方向分 8 段往下打射线，
 *    一旦撞到地面/墙就把相机拉到撞点之前，再试 3 个抬升量（2.6 / 5.2 / 8.5 米）
 *    看能不能抬过去。所以窄巷里镜头会突然靠近、上抬，那是设计好的，不是抖。
 *
 * 2. **世界是弯的（bend 3e-4）**，所以相机位置不能直接取 y：
 *    `pos.x/pos.z` 要再过一次 `warpX/warpZ` 才对齐到弯曲后的世界坐标，
 *    否则远处地面会顶到镜头上。
 *
 * 依赖：`lib/mathx`（角度阻尼 / smoothstep）、`lib/warp`（弯曲世界）、
 *       `world/kitlib` 的 `q`（射线查询，这里叫 castRay）。
 *
 * 来源：dump/assets/index-BvCXEYIL.js 第 17575–17660 行（已把 three 的压缩名还原）。
 *       注意：拆分时这个类和 `Rs` 一起被错归到 ride/physics.js 里了（它们共处一条
 *       `var ..., Rs = {...}, zs = class {...}` 语句，语句起始行落在 physics 区间内），
 *       后来手工搬回本文件——功能没变，只是文件名对不上内容，属于规范化修正。
 */

import { angleDiff, damp, smoothstep } from "../lib/mathx.js";
import { warpX, warpZ } from "../lib/warp.js";
import { q as castRay } from "../world/kitlib.js";

/**
 * 射线查询的结果容器。
 * 复用同一个对象（kitlib 的 castRay 是「写进你给的 out 对象」的风格），
 * 每帧几十次查询也零分配。原作里叫 `Rs`。
 */
const HIT = { floor: 0, blocked: false, roof: false };

export class CameraRig {
  constructor() {
    /** 已经阻尼过的水平朝向（弧度）。起始朝 -Z（朝屏幕里）。 */
    this.yaw = -Math.PI / 2;
    /** 当前"离骑手多远"的比例，1 = 完整距离。躲墙时会被压小。 */
    this.frac = 1;
    /** 躲墙时额外抬高的米数。 */
    this.lift = 0;
    /** 相机世界高度（已阻尼）。 */
    this.y = 0;
    /** 相机世界坐标（已过 warp）。 */
    this.pos = { x: 0, y: 0, z: 0 };
    /** 视线落点（骑手前方一点，已过 warp）。 */
    this.target = { x: 0, y: 0, z: 0 };
    /** 垂直视野角。随速度和腾空变化——快的时候更广，有速度感。 */
    this.fov = 70;
    /** 镜头抖动强度，落地时给一个脉冲然后衰减到 0。 */
    this.shake = 0;
    /** 侧倾（弧度）。转弯时跟着骑手压弯，飞出世界时转成横向滚动。 */
    this.roll = 0;
    /** 自己的时钟，只用来算抖动的正弦相位。 */
    this.clock = 0;
    // this.air 故意不在这里初始化：原来就是靠 `this.air || 0` 兜的，
    // 第一帧的值必须能被 damp 从 0 拉起来，写死 0 反而多一步。
  }

  /** 瞬间贴到骑手背后（过场、重生、切关用），不产生阻尼过程。 */
  snap(bike) {
    this.yaw = bike.heading;
    this.frac = 1;
    this.lift = 0;
    // 置 undefined 而不是 0：update 里用 `=== undefined` 判断"第一次"，直接取目标距离不插值。
    this.dist = undefined;
    this.y = bike.y + 1.6;
    this.update(0.016, bike, { lookYaw: 0, lookPitch: 0 });
  }

  /**
   * @param {number} dt      帧间隔（秒）
   * @param {object} bike    骑手状态：gx/gz（弯曲前的地面坐标）、y、heading、speed、
   *                         grounded、flying、hyperK、walking、onRoof、lean、groundAt()
   * @param {object} look    { lookYaw, lookPitch, zoom } —— 玩家拖拽出来的视角偏移
   */
  update(dt, bike, look) {
    // ── 1. 朝向：缓半拍跟上车头。3.4 是阻尼速度，越大跟得越紧。
    this.yaw += angleDiff(this.yaw, bike.heading) * Math.min(1, 3.4 * dt);
    const yawLook = this.yaw + look.lookYaw;

    // ── 2. 该拉多远：越快越远；腾空时按离地高度额外拉远。
    const speedT = smoothstep(6, 16, bike.speed); // 6 m/s 起拉、16 m/s 拉满
    const airHeight = bike.grounded ? 0 : Math.max(0, bike.y - bike.groundAt(bike.gx, bike.gz));
    const airTarget = bike.flying
      ? Math.min(1, 0.35 + airHeight / 25) // 飞行关（乌鸦关）保底 0.35，飞越高拉越远
      : bike.grounded
        ? 0
        : 0.55 * smoothstep(2.5, 9, airHeight); // 普通跳跃只给一半效果
    this.air = damp(this.air || 0, airTarget, 2.5, dt);

    const hyperK = bike.hyperK || 0; // 冲刺/超速的 0–1 强度
    const zoom = look.zoom || 1; // 玩家缩放（1 = 默认）
    const distTarget = (4.9 + 1.3 * speedT + 5.5 * this.air - 1.7 * hyperK) * zoom * (bike.walking ? 0.74 : 1);
    this.dist = this.dist === undefined ? distTarget : damp(this.dist, distTarget, 6, dt);
    const dist = this.dist;

    // 相机比骑手高多少：默认 2.45 米，站屋顶 3 米，腾空再抬 2.6 米；俯仰角再叠一点。
    const camH =
      ((bike.onRoof ? 3 : 2.45) + 2.6 * this.air - 0.32 * hyperK) * (0.45 + 0.55 * zoom) +
      Math.sin(look.lookPitch) * dist;

    // ── 3. 理想机位：骑手背后 dist 米、上方 camH 米。
    const cosYaw = Math.cos(yawLook);
    const sinYaw = Math.sin(yawLook);
    const bikeGX = bike.gx;
    const bikeGZ = bike.gz;
    const eyeY = bike.y + 1.35; // 瞄准起点取骑手胸口，不是脚底
    const offX = -cosYaw * dist;
    const offZ = -sinYaw * dist;
    const wantY = camH - 1.35;

    // ── 4. 躲墙：从骑手往相机方向分 8 段往下探，返回"能退到多远"的比例。
    const probe = (lift) => {
      for (let step = 2; step <= 9; step++) {
        const f = step / 9;
        const y = eyeY + (wantY + lift) * f;
        castRay(bikeGX + offX * f, bikeGZ + offZ * f, y - 0.45, 0, HIT);
        if (HIT.blocked || HIT.floor > y - 0.4) return (step - 1) / 9;
      }
      return 1;
    };

    let lift = 0;
    let frac = probe(0);
    if (frac < 0.8) {
      // 贴着墙时，试着抬到 2.6 / 5.2 / 8.5 米，能抬过去就抬（收效不明显就不动）。
      for (const candidate of [2.6, 5.2, 8.5]) {
        const f = probe(candidate);
        if (f > frac + 0.15) {
          frac = f;
          lift = candidate;
        }
        if (f >= 0.8) break;
      }
    }
    frac = Math.max(frac, 0.25); // 最少退到 25%，否则镜头糊在骑手脸上

    // 抬高用不对称阻尼：往上抬要快（6），往回落要慢（1.4），避免镜头上下抽。
    this.lift = damp(this.lift || 0, lift, lift > (this.lift || 0) ? 6 : 1.4, dt);
    // 拉近拉远也不对称：变近快（14）防穿帮，变远慢（2.2）更顺。
    this.frac = frac < this.frac ? damp(this.frac, frac, 14, dt) : damp(this.frac, frac, 2.2, dt);

    // ── 5. 落定相机世界位置。
    const f2 = this.frac;
    const probeGX = bikeGX + offX * f2;
    const probeGZ = bikeGZ + offZ * f2;
    // (1 - f2) * 1.6：被压近时补一点高度，免得钻进骑手身体里。
    let camWorldY = eyeY + (wantY + this.lift) * f2 + (1 - f2) * 1.6;
    castRay(probeGX, probeGZ, camWorldY, 0.2, HIT);
    camWorldY = Math.max(camWorldY, HIT.floor + 0.7); // 永远不低于地面 0.7 米

    this.y = damp(this.y, camWorldY, 7, dt);
    this.shake = damp(this.shake, 0, 6, dt);
    this.pos.x = warpX(probeGX, probeGZ); // 弯曲世界：算完再 warp
    this.pos.z = warpZ(probeGX, probeGZ);
    this.clock += dt;
    this.pos.y = this.y + this.shake * 0.12 * Math.sin(this.clock * 45);

    // ── 6. 看哪：骑手前方 3.6 米，按俯仰角上下偏，腾空时往下压一点。
    const lookAhead = 3.6;
    const lookGX = bike.gx + Math.cos(yawLook) * lookAhead;
    const lookGZ = bike.gz + Math.sin(yawLook) * lookAhead;
    this.target.x = warpX(lookGX, lookGZ);
    this.target.z = warpZ(lookGX, lookGZ);
    this.target.y = bike.y + 1.7 - Math.sin(look.lookPitch) * 2 - this.lift * 0.22 - this.air * 1.9;

    // ── 7. 镜头语言：越快视野越广；压弯时跟着侧倾。
    this.fov = 72 + 12 * speedT + 5 * this.air + 15 * hyperK;
    this.roll = damp(this.roll, -bike.lean * (0.18 + 0.4 * hyperK) * (bike.grounded ? 1 : 0.3), 5, dt);
  }
}
