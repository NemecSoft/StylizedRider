/** 命令行入口：node serve.mjs / Nightrider.exe / Nightrider.exe --find */
import path from "node:path";
import { startServer } from "./index.mjs";
import { discoverFor } from "./lan.mjs";

function parseArgs(argv) {
  const out = { port: 0, host: "", open: null, find: false, serve: false, help: false, idleExit: 0 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--find") out.find = true;
    else if (a === "--serve") out.serve = true;
    else if (a === "--open") out.open = true;
    else if (a === "--no-open") out.open = false;
    else if (a === "--port") out.port = Number(argv[++i]) || 0;
    else if (a === "--host") out.host = argv[++i] || "";
    else if (a === "--exit-when-idle") out.idleExit = Math.max(0, Number(argv[++i]) || 0) * 1000;
    else if (a === "--help" || a === "-h") out.help = true;
    else if (/^\d+$/.test(a)) out.port = Number(a);
  }
  return out;
}

function open(url) {
  import("node:child_process").then(({ spawn }) => {
    try {
      if (process.platform === "win32") spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
      else if (process.platform === "darwin") spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
      else spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
    } catch {}
  });
}

export async function main({ defaultOpen = false, root: rootHint = "" } = {}) {
  const args = parseArgs(process.argv.slice(2));
  let packaged = false;
  try {
    packaged = (await import("node:sea")).isSea?.() === true;
  } catch {}
  const root = packaged ? path.dirname(process.execPath) : (rootHint || process.cwd());

  if (args.help) {
    console.log(`Starry Nightrider server

  Nightrider.exe               启动并打开浏览器
  Nightrider.exe --no-open     只启动服务
  Nightrider.exe 8092          指定端口
  Nightrider.exe --find        在局域网里找已经开好的房间，然后打开它
  Nightrider.exe --serve       就算局域网里已经有房间，也只在本机开新房
  Nightrider.exe --host 127.0.0.1   只允许本机访问

绿色版：整个文件夹随便拷，data\\leaderboard.json 存星星榜。`);
    return;
  }

  if (args.find) {
    console.log("正在局域网里寻找 Nightrider 房间（4 秒）…");
    const found = await discoverFor(4000);
    if (!found.length) {
      console.log("没有找到。可以让房主打开 /host 页面扫码，或直接问他要地址。");
      return;
    }
    for (const p of found) console.log(`  ${p.name}  ${p.urls[0] || `http://${p.address}:${p.port}/`}`);
    const first = found[0].urls[0] || `http://${found[0].address}:${found[0].port}/`;
    if (defaultOpen) open(first);
    else console.log(`打开：${first}`);
    return;
  }

  // 双击 exe 时先听听局域网里有没有人已经开局；有就直接进他的房间。
  // 想强制自己当房主，用 --serve。
  if (defaultOpen && args.open !== false && !args.serve) {
    console.log("正在局域网里找现成的房间（1.5 秒；--serve 可跳过）…");
    const found = await discoverFor(1500);
    if (found.length) {
      const first = found[0].urls[0] || `http://${found[0].address}:${found[0].port}/`;
      console.log(`找到 ${found[0].name}，打开 ${first}`);
      open(first);
      return;
    }
  }

  const server = await startServer({
    root,
    port: args.port || Number(process.env.PORT || 8070),
    host: args.host || process.env.HOST || "0.0.0.0",
    dataDir: path.join(root, "data"),
    open: args.open ?? defaultOpen,
    idleExitMs: args.idleExit,
  });

  const stop = async () => {
    console.log("\n正在关闭…");
    try { await server.close(); } catch {}
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
