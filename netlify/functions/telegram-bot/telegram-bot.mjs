// netlify/functions/telegram-bot/telegram-bot.mjs  ->  https://mybirthsign.com/api/telegram-bot
//
// The MyBirthSign Telegram bot (Kru Toch / គ្រូតូច). Telegram sends every private message to this address (a
// webhook); the bot answers in the same chat with the website's calculators and pages (see core.mjs).
// It is the same bot that posts the daily fortune to the @MyBirthSign channel (telegram-daily.mjs); that keeps
// working, because posting does not depend on how the bot receives messages.
//
// Netlify environment variables:
//   TELEGRAM_BOT_TOKEN        the bot token (already set for the channel posts)
//   STUDIO_AI_KEY / ANTHROPIC_API_KEY   the Anthropic key (TELEGRAM_BOT_AI_KEY overrides both)
//   TELEGRAM_BOT_MODEL        optional, default claude-haiku-4-5-20251001 (fast enough for Telegram)
//   TELEGRAM_BOT_DAILY_LIMIT  optional, questions per person per day, default 40
//
// Owner actions (.github/workflows/telegram-bot.yml, "Run workflow"): setup (connects the webhook and sets the
// bot's commands and description), status, test (asks a question without sending anything to Telegram).
// They are accepted only with a GitHub Actions sign-in token from this repository's main branch, so no extra
// password exists anywhere.
//
// Privacy: for each chat the bot keeps the birthdays the person sent, the last few messages (so it can follow the
// conversation) and a daily question count, in Netlify Blobs. /reset deletes them. Message text is never logged.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";
import { answer, loadSiteIndex, loadDaily, getEngine, TEXT, detectLang, langFromCode, phnomPenhToday, SITE } from "./core.mjs";
import { prepare as namesPrepare, answer as namesAnswer, toText as namesText, nameInput } from "../../lib/names.mjs";
import { geminiCaller } from "../../lib/gemini.mjs";

export const config = { path: "/api/telegram-bot" };

const TG = "https://api.telegram.org";
const OIDC_ISS = "https://token.actions.githubusercontent.com";
const OIDC_AUD = "mybirthsign-telegram-bot";
const REPO = "Rathadem/mybirthsign";
const BUDGET_MS = 9000;                       // Netlify may stop a function after 10 s

