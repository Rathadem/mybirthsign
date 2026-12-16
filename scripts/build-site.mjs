#!/usr/bin/env node
/**
 * Netlify build step: writes the published site to dist/ with ONE language per page address.
 *
 *   node scripts/build-site.mjs            (Netlify runs this; see netlify.toml)
 *
 * The pages in the repo keep all three languages side by side (data-lang-content="en|km|zh" blocks), so every
 * generator and the daily job keep working unchanged. This step splits each page into:
 *   /<page>      English (with AdSense)
 *   /km/<page>   Khmer   (NO AdSense: Khmer is not an AdSense-supported language)
 *   /zh/<page>   Simplified Chinese (with AdSense; where a place has no Chinese block yet, the English block is kept)
 * Each version gets its own <html lang>, canonical, og:url and hreflang links, and the language buttons become real
 * links to the matching address. Text that the site's script fills from UI_STRINGS (data-i18n) is written into the
 * Khmer / Chinese HTML so those pages read correctly before any script runs.
 * Nothing is changed in the repo itself; only dist/ is written.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { findBlocks } from "./lang-blocks.mjs";
import { articlesPage } from "./articles-page.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const SITE = "https://mybirthsign.com";
const LANGS = ["en", "km", "zh"];
const HTML_LANG = { en: "en", km: "km", zh: "zh-Hans" };
const HREFLANG = { en: "en", km: "km", zh: "zh-Hans" };
const SKIP = new Set(["dist", "node_modules", "scripts", "tests", "docs", "netlify", ".git", ".github", ".netlify", "netlify.toml", "package.json", "package-lock.json", ".gitignore", ".DS_Store"]);
const ASSET_DIRS = ["css", "js", "images", "data", "future"];

// ---------------------------------------------------------------- UI strings (same file the browser uses)
function extractConst(src, name, kw = "const") {
  const start = src.indexOf(`${kw} ${name} =`);
  if (start < 0) throw new Error(`const ${name} not found`);
  let i = src.indexOf("=", start) + 1;
  while (/\s/.test(src[i])) i++;
  const open = src[i], close = open === "{" ? "}" : "]";
  let depth = 0, str = null;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (str) { if (c === "\\") j++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === "`") { str = c; continue; }
    if (c === open) depth++;
    else if (c === close && --depth === 0) return vm.runInNewContext("(" + src.slice(i, j + 1) + ")");
  }
  throw new Error(`unterminated const ${name}`);
}
const UI = extractConst(fs.readFileSync(path.join(ROOT, "js/i18n.js"), "utf8"), "UI_STRINGS");
const readJs = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const I18N_SRC = readJs("js/i18n.js");
const ANIMAL_NAMES = { km: extractConst(I18N_SRC, "KM_ANIMAL_NAMES"), zh: extractConst(I18N_SRC, "ZH_ANIMAL_NAMES") };
const loadDict = (f, name) => vm.runInNewContext(readJs(f) + `\n;(${name})`, {});   // files that build the object in several statements (e.g. CMP_TEXT.zh = ...)
const CMP_TEXT = loadDict("js/compat-text.js", "CMP_TEXT");
const CMP_GENDER = loadDict("js/compat-gender.js", "CMP_GENDER");
const WED_TEXT = loadDict("js/wedding-text.js", "WED_TEXT");
const CS_UI = extractConst(readJs("js/compare-signs.js"), "UI", "var");
const KC_W = extractConst(readJs("js/khmer-calendar.js"), "W", "var");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => esc(s).replace(/"/g, "&quot;");

// ---------------------------------------------------------------- one language version of a page
const prefix = (lang) => (lang === "en" ? "" : "/" + lang);
function pagePath(rel, html) {
  const m = /<link rel="canonical" href="https:\/\/mybirthsign\.com([^"]*)"/.exec(html);
  // one address per page, without ".html", the same as the sitemap: some repo pages still write ".html" in their
  // canonical tag, and Google then counts the page under two addresses (Search Console showed both)
  if (m) return (m[1] || "/").replace(/\.html$/, "");
  return "/" + rel.replace(/index\.html$/, "").replace(/\.html$/, "");
}
const urlFor = (p, lang) => SITE + prefix(lang) + (p === "/" && lang !== "en" ? "/" : p);
const hrefFor = (p, lang) => prefix(lang) + (p === "/" && lang !== "en" ? "/" : p);

// whitespace and HTML comments between language blocks do not break their neighbourhood
function nextNonSpace(html, i) {
  for (;;) {
    while (i < html.length && /\s/.test(html[i])) i++;
    if (html.startsWith("<!--", i)) { const e = html.indexOf("-->", i); if (e < 0) return i; i = e + 3; continue; }
    return i;
  }
}
function prevNonSpace(html, i) {
  for (;;) {
    while (i > 0 && /\s/.test(html[i - 1])) i--;
    if (html.startsWith("-->", i - 3)) { const s = html.lastIndexOf("<!--", i - 3); if (s < 0) return i; i = s; continue; }
    return i;
  }
}

// ---------------------------------------------------------------- script-translated pages, written out at build time
function setInner(out, id, html) {   // replace the inside of <div id="..."> that has no nested <div>
  const re = new RegExp(`(<div\\b[^>]*\\bid="${id}"[^>]*>)([\\s\\S]*?)(</div>)`);
  const m = re.exec(out);
  if (!m || m[2].includes("<div")) return out;
  return out.slice(0, m.index) + m[1] + html + m[3] + out.slice(m.index + m[0].length);
}
const escH = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function prerenderPageText(out, lang) {
  if (/\sdata-cmp="/.test(out)) {
    const T = CMP_TEXT[lang], G = CMP_GENDER[lang];
    if (T) {
      out = out.replace(/<([a-z0-9]+)(\b[^>]*\sdata-cmp="([^"]+)"[^>]*)>([\s\S]*?)<\/\1>/g, (m, tag, attrs, k, inner) => (T[k] !== undefined && !/<\1\b/.test(inner) ? `<${tag}${attrs}>${T[k]}</${tag}>` : m));
      out = out.replace(/(<label\b[^>]*\bid="cmp-l[12]"[^>]*>)[^<]*(<\/label>)/g, (m, a, b) => a + escH((m.includes("cmp-l1") ? T.p1 : T.p2) + " — " + T.dob) + b);
      if (T.guides) out = setInner(out, "cmp-guides", T.guides.map((g) => `<a class="cmp-guide" href="${g[1]}"><strong>${escH(g[0])}</strong><span>${escH(g[2])}</span></a>`).join(""));
      if (T.faq) out = setInner(out, "cmp-faq", T.faq.map((q) => `<details class="chk-faq-item"><summary>${escH(q[0])}</summary><p>${escH(q[1])}</p></details>`).join(""));
      if (T.seo) out = setInner(out, "cmp-seo", T.seo.map((x) => `<section><h2>${escH(x[0])}</h2>${x[1].map((q) => `<p>${escH(q)}</p>`).join("")}</section>`).join(""));
      if (T.title) out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escH(T.title)} | MyBirthSign</title>`);
      if (T.desc) out = out.replace(/(<meta name="description" content=")[^"]*/, `$1${escH(T.desc)}`);
    }
    if (G) out = out.replace(/(<select id="cmp-g[12]"[^>]*aria-label=")[^"]*("[^>]*>)([\s\S]*?)(<\/select>)/g, (m, a, b, opts, c) =>
      a + escH(G.label) + b + opts.replace(/<option value="([^"]*)">[^<]*<\/option>/g, (o, v) => (G.opts[v] !== undefined ? `<option value="${v}">${escH(G.opts[v])}</option>` : o)) + c);
    const N = ANIMAL_NAMES[lang], C = CS_UI[lang];
    if (C) {
      out = out.replace(/<([a-z0-9]+)(\b[^>]*\sdata-cs="([^"]+)"[^>]*)>([^<]*)<\/\1>/g, (m, tag, attrs, k) => (typeof C[k] === "string" ? `<${tag}${attrs}>${escH(C[k])}</${tag}>` : m));
      out = out.replace(/(<select id="cs-[ab]"[^>]*>)[\s\S]*?(<\/select>)/g, (m, a, b) => a + `<option value="">${escH(C.pick)}</option>` +
        ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"].map((x) => `<option value="${x}">${escH(N[x] || x)}</option>`).join("") + b);
    }
    out = out.replace(/(<ul class="chk-animals" id="cmp-animals">)([\s\S]*?)(<\/ul>)/, (m, a, inner, b) =>
      a + inner.replace(/(animal-([a-z]+)"><img [^>]*alt=")[A-Za-z]+("[^>]*><span>)[A-Za-z]+(<\/span>)/g, (x, p1, slug, p2, p3) => { const nm = N[slug[0].toUpperCase() + slug.slice(1)] || slug; return p1 + escH(nm) + p2 + escH(nm) + p3; }) + b);
  }
  if (/<script src="\/js\/khmer-calendar\.js"/.test(out) && KC_W[lang]) {   // Khmer Calendar page (texts from js/khmer-calendar.js)
    const W = KC_W[lang], noIcon = (x) => String(x).replace(/^[\p{Extended_Pictographic}\p{Regional_Indicator}\uFE0F\u200D]+\s+/u, "");
    const ids = { eyebrow: "eyebrow", title: "title", intro: "intro", f1: "f1", f1d: "f1d", f2: "f2", f2d: "f2d", f3: "f3", f3d: "f3d", f4: "f4", f4d: "f4d", f5: "f5", f5d: "f5d",
      detailsTitle: "details", gregorianLabel: "greg", lunarTitle: "lunar", accuracyNote: "note", eventsTitle: "events", eventsText: "eventsText", upcomingTitle: "upcoming",
      todayBtn: "today", jumpLabel: "jump", footerData: "footer", aboutH: "aboutH", aboutP: "aboutP", lunarHead: "lunarHead", weekday: "pick", lunarText: "hint", lkAbout: "lkAbout", lkPrivacy: "lkPrivacy", lkTerms: "lkTerms", lkContact: "lkContact", srcH: "srcH", src1: "src1", src2: "src2", src3: "src3" };
    for (const [id, k] of Object.entries(ids)) {
      if (W[k] === undefined) continue;
      out = out.replace(new RegExp(`(<([a-z0-9]+)\\b[^>]*\\bid="${id}"[^>]*>)([^<]*)(</\\2>)`), (m, a, tag, t, b) => a + escH(/^f\d$/.test(k) ? noIcon(W[k]) : W[k]) + b);
    }
    if (W.more) out = out.replace(/(<span class="feature-more">)[^<]*(<\/span>)/g, `$1${escH(W.more)}$2`);
    if (W.key) out = out.replace(/(<div class="calendar-key">)[\s\S]*?(<\/div>)/, (m, a, b) => a + W.key.map((x) => `<span>${escH(x)}</span>`).join("") + b);
    out = out.replace(/(<div class="info-row"><span class="info-icon">[^<]*<\/span><span>)[^<]*(<\/span>)/g, ((n) => (m, a, b) => a + escH([W.rowEvent, W.rowMoon, W.rowYear][n++] || "") + b)(0));
    for (const [id, k] of [["prev", "aPrev"], ["next", "aNext"], ["dateJump", "aDate"], ["days", "aDays"]]) if (W[k]) out = out.replace(new RegExp(`(\\bid="${id}"[^>]*\\baria-label=")[^"]*`), `$1${escH(W[k])}`);
  }
  if (/\sdata-wed="/.test(out)) {
    const T = WED_TEXT[lang];
    if (T) {
      out = out.replace(/<([a-z0-9]+)(\b[^>]*\sdata-wed="([^"]+)"[^>]*)>([^<]*)<\/\1>/g, (m, tag, attrs, k) => (T[k] !== undefined ? `<${tag}${attrs}>${escH(T[k])}</${tag}>` : m));
      if (T.why) out = setInner(out, "wed-why", T.why.map((w) => `<article class="wed-why-card"><h3>${escH(w[0])}</h3><p>${escH(w[1])}</p></article>`).join(""));
      if (T.plan) out = setInner(out, "wed-plan", T.plan.map((w, i) => `<article class="wed-plan-card"><span class="wed-plan-n" aria-hidden="true">${i + 1}</span><h3>${escH(w[0])}</h3><p>${escH(w[1])}</p></article>`).join(""));
      if (T.tools) out = setInner(out, "wed-tools", T.tools.map((w) => `<a class="wed-tool" href="${w[2]}"><strong>${escH(w[0])}</strong><span>${escH(w[1])}</span></a>`).join(""));
      if (T.faq) out = setInner(out, "wed-faq", T.faq.map((q) => `<details class="chk-faq-item"><summary>${escH(q[0])}</summary><p>${escH(q[1])}</p></details>`).join(""));
      if (T.title) out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${escH(T.title)} | MyBirthSign</title>`);
    }
  }
  return out;
}

// ---------------------------------------------------------------- per-language <title> and description
// Khmer and Chinese pages get a title and description in their own language: from META_OVERRIDE below when a page is
// listed there, otherwise from that language's visible <h1> and first lead paragraph. English keeps the repo's own.
const SCRIPT_RE = { km: /[\u1780-\u17ff]/, zh: /[\u4e00-\u9fff]/ };
const META_OVERRIDE = JSON.parse(fs.readFileSync(path.join(ROOT, "scripts/page-meta.json"), "utf8"));
const unent = (s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
const plain = (h) => unent(h.replace(/<span[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/g, "").replace(/<(script|style)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
function clip(t, max) {
  if (t.length <= max) return t;
  const cut = t.slice(0, max), stop = Math.max(cut.lastIndexOf("។"), cut.lastIndexOf("。"), cut.lastIndexOf(". "));
  if (stop > max * 0.5) return cut.slice(0, stop + 1).trim();
  const sp = cut.lastIndexOf(" ");
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trim() + "…";
}
const KM_MON = ["មករា", "កុម្ភៈ", "មីនា", "មេសា", "ឧសភា", "មិថុនា", "កក្កដា", "សីហា", "កញ្ញា", "តុលា", "វិច្ឆិកា", "ធ្នូ"];
function pageMeta(out, lang, p) {
  const o = (META_OVERRIDE[p] || {})[lang] || {};
  const d = pageMetaAuto(out, lang, p);
  return { title: o.title || d.title, desc: o.desc || d.desc };
}
function pageMetaAuto(out, lang, p) {
  const re = SCRIPT_RE[lang];
  const df = /^\/blog\/daily-fortune-(\d{4})-(\d{2})-(\d{2})/.exec(p);
  if (df) {   // daily posts: dated title, same summary as the homepage list
    const [y, m, dd] = df.slice(1).map(Number);
    return lang === "zh" ? { title: `生肖每日运势 — ${y}年${m}月${dd}日`, desc: `${y}年${m}月${dd}日十二生肖运势，包括当天最旺的生肖和需要多加小心的生肖。` }
      : { title: `ជោគជតារាសីប្រចាំថ្ងៃ — ${dd} ${KM_MON[m - 1]} ${y}`, desc: `ជោគជតារាសីថ្ងៃទី ${dd} ${KM_MON[m - 1]} ${y} សម្រាប់សត្វទាំង 12 រួមទាំងសត្វដែលសំណាងល្អបំផុត និងសត្វដែលត្រូវប្រុងប្រយ័ត្ន។` };
  }
  const bodyStart = out.indexOf("</header>") > 0 ? out.indexOf("</header>") : out.indexOf("<body");
  const body = out.slice(bodyStart);
  const h1m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/.exec(body);
  const h1 = h1m ? plain(h1m[1]) : "";
  let desc = "";
  const after = h1m ? body.slice(h1m.index) : body;
  for (const m of after.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    if (/^<p\b[^>]*\bclass="[^"]*\bfe-meta\b/.test(m[0])) continue;   // the "Updated … · by Ratha" line is not a description
    const t = plain(m[1]);
    if (t.length >= 40 && re.test(t)) { desc = t; break; }
  }
  let title = h1 && re.test(h1) ? h1 : "";
  if (title && /^\/blog\/zodiac-year-/.test(p)) {   // animal guides: "<animal year>: personality, years & compatibility", lead from the overview
    // Chinese: the title answers the common search "马年是哪几年 / 属马的年份" (Search Console queries 马年, 馬年年份, 鸡生肖年份)
    const zhA = lang === "zh" ? title.replace(/年$/, "") : "";
    title = lang === "zh" ? `${title}是哪几年？属${zhA}年份表、性格与配对` : title + "៖ បុគ្គលិកលក្ខណៈ ឆ្នាំកំណើត និងគូស្រករ";
    const ov = new RegExp(`id="overview(-${lang})?"`).exec(out);
    if (ov) { let acc = ""; for (const m of out.slice(ov.index).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) { const t = plain(m[1]); if (!re.test(t)) continue; acc += (acc ? (lang === "zh" ? "" : " ") : "") + t; if (acc.length >= 60) break; } if (acc) desc = acc; }
    if (zhA) desc = `属${zhA}的是哪些年份？查看${h1}年份表（每年的起止日期和五行）、属${zhA}人的性格、幸运象征、事业、爱情和生肖配对。`;
  }
  return { title, desc: desc ? clip(desc, 160) : "" };
}
function setMeta(out, lang, p) {
  if (lang === "en") return out;
  const m = pageMeta(out, lang, p), re = SCRIPT_RE[lang], o = (META_OVERRIDE[p] || {})[lang] || {};
  const curT = (/<title>([\s\S]*?)<\/title>/.exec(out) || [])[1] || "", curD = (/<meta name="description" content="([^"]*)"/.exec(out) || [])[1] || "";
  if (re.test(curT) && !o.title) m.title = unent(curT);   // already written in this language (e.g. by prerenderPageText): keep it, copy it to og/twitter
  if (re.test(curD) && !o.desc) m.desc = unent(curD);
  if (m.title) {
    const t = escAttr(/MyBirthSign/.test(m.title) ? m.title : m.title + " | MyBirthSign");
    out = out.replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
      .replace(/(<meta property="og:title" content=")[^"]*/, `$1${t}`).replace(/(<meta name="twitter:title" content=")[^"]*/, `$1${t}`);
  }
  if (m.desc) {
    const d = escAttr(m.desc);
    out = out.replace(/(<meta name="description" content=")[^"]*/, `$1${d}`)
      .replace(/(<meta property="og:description" content=")[^"]*/, `$1${d}`).replace(/(<meta name="twitter:description" content=")[^"]*/, `$1${d}`);
  }
  return out;
}
// a Khmer / Chinese version that would only repeat the English text is not published (it redirects to English)
function hasOwnText(out, lang) {
  const body = out.slice(Math.max(0, out.indexOf("</header>")));
  const t = plain(body.replace(/<footer[\s\S]*$/, ""));
  const own = (t.match(lang === "km" ? /[\u1780-\u17ff]/g : /[\u4e00-\u9fff]/g) || []).length;
  const latin = (t.match(/[A-Za-z]{3,}/g) || []).length;
  return !(latin > 300 && own < latin * 0.3);
}

function variant(html, lang, p, langs = LANGS) {
  if (p === "/404") langs = [];   // the not-found page: no alternates, and no saved-language redirect (it is shown at any address)
  // 1. drop the other languages' blocks (in Chinese an English block stays where there is no Chinese block next to it)
  const blocks = findBlocks(html).filter((b) => !b.parent);
  const remove = [];
  for (const b of blocks) {
    if (b.lang === lang) continue;
    if (lang === "zh" && b.lang === "en") {
      // is there a zh block among this block's directly neighbouring blocks (skipping over km / en blocks)?
      const sibs = blocks.filter((o) => o !== b);
      let hasZh = false;
      let j = nextNonSpace(html, b.end);
      for (;;) {
        const o = sibs.find((s) => s.start === j);
        if (!o) break;
        if (o.lang === "zh") { hasZh = true; break; }
        j = nextNonSpace(html, o.end);
      }
      if (!hasZh) {
        let k = prevNonSpace(html, b.start);
        for (;;) {
          const o = blocks.find((s) => s.end === k);
          if (!o) break;
          if (o.lang === "zh") { hasZh = true; break; }
          k = prevNonSpace(html, o.start);
        }
      }
      if (!hasZh) continue;   // English fallback stays
    }
    remove.push(b);
  }
  remove.sort((a, b) => b.start - a.start);
  let out = html;
  for (const b of remove) out = out.slice(0, b.start) + out.slice(b.end);

  // 1b. pages whose words come from their own script dictionaries (compatibility, wedding date) get those words written
  //     into the Khmer / Chinese HTML, the same text the script puts there after load
  if (lang !== "en") out = prerenderPageText(out, lang);

  // 2. <html lang> + data-site-lang
  out = out.replace(/<html\b[^>]*>/i, `<html lang="${HTML_LANG[lang]}" data-site-lang="${lang}"${langs.length < LANGS.length ? ` data-site-langs="${langs.join(" ")}"` : ""}>`);

  // 3. canonical / og:url / hreflang alternates
  out = out.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${urlFor(p, lang)}">`);
  out = out.replace(/<meta property="og:url" content="[^"]*">/, `<meta property="og:url" content="${urlFor(p, lang)}">`);
  if (p !== "/" && !p.endsWith("/")) out = out.split(`"${SITE}${p}.html"`).join(`"${SITE}${p}"`);   // the page's own address in its structured data, without ".html" too
  out = out.replace(/\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g, "");
  const alts = langs.map((l) => `<link rel="alternate" hreflang="${HREFLANG[l]}" href="${urlFor(p, l)}">`).join("\n") +
    `\n<link rel="alternate" hreflang="x-default" href="${urlFor(p, "en")}">`;
  if (langs.length) {
    out = out.replace(/(<link rel="canonical" href="[^"]*">)/, `$1\n${alts}`);
    if (!/hreflang="x-default"/.test(out)) out = out.replace(/<\/head>/i, `${alts}\n</head>`);
  }
  if (lang !== "en") out = out.replace(/<meta property="og:locale" content="[^"]*">/, `<meta property="og:locale" content="${lang === "km" ? "km_KH" : "zh_CN"}">`);

  // 2b. title and description in this page's language
  out = setMeta(out, lang, p);
  // 2c. structured data is written in English (headline, FAQ text, English URL); it must match the visible page, so the
  //     Khmer and Chinese versions carry none rather than English markup
  if (lang !== "en") out = out.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "");

  // 3b. empty "Ad space" placeholder boxes (hidden by CSS, but still text in the HTML) are left out of the published pages
  out = out.replace(/\s*<div class="ad-slot[^"]*"[^>]*>[^<]*<\/div>/g, "");

  // 3c. daily fortune posts: the day animal repeats every 12 days, so posts 12 days apart are nearly the same page.
  //     Visitors can still open every post; search engines are asked not to index them (they still follow the links).
  if (/^\/blog\/daily-fortune-\d{4}-\d{2}-\d{2}/.test(p) && !/<meta name="robots"/.test(out)) {
    out = out.replace(/(<meta name="viewport"[^>]*>)/, `$1\n<meta name="robots" content="noindex, follow">`);
  }

  // 4. Khmer pages carry no Google AdSense code (Khmer is not an AdSense language; their Adsterra ads come from js/ads.js)
  if (lang === "km") {
    out = out.replace(/\s*<script[^>]*pagead2\.googlesyndication\.com[^>]*><\/script>/gi, "");
    out = out.replace(/\s*<ins class="adsbygoogle"[\s\S]*?<\/ins>/gi, "");
    out = out.replace(/\s*<script>\s*\(adsbygoogle[\s\S]*?<\/script>/gi, "");
  }

  // 6. write this language's UI strings into the HTML (the script would do it after load anyway; this way the page
  //    reads right without script, e.g. the English page's language buttons say "KH" / "CN", not Khmer / Chinese script)
  {
    const S = UI[lang] || {};
    out = out.replace(/(<([a-zA-Z0-9]+)\b[^>]*\sdata-i18n="([^"]+)"[^>]*>)([^<]*)(<\/\2>)/g, (m, open, tag, key, text, close) =>
      S[key] !== undefined && String(S[key]).indexOf("<") < 0 ? open + esc(S[key]) + close : m);
    out = out.replace(/(\sdata-i18n-placeholder="([^"]+)"[^>]*?\splaceholder=")[^"]*(")/g, (m, a, key, b) => (S[key] !== undefined ? a + escAttr(S[key]) + b : m));
  }
  if (lang !== "en") {
    // site-internal absolute page links stay in this language (assets and other folders are left alone)
    out = out.replace(/(\shref=")\/(?!km\/|zh\/|css\/|js\/|images\/|data\/|future\/|\/)([^"#?]*)([^"]*)"/g, (m, a, pth, rest) => {
      if (/\.(?!html$)[a-z0-9]{2,5}$/i.test(pth)) return m;   // a file such as /sitemap.xml or /ads.txt
      return `${a}${prefix(lang)}/${pth}${rest}"`;
    });
  }
  // 7. language buttons -> real links to this page in each language (after step 6, which must not touch them)
  out = out.replace(/<a href="[^"]*"(\s+data-lang-switch="(en|km|zh)")/g, (m, rest, l) => `<a href="${langs.includes(l) ? hrefFor(p, l) : hrefFor("/", l)}"${rest}`);   // no version in that language: its home page
  return out;
}

// ---------------------------------------------------------------- page speed (Core Web Vitals), applied to every published page
// 1. Google Fonts: display=optional instead of swap. A web font that is not ready within a moment is skipped for that
//    page view (it is cached for the next one), so text never jumps when the font arrives (layout shift).
// 2. The site's own scripts at the end of <body> load with "defer": downloaded in parallel and run in the same order
//    once the page is parsed, before DOMContentLoaded, so they no longer hold up the page. Inline scripts on the site
//    wait for DOMContentLoaded before using them. Scripts in <head>, inline scripts and external scripts are untouched.
// 4. One language file per language: js/i18n.<lang>.js is js/i18n.js with the interface text (UI_STRINGS) cut down to
//    the page's language plus English (the fallback every t() lookup already uses). Each page only uses its own
//    language, so this is the same text with much less to download and run. Made fresh from js/i18n.js on every build.
function i18nBundles() {
  const src = fs.readFileSync(path.join(ROOT, "js", "i18n.js"), "utf8");
  const start = src.indexOf("const UI_STRINGS =");
  if (start < 0) throw new Error("js/i18n.js: const UI_STRINGS not found");
  let i = src.indexOf("{", start), depth = 0, str = null, end = -1;
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (str) { if (c === "\\") j++; else if (c === str) str = null; continue; }
    if (c === '"' || c === "'" || c === "`") { str = c; continue; }
    if (c === "/" && src[j + 1] === "/") { j = src.indexOf("\n", j); continue; }
    if (c === "/" && src[j + 1] === "*") { j = src.indexOf("*/", j) + 1; continue; }
    if (c === "{") depth++; else if (c === "}" && --depth === 0) { end = j + 1; break; }
  }
  if (end < 0) throw new Error("js/i18n.js: UI_STRINGS not closed");
  const U = vm.runInNewContext("(" + src.slice(i, end) + ")");
  for (const lang of LANGS) {
    if (!U[lang]) throw new Error(`js/i18n.js: UI_STRINGS.${lang} missing`);
    const keep = lang === "en" ? { en: U.en } : { en: U.en, [lang]: U[lang] };
    const out = src.slice(0, i) + JSON.stringify(keep) + src.slice(end);
    new vm.Script(out);   // must still be valid JavaScript
    fs.writeFileSync(path.join(DIST, "js", `i18n.${lang}.js`), `/* made by scripts/build-site.mjs from js/i18n.js: interface text for "${lang}"${lang === "en" ? "" : " and English"} only */\n` + out);
  }
}
function speed(out, lang) {
  if (lang) out = out.replace(/(<script\b[^>]*\bsrc="[^"]*js\/)i18n\.js((?:\?[^"]*)?")/g, `$1i18n.${lang}.js$2`);
  out = out.replace(/(https:\/\/fonts\.googleapis\.com\/css2\?[^"']*?)display=swap/g, "$1display=optional");
  // 3. pages with the night-sky hero (daily fortunes, animal pages): fetch its picture and the gold animal figure at once,
  //    instead of after the stylesheet is read (they are the largest element on screen). Same address as the CSS uses.
  const fxCss = /<link rel="stylesheet" href="([^"]*)css\/fortune\.css">/.exec(out);
  if (fxCss && /class="fx-hero[ "]/.test(out) && !/hero-night-m\.webp" media/.test(out)) {
    const pre = fxCss[1], fig = /class="fx-hero[^"]*fx-hero--([a-z]+)/.exec(out);
    const tags = `<link rel="preload" as="image" href="${pre}images/fortune/hero-night-m.webp" media="(max-width: 600px)" fetchpriority="high">` +
      `<link rel="preload" as="image" href="${pre}images/fortune/hero-night.webp" media="(min-width: 601px)">` +
      (fig && fs.existsSync(path.join(ROOT, "images", "gold", fig[1] + ".webp")) ? `<link rel="preload" as="image" href="${pre}images/gold/${fig[1]}.webp" fetchpriority="high">` : "");
    out = out.replace(fxCss[0], tags + fxCss[0]);
  }
  const i = out.indexOf("</head>");
  if (i < 0) return out;
  const body = out.slice(i).replace(/<script\b([^>]*\bsrc="(?!https?:|\/\/)[^"]+\.js(?:\?[^"]*)?"[^>]*)><\/script>/g, (m, attrs) =>
    /\b(defer|async|type="module")\b/.test(attrs) ? m : `<script${attrs} defer></script>`);
  return out.slice(0, i) + body;
}

// ---------------------------------------------------------------- walk the repo
function copyFile(src, dest) { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(src, dest); }
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });
let pages = 0, copied = 0;
const noOwn = [];   // [lang, path] versions that are not published
const pageList = [];
function publish(rel, html) {   // one repo page -> its English / Khmer / Chinese versions in dist/
  const p = pagePath(rel, html);
  const blk = findBlocks(html);   // only pages written in language blocks with none for a language can lack it (pages translated by data-i18n keep all three)
  // blog articles written only in English (no language blocks at all, e.g. the holiday guides and weekly articles) are English-only
  const enOnlyArticle = rel.startsWith("blog" + path.sep) && !blk.length && /<html lang="en"/.test(html);
  const langs = LANGS.filter((l) => l === "en" || (!enOnlyArticle && (!blk.some((x) => x.lang === "en") || blk.some((x) => x.lang === l) || hasOwnText(variant(html, l, p), l))));
  for (const lang of LANGS) {
    if (!langs.includes(lang)) { noOwn.push([lang, p]); continue; }
    const dest = path.join(DIST, lang === "en" ? "" : lang, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, speed(variant(html, lang, p, langs), lang));
  }
  pageList.push(p);
  pages++;
}
(function walk(dir) {
  for (const name of fs.readdirSync(path.join(ROOT, dir))) {
    const rel = dir ? `${dir}/${name}` : name;
    if (!dir && SKIP.has(name)) continue;
    if (name === ".DS_Store") continue;
    const abs = path.join(ROOT, rel);
    if (fs.statSync(abs).isDirectory()) { walk(rel); continue; }
    const isPage = name.endsWith(".html") && !rel.startsWith("future/") && !/^google[0-9a-f]+\.html$/.test(name);
    if (!isPage) { copyFile(abs, path.join(DIST, rel)); copied++; continue; }
    publish(rel, fs.readFileSync(abs, "utf8"));
  }
})("");
// the All Articles page (/articles): made from the cards on blog.html at build time (scripts/articles-page.mjs)
publish("articles.html", articlesPage(ROOT));

