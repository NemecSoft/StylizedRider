import fs from "node:fs";
const s = fs.readFileSync("src/i18n.js", "utf8");
const d = s.slice(s.indexOf("const DICT"), s.indexOf("const NL"));
const n = s.slice(s.indexOf("const NL ="), s.indexOf("const CN2KEY"));
const dk = [...d.matchAll(/^\s{2}("(?:[^"\\]|\\.)*"|\w+):/gm)].map((x) => x[1]);
const nk = [...n.matchAll(/^\s{2}("(?:[^"\\]|\\.)*"|\w+):/gm)].map((x) => x[1]);
const miss = dk.filter((k) => !nk.includes(k));
const dup = dk.filter((k, i) => dk.indexOf(k) !== i);
console.log({ dict: dk.length, nl: nk.length, missing: miss.length, miss: miss.slice(0, 30), dup: [...new Set(dup)] });