const env = (k) => {
  try { const v = globalThis.Netlify && globalThis.Netlify.env.get(k); if (v) return v; } catch { /* not on Netlify */ }
  return process.env[k] || "";
};
const MODEL = () => env("TELEGRAM_BOT_MODEL") || "claude-haiku-4-5-20251001";
const AI_KEY = () => env("TELEGRAM_BOT_AI_KEY") || env("ANTHROPIC_API_KEY") || env("STUDIO_AI_KEY");
const DAILY_LIMIT = () => Math.max(1, parseInt(env("TELEGRAM_BOT_DAILY_LIMIT") || "40", 10) || 40);
const hookSecret = (token) => crypto.createHmac("sha256", token).update("mybirthsign telegram webhook").digest("hex").slice(0, 48);
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const json = (obj, status = 200) => new Response(JSON.stringify(obj, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms) => Promise.race([p, sleep(ms).then(() => null)]);
const isProduction = (context) => !(context && context.deploy && context.deploy.context && context.deploy.context !== "production");
const store = (context) => getStore({ name: isProduction(context) ? "telegram-bot" : "telegram-bot-preview", consistency: "strong" });

// ------------------------------------------------------------------ Telegram API (the token never reaches a log)
async function tg(token, method, body, ms = 5000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`${TG}/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body || {}), signal: ctl.signal });
    const j = await r.json().catch(() => ({ ok: false, description: "bad reply" }));
    if (!j.ok) console.error(`telegram-bot: ${method} failed`, j.error_code || r.status, j.description || "");
    return j;
  } catch (e) {
    console.error(`telegram-bot: ${method} error`, e && e.name);
    return { ok: false, description: e && e.name };
  } finally { clearTimeout(t); }
}

function parts(text, max = 3900) {
  const out = [];
  let s = String(text);
  while (s.length > max) {
    let cut = s.lastIndexOf("\n", max);
    if (cut < max * 0.5) cut = s.lastIndexOf(" ", max);
    if (cut < max * 0.5) cut = max;
    out.push(s.slice(0, cut).trim());
    s = s.slice(cut).trim();
  }
  if (s) out.push(s);
  return out;
}
async function send(token, chat, text) {
  for (const p of parts(text)) await tg(token, "sendMessage", { chat_id: chat, text: p });
}

// ------------------------------------------------------------------ Claude
function claudeWith(deadline, maxTokens = 900) {
  return async (system, messages) => {
    const key = AI_KEY();
    if (!key) throw Object.assign(new Error("no AI key"), { code: "no-ai-key" });
    const ms = Math.max(2500, deadline - Date.now() - 700);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST", signal: ctl.signal,
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body: JSON.stringify({ model: MODEL(), max_tokens: maxTokens, system, messages }),
      });
      if (!r.ok) {
        const tx = await r.text().catch(() => "");
        console.error("telegram-bot: Claude", r.status, tx.slice(0, 300));
        throw Object.assign(new Error("upstream"), { code: "claude-" + r.status });
      }
      const j = await r.json();
      return (j.content || []).filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    } finally { clearTimeout(t); }
  };
}

// ------------------------------------------------------------------ name tools (/babyname, /namemeaning, /shopname)
// The same tools as https://mybirthsign.com/names (netlify/lib/names.mjs): Gemini when GEMINI_API_KEY is set, else Claude
// when its key works, else the built-in lists.
const NAME_CMDS = ["babyname", "namemeaning", "shopname", "names"];
const NAMES_HELP = {
  en: "👶 Name tools (also at https://mybirthsign.com/names):\n\n/babyname 15/08/2027 girl\nBaby name ideas for a birth date or due date. Add boy or girl, and km, en, zh or mix (all three) for the name language, and a family name if you like.\n\n/namemeaning Sokha\nThe meaning of a name (add a birth date to see how it fits the zodiac).\n\n/shopname coffee shop km en\nShop name ideas (add the owner's birth date if you like).",
  km: "👶 កម្មវិធីជ្រើសឈ្មោះ (មាននៅ https://mybirthsign.com/km/names ផងដែរ)៖\n\n/babyname 15/08/2027 ស្រី\nគំនិតឈ្មោះកូន តាមថ្ងៃកំណើត ឬថ្ងៃគ្រប់ខែ។ បន្ថែម ប្រុស ឬ ស្រី ហើយ ខ្មែរ អង់គ្លេស ចិន ឬ បញ្ចូលគ្នា សម្រាប់ភាសាឈ្មោះ និងនាមត្រកូល បើចង់។\n\n/namemeaning សុខា\nអត្ថន័យនៃឈ្មោះ (បន្ថែមថ្ងៃកំណើត ដើម្បីមើលថាត្រូវនឹងរាសីឬទេ)។\n\n/shopname ហាងកាហ្វេ ខ្មែរ\nគំនិតឈ្មោះហាង (បន្ថែមថ្ងៃកំណើតម្ចាស់ហាង បើចង់)។",
  zh: "👶 起名工具（网页版：https://mybirthsign.com/zh/names）：\n\n/babyname 15/08/2027 女\n按出生日期或预产期推荐宝宝名字。可以加上 男 或 女，以及名字语言 中文、英文、高棉语 或 组合，也可以加上姓氏。\n\n/namemeaning 欣怡\n查询名字的含义（加上出生日期，可看看与生肖是否相合）。\n\n/shopname 咖啡店 中文\n店铺起名建议（也可以加上店主的出生日期）。",
};
async function nameCommand(c, args, L, token, chat, started) {
  const input = c === "names" ? null : nameInput(c, args, L);
  if (!input) { await send(token, chat, NAMES_HELP[L]); return false; }
  const prep = namesPrepare(input);
  if (prep.error) { await send(token, chat, NAMES_HELP[L]); return false; }
  tg(token, "sendChatAction", { chat_id: chat, action: "typing" }, 2000);
  const gkey = env("GEMINI_API_KEY");
  const res = await namesAnswer(prep, gkey ? { ai: geminiCaller({ key: gkey, model: env("GEMINI_MODEL"), deadline: started + BUDGET_MS }), aiName: "gemini" }
    : { ai: AI_KEY() ? claudeWith(started + BUDGET_MS, 1100) : null, aiName: "claude" });
  await send(token, chat, namesText(res, L, `${SITE}/${L === "en" ? "" : L + "/"}names?from=tg`));
  console.log(`telegram-bot: name tool ${prep.req.mode} lang=${L} source=${res.source}${res.aiError ? " aiError=" + res.aiError : ""} in ${Date.now() - started} ms`);
  return true;
}

// ------------------------------------------------------------------ one Telegram message
async function handleUpdate(upd, token, context, started) {
  const msg = upd && upd.message;
  if (!msg || !msg.chat || msg.chat.type !== "private") return;           // groups and channels are not answered
  const chat = msg.chat.id, key = "chat-" + chat, st = store(context);
  let S = {};
  try { S = (await st.get(key, { type: "json" })) || {}; } catch (e) { console.error("telegram-bot: state read failed", e && e.name); }
  if (S.lastUpdate && upd.update_id <= S.lastUpdate) return;                // Telegram sent it again
  S.lastUpdate = upd.update_id;
  const save = async (state) => { try { await st.setJSON(key, { ...state, at: Date.now() }); } catch (e) { console.error("telegram-bot: state save failed", e && e.name); } };
  const hint = langFromCode(msg.from && msg.from.language_code);
  let text = String(msg.text || "").trim().slice(0, 1200);
  const L = text ? detectLang(text.replace(/^\/\w+(@\w+)?/, ""), S.lang || hint) : (S.lang || hint);

  if (!text) { await send(token, chat, TEXT.notText[L]); await save(S); return; }
  const cmd = /^\/(\w+)(?:@\w+)?\s*(.*)$/s.exec(text);
  if (cmd) {
    const c = cmd[1].toLowerCase(), CL = S.lang || hint;
    if (c === "reset") { try { await st.delete(key); } catch { /* nothing kept */ } await send(token, chat, TEXT.reset[CL]); return; }
    if (NAME_CMDS.includes(c)) {
      const NL = cmd[2] ? detectLang(cmd[2], CL) : CL, today = phnomPenhToday();
      if (S.day !== today) { S.day = today; S.count = 0; }
      if ((S.count || 0) >= DAILY_LIMIT()) { await send(token, chat, TEXT.limit[NL]); await save(S); return; }
      if (await nameCommand(c, cmd[2], NL, token, chat, started)) S.count = (S.count || 0) + 1;
      await save({ ...S, lang: NL }); return;
    }
    if (c === "today") text = cmd[2] || TEXT.today[CL];
    else if (c === "start" || c === "help" || !cmd[2]) { await send(token, chat, TEXT.start[CL]); await save({ ...S, lang: CL }); return; }
    else text = cmd[2];                                                     // "/ask what is ..." -> the question
  }

  const today = phnomPenhToday();
  if (S.day !== today) { S.day = today; S.count = 0; }
  if ((S.count || 0) >= DAILY_LIMIT()) { await send(token, chat, TEXT.limit[L]); await save(S); return; }
  S.count = (S.count || 0) + 1;

  tg(token, "sendChatAction", { chat_id: chat, action: "typing" }, 2000);
  const typing = setInterval(() => tg(token, "sendChatAction", { chat_id: chat, action: "typing" }, 2000), 4500);
  try {
    const [idx, daily] = await Promise.all([within(loadSiteIndex(fetch, SITE), 2500), within(loadDaily(fetch, SITE), 2500)]);
    const res = await answer({ text, state: S, langHint: hint, ai: claudeWith(started + BUDGET_MS), siteIndex: idx, daily, today });
    clearInterval(typing);
    await send(token, chat, res.reply);
    await save(res.state);
    console.log(`telegram-bot: answered lang=${res.lang} ai=${res.usedAI} passages=${res.passages.length} facts=${res.facts.length} in ${Date.now() - started} ms`);
  } finally { clearInterval(typing); }
}

// ------------------------------------------------------------------ owner actions (GitHub Actions sign-in)
let jwks = { at: 0, keys: [] };
const b64u = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");
async function fromOwnerWorkflow(req) {
  const m = /^Bearer\s+(\S+)$/.exec(req.headers.get("authorization") || "");
  if (!m) return false;
  const [h, p, sig] = m[1].split(".");
  if (!sig) return false;
  let head, claims;
  try { head = JSON.parse(b64u(h)); claims = JSON.parse(b64u(p)); } catch { return false; }
  if (head.alg !== "RS256") return false;
  if (!jwks.keys.length || Date.now() - jwks.at > 3600e3) {
    try { const r = await fetch(OIDC_ISS + "/.well-known/jwks"); jwks = { at: Date.now(), keys: (await r.json()).keys || [] }; } catch { return false; }
  }
  const k = jwks.keys.find((x) => x.kid === head.kid);
  if (!k) return false;
  const ok = crypto.verify("RSA-SHA256", Buffer.from(h + "." + p), crypto.createPublicKey({ key: { kty: k.kty, n: k.n, e: k.e }, format: "jwk" }), b64u(sig));
  const now = Date.now() / 1000;
  return ok && claims.iss === OIDC_ISS && claims.aud === OIDC_AUD && claims.repository === REPO && claims.ref === "refs/heads/main" && claims.exp > now && (claims.nbf || 0) <= now + 60;
}

async function status(token) {
  const [me, hook] = await Promise.all([tg(token, "getMe"), tg(token, "getWebhookInfo")]);
  const idx = await within(loadSiteIndex(fetch, SITE), 4000), daily = await within(loadDaily(fetch, SITE), 3000);
  const w = hook.result || {};
  return {
    bot: me.ok ? { username: "@" + me.result.username, name: me.result.first_name, link: "https://t.me/" + me.result.username } : { error: me.description },
    webhook: { connected: w.url === SITE + "/api/telegram-bot", url: w.url || "(none)", pending: w.pending_update_count, lastError: w.last_error_message || null, lastErrorAt: w.last_error_date ? new Date(w.last_error_date * 1000).toISOString() : null, allowed: w.allowed_updates || null },
    engine: !!getEngine(), siteIndex: idx ? { passages: idx.docs.length, built: idx.built } : null, dailyReading: daily ? daily.date : null,
    ai: { keySet: !!AI_KEY(), model: MODEL() }, dailyLimit: DAILY_LIMIT(),
  };
}

const COMMANDS = {
  en: [["start", "Start / how to use"], ["today", "Today's fortune for the 12 signs"], ["babyname", "Baby name ideas (add a date, e.g. 15/08/2027 girl)"], ["namemeaning", "The meaning of a name"], ["shopname", "Shop name ideas"], ["reset", "Delete my birthday and our chat"], ["help", "What I can do"]],
  km: [["start", "ចាប់ផ្ដើម / របៀបប្រើ"], ["today", "សំណាងថ្ងៃនេះ សម្រាប់រាសីទាំង 12"], ["babyname", "គំនិតឈ្មោះកូន (ឧ. 15/08/2027 ស្រី)"], ["namemeaning", "អត្ថន័យនៃឈ្មោះ"], ["shopname", "គំនិតឈ្មោះហាង"], ["reset", "លុបថ្ងៃកំណើត និងការជជែករបស់ខ្ញុំ"], ["help", "អ្វីដែលខ្ញុំអាចជួយបាន"]],
  zh: [["start", "开始 / 使用方法"], ["today", "今日 12 生肖运势"], ["babyname", "宝宝起名（例如 15/08/2027 女）"], ["namemeaning", "名字含义"], ["shopname", "店铺起名"], ["reset", "删除我的生日和聊天记录"], ["help", "我能做什么"]],
};
const ABOUT = {
  en: ["Kru Toch ✨ Your Friendly Zodiac Guide from mybirthsign.com", "Kru Toch ✨ Your Friendly Zodiac Guide from MyBirthSign (mybirthsign.com).\n\nSend your birthday to get your Chinese zodiac sign, check love or business compatibility, and ask about today's luck, Khmer and Chinese traditions, festivals and anything on the website. English, ខ្មែរ, 中文.\n\nZodiac readings are tradition, for fun."],
  km: ["គ្រូតូច ✨ អ្នកណែនាំរាសីរបស់ ផ្កាយកំណើត (mybirthsign.com)", "គ្រូតូច ✨ អ្នកណែនាំរាសីរបស់ ផ្កាយកំណើត (mybirthsign.com)។\n\nផ្ញើថ្ងៃកំណើតរបស់អ្នក ដើម្បីដឹងរាសីចិន ពិនិត្យភាពត្រូវគ្នាក្នុងស្នេហា ឬជំនួញ និងសួរពីសំណាងថ្ងៃនេះ ប្រពៃណីខ្មែរ និងចិន ពិធីបុណ្យ និងអ្វីៗដែលមាននៅលើគេហទំព័រ។\n\nការទស្សន៍ទាយរាសី ជាប្រពៃណី សម្រាប់ការកម្សាន្ត។"],
  zh: ["Kru Toch ✨ MyBirthSign 生肖向导（mybirthsign.com）", "Kru Toch ✨ MyBirthSign（mybirthsign.com）的生肖向导。\n\n发送你的生日查看生肖，测试爱情或事业配对，并询问今日运势、高棉和中国的传统与节日，以及网站上的任何内容。\n\n生肖解读属于传统文化，仅供娱乐。"],
};

async function setup(token) {
  const before = await Promise.all([tg(token, "getMyShortDescription"), tg(token, "getMyDescription")]);
  const steps = {};
  steps.webhook = await tg(token, "setWebhook", { url: SITE + "/api/telegram-bot", secret_token: hookSecret(token), allowed_updates: ["message"], max_connections: 20 });
  for (const [lang, list] of Object.entries(COMMANDS)) {
    const lc = lang === "en" ? {} : { language_code: lang };
    steps["commands_" + lang] = await tg(token, "setMyCommands", { commands: list.map(([command, description]) => ({ command, description })), ...lc });
    steps["short_" + lang] = await tg(token, "setMyShortDescription", { short_description: ABOUT[lang][0], ...lc });
    steps["about_" + lang] = await tg(token, "setMyDescription", { description: ABOUT[lang][1], ...lc });
  }
  return {
    replaced: { shortDescription: (before[0].result || {}).short_description || "", description: (before[1].result || {}).description || "" },
    steps: Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.ok ? "ok" : v.description || "failed"])),
    status: await status(token),
  };
}

// ------------------------------------------------------------------ entry
export default async (req, context) => {
  const started = Date.now();
  const token = env("TELEGRAM_BOT_TOKEN");
  if (!token) return json({ error: "TELEGRAM_BOT_TOKEN is not set" }, 503);
  const action = new URL(req.url).searchParams.get("action") || "";

  if (action) {
    if (!(await fromOwnerWorkflow(req))) return json({ error: "not allowed" }, 403);
    if (action === "status") return json(await status(token));
    if (action === "setup") {
      if (!isProduction(context)) return json({ error: "setup only runs on the live site" }, 409);
      return json(await setup(token));
    }
    if (action === "test" && req.method === "POST") {
      let body = {};
      try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const text = String(body.text || "").slice(0, 1200);
      if (!text) return json({ error: "text is empty" }, 400);
      const [idx, daily] = await Promise.all([within(loadSiteIndex(fetch, SITE), 4000), within(loadDaily(fetch, SITE), 3000)]);
      const res = await answer({ text, state: body.state || {}, langHint: body.lang || "en", ai: claudeWith(Date.now() + BUDGET_MS), siteIndex: idx, daily });
      return json({ ...res, model: MODEL() });
    }
    return json({ error: "unknown action" }, 400);
  }

  if (req.method !== "POST") return new Response("MyBirthSign Telegram bot", { status: 200, headers: { "content-type": "text/plain" } });
  if (!same(req.headers.get("x-telegram-bot-api-secret-token") || "", hookSecret(token))) return new Response("forbidden", { status: 403 });
  let upd;
  try { upd = await req.json(); } catch { return new Response("ok"); }
  const work = handleUpdate(upd, token, context, started).catch((e) => console.error("telegram-bot: update failed", e && (e.code || e.name)));
  // answer Telegram at once so it never re-sends the message; finish the reply in the background
  if (context && typeof context.waitUntil === "function") { context.waitUntil(work); return new Response("ok"); }
  await work;
  return new Response("ok");
};
