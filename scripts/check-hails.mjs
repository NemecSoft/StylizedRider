import fs from "node:fs";
const hs = fs.readFileSync("src/audio/hails.js", "utf8");
const lines = [...hs.matchAll(/`([^`]+)`/g)].map((m) => m[1])
  .filter((s) => !s.startsWith("/") && !s.includes("${") && s.length > 12)
  .map((s) => s.replace(/\[[^\]]*\]/g, " ").replace(/\s+/g, " ").replace(/\s+([.,!?])/g, "$1").trim());
const dict = fs.readFileSync("src/i18n.js", "utf8");
const missing = lines.filter((line) => {
  const esc = line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return !new RegExp(`"${esc}":`).test(dict);
});
console.log({ total: lines.length, missing: missing.length });
console.log(missing.join("\n"));
