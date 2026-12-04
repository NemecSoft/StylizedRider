/**
 * Windows 上 Node 的定时器会被系统 15.625 ms 的粒度量化。
 * 这个脚本量一下：给定 ms，setInterval 实际跑成多少 Hz。
 * 用法：node scripts/probe-timers.mjs
 */
const INTERVALS = [16.6667, 20, 25, 30, 31.25, 33.3333, 40, 50, 62.5];

for (const ms of INTERVALS) {
  await new Promise((resolve) => {
    let n = 0;
    const t0 = performance.now();
    const id = setInterval(() => n++, ms);
    setTimeout(() => {
      clearInterval(id);
      const secs = (performance.now() - t0) / 1000;
      console.log(
        `setInterval(${ms} ms) → 实测 ${(1000 / (secs / n)).toFixed(1)} ms / ${(n / secs).toFixed(1)} Hz`,
      );
      resolve();
    }, 2500);
  });
}
process.exit(0);
