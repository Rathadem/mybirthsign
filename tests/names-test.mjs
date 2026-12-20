// Name tools: the built-in answers, the checks on Claude's replies, the Telegram command parser and the /api/names
// function (with a local Netlify Blobs server and a fake Claude).   node tests/names-test.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { BlobsServer } from "@netlify/blobs/server";
import { prepare, answer, checkReply, zodiacFor, lookupName, nameInput, toText, parseDate } from "../netlify/lib/names.mjs";
import { KM_NAMES, EN_NAMES, ZH_NAMES, MIX_NAMES, BIZ } from "../netlify/lib/names-data.mjs";
import { geminiCaller, MODELS, _resetGemini } from "../netlify/lib/gemini.mjs";

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.error("FAIL:", msg); } };
const TODAY = "2026-12-20";

// ---------------------------------------------------------------- data
const KM = /[\u1780-\u17ff]/, ZH = /[\u3400-\u9fff]/;
for (const n of KM_NAMES) ok(KM.test(n[0]) && /^[A-Z][a-z]+$/.test(n[1]) && ["boy", "girl", "any"].includes(n[2]) && n[4].length === 3 && KM.test(n[4][1]) && ZH.test(n[4][2]), "km name " + n[1]);
for (const n of EN_NAMES) ok(/^[A-Z][a-z]+$/.test(n[0]) && n[4].length === 3 && KM.test(n[4][1]) && ZH.test(n[4][2]), "en name " + n[0]);
for (const n of ZH_NAMES) ok(ZH.test(n[0]) && !KM.test(n[0]) && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(n[1]) && KM.test(n[4][1]), "zh name " + n[0]);
for (const n of MIX_NAMES) ok(KM.test(n[3][0]) && Object.keys(n[4]).length, "mix " + n[3][1]);
for (const l of ["km", "zh", "en"]) for (const n of BIZ[l]) ok(n[3].length === 3, "biz " + n[0]);
const allNames = [...KM_NAMES.map((n) => n[0]), ...EN_NAMES.map((n) => n[0]), ...ZH_NAMES.map((n) => n[0])];
ok(new Set(allNames).size === allNames.length, "no name listed twice");

// ---------------------------------------------------------------- zodiac (from the site's calculator)
ok(zodiacFor("1989-03-10", TODAY).animal === "Snake" && zodiacFor("1989-03-10", TODAY).element === "Earth", "1989-03-10 Earth Snake");
ok(zodiacFor("2027-02-05", TODAY).animal === "Horse" && zodiacFor("2027-02-05", TODAY).bornBeforeLunarNewYear, "due 05/02/2027: Horse (before Lunar New Year)");
ok(zodiacFor("2027-02-05", TODAY).lunarNewYear === "2027-02-06", "Lunar New Year shown for the birth year");
ok(zodiacFor("2027-02-06", TODAY).animal === "Goat" && zodiacFor("2027-02-06", TODAY).element === "Fire", "06/02/2027: Fire Goat");
ok(zodiacFor("2027-02-06", TODAY).future === true && zodiacFor("2000-01-01", TODAY).future === false, "future flag");
ok(zodiacFor("2029-01-01", TODAY) === null && zodiacFor("1899-12-31", TODAY) === null && zodiacFor("2026-02-30", TODAY) === null, "dates out of range");
ok(parseDate("15/08/2027") === "2027-08-15" && parseDate("១៥/០៨/២០២៧") === "2027-08-15" && parseDate("2027-8-5") === "2027-08-05" && parseDate("15 Aug") === "", "parseDate");

// ---------------------------------------------------------------- requests
ok(prepare({ mode: "x" }).error === "bad-mode", "bad mode");
ok(prepare({ mode: "baby", date: "31/02/2027" }, TODAY).error === "bad-date", "bad date");
ok(prepare({ mode: "meaning" }).error === "no-name" && prepare({ mode: "business" }).error === "no-business", "missing text");
const pa = prepare({ mode: "baby", ui: "en", langs: ["en", "km"], date: "2027-08-15", gender: "girl" }, TODAY);
const pb = prepare({ mode: "baby", ui: "en", langs: ["km", "en"], date: "2027-03-01", gender: "girl" }, TODAY);
ok(pa.key === pb.key, "same sign, same languages -> same cache key (not the exact date)");
ok(prepare({ mode: "baby", ui: "km", date: "2027-08-15" }, TODAY).req.langs.join() === "km", "default name language = page language");
ok(prepare({ mode: "meaning", name: "<b>Sokha</b>{}" }).req.name === "b Sokha /b", "typed text cleaned");

