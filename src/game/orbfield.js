/**
 * game/orbfield —— 全世界共享的作物场（白天向日葵 / 夜晚光球）。
 *
 * 规则（联机必须一致）：
 *   1. 每株作物的位置只由它所在的街道格子 (i, j) 决定，与玩家自己的位置、朝向、
 *      目标、第几趟任务统统无关。因此两个客户端算出来的数量与坐标完全相同。
 *   2. 每株有稳定的 key（`s:格i:格j:边:k` 向日葵 / `o:…` 光球）。谁先摘到由服务器
 *      按 key 仲裁，其余客户端收到 orbTaken 后立刻把它从画面里去掉。
 *   3. 两种作物**位置完全重合**，只是 key 前缀和高度不同：白天长向日葵、夜里长光球，
 *      服务器换季时只把刚结束那种的 key 清掉。
 *
 * 为什么不再用“沿个人路线撒球”的做法：那条路线是从“我的位置 → 我的目标”临时算的，
 * 两个人路线不同，球的位置自然不同，联机时就会出现“你这边有、我这边没有”。
 *
 * 街道几何全部来自 world/kitlib：
 *   streetX(i) —— 第 i 条纵街的 x 坐标；
 *   streetZ(j) —— 第 j 条横街的 z 坐标；
 *   groundY(x, z) —— 该点地面高度。
 * 三者都是纯函数，所有客户端一致。
 */

import { hash3, seededRandom } from "../lib/mathx.js";
import { $ as cellOfX, at as streetX, it as cellOfZ, nt as groundY, ot as streetZ } from "../world/kitlib.js";

const SEED = 4417;
const FIELD = new Map();

/** 一条街段上铺几株：约每 11 米一株，最少 3 株。 */
function stride(len) {
  return Math.max(3, Math.round(len / 11));
}

/**
 * kind：'s' 向日葵（立在路面上，花盘高度 1.25 米）/ 'o' 光球（飘在 1.12 米，
 * 两成吊在 2.95 米得跳起来才够得着，给跳跃一点用处）。
 */
function place(out, i, j, axis, k, x, z, rnd, kind) {
  const air = rnd() < 0.22;
  out.push({
    key: `${kind}:${i}:${j}:${axis}:${k}`,
    gx: x,
    gz: z,
    y: groundY(x, z) + (kind === "s" ? 1.25 : air ? 2.95 : 1.12),
    air: kind === "o" && air,
    taken: false,
    phase: rnd() * 6.283,
  });
}

/**
 * 第 (i, j) 格里的作物。kind = 'o' 光球 / 's' 向日葵。
 *
 * 只铺两条边：南边（z = streetZ(j)）与西边（x = streetX(i)）。
 * 每段街只属于一个格子，这样不会出现同一位置生成两株。
 */
export function cellItems(i, j, kind = "o") {
  const id = `${kind}:${i}:${j}`;
  const hit = FIELD.get(id);
  if (hit) return hit;

  const rnd = seededRandom(hash3(i, j, SEED));
  const out = [];

  // 南侧横街：x ∈ [streetX(i), streetX(i+1)]，z = streetZ(j)
  {
    const x0 = streetX(i);
    const x1 = streetX(i + 1);
    const z = streetZ(j);
    const len = x1 - x0;
    if (len > 10) {
      const n = stride(len);
      for (let k = 0; k < n; k++) {
        const t = 0.16 + ((k + 0.5) / n) * 0.68;
        place(out, i, j, "s", k, x0 + len * t, z + (rnd() * 2 - 1) * 1.15, rnd, kind);
      }
    }
  }

  // 西侧纵街：z ∈ [streetZ(j), streetZ(j+1)]，x = streetX(i)
  {
    const z0 = streetZ(j);
    const z1 = streetZ(j + 1);
    const x = streetX(i);
    const len = z1 - z0;
    if (len > 10) {
      const n = stride(len);
      for (let k = 0; k < n; k++) {
        const t = 0.16 + ((k + 0.5) / n) * 0.68;
        place(out, i, j, "w", k, x + (rnd() * 2 - 1) * 1.15, z0 + len * t, rnd, kind);
      }
    }
  }

  FIELD.set(id, out);
  if (FIELD.size > 1200) FIELD.clear();
  return out;
}

/** 旧名字：光球场。 */
export function cellOrbs(i, j) {
  return cellItems(i, j, "o");
}

/**
 * 换季时调用：把某一种作物的「已被摘走」标记全部清掉。
 * 服务器那边同时清了 key，所以下一轮它长出来时是满地都是。
 */
export function resetTaken(kind) {
  const prefix = `${kind}:`;
  for (const [id, list] of FIELD) {
    if (!id.startsWith(prefix)) continue;
    for (const it of list) it.taken = false;
  }
}

/** 给主循环用：以世界坐标为中心取附近几格的光球。 */
export function orbsAround(x, z, radius = 2, out = []) {
  const ci = cellOfX(x);
  const cj = cellOfZ(z);
  for (let i = ci - radius; i <= ci + radius; i++)
    for (let j = cj - radius; j <= cj + radius; j++) {
      const list = cellItems(i, j, "o");
      for (let k = 0; k < list.length; k++) out.push(list[k]);
    }
  return out;
}
