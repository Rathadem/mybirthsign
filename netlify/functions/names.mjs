// netlify/functions/names.mjs  ->  https://mybirthsign.com/api/names
//
// The website's name tools (names.html): baby name ideas, the meaning of a name, shop / business name ideas.
// The page sends { mode, ui, langs, date?, gender?, family?, name?, what?, page?, exclude? } and gets the answer as JSON
// (see netlify/lib/names.mjs). An AI writes it when its key is set; otherwise the built-in lists answer.
//
// Netlify environment variables:
//   GEMINI_API_KEY     Google Gemini key (free tier, from aistudio.google.com) — used first when set (owner's choice, 20/12/2026)
//   GEMINI_MODEL       optional, a Gemini model id (default: the first of netlify/lib/gemini.mjs MODELS the key may use)
//   STUDIO_AI_KEY / ANTHROPIC_API_KEY   the Anthropic key, used when there is no Gemini key (NAMES_AI_KEY overrides both)
//   NAMES_AI_MODEL     optional Claude model, default claude-haiku-4-5-20251001
//   NAMES_IP_LIMIT     optional, AI answers per visitor per day (default 20; after that the built-in lists answer)
//   NAMES_DAILY_CAP    optional, AI answers per day for the whole site (default 200), within Gemini's free limits
//
// Privacy: what a visitor types is sent to the AI (Google, or Anthropic) to write the answer and is not logged here; on
// Google's free tier Google may use it to improve its products (privacy.html says so). Answers are kept
// for 30 days in Netlify Blobs under the request's zodiac sign (not the exact birth date), so the next visitor with the
// same request gets them at once. The daily limit counts visitors by a one-way hash of their address that changes every day.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import { prepare, answer, phnomPenhToday, MODEL_DEFAULT } from "../lib/names.mjs";
import { geminiCaller } from "../lib/gemini.mjs";

export const config = { path: "/api/names" };

const BUDGET_MS = 8500;                 // Netlify may stop a function after 10 s
const CACHE_DAYS = 30;
const env = (k) => {
  try { const v = globalThis.Netlify && globalThis.Netlify.env.get(k); if (v) return v; } catch { /* not on Netlify */ }
  return process.env[k] || "";
};
const MODEL = () => env("NAMES_AI_MODEL") || MODEL_DEFAULT;
const AI_KEY = () => env("NAMES_AI_KEY") || env("ANTHROPIC_API_KEY") || env("STUDIO_AI_KEY");
const GEMINI_KEY = () => env("GEMINI_API_KEY");
// which AI answers: Gemini when its key is set, else Claude when its key is set and not refused lately
function pickAI(deadline) {
  if (GEMINI_KEY()) return { ai: geminiCaller({ key: GEMINI_KEY(), model: env("GEMINI_MODEL"), deadline }), aiName: "gemini" };
  if (AI_KEY() && Date.now() >= keyRefusedUntil) return { ai: claude(deadline), aiName: "claude" };
  return null;
}
const num = (k, d) => Math.max(0, parseInt(env(k) || String(d), 10) || 0);
const isProduction = (context) => !(context && context.deploy && context.deploy.context && context.deploy.context !== "production");
const store = (context) => getStore({ name: isProduction(context) ? "names" : "names-preview", consistency: "strong" });
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

// only the website itself (and Netlify previews / local tests) may use the tool
function allowedOrigin(req) {
  const o = req.headers.get("origin") || "";
  if (!o) return false;
  try {
    const h = new URL(o).hostname;
    return h === "mybirthsign.com" || h === "www.mybirthsign.com" || h.endsWith("--stellar-pixie-7e0955.netlify.app") || h === "stellar-pixie-7e0955.netlify.app" || h === "localhost" || h === "127.0.0.1";
  } catch { return false; }
}