// ---------------------------------------------------------------- private Video Studio at /studio/ (not linked, noindex, not in the sitemap)
// made by scripts/content/build-video-tool.mjs; copied as it is (no language versions, no ads)
const studioDir = path.join(ROOT, "docs", "video-prompts", "studio");
if (fs.existsSync(studioDir)) for (const f of fs.readdirSync(studioDir)) copyFile(path.join(studioDir, f), path.join(DIST, "studio", f));

i18nBundles();

// ---------------------------------------------------------------- scheduled articles: stay hidden until 06:00 Cambodia time on their date
// An article made with scripts/content/weekly-article.py goes live on its "published" date at 06:00 (UTC+7). Until then
// this build leaves its page out and drops every card and link to it (blog page, homepage, other articles), the sitemap
// and its redirects. .github/workflows/scheduled-posts.yml starts a fresh build each morning so it appears on time.
const SCHEDULED = (() => {
  const dir = path.join(ROOT, "scripts", "content", "weekly"), now = Date.now(), out = [];
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith(".json")) continue;
    try {
      const s = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      if (s.slug && /^\d{4}-\d{2}-\d{2}$/.test(s.published || "") && Date.parse(`${s.published}T06:00:00+07:00`) > now) out.push(s.slug);
    } catch { /* not an article spec */ }
  }
  return out;
})();
if (SCHEDULED.length) {
  const esc = (s) => s.replace(/[-.]/g, "\\$&");
  const alt = SCHEDULED.map(esc).join("|");
  const href = `href="[^"]*?(?:${alt})(?:\\.html)?"`;
  const card = new RegExp(`(?:<li[^>]*>\\s*)?<a class="(?:bv2-guide-card|bv2-latest-card|hm-bc)[^"]*" ${href}>[\\s\\S]*?</a>(?:\\s*</li>)?\\n?`, "g");
  const link = new RegExp(`<a ${href}[^>]*>([\\s\\S]*?)</a>`, "g");
  const more = new RegExp(`<a class="fe-more" ${href}>[^<]*</a>`, "g");   // "Read the full … guide" links on the five elements page
  // a link marked data-until-live (e.g. "Rat horoscope 2027 →" on the 2027 predictions page) is left out completely, text and all,
  // until its article goes live, instead of being shown as plain text
  const hidden = new RegExp(`\\s?<a ${href}[^>]*\\sdata-until-live[^>]*>[\\s\\S]*?</a>`, "g");
  const isSched = new RegExp(`(?:^|/)(?:${alt})\\.html$`);
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f), st = fs.statSync(p);
      if (st.isDirectory()) { walk(p); continue; }
      if (!f.endsWith(".html")) continue;
      if (isSched.test(p.split(path.sep).join("/"))) { fs.unlinkSync(p); continue; }
      const h = fs.readFileSync(p, "utf8"), n = h.replace(card, "").replace(more, "").replace(hidden, "").replace(link, "$1");
      if (n !== h) fs.writeFileSync(p, n);
    }
  })(DIST);
  for (let i = noOwn.length - 1; i >= 0; i--) if (SCHEDULED.some((s) => noOwn[i][1] === `/blog/${s}`)) noOwn.splice(i, 1);
  console.log(`build-site: scheduled, not live yet: ${SCHEDULED.join(", ")}`);
}