// ---------------------------------------------------------------- built-in answers
for (const ui of ["en", "km", "zh"]) for (const langs of [["km"], ["en"], ["zh"], ["mix"], ["km", "en", "zh", "mix"]]) for (const gender of ["boy", "girl", "any"]) {
  const r = await answer(prepare({ mode: "baby", ui, langs, gender, date: "2027-08-15" }, TODAY));
  ok(r.ok && r.source === "list" && r.names.length === 6, `baby ${ui} ${langs} ${gender}: 6 names (${r.names.length})`);
  ok(r.names.every((n) => langs.includes(n.lang) && n.meaning && n.why && (gender === "any" || n.gender === gender || n.gender === "any")), `baby ${ui} ${langs} ${gender}: language, gender, meaning`);
  ok(r.zodiac && r.zodiac.animal === "Goat" && r.zodiac.label, "zodiac info");
  if (ui !== "en") ok(r.names.every((n) => (ui === "km" ? KM : ZH).test(n.why)), `why in ${ui}`);
}
{
  const p0 = await answer(prepare({ mode: "baby", ui: "en", langs: ["km"], gender: "girl", date: "2027-08-15" }, TODAY));
  const p1 = await answer(prepare({ mode: "baby", ui: "en", langs: ["km"], gender: "girl", date: "2027-08-15", page: 1 }, TODAY));
  ok(p0.names.every((n) => !p1.names.some((m) => m.name === n.name)), "page 2 has new names");
  ok(p0.names[0].why.includes("Fire"), "Fire names first for a Fire Goat");
  const p9 = await answer(prepare({ mode: "baby", ui: "en", langs: ["en"], gender: "boy", date: "2027-08-15", page: 4 }, TODAY));
  ok(p9.names.length === 0 && p9.more === false, "past the end of the list");
}
{
  const m1 = await answer(prepare({ mode: "meaning", ui: "en", name: "sokha" }, TODAY));
  ok(m1.meaning.known && m1.meaning.name === "សុខា" && m1.meaning.meaning.includes("happiness"), "meaning: Sokha");
  const m2 = await answer(prepare({ mode: "meaning", ui: "zh", name: "Xinyi", date: "1990-05-05" }, TODAY));
  ok(m2.meaning.known && m2.meaning.name === "欣怡" && m2.meaning.fit, "meaning: Xinyi (pinyin without tones) + fit");
  const m3 = await answer(prepare({ mode: "meaning", ui: "km", name: "Qwertyuiop" }, TODAY));
  ok(m3.meaning.known === false, "unknown name: no guess");
  ok(lookupName("Sophia").length === 1 && lookupName("តារា")[0].roman === "Dara" && lookupName("Flora").length === 1, "lookup");
}
{
  const b = await answer(prepare({ mode: "business", ui: "en", langs: ["mix"], what: "coffee shop", date: "1990-05-05" }, TODAY));
  ok(b.names.length === 6 && new Set(b.names.map((n) => n.lang)).size === 3, "business: Combine gives all three languages");
  ok(/Coffee Shop/.test(b.tip), "business: example with the shop type");
  const bk = await answer(prepare({ mode: "business", ui: "km", langs: ["km"], what: "កាហ្វេ" }, TODAY));
  ok(bk.names.every((n) => n.lang === "km") && /ហាងកាហ្វេ/.test(bk.tip), "business: Khmer example");
}

// ---------------------------------------------------------------- Claude's replies
{
  const req = prepare({ mode: "baby", ui: "en", langs: ["km", "zh", "mix"], date: "2027-08-15" }, TODAY).req;
  const good = JSON.stringify({ names: [
    { name: "ស្រីពៅ", roman: "Sreypov", lang: "km", gender: "girl", meaning: "youngest daughter", why: "x" },
    { name: "Sophia", lang: "km", gender: "girl", meaning: "wrong script", why: "x" },
    { name: "雨涵", roman: "Yǔhán", lang: "zh", gender: "girl", meaning: "rain", why: "x" },
    { name: "Lily", lang: "en", gender: "girl", meaning: "language not asked", why: "x" },
    { name: "តារា", roman: "Dara", lang: "mix", gender: "any", meaning: "star", why: "x", also: [{ lang: "en", name: "Stella" }, { lang: "zh", name: "Stella" }] },
  ], tip: "t" });
  const r = checkReply("Here you go:\n" + good, req);
  ok(r && r.names.length === 3 && r.names.map((n) => n.name).join() === "ស្រីពៅ,雨涵,តារា", "wrong script / wrong language filtered");
  ok(r.names[2].also.length === 1 && r.names[2].also[0].name === "Stella", "'also' checked too");
  ok(checkReply("not json", req) === null && checkReply('{"names":[{"name":"<script>","lang":"km"}]}', req) === null, "bad replies rejected");
  ok(checkReply('{"names":[],"tip":"Sorry"}', req).names.length === 0, "a refusal is passed on");
  const mreq = prepare({ mode: "meaning", ui: "en", name: "Bopha" }).req;
  ok(checkReply('{"known":false}', mreq).meaning.known === false, "Claude unsure -> unknown");
  ok(checkReply('{"known":true,"meaning":""}', mreq) === null, "known without a meaning rejected");
  const viaAi = await answer(prepare({ mode: "baby", ui: "en", langs: ["zh"], date: "2027-08-15" }, TODAY), { ai: async () => good });
  ok(viaAi.source === "claude" && viaAi.names.length === 1, "answer() uses Claude's checked reply");
  const broken = await answer(prepare({ mode: "baby", ui: "en", langs: ["zh"], date: "2027-08-15" }, TODAY), { ai: async () => { throw Object.assign(new Error("x"), { code: "claude-401" }); } });
  ok(broken.source === "list" && broken.aiError === "claude-401" && broken.names.length === 6, "Claude fails -> built-in list");
}

