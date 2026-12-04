/**
 * 开发入口：node serve.mjs [--open] [--find] [port]
 * 打包后的 Nightrider.exe 使用同一个 main()，只是默认会打开浏览器。
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { main } from "./server/main.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
main({ defaultOpen: process.argv.includes("--open"), root }).catch((err) => {
  console.error("server failed:", err);
  process.exitCode = 1;
});
