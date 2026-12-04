// 调试用：跑一段表达式，同时把页面 console / 异常打印出来。
// 用法：CDP_PORT=9355 node scripts/cdp-console.mjs <out.png> "<expression>"
import fs from "node:fs";
import WS from "ws";

const port = Number(process.env.CDP_PORT || 9355);
const out = process.argv[2] || "";
const expr = process.argv[3] || "";
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WS(pages[0].webSocketDebuggerUrl, { maxPayload: 256 * 1024 * 1024 });
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map();
const logs = [];
ws.on("message", (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
  if (m.method === "Runtime.consoleAPICalled") {
    const text = (m.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(" ");
    logs.push(`[console.${m.params.type}] ${text}`);
  } else if (m.method === "Runtime.exceptionThrown") {
    const d = m.params.exceptionDetails;
    logs.push(`[exception] ${d.text} ${d.exception?.description || ""}`);
  }
});
const call = (method, params = {}) => new Promise((res) => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
await call("Runtime.enable");
await call("Page.enable");
if (expr) {
  const r = await call("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  console.log("RESULT", JSON.stringify(r.result?.result?.value ?? r.result, null, 2));
}
if (out) {
  const shot = await call("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("saved", out);
}
for (const l of logs) console.log(l);
ws.close();
