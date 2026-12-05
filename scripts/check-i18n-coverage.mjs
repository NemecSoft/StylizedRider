/**
 * i18n 覆盖率检查（只读）。
 *
 * 比 scripts/check-i18n.mjs 多查三件事：
 *   1. 代码里**真正用到**的 tr(...) 键是否在 DICT / NL 里（死键会原样显示英文）；
 *   2. 直接写进 DOM 的字面量（textContent / title / placeholder / aria-label / toast / HTML 文本节点）
 *      在 zh-CN / zh-TW / nl 三种语言下会不会被原样返回；
 *   3. 模板里是否插了「已翻译片段」（`${tr(...)}`）——那种句子 PATTERNS 永远接不住，必然中英混排。
 *
 * 用法：node scripts/check-i18n-coverage.mjs [--verbose]
 * 退出码：0 通过；1 有真缺口（已知豁免见 EXEMPT）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const verbose = process.argv.includes("--verbose");

// 这些字符串故意不翻译：语言名、示例房间码、调试面板的技术说明、法文招呼语、纯符号。
const EXEMPT = new Set([
  "English",
  "Nederlands",
  "简体中文",
  "繁體中文",
  "ABCD12",
  "Santé",
  "Pool 0",
  "Server-authoritative position, spawn = (0, 0), north = +Y, east = +X, Z = height above ground",
  "Starry Nightrider", // 品牌名：英/荷保持原文，只有中文翻
  "· NemecSoft", // 署名，和品牌名同理
  "chat", // 荷兰语同形词
  "Enter", // 荷兰语同形词
  "theater", // 荷兰语同形词
  "Zoom", // 荷兰语同形词
]);

const LANGS = ["zh-CN", "zh-TW", "nl"];

// ---- 最小 DOM 桩，让 i18n.js 能在 node 里 import ----
const noop = () => null;
globalThis.document = {
  documentElement: { lang: "" },
  body: { dataset: {}, childNodes: [] },
  title: "",
  querySelector: noop,
  getElementById: noop,
};
globalThis.window = { dispatchEvent() {} };
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.location = { search: "" };
globalThis.MutationObserver = class { observe() {} };
globalThis.CustomEvent = class {};

const { tr, setLang } = await import(pathToFileURL(path.join(root, "src/i18n.js")).href);

const results = new Map(); // text -> { langs:Set, where:[] }

function probe(text, where) {
  if (!text || !/[A-Za-z]{3}/.test(text)) return;
  if (/^(https?:|#|\.|\/|data:|nr:)/.test(text)) return;
  const rec = results.get(text) || { langs: new Set(), where: [] };
  for (const l of LANGS) {
    setLang(l, { persist: false });
    if (tr(text) === text) rec.langs.add(l);
  }
  setLang("zh-CN", { persist: false });
  if (where && rec.where.length < 3) rec.where.push(where);
  results.set(text, rec);
}

// ---- 收集源码 ----
const files = [];
function walkDir(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", "dist", ".git", "vendor", "data", "dump"].includes(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkDir(p);
    else if (/\.(js|mjs|html)$/.test(e.name)) files.push(p);
  }
}
walkDir(root);

const reTr = /\btr\(\s*(`[^`$]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
const reDom =
  /(?:textContent|innerText|title|placeholder|alt|aria-label)\s*=\s*(`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
const reAttr =
  /setAttribute\(\s*["'](?:title|placeholder|alt|aria-label)["']\s*,\s*(`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
const reToast = /\b_d\(\s*(`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
// 一次性提示 wd(key, text) / 特技横幅 Cd(text) 也走同一套 toast 通道，
// 之前漏扫这两个，rooftop 那条长英文提示就这么溜到中文界面上了。
const reHint = /\b(?:wd|Cd)\(\s*(?:`[^`]*`\s*,\s*)?(`[^`]*`|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
const reDoubleTranslate = /\$\{\s*tr\(/;

function unquote(raw) {
  const s = raw.trim();
  if (s[0] === "`") return s.slice(1, -1);
  return s.slice(1, -1).replace(/\\(["'`\\])/g, "$1");
}

/**
 * 把模板实例化成一句"像真话"的英文，再拿去问 tr()。
 * 关键：占位符要按表达式的性质给值，否则 PATTERNS 里 `([\d,]+)` 这类捕获永远匹配不上，
 * 会把本来能翻译的句子误报成缺口。
 */
function instantiate(tpl) {
  return tpl.replace(/\$\{([^}]*)\}/g, (_, expr) => {
    if (/cropWord/.test(expr)) return "orbs";
    if (/toLocaleString/.test(expr)) return "1,234";
    if (/name|title|code|zd\(|target/.test(expr)) return "NOVA";
    return "123";
  });
}

/** 模板去掉插值之后还剩多少英文字母：太少说明这句本来就没有要翻译的词。 */
function literalLetters(tpl) {
  return (tpl.replace(/\$\{[^}]*\}/g, " ").match(/[A-Za-z]/g) || []).length;
}

