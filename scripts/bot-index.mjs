// scripts/bot-index.mjs
//
// Builds dist/data/bot/site-index.json: the text of the published site (English, Khmer, Chinese), cut into
// short passages, so the Telegram bot (netlify/functions/telegram-bot.mjs) can answer questions from what the
// website actually says. Runs after scripts/build-site.mjs (see netlify.toml), so it only sees pages that are
// live: scheduled articles that are not out yet are not in dist/ and are not indexed.
//
// Left out: daily fortune pages (the bot reads today's data/daily/latest.json instead), the Studio, 404 and
// verification pages. A failure here never stops the deploy: the bot then answers without site passages.
import fs from "node:fs";
import path from "node:path";

const DIST = path.resolve(process.argv[2] || "dist");
const OUT = path.join(DIST, "data", "bot", "site-index.json");
const MAX = 900;                      // characters per passage (about one or two paragraphs)

// passages under these headings add little for answering questions (source lists, "related" rows)
const SKIP_HEAD = /^(sources|sources and further reading|further reading|related|read next|ប្រភព|អានបន្ថែម|អត្ថបទពាក់ព័ន្ធ|来源|参考|相关)/i;
// the blog and article lists only repeat the articles' titles and summaries: the articles themselves are indexed
const SKIP = [/(^|\/)(blog|articles)\.html$/, /^studio\//, /^future\//, /(^|\/)404\.html$/, /^google[0-9a-f]+\.html$/, /(^|\/)blog\/daily-fortune-/];

const ENT = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", middot: "·" };
const unent = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] === "#") { const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m; }
  return ENT[e.toLowerCase()] ?? m;
});
const squash = (s) => s.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").trim();

function pageText(html) {
  const main = (html.match(/<main\b[\s\S]*?<\/main>/i) || [html.replace(/^[\s\S]*?<body[^>]*>/i, "")])[0];
  let h = main
    .replace(/<(script|style|svg|noscript|template|iframe|form|button|select)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<div class="mbs-ad[\s\S]*?<\/div>/gi, " ")
    .replace(/<aside\b[\s\S]*?<\/aside>/gi, " ")                                   // "What's next?" boxes
    .replace(/<(section|div) class="mbs-rel[\s\S]*?<\/\1>/gi, " ")                 // related-article cards
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(figcaption)\b[\s\S]*?<\/\1>/gi, " ");
  // headings become markers so passages keep their section title
  h = h.replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (m, n, t) => `\n\u0001${unent(t.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim()}\n`);
  h = h.replace(/<(br|\/p|\/li|\/tr|\/dd|\/dt|\/blockquote|\/div|\/section|\/ul|\/ol|\/table)\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<t[dh]\b[^>]*>/gi, " | ")
    .replace(/<[^>]+>/g, " ");
  return squash(unent(h));
}

function chunks(text) {
  const out = [];
  let head = "", buf = "";
  const flush = () => { const x = buf.trim(); if (x.length > 40 && !SKIP_HEAD.test(head)) out.push({ h: head, x }); buf = ""; };
  for (const line of text.split("\n")) {
    const l = line.trim();
    if (!l) continue;
    if (l[0] === "\u0001") { flush(); head = l.slice(1).slice(0, 140); continue; }
    if (buf && buf.length + l.length + 1 > MAX) flush();
    buf += (buf ? "\n" : "") + (l.length > MAX * 2 ? l.slice(0, MAX * 2) : l);
  }
  flush();
  return out;
}

function walk(dir, rel = "") {
  const files = [];
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f), r = rel ? rel + "/" + f : f;
    const st = fs.statSync(p);
    if (st.isDirectory()) files.push(...walk(p, r));
    else if (f.endsWith(".html") && !SKIP.some((re) => re.test(r))) files.push([p, r]);
  }
  return files;
}

try {
  const pages = [], passages = [];
  for (const [file, rel] of walk(DIST)) {
    const html = fs.readFileSync(file, "utf8");
    if (/<meta[^>]+http-equiv="refresh"/i.test(html)) continue;           // redirect stubs
    const canon = (html.match(/<link rel="canonical" href="([^"]+)"/i) || [])[1] || "https://mybirthsign.com/" + rel.replace(/(index)?\.html$/, "");
    const lang = rel.startsWith("km/") ? "km" : rel.startsWith("zh/") ? "zh" : "en";
    const title = unent(((html.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || "").replace(/\s*\|\s*MyBirthSign\s*$/i, "").trim());
    const cs = chunks(pageText(html));
    if (!cs.length) continue;
    const n = pages.push([canon.replace(/^https:\/\/mybirthsign\.com/, "") || "/", lang, title]) - 1;
    cs.forEach((c) => passages.push([n, c.h, c.x]));
  }
  // pages: [path, lang, title]; passages: [page number, section heading, text]
  const data = { version: 1, built: new Date().toISOString(), site: "https://mybirthsign.com", pages, passages };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(data));
  console.log(`bot-index: ${passages.length} passages from ${pages.length} pages -> ${path.relative(process.cwd(), OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);
} catch (e) {
  console.error("bot-index: skipped, the Telegram bot will answer without site passages:", e && e.message);
}