// ---------------------------------------------------------------- "Related articles" row and day-to-day links
// More pages per visit: every English article gets three related articles (picture cards, picked from the cards on
// blog.html by shared topic words), placed just before the "What's next?" box (or at the end of the main content).
// Every daily fortune page (all three languages) gets links to the previous and next day when those pages exist.
{
  const blogHtml = fs.readFileSync(path.join(DIST, "blog.html"), "utf8");
  const enPart = blogHtml.slice(Math.max(0, blogHtml.indexOf('data-lang-content="en"')));
  const seen = new Set(), CAT = [];
  const cre = /<a\b(?=[^>]*class="(bv2-guide-card|bv2-latest-card|bv2-zodiac-card)\b)[^>]*href="blog\/([a-z0-9-]+)\.html"[^>]*>([\s\S]*?)<\/a>/g;
  let cm;
  while ((cm = cre.exec(enPart))) {
    const slug = cm[2], body = cm[3];
    if (seen.has(slug) || !fs.existsSync(path.join(DIST, "blog", slug + ".html"))) continue;
    seen.add(slug);
    const img = (body.match(/<img[^>]*src="([^"]+)"/) || [])[1], alt = (body.match(/<img[^>]*alt="([^"]*)"/) || [])[1] || "";
    const title = ((body.match(/<h3>([\s\S]*?)<\/h3>/) || [])[1] || "").trim();
    if (!img || !title) continue;
    CAT.push({ slug, img: "/" + img.replace(/^\/+/, ""), alt, title, animal: cm[1] === "bv2-zodiac-card" });
  }
  const STOP = new Set("the a an and or of in for to your my is are why how what when with on at by chinese zodiac blog guide".split(" "));
  const words = (t) => new Set(t.toLowerCase().replace(/<[^>]+>/g, " ").split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !STOP.has(w)));
  const KH = /khmer|cambodia|buddhist|kathen|vassa|holiday|independence|coronation|water-festival|wedding|peace|pchum|lunar/;
  const group = (slug) => (KH.test(slug) ? "kh" : "zod");
  const esc = (t) => String(t).replace(/&(?!amp;|lt;|gt;|quot;|#)/g, "&amp;").replace(/"/g, "&quot;");
  const REL_CSS = '<style>.mbs-rel{margin:34px 0 10px}.mbs-rel h2{margin:0 0 14px!important;font-size:1.35rem}.mbs-rel-row{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}'
    + '.mbs-rel a.mbs-rel-card{display:flex;flex-direction:column;border:1px solid #6f5a9e;border-radius:14px;overflow:hidden;background:#1b1734;text-decoration:none;color:#f3efff}'
    + '.mbs-rel .mbs-rel-card img{display:block;width:100%;height:150px!important;max-height:150px;object-fit:cover;background:#15122e;margin:0;border-radius:0}.mbs-rel-card span{display:block;padding:10px 12px 12px;color:#f2d27d;font-weight:700;line-height:1.35;font-size:.98rem}'
    + '.mbs-rel-out{max-width:900px;margin:34px auto 10px;padding:0 22px}.mbs-rel h2{color:#e9ca79;font-family:\'Playfair Display\',Georgia,serif}.mbs-rel a.mbs-rel-card:hover{border-color:#d8b962}@media(max-width:620px){.mbs-rel-row{grid-template-columns:1fr;gap:10px}.mbs-rel a.mbs-rel-card{flex-direction:row;align-items:center}.mbs-rel .mbs-rel-card img{width:104px;min-width:104px;height:72px!important;max-height:72px}.mbs-rel-card span{padding:8px 12px;font-size:.95rem}}</style>';
  let relCount = 0;
  for (const f of fs.readdirSync(path.join(DIST, "blog"))) {
    const slug = f.replace(/\.html$/, "");
    if (!f.endsWith(".html") || slug.startsWith("daily-fortune")) continue;
    const p = path.join(DIST, "blog", f);
    let h = fs.readFileSync(p, "utf8");
    if (h.includes('class="mbs-rel"')) continue;
    const h1 = ((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
    const me = CAT.find((c) => c.slug === slug) || { title: h1, animal: false }, mine = words(slug + " " + me.title), g = group(slug);
    const scored = CAT.filter((c) => c.slug !== slug).map((c, i) => {
      const w = words(c.slug + " " + c.title); let sc = 0;
      for (const x of w) if (mine.has(x)) sc += 3;
      if (group(c.slug) === g) sc += 2;
      if (c.animal && !me.animal) sc -= 1;           // prefer full articles over the short animal pages
      return [sc, -i, c];
    }).sort((a, b) => b[0] - a[0] || b[1] - a[1]).slice(0, 3).map((x) => x[2]);
    const row = `<section class="mbs-rel" aria-label="Related articles"><h2>Related articles</h2><div class="mbs-rel-row">`
      + scored.map((c) => `<a class="mbs-rel-card" href="/blog/${c.slug}"><img src="${c.img}" alt="${esc(c.alt)}" loading="lazy" width="640" height="360"><span>${c.title}</span></a>`).join("")
      + `</div></section>`;
    const ns = h.indexOf('<aside class="next-steps"'), mEnd = h.indexOf("</main>"), foot = h.lastIndexOf("<footer");
    const at = ns > 0 ? ns : mEnd > 0 ? mEnd : foot;
    if (at < 0) continue;
    // outside any content column (no "What's next?" box and no <main>): give the row its own centred width
    h = h.slice(0, at) + (ns < 0 && mEnd < 0 ? row.replace('class="mbs-rel"', 'class="mbs-rel mbs-rel-out"') : row) + h.slice(at);
    h = h.replace("</head>", REL_CSS + "</head>");
    fs.writeFileSync(p, h); relCount++;
  }
  // previous / next day on the daily fortune pages
  const DN = {
    en: { prev: "← Previous day", next: "Next day →", d: (x) => `${x.getUTCDate()} ${x.toLocaleString("en-GB", { month: "long", timeZone: "UTC" })} ${x.getUTCFullYear()}` },
    km: { prev: "← ថ្ងៃមុន", next: "ថ្ងៃបន្ទាប់ →", d: (x) => `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear()}` },
    zh: { prev: "← 前一天", next: "后一天 →", d: (x) => `${x.getUTCFullYear()}年${x.getUTCMonth() + 1}月${x.getUTCDate()}日` },
  };
  const DAY_CSS = '<style>.mbs-days{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;max-width:1100px;margin:26px auto;padding:0 16px}'
    + '.mbs-days a{display:inline-flex;flex-direction:column;gap:2px;padding:12px 18px;border:1px solid #7e673a;border-radius:14px;background:#1b1734;color:#f2d27d;text-decoration:none;font-weight:700;line-height:1.3}'
    + '.mbs-days a small{color:#d7d1e8;font-weight:400}.mbs-days a.mbs-next{margin-left:auto;text-align:right}</style>';
  let dayCount = 0;
  for (const [lang, dir] of [["en", "blog"], ["km", "km/blog"], ["zh", "zh/blog"]]) {
    const full = path.join(DIST, dir);
    if (!fs.existsSync(full)) continue;
    const have = new Set(fs.readdirSync(full).filter((f) => /^daily-fortune-\d{4}-\d\d-\d\d\.html$/.test(f)));
    for (const f of have) {
      const iso = f.slice(14, 24), day = Date.parse(iso + "T00:00:00Z");
      const nb = (k) => { const x = new Date(day + k * 86400000); return [x, `daily-fortune-${x.toISOString().slice(0, 10)}.html`]; };
      const [px, pf] = nb(-1), [nx, nf] = nb(1), T = DN[lang];
      if (!have.has(pf) && !have.has(nf)) continue;
      const p = path.join(full, f); let h = fs.readFileSync(p, "utf8");
      if (h.includes('class="mbs-days"')) continue;
      const nav = `<nav class="mbs-days" aria-label="Other days">`
        + (have.has(pf) ? `<a class="mbs-prev" href="${pf.replace(/\.html$/, "")}">${T.prev}<small>${T.d(px)}</small></a>` : "")
        + (have.has(nf) ? `<a class="mbs-next" href="${nf.replace(/\.html$/, "")}">${T.next}<small>${T.d(nx)}</small></a>` : "")
        + `</nav>`;
      const e = h.indexOf("</main>");
      if (e < 0) continue;
      h = h.slice(0, e) + nav + h.slice(e);
      h = h.replace("</head>", DAY_CSS + "</head>");
      fs.writeFileSync(p, h); dayCount++;
    }
  }
  console.log(`build-site: related-articles row on ${relCount} English articles; day links on ${dayCount} daily fortune pages`);
}

// ---------------------------------------------------------------- Adsterra ad slots (English, Chinese and Khmer pages)
// (Khmer pages were added at the owner's request on 26/10/2026.) Between sections: Native Banner ads and banners in different
// sections (the owner's choice, 29/10/2026). At most three native spots per page (first, middle, last); one Native Banner code can
// show only once per page, so js/ads.js gives the native spots the codes it has (top spot first) and shows a banner (data-fallback)
// in a native spot that has no code. Side ads stay banners.
// Khmer pages (/km/): the same Adsterra spots since 04/11/2026 (the owner's choice; from 29/10 they had local ads only). js/ads.js
// puts running ads from local businesses (js/local-ads.js) in a Khmer page's first spots. Khmer pages never carry Google AdSense code.
{
  const SKIP = /^(about|privacy|terms|contact|404|google[0-9a-f]+)\.html$/;
  const CSS = '<style>.mbs-ad{display:flex;justify-content:center;align-items:center;margin:18px auto;max-width:100%;overflow:hidden;clear:both}.mbs-ad[data-ad=top]{min-height:50px}.mbs-ad[data-ad=box],.mbs-ad[data-ad=mid]{min-height:250px}@media(min-width:760px){.mbs-ad[data-ad=mid]{min-height:90px}}@media(min-width:760px){.mbs-ad[data-ad=top]{min-height:90px}}.mbs-ad iframe{max-width:100%}.mbs-ad[data-ad=native]{display:block;width:100%;max-width:min(1100px,100%)}.mbs-ad[data-ad=local]{display:none;width:100%;max-width:min(728px,100%);margin:22px auto}.mbs-ad[data-ad=local].on{display:block}.mbs-rail{position:absolute;top:0;z-index:5;width:160px;min-height:600px;display:none}.mbs-rail-left{left:12px}.mbs-rail-right{right:12px}html.mbs-rails .mbs-rail{display:block}html.mbs-rails body{padding-left:184px;padding-right:184px}html.mbs-rails .site-header,html.mbs-rails .mbs-bleed{margin-left:-184px;margin-right:-184px}@media(max-width:1599px){html.mbs-rails .fx-grid{grid-template-columns:repeat(3,1fr)}}</style>';
  const slot = (k, fb) => `<div class="mbs-ad" data-ad="${k}"${fb ? ` data-fallback="${fb}"` : ""} aria-label="Advertisement"></div>`;
  let pagesWithAds = 0;
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f), st = fs.statSync(p);
      const rel = path.relative(DIST, p).split(path.sep);
      if (st.isDirectory()) { if (!(rel.length === 1 && f === "studio")) walk(p); continue; }
      if (!f.endsWith(".html") || SKIP.test(f) && rel.length <= 2) continue;
      let h = fs.readFileSync(p, "utf8");
      if (h.includes('class="mbs-ad"')) {
        // Pages with hand-placed ad slots still need the shared styles and loader.
        let changed = false;
        if (!h.includes('.mbs-ad{')) { h = h.replace("</head>", CSS + "</head>"); changed = true; }
        if (!h.includes('/js/ads.js')) { h = h.replace("</head>", '<script src="/js/ads.js" defer></script></head>'); changed = true; }
        if (changed) fs.writeFileSync(p, h);
        continue;
      }
      const isHome = rel.length <= 2 && f === "index.html" && (rel.length === 1 || rel[0] === "zh" || rel[0] === "km");
      const m = h.indexOf("<main");
      if (isHome && m > 0) {
        // homepage: no ad above the hero; one ad before every main section after it (fx-sec sections and the final call to
        // action) and one at the end: native ads before the first section, about halfway down and at the end, banners
        // (728x90 / 300x250) before the other sections
        const end = h.indexOf("</main>", m), starts = [];
        const re = /<section class="(?:fx-sec\b|hm-final\b)[^"]*"/g; re.lastIndex = m; let mt;
        while ((mt = re.exec(h)) && mt.index < end) starts.push(mt.index);
        const picks = new Set([starts[0], starts[Math.floor(starts.length / 2)]]);
        for (const at of starts.reverse()) h = h.slice(0, at) + (picks.has(at) ? slot("native", "mid") : slot("mid")) + h.slice(at);
        const e = h.indexOf("</main>", m);
        h = h.slice(0, e) + slot("native", "mid") + h.slice(e);
        h = h.replace("</head>", `${CSS}<script src="/js/ads.js" defer></script></head>`);
        fs.writeFileSync(p, h); pagesWithAds++;
        continue;
      }
      // no banner right under the menu bar: the top of every page stays clean (the owner asked for this)
      if (m > 0 && /^<main[^>]*class="[^"]*\blayout\b/.test(h.slice(m, m + 200))) {
        // a grid page (Khmer calendar): the native banner goes right after the grid, nothing inside it
        const e = h.indexOf("</main>", m);
        h = h.slice(0, e + 7) + slot("native") + h.slice(e + 7);
      } else if (m > 0) {
        // the in-content native ad goes between top-level blocks of <main> (never inside a card or grid): the 3rd
        // (or 2nd) section or heading at the shallowest nesting level
        const end = h.indexOf("</main>", m), cands = [];
        const re = /<(\/?)(div|section|article|aside|ul|ol|figure|nav|details)\b[^>]*>|<h2\b/g;
        re.lastIndex = h.indexOf(">", m) + 1; let depth = 0, mt;
        while ((mt = re.exec(h)) && mt.index < end) {
          if (mt[0].startsWith("<h2")) { cands.push([depth, mt.index]); continue; }
          if (mt[1]) { depth--; continue; }
          if (mt[2] === "section" || mt[2] === "article") cands.push([depth, mt.index]);
          depth++;
        }
        // a page that already has its own between-sections slot (the Checker's) gets no second one beside it
        const ownBox = /<div class="mbs-ad\b[^"]*"[^>]*data-ad="(?:box|native)"/.test(h);
        if (ownBox) cands.length = 0;
        const minD = Math.min(...cands.map((c) => c[0])), top = cands.filter((c) => c[0] === minD).map((c) => c[1]);
        const at = top.length >= 3 ? top[2] : top.length === 2 ? top[1] : -1;
        // long pages (over 1,300 words in the main content): a second one about 60% of the way down
        const words = h.slice(m, end).replace(/<(script|style)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
        const at2 = words > 1300 && top.length >= 6 ? top[Math.floor(top.length * 0.6)] : -1;
        // native ad in the first spot, a 300x250 banner in the second (long pages), a native ad again near the end (a banner
        // there while there is only one native code)
        if (at2 > at + 1 && at > 0) h = h.slice(0, at2) + slot("box") + h.slice(at2);
        if (at > 0) h = h.slice(0, at) + slot("native", "box") + h.slice(at);
        // and one more: just before the "What's next?" box on articles (higher than the very end), else at the end
        const ns = h.indexOf('<aside class="next-steps"', m), e = h.indexOf("</main>", m);
        const ne = ns > 0 && ns < e ? ns : e;
        if (ne > 0) h = h.slice(0, ne) + slot("native", "box") + h.slice(ne);
      } else {
        const fo = h.lastIndexOf("<footer");
        if (fo > 0) h = h.slice(0, fo) + slot("native") + h.slice(fo);
      }
      // the loader only once (the Checker page already includes it)
      h = h.replace("</head>", CSS + (h.includes('src="/js/ads.js"') ? "" : '<script src="/js/ads.js" defer></script>') + "</head>");
      fs.writeFileSync(p, h); pagesWithAds++;
    }
  })(DIST);
  console.log(`build-site: ad slots on ${pagesWithAds} pages (English, Khmer and Chinese)`);
}