const doubleTranslated = [];

for (const f of files) {
  const src = fs.readFileSync(f, "utf8");
  const rel = path.relative(root, f).replace(/\\/g, "/");
  const lineOf = (idx) => src.slice(0, idx).split("\n").length;

  for (const [re, kind] of [[reTr, "tr"], [reDom, "dom"], [reAttr, "attr"], [reToast, "toast"], [reHint, "hint"]]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(src))) {
      const raw = m[1];
      const text = unquote(raw);
      const isTpl = raw[0] === "`" && /\$\{/.test(raw);
      const where = `${rel}:${lineOf(m.index)} (${kind})`;
      if (isTpl) {
        // 模板里套 tr() 只有在「字面部分本来就有整句英文」时才是 bug；纯拼接不算。
        if (kind !== "tr" && reDoubleTranslate.test(raw) && literalLetters(text) >= 12) {
          doubleTranslated.push({ where, text });
        }
        // 整句都没几个英文字母的（纯数字 / 房间码拼接）不需要翻译，跳过。
        // 取 12：房间列表那行 `code · 2/16 · server · Full` 会被 PATTERNS 拆开处理，
        // 中间那截纯数据（`·`、`/`）不该进翻译表。
        if (literalLetters(text) < 12) continue;
        probe(instantiate(text), `${where} template`);
      } else {
        probe(text, where);
      }
    }
  }

  if (f.endsWith(".html")) {
    const body = src.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
    let m;
    const reTextNode = />([^<>{}\n]{4,})</g;
    while ((m = reTextNode.exec(body))) {
      const t = m[1].replace(/\s+/g, " ").trim();
      if (t.includes("&")) continue; // HTML 实体（&middot; / &nbsp;）不参与
      if (/^[\d\s.,:;·—\-–×]+$/.test(t)) continue;
      probe(t, `${rel} (html text)`);
    }
    const reAttrHtml = /\b(?:title|placeholder|alt|aria-label)="([^"]{4,})"/g;
    while ((m = reAttrHtml.exec(body))) {
      if (m[1].includes("&")) continue;
      probe(m[1], `${rel} (html attr)`);
    }
  }
}

// ---- 报告 ----
const gaps = [];
const partial = [];
for (const [text, rec] of results) {
  if (EXEMPT.has(text)) continue;
  if (rec.langs.size === LANGS.length) gaps.push([text, rec]);
  // 只缺 1–2 种语言：多数是同一个词（Zoom / chat），只警告不算失败。
  // size === 0 表示三种语言都翻出来了，这里必须跳过——否则会把"已翻译"报成"缺语言"。
  else if (rec.langs.size > 0) partial.push([text, rec]);
}

const fmt = ([text, rec]) =>
  `  ${JSON.stringify(text)}\n     缺: ${[...rec.langs].join(", ")}\n     位置: ${rec.where.join(" | ")}`;

console.log(`扫描 ${files.length} 个文件 / 候选 ${results.size} 条`);
console.log(`完全没翻译（三种语言都原样返回）：${gaps.length}`);
console.log(`部分语言缺（多为同形词，警告）：${partial.length}`);
console.log(`模板里套了 tr()（必然中英混排）：${doubleTranslated.length}`);

if (gaps.length) {
  console.log("\n== 完全没翻译 ==");
  for (const g of gaps.sort((a, b) => a[0].localeCompare(b[0]))) console.log(fmt(g));
}
if (doubleTranslated.length) {
  console.log("\n== 模板里套了 tr() ==");
  for (const d of doubleTranslated) console.log(`  ${d.where}  ${JSON.stringify(d.text)}`);
}
if (partial.length && (verbose || gaps.length === 0)) {
  console.log("\n== 部分语言缺 ==");
  for (const p of partial.sort((a, b) => a[0].localeCompare(b[0]))) console.log(fmt(p));
}

const failed = gaps.length > 0 || doubleTranslated.length > 0;

// ---- 特技名硬门槛 ----
// 这些词是运行时拼出来的（physics.js 里 `Os[k] + "Backflip"/"Front flip"`），
// 扫描器抓不到，漏一条界面上就直接露英文（"Front flip +240" 就是这么来的）。
const TRICK_TOKENS = ["Big air", "Superman", "No-hander", "Tailwhip", "Bailed", "Double ", "Triple ", "Quad ", "Backflip", "Front flip"];
const trickGaps = [];
for (const tok of TRICK_TOKENS) {
  for (const l of ["zh-CN", "zh-TW"]) {
    setLang(l, { persist: false });
    if (tr(tok) === tok) trickGaps.push(`${JSON.stringify(tok)} 缺 ${l}`);
  }
}
if (trickGaps.length) {
  console.log("\n== 特技名没翻 ==");
  for (const g of trickGaps) console.log("  " + g);
}

console.log(failed || trickGaps.length ? "\n结果：有缺口" : "\n结果：通过");
process.exit(failed || trickGaps.length ? 1 : 0);
