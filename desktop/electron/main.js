// Starry Nightrider — Electron 外壳（纯 JS 技术栈）
//
// 目的：和 WinForms + WebView2 外壳做同条件的 A/B。
//   * 自己起/接管同一个 Node 服务（dist\Nightrider.exe --serve）
//   * 一样的窗口尺寸、一样的 --remote-debugging-port，方便用同一套 CDP 脚本测帧
//   * 关窗时把服务一起带走（和 WinForms 那套行为一致）
//
// 用法：
//   npx electron . --port 8360 --debug-port 9231 [--fullscreen]
const { app, BrowserWindow, session } = require("electron");
const { spawn, spawnSync } = require("child_process");
const path = require("path");
const fs = require("fs");
const http = require("http");

function arg(name, fallback) {
  const env = process.env[`NR_${name.toUpperCase().replace(/-/g, "_")}`];
  if (env) return env;
  const i = process.argv.indexOf(`--nr-${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const PORT = Number(arg("port", "8360"));
const DEBUG_PORT = Number(arg("debug-port", "9231"));
const FULLSCREEN = process.argv.includes("--fullscreen");

// 开发时用仓库里的 dist；打包后游戏服务跟着 app 进 resources\game，
// 这样发出去的包不需要用户装 WebView2、也不需要额外的目录结构。
const exeDir = app.isPackaged
  ? path.join(process.resourcesPath, "game")
  : path.resolve(__dirname, "..", "..", "dist", "StarryNightrider-Windows");
const serverExe = path.join(exeDir, "Nightrider.exe");

let child = null;
let ownsServer = false;

function health(timeout = 800) {
  return new Promise((resolve) => {
    const req = http.get({ host: "127.0.0.1", port: PORT, path: "/api/health", timeout }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve(body.includes('"ok":true')));
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}

async function ensureServer() {
  if (await health()) return;
  ownsServer = true;
  child = spawn(serverExe, ["--serve", "--no-open", "--host", "127.0.0.1", "--port", String(PORT)], {
    cwd: exeDir,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", () => {});
  child.stderr.on("data", () => {});
  for (let i = 0; i < 60; i++) {
    if (await health()) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("server did not come up on port " + PORT);
}

function shutdownServer() {
  if (!child) return;
  try {
    http.get({ host: "127.0.0.1", port: PORT, path: "/api/shutdown", timeout: 500 }, () => {}).on("error", () => {});
  } catch {}
  try { child.kill(); } catch {}
  child = null;
}

app.commandLine.appendSwitch("remote-debugging-port", String(DEBUG_PORT));
// 非前台窗口被 Windows 判成 occluded 时 Chromium 会降帧，和 WinForms 那套一样要关掉。
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion");

// 对比测试用：NR_URL 直接指定要打开的地址（比如原作 rebuild 的 8070），此时不自己起服务。
const TARGET_URL = process.env.NR_URL || `http://127.0.0.1:${PORT}/?debug`;

app.whenReady().then(async () => {
  if (!process.env.NR_URL) await ensureServer();
  const win = new BrowserWindow({
    width: Number(process.env.NR_WIDTH || 1904),
    height: Number(process.env.NR_HEIGHT || 1009),
    backgroundColor: "#0a0d18",
    autoHideMenuBar: true,
    fullscreen: FULLSCREEN,
    title: "Starry Nightrider",
    webPreferences: { backgroundThrottling: false, contextIsolation: true },
  });
  win.setMenuBarVisibility(false);
  await win.loadURL(TARGET_URL);
  app.on("window-all-closed", () => {
    if (ownsServer) shutdownServer();
    app.quit();
  });
}).catch((e) => {
  console.error("electron shell failed:", e);
  app.quit();
});

process.on("exit", () => { if (ownsServer) shutdownServer(); });