// ---------------------------------------------------------------- Localized blog article ads
// The generic pass above places ads in the default language content. Add matching placements
// inside Khmer and Chinese language wrappers so those versions also display in-content banners.
{
  const slot = '<div class="mbs-ad" data-ad="native" data-ad-origin="localized-blog-v2" aria-label="Advertisement"></div>';
  function findWrapperEnd(html, openEnd) {
    const re = /<\/?div\b[^>]*>/gi;
    re.lastIndex = openEnd;
    let depth = 1, m;
    while ((m = re.exec(html))) {
      if (/^<\/div/i.test(m[0])) depth--;
      else if (!/\/\s*>$/.test(m[0])) depth++;
      if (depth === 0) return m.index;
    }
    return -1;
  }
  function sectionBoundaries(block) {
    const re = /<\/?section\b[^>]*>/gi, out = [];
    let depth = 0, m;
    while ((m = re.exec(block))) {
      if (/^<\/section/i.test(m[0])) {
        depth--;
        if (depth === 0) out.push(re.lastIndex);
      } else if (!/\/\s*>$/.test(m[0])) {
        depth++;
      }
    }
    return out;
  }
  let changed = 0;
  function walk(d) {
    if (!fs.existsSync(d)) return;
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f), st = fs.statSync(p);
      if (st.isDirectory()) { if (f !== "studio") walk(p); continue; }
      if (!f.endsWith(".html")) continue;
      let html = fs.readFileSync(p, "utf8");
      if (html.includes('data-ad-origin="localized-blog-v2"')) continue;
      const opens = [...html.matchAll(/<div\b[^>]*data-lang-content=["'](km|zh)["'][^>]*>/gi)];
      const inserts = [];
      for (const m of opens) {
        const start = m.index + m[0].length;
        const end = findWrapperEnd(html, start);
        if (end < 0) continue;
        const boundaries = sectionBoundaries(html.slice(start, end));
        // After the hero and after several content sections; keep ads between sections, never paragraphs.
        for (const n of [0, 4]) if (boundaries[n] !== undefined) inserts.push(start + boundaries[n]);
      }
      for (const at of inserts.sort((a, b) => b - a)) html = html.slice(0, at) + slot + html.slice(at);
      if (inserts.length) { fs.writeFileSync(p, html); changed++; }
    }
  }
  walk(path.join(DIST, "blog"));
  console.log(`build-site: localized blog ad slots added to ${changed} pages`);
}

// ---------------------------------------------------------------- "Follow us" links (YouTube, Telegram) in every page footer
{
  const FOLLOW = { en: "Follow us", km: "តាមដានយើង", zh: "关注我们" };
  const row = (l) => `<p class="mbs-follow" style="margin:10px 0 0;font-size:.9rem">${FOLLOW[l]}: <a href="https://www.youtube.com/@mybirthsign" target="_blank" rel="noopener">YouTube</a> · <a href="https://t.me/MyBirthSign" target="_blank" rel="noopener">Telegram</a></p>`;
  (function walk(d) {
    for (const f of fs.readdirSync(d)) {
      const p = path.join(d, f), st = fs.statSync(p);
      if (st.isDirectory()) { if (f !== "studio") walk(p); continue; }
      if (!f.endsWith(".html")) continue;
      const rel = path.relative(DIST, p).split(path.sep);
      const l = rel[0] === "km" ? "km" : rel[0] === "zh" ? "zh" : "en";
      const h = fs.readFileSync(p, "utf8");
      if (h.includes("mbs-follow")) continue;
      const i = h.lastIndexOf("</footer>");
      if (i < 0) continue;
      fs.writeFileSync(p, h.slice(0, i) + row(l) + h.slice(i));
    }
  })(DIST);
}

// ---------------------------------------------------------------- links to pages that only exist in English
// A Khmer or Chinese page that links to /km/... or /zh/... of an English-only article would send readers (and Google)
// through a redirect; point those links straight at the English page instead.
{
  const toEn = new Map();
  for (const [l, np] of noOwn) { toEn.set(prefix(l) + np, np); if (!np.endsWith("/")) toEn.set(prefix(l) + np + ".html", np); else toEn.set(prefix(l) + np + "index.html", np); }
  for (const l of ["km", "zh"]) {
    (function walk(d) {
      if (!fs.existsSync(d)) return;
      for (const f of fs.readdirSync(d)) {
        const p = path.join(d, f), st = fs.statSync(p);
        if (st.isDirectory()) { walk(p); continue; }
        if (!f.endsWith(".html")) continue;
        const dirUrl = "/" + path.relative(DIST, path.dirname(p)).split(path.sep).join("/");
        const h = fs.readFileSync(p, "utf8");
        const n = h.replace(/href="([^"#?]+)([#?][^"]*)?"/g, (m, u, rest) => {
          if (/^(https?:|mailto:|tel:|\/\/)/.test(u)) return m;
          const abs = u.startsWith("/") ? u : path.posix.normalize(path.posix.join(dirUrl, u));
          return toEn.has(abs) ? `href="${toEn.get(abs)}${rest || ""}"` : m;
        });
        if (n !== h) fs.writeFileSync(p, n);
      }
    })(path.join(DIST, l));
  }
}

