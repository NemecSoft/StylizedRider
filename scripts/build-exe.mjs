/**
 * 打包 Windows 绿色版 exe。
 *
 * 原理：Node 22 的 Single Executable Application（SEA）。
 *   1. esbuild 把整个服务器（Colyseus + express + 发现 + 静态资源服务）打成 dist/server.cjs
 *   2. 把网页资源（index.html、src、vendor、worlds、hails、图片）作为 SEA assets 嵌进去
 *   3. 复制 node.exe，用 postject 把 blob 注进去
 *
 * 产物：dist/Nightrider.exe（单文件，约 100 MB；双击启动并打开浏览器）
 * 数据：exe 同目录的 data/leaderboard.json
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, "dist");
const ENTRY = path.join(ROOT, "server", "sea-entry.mjs");
const BUNDLE = path.join(DIST, "server.cjs");
const BLOB = path.join(DIST, "sea.blob");
const EXE = path.join(DIST, "Nightrider.exe");

// shared/ 必须一起打包：前端要拿 shared/tick.mjs，服务端要拿 shared/bikeInput.mjs。
const DIRS = ["css", "src", "vendor", "worlds", "hails", "assets", "shared"];
const FILE_RE = /\.(html?|js|mjs|css|json|webmanifest|webp|png|jpe?g|svg|ico|mp3|woff2?|txt)$/i;

function walk(relDir, out) {
  const absDir = path.join(ROOT, relDir);
  if (!fs.existsSync(absDir)) return;
  for (const name of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = path.posix.join(relDir.split(path.sep).join("/"), name.name);
    if (name.isDirectory()) walk(rel, out);
    else if (name.isFile() && FILE_RE.test(name.name)) out.push(rel);
  }
}

function collectAssets() {
  const list = [];
  for (const name of fs.readdirSync(ROOT, { withFileTypes: true })) {
    if (name.isFile() && FILE_RE.test(name.name)) list.push(name.name);
  }
  for (const dir of DIRS) walk(dir, list);
  // 去重并按路径排序，让 sea-config 稳定、可复现
  return [...new Set(list)].sort();
}

function rmrf(p) {
  fs.rmSync(p, { recursive: true, force: true });
}

console.log("1/4  bundle server →", path.relative(ROOT, BUNDLE));
fs.mkdirSync(DIST, { recursive: true });
// 只清理本次服务端构建的产物；不要清空 dist，否则会把 Nightrider-GUI 和已打好的 zip 一起删掉。
for (const p of [BUNDLE, BLOB, EXE, path.join(DIST, "sea-config.json")]) rmrf(p);
await build({
  entryPoints: [ENTRY],
  outfile: BUNDLE,
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  sourcemap: false,
  minify: false,
  external: ["bufferutil", "utf-8-validate"],
  logLevel: "warning",
});

console.log("2/4  collect web assets");
const files = collectAssets();
const assets = {};
for (const rel of files) assets[rel] = path.join(ROOT, rel);
const total = files.reduce((n, rel) => n + fs.statSync(path.join(ROOT, rel)).size, 0);
console.log(`     ${files.length} files, ${(total / 1024 / 1024).toFixed(1)} MB`);

const config = {
  main: path.relative(ROOT, BUNDLE).split(path.sep).join("/"),
  output: path.relative(ROOT, BLOB).split(path.sep).join("/"),
  disableExperimentalSEAWarning: true,
  assets,
};
fs.writeFileSync(path.join(DIST, "sea-config.json"), JSON.stringify(config));

console.log("3/4  make SEA blob");
execFileSync(process.execPath, ["--experimental-sea-config", path.relative(ROOT, path.join(DIST, "sea-config.json"))], {
  cwd: ROOT,
  stdio: "inherit",
});

console.log("4/4  copy node.exe + inject");
fs.copyFileSync(process.execPath, EXE);
const npx = process.platform === "win32" ? "npx.cmd" : "npx";
execFileSync(npx, [
  "postject", EXE, "NODE_SEA_BLOB", BLOB,
  "--sentinel-fuse", "NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2",
], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });

fs.rmSync(BLOB, { force: true });
fs.rmSync(path.join(DIST, "sea-config.json"), { force: true });
fs.rmSync(BUNDLE, { force: true });

fs.writeFileSync(path.join(DIST, "README.txt"), `Starry Nightrider — 绿色桌面版
================================

【发给玩家】
1. 发送 dist\\StarryNightrider-Windows.zip。
2. 对方解压后，双击 Starry Nightrider.exe 就能玩，不会跳浏览器。
   Nightrider.exe 是本地服务端，必须和 StarryNightrider.exe 放在同一文件夹。

【语言】
默认简体中文。
· 画廊右上角：简体中文 / 繁體中文 / English
· 游戏内右下角：简 / 繁 / EN
选择会记住；也可以用 ?lang=zh-CN、?lang=zh-TW、?lang=en 强制指定。

【联机】
同一 Wi-Fi 下，点“和朋友一起骑”，手机扫码或另一台电脑打开面板地址。
第一次运行如果 Windows 防火墙询问，请允许“专用网络”。
星星榜在服务端旁边的 data\\leaderboard.json；删掉就是清榜。
端口默认 8070，被占用会自动往后找。

【系统】
Windows 10/11 64 位；需要 WebView2 Runtime（通常已自带）。
详细说明见 Nightrider-GUI\\README.txt。

【调试】
游戏里按 F2，或网址后加 ?debug，可看服务器发来的 state patch、
消息大小、ping 和服务器侧状态。

【直接跑服务端 / 旧方式】
Nightrider.exe 仍可单独运行：双击会打开默认浏览器；加 --serve 强制开新房，
--no-open 只起服务，--find 查找局域网现成房间。
程序没有数字签名，SmartScreen 可能提示，点“更多信息 → 仍要运行”。
`);
console.log(`done → ${EXE}  ${(fs.statSync(EXE).size / 1024 / 1024).toFixed(1)} MB`);