// ---------------------------------------------------------------- Telegram commands
{
  const a = nameInput("babyname", "15/08/2027 girl km Chan", "en");
  ok(a && a.date === "2027-08-15" && a.gender === "girl" && a.langs.join() === "km" && a.family === "Chan", "/babyname parsed");
  const b = nameInput("babyname", "១៥/០៨/២០២៧ ស្រី បញ្ចូលគ្នា", "km");
  ok(b && b.gender === "girl" && b.langs.join() === "mix" && b.ui === "km", "/babyname in Khmer");
  ok(nameInput("babyname", "girl", "en") === null, "/babyname without a date -> help");
  const c = nameInput("namemeaning", "Sok Kha 10/03/1989", "en");
  ok(c && c.name === "Sok Kha" && c.date === "1989-03-10", "/namemeaning with a date");
  const d = nameInput("shopname", "coffee shop km en", "en");
  ok(d && d.what === "coffee shop" && d.langs.join() === "km,en", "/shopname with languages");
  const t = toText(await answer(prepare(a, TODAY)), "en", "https://mybirthsign.com/names?from=tg");
  ok(/Baby name ideas/.test(t) && /1\. /.test(t) && /names\?from=tg/.test(t) && t.length < 3900, "Telegram text");
}

// ---------------------------------------------------------------- Gemini caller (fake Google)
{
  const realFetch = globalThis.fetch, seen = [];
  let mode = "first-missing";
  globalThis.fetch = async (url, opts) => {
    seen.push({ url: String(url), headers: opts.headers, body: JSON.parse(opts.body) });
    if (mode === "bad-key") return new Response('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT","details":[{"reason":"API_KEY_INVALID"}]}}', { status: 400 });
    if (mode === "empty") return new Response(JSON.stringify({ candidates: [{ finishReason: "SAFETY", content: { parts: [] } }] }), { status: 200 });
    if (mode === "first-missing" && String(url).includes(MODELS[0])) return new Response('{"error":{"code":404,"status":"NOT_FOUND"}}', { status: 404 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "thinking…", thought: true }, { text: '{"names":[]}' }] } }] }), { status: 200 });
  };
  const call = () => geminiCaller({ key: "g-test", deadline: Date.now() + 8000 })("SYS", [{ role: "user", content: "hello" }]);
  _resetGemini();
  ok((await call()) === '{"names":[]}', "Gemini: answer text (thought parts left out)");
  ok(seen.length === 2 && seen[0].url.includes(MODELS[0]) && seen[1].url.includes(MODELS[1]), "Gemini: a missing model is skipped");
  ok(seen[1].headers["x-goog-api-key"] === "g-test" && !seen[1].url.includes("g-test"), "Gemini: key sent in a header, not the address");
  ok(seen[1].body.systemInstruction.parts[0].text === "SYS" && seen[1].body.contents[0].role === "user" && !("temperature" in seen[1].body.generationConfig), "Gemini: request shape");
  seen.length = 0; await call();
  ok(seen.length === 1 && seen[0].url.includes(MODELS[1]), "Gemini: the working model is remembered");
  mode = "empty";
  let code = ""; try { await call(); } catch (e) { code = e.code; }
  ok(code === "gemini-empty-SAFETY", "Gemini: empty answer -> error");
  mode = "bad-key"; seen.length = 0;
  try { await call(); } catch (e) { code = e.code; }
  ok(code === "gemini-400" && seen.length === 1, "Gemini: invalid key -> error, no other model tried");
  seen.length = 0; try { await call(); } catch (e) { code = e.code; }
  ok(code === "key-refused" && seen.length === 0, "Gemini: invalid key not tried again for a while");
  _resetGemini();
  globalThis.fetch = realFetch;
}

