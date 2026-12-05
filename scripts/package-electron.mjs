// 打包成"双击就能玩"的绿色目录：Electron 自带 Chromium，不依赖系统 WebView2。
//   node scripts/package-electron.mjs
// 产物：dist-electron/StarryNightrider-win32-x64/StarryNightrider.exe
import fs from "fs";
import path from "path";
import { pathToFileURL } from "url";
import { fileURLToPath } from "url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appDir = path.join(root, "desktop", "electron");
const serverSrc = path.join(root, "dist", "Nightrider.exe");
const gameDir = path.join(appDir, "game");
const outDir = path.join(root, "dist-electron");

// packager 装在 desktop/electron 下，脚本在 scripts 下，按绝对路径导入
const packagerMod = await import(
  pathToFileURL(path.join(appDir, "node_modules", "@electron", "packager", "dist", "index.js")).href
);
const packager = packagerMod.default ?? packagerMod.packager;

if (!fs.existsSync(serverSrc)) throw new Error("先跑 node scripts/build-exe.mjs 生成 dist/Nightrider.exe");
fs.rmSync(gameDir, { recursive: true, force: true });
fs.mkdirSync(gameDir, { recursive: true });
fs.copyFileSync(serverSrc, path.join(gameDir, "Nightrider.exe"));
// 服务端要用的静态资源已经在 SEA 里；这里只补一个空的 data 目录，避免首次启动权限问题
fs.mkdirSync(path.join(gameDir, "data"), { recursive: true });

const [appPath] = await packager({
  dir: appDir,
  out: outDir,
  name: "StarryNightrider",
  platform: "win32",
  arch: "x64",
  overwrite: true,
  prune: true,
  asar: true,
  icon: path.join(root, "desktop", "NightriderGui", "app.ico"),
  appVersion: JSON.parse(fs.readFileSync(path.join(appDir, "package.json"), "utf8")).version,
  ignore: [/^\/game\//, /^\/node_modules\/(\.cache|@electron\/packager|@electron\/get)/],
  extraResource: [gameDir],
});

console.log("packaged →", appPath);
const exe = path.join(appPath, "StarryNightrider.exe");
console.log("exe exists:", fs.existsSync(exe), fs.existsSync(exe) ? (fs.statSync(exe).size / 1048576).toFixed(1) + " MB" : "");
