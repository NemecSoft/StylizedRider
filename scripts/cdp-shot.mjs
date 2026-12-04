import fs from "node:fs";
import WS from "ws";

const port = Number(process.env.CDP_PORT || 9353);
const out = process.argv[2] || "D:/AI/aigames/StylizedRider/shot.png";
const expr = process.argv[3] || "";
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const ws = new WS(pages[0].webSocketDebuggerUrl, { maxPayload: 256 * 1024 * 1024 });
await new Promise((r) => ws.once("open", r));
let id = 0;
const pending = new Map();
ws.on("message", (raw) => {
  const m = JSON.parse(raw.toString());
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
});
const call = (method, params = {}) => new Promise((res) => {
  const i = ++id; pending.set(i, res);
  ws.send(JSON.stringify({ id: i, method, params }));
});
if (expr) {
  const r = await call("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
  console.log(JSON.stringify(r.result?.result?.value ?? r, null, 2));
}
await call("Page.enable");
const shot = await call("Page.captureScreenshot", { format: "png" });
fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
console.log("saved", out);
ws.close();