// ---------------------------------------------------------------- sitemap: every page in all three languages
// addresses are written without ".html", the same as each page's canonical tag
const smPath = path.join(DIST, "sitemap.xml");
if (fs.existsSync(smPath)) {
  const sm = fs.readFileSync(smPath, "utf8");
  const out = sm.replace(/  <url><loc>https:\/\/mybirthsign\.com([^<]*)<\/loc>(.*?)<\/url>\n?/g, (m, p, rest) =>
    /^\/blog\/daily-fortune-/.test(p) ? "" :   // noindex pages stay out of the sitemap (see step 3c)
    SCHEDULED.some((s) => p === `/blog/${s}` || p === `/blog/${s}.html`) ? "" :   // scheduled, not live yet

    LANGS.filter((l) => !noOwn.some(([nl, np]) => nl === l && np === ((p || "/").replace(/\.html$/, "")))).map((l) => `  <url><loc>${urlFor((p || "/").replace(/\.html$/, ""), l)}</loc>${rest}</url>`).join("\n") + "\n");
  fs.writeFileSync(smPath, out);
}

// ---------------------------------------------------------------- _redirects: /km/... and /zh/... share the same files
const R = ["# GENERATED by scripts/build-site.mjs — the Khmer and Chinese folders reuse the site's files"];
for (const l of ["km", "zh"]) {
  for (const d of ASSET_DIRS) R.push(`/${l}/${d}/*  /${d}/:splat  200`);
  for (const f of fs.readdirSync(DIST)) {
    const st = fs.statSync(path.join(DIST, f));
    if (st.isFile() && !f.endsWith(".html") && !["_redirects", "sitemap.xml", "robots.txt", "ads.txt"].includes(f)) R.push(`/${l}/${f}  /${f}  200`);
  }
  for (const [nl, np] of noOwn) if (nl === l) { R.push(`${prefix(l)}${np}  ${np}  301`); if (np.endsWith("/")) R.push(`${prefix(l)}${np}index.html  ${np}  301`); else R.push(`${prefix(l)}${np}.html  ${np}  301`); }
  R.push(`/${l}/zodiac-guide  /${l}/animals.html  200`);
  R.push(`/${l}/khmer-lunar-calendar-birth-date  /${l}/blog/khmer-lunar-calendar-birth-date.html  301`);
  R.push(`/${l}/khmer-lunar-calendar-birth-date.html  /${l}/blog/khmer-lunar-calendar-birth-date.html  301`);
}
// /blog/daily-fortune and /today (and their /km and /zh versions): always today's fortune page, for the "What's next" box on articles and for ads.
// The day comes from data/daily/latest.json, which the daily job moves forward at midnight Cambodia time (and that push
// rebuilds the site); if that page is missing, /today goes to the blog page instead.
try {
  let day = "";
  try { day = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "daily", "latest.json"), "utf8")).date || ""; } catch { /* no file: use the pages */ }
  // latest.json only moves when the day's AI wording passes its checks; when it does not (the AI key stopped working on
  // 09/11/2026) the day's fortune page is still published with the standard wording, so /today uses the newest fortune page
  // published up to today (Cambodia time), and never a page made ahead for tomorrow (16/12/2026)
  const khToday = new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const made = fs.readdirSync(path.join(DIST, "blog")).map((f) => (/^daily-fortune-(\d{4}-\d{2}-\d{2})\.html$/.exec(f) || [])[1]).filter((d) => d && d <= khToday).sort();
  if (made.length && made[made.length - 1] > day) day = made[made.length - 1];
  const ok = /^\d{4}-\d{2}-\d{2}$/.test(day) && fs.existsSync(path.join(DIST, "blog", `daily-fortune-${day}.html`));
  for (const l of LANGS) {
    // /blog/daily-fortune shows today's page under that short address (a rewrite, not a redirect: the address stays)
    if (ok) for (const s of ["", ".html"]) R.push(`${prefix(l)}/blog/daily-fortune${s}  ${prefix(l)}/blog/daily-fortune-${day}.html  200`);
    R.push(`${prefix(l)}/today  ${ok ? `${prefix(l)}/blog/daily-fortune` : `${prefix(l)}/blog`}  302`);
  }
} catch { for (const l of LANGS) R.push(`${prefix(l)}/today  ${prefix(l)}/blog  302`); }
fs.writeFileSync(path.join(DIST, "_redirects"), R.join("\n") + "\n");
console.log(`build-site: ${pages} pages x ${LANGS.length} languages, ${copied} other files -> dist/` + (noOwn.length ? `; not published (no own text, redirected to English): ${noOwn.map(([l, q]) => l + q).join(", ")}` : ""));
