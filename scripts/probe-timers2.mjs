/**
 * 专门量 15.625 ms（Windows 粒度一格）在 Node 里跑成多少。
 * 64 Hz 的步长就是这个数，能不能上 64 取决于它。
 */
for (const ms of [15.625, 15, 16, 14]) {
  await new Promise((resolve) => {
    let n = 0;
    const t0 = performance.now();
    const id = setInterval(() => n++, ms);
    setTimeout(() => {
      clearInterval(id);
      const secs = (performance.now() - t0) / 1000;
      console.log(`setInterval(${ms}) → ${(secs / n * 1000).toFixed(2)} ms / ${(n / secs).toFixed(1)} Hz`);
      resolve();
    }, 3000);
  });
}
process.exit(0);
