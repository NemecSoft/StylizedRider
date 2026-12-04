/** 静态资源：开发时读磁盘，打包成 exe 后从 SEA 资源里读。 */
import fs from "node:fs";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
};

const SKIP = new Set([
  "node_modules", "server", "scripts", "data", "dist", ".git", ".github",
]);

function safeRel(urlPath) {
  let rel = decodeURIComponent((urlPath || "/").split("?")[0]);
  if (rel === "/") rel = "/index.html";
  if (rel.endsWith("/")) rel += "index.html";
  rel = rel.replace(/^\/+/, "");
  const norm = path.posix.normalize(rel);
  if (norm.startsWith("..") || norm.includes("\0")) return null;
  if (SKIP.has(norm.split("/")[0])) return null;
  return norm;
}

async function loadSea() {
  try {
    const sea = await import("node:sea");
    if (sea.isSea?.()) return sea;
  } catch {}
  return null;
}

export async function createAssets(root) {
  const sea = await loadSea();

  if (sea) {
    return {
      packaged: true,
      read(urlPath) {
        const rel = safeRel(urlPath);
        if (!rel) return null;
        try {
          const buf = sea.getAsset(rel);
          const body = typeof buf === "string" ? Buffer.from(buf) : Buffer.from(buf);
          return { body, mime: MIME[path.extname(rel).toLowerCase()] || "application/octet-stream" };
        } catch {
          return null;
        }
      },
    };
  }

  return {
    packaged: false,
    read(urlPath) {
      const rel = safeRel(urlPath);
      if (!rel) return null;
      const abs = path.join(root, rel);
      if (!abs.startsWith(root)) return null;
      try {
        const body = fs.readFileSync(abs);
        return { body, mime: MIME[path.extname(abs).toLowerCase()] || "application/octet-stream" };
      } catch {
        return null;
      }
    },
  };
}

export { MIME };