// a key that is refused (401/403) is not tried again for 10 minutes on this instance
let keyRefusedUntil = 0;
function claude(deadline) {
  return async (system, messages) => {
    const key = AI_KEY();
    if (!key) throw Object.assign(new Error("no AI key"), { code: "no-ai-key" });
    if (Date.now() < keyRefusedUntil) throw Object.assign(new Error("key refused"), { code: "key-refused" });
    const ms = Math.max(2000, deadline - Date.now() - 400);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: MODEL(), max_tokens: 1100, temperature: 0.8, system, messages }),
      });
      if (!r.ok) {
        if (r.status === 401 || r.status === 403) keyRefusedUntil = Date.now() + 600e3;
        const tx = await r.text().catch(() => "");
        console.error("names: Claude", r.status, tx.slice(0, 200));
        throw Object.assign(new Error("upstream"), { code: "claude-" + r.status });
      }
      const j = await r.json();
      return (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    } finally { clearTimeout(t); }
  };
}

const hashKey = (s) => crypto.createHash("sha256").update(s).digest("hex").slice(0, 40);

export default async (req, context) => {
  const started = Date.now();
  if (req.method === "GET") {
    const u = new URL(req.url);
    if (u.searchParams.has("status")) return json({ ok: true, ai: { provider: GEMINI_KEY() ? "gemini" : AI_KEY() ? "claude" : "none", geminiKeySet: !!GEMINI_KEY(), claudeKeySet: !!AI_KEY(), keySet: !!(GEMINI_KEY() || AI_KEY()) }, ipLimit: num("NAMES_IP_LIMIT", 20), dailyCap: num("NAMES_DAILY_CAP", 200) });
    return json({ ok: false, error: "use POST" }, 405);
  }
  if (req.method !== "POST") return json({ ok: false, error: "use POST" }, 405);
  if (!allowedOrigin(req)) return json({ ok: false, error: "forbidden" }, 403);
  let body;
  try {
    const raw = await req.text();
    if (raw.length > 4000) return json({ ok: false, error: "too-big" }, 413);
    body = JSON.parse(raw);
  } catch { return json({ ok: false, error: "bad-json" }, 400); }

  const today = phnomPenhToday();
  const prep = prepare(body, today);
  if (prep.error) return json({ ok: false, error: prep.error }, 400);
  const st = store(context), ck = "answer-" + hashKey(prep.key);

  // 1. the same request answered by the AI in the last 30 days
  try {
    const hit = await st.get(ck, { type: "json" });
    if (hit && hit.res && Date.now() - (hit.at || 0) < CACHE_DAYS * 864e5) return json({ ...hit.res, cached: true });
  } catch (e) { console.error("names: cache read failed", e && e.name); }

  // 2. may the AI answer? (a key set, this visitor and the site under today's limits)
  let ai = null, aiName = "";
  const pick = pickAI(started + BUDGET_MS);
  if (pick) {
    const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "";
    const who = hashKey(`${today}|${ip}|mybirthsign names`), lk = "limits-" + today;
    try {
      const L = (await st.get(lk, { type: "json" })) || { all: 0, by: {} };
      if ((L.by[who] || 0) < num("NAMES_IP_LIMIT", 20) && L.all < num("NAMES_DAILY_CAP", 200)) {
        L.by[who] = (L.by[who] || 0) + 1; L.all += 1;
        await st.setJSON(lk, L);
        ai = pick.ai; aiName = pick.aiName;
      }
    } catch (e) { console.error("names: limits failed", e && e.name); }
  }

  // 3. for "More names", the names already shown (from the cached earlier pages, else from the page) are left out
  let exclude = Array.isArray(body.exclude) ? body.exclude.filter((x) => typeof x === "string").map((x) => x.slice(0, 40)).slice(0, 40) : [];
  if (ai && prep.req.page > 0) {
    const shown = [];
    for (let p = 0; p < prep.req.page; p++) {
      try {
        const k = prepare({ ...body, page: p }, today).key, hit = await st.get("answer-" + hashKey(k), { type: "json" });
        if (hit && hit.res && hit.res.names) shown.push(...hit.res.names.map((n) => n.name));
      } catch { /* not cached */ }
    }
    if (shown.length) exclude = shown;
  }

  const res = await answer(prep, { ai, aiName, exclude });
  if (res.source !== "list") {
    try { await st.setJSON(ck, { at: Date.now(), res }); } catch (e) { console.error("names: cache save failed", e && e.name); }
  }
  console.log(`names: mode=${prep.req.mode} ui=${prep.req.ui} source=${res.source}${res.aiError ? " aiError=" + res.aiError : ""} in ${Date.now() - started} ms`);
  const { aiError, ...pub } = res;
  return json(pub);
};