// ---------------------------------------------------------------- /api/names (local Blobs server, fake Claude / Gemini)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "names-blobs-")), token = "test-token";
  const server = new BlobsServer({ directory: dir, token, port: 0 });
  const { port } = await server.start();
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: `http://localhost:${port}`, uncachedEdgeURL: `http://localhost:${port}`, token, siteID: "test-site" })).toString("base64");
  const realFetch = globalThis.fetch;
  let claudeCalls = 0, claudeMode = "ok", geminiCalls = 0;
  globalThis.fetch = async (url, opts) => {
    if (String(url).startsWith("https://generativelanguage.googleapis.com/")) {
      geminiCalls++;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ names: [{ name: "វិបុល", roman: "Vibol", lang: "km", gender: "boy", meaning: "abundant", why: "Metal" }], tip: "" }) }] } }] }), { status: 200 });
    }
    if (String(url).startsWith("https://api.anthropic.com/")) {
      claudeCalls++;
      if (claudeMode === "401") return new Response('{"error":{"type":"authentication_error"}}', { status: 401 });
      return new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify({ names: [{ name: "Stella", lang: "en", gender: "girl", meaning: "star", why: "Fire" }], tip: "tip" }) }] }), { status: 200 });
    }
    return realFetch(url, opts);
  };
  const { default: handler } = await import("../netlify/functions/names.mjs");
  const ctx = { ip: "203.0.113.7", deploy: { context: "production" } };
  const call = async (body, headers = { origin: "https://mybirthsign.com" }) => {
    const r = await handler(new Request("https://mybirthsign.com/api/names", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }), ctx);
    return { status: r.status, json: await r.json() };
  };
  const body = { mode: "baby", ui: "en", langs: ["en"], date: "2027-08-15", gender: "girl" };
  ok((await call(body, {})).status === 403, "no Origin -> 403");
  ok((await call(body, { origin: "https://evil.example" })).status === 403, "other site -> 403");
  ok((await call({ ...body, date: "40/40/2027" })).status === 400, "bad date -> 400");
  delete process.env.STUDIO_AI_KEY;
  let r = await call(body);
  ok(r.status === 200 && r.json.source === "list" && claudeCalls === 0, "no key -> built-in list, Claude not called");
  process.env.STUDIO_AI_KEY = "sk-test";
  r = await call(body);
  ok(r.json.source === "claude" && r.json.names[0].name === "Stella" && claudeCalls === 1 && !("aiError" in r.json), "key -> Claude");
  r = await call({ ...body, date: "2027-03-01" });
  ok(r.json.cached === true && claudeCalls === 1, "same sign again -> saved answer, no new Claude call");
  process.env.NAMES_IP_LIMIT = "2";
  r = await call({ ...body, gender: "boy" });
  ok(r.json.source === "claude" && claudeCalls === 2, "second visitor answer within the limit");
  r = await call({ ...body, gender: "any" });
  ok(r.json.source === "list" && claudeCalls === 2, "over the visitor's daily limit -> built-in list");
  delete process.env.NAMES_IP_LIMIT;
  claudeMode = "401";
  r = await call({ mode: "meaning", ui: "en", name: "Sokha" });
  ok(r.json.source === "list" && r.json.meaning.known && claudeCalls === 3, "refused key -> built-in list");
  r = await call({ mode: "meaning", ui: "en", name: "Dara" });
  ok(r.json.source === "list" && claudeCalls === 3, "refused key is not tried again for a while");
  // Gemini key set -> Gemini answers first
  geminiCalls = 0;
  process.env.GEMINI_API_KEY = "g-test-key";
  r = await call({ mode: "baby", ui: "km", langs: ["km"], date: "1990-05-05", gender: "boy" });
  ok(r.json.source === "gemini" && r.json.names[0].name === "វិបុល" && geminiCalls === 1 && claudeCalls === 3, "Gemini key -> Gemini, Claude not called");
  r = await call({ mode: "baby", ui: "km", langs: ["km"], date: "1990-08-01", gender: "boy" });
  ok(r.json.cached === true && geminiCalls === 1, "Gemini answer saved for the same sign");
  const st = await handler(new Request("https://mybirthsign.com/api/names?status"), ctx);
  const sj = await st.json();
  ok(sj.ai.keySet === true && sj.ai.provider === "gemini" && !JSON.stringify(sj).includes("sk-test") && !JSON.stringify(sj).includes("g-test-key"), "status never shows the keys");
  delete process.env.GEMINI_API_KEY;
  globalThis.fetch = realFetch;
  await server.stop();
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(fail ? `names-test: ${pass} passed, ${fail} FAILED` : `names-test: ${pass} passed, 0 failed`);
process.exit(fail ? 1 : 0);
