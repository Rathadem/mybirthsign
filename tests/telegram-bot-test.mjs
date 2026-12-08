// Tests for the Telegram bot's brain (netlify/functions/telegram-bot/core.mjs), without Telegram or the AI.
// Needs a built site with its index:  node scripts/build-site.mjs && node scripts/bot-index.mjs && node tests/telegram-bot-test.mjs
import fs from "node:fs";
import assert from "node:assert/strict";
import { readMessage, updateState, factsFor, buildSiteIndex, searchSite, answer, getEngine, detectLang, fallbackReply, tidy } from "../netlify/functions/telegram-bot/core.mjs";

let failed = 0, passed = 0;
const t = async (name, fn) => { try { await fn(); passed++; } catch (e) { failed++; console.error("FAIL", name, "\n ", e.message); } };
const TODAY = "2026-12-08";
const E = getEngine();

await t("engine loads", () => assert.ok(E && E.zodiac("1987-08-15")));

// ---- dates
const iso = (s) => readMessage(s, TODAY).dates.map((d) => d.iso);
await t("dd/mm/yyyy", () => assert.deepEqual(iso("my birthday is 05/05/1990"), ["1990-05-05"]));
await t("dd/mm read first, mm/dd kept as the other reading", () => { const d = readMessage("03/02/1990", TODAY).dates[0]; assert.equal(d.iso, "1990-02-03"); assert.equal(d.alt, "1990-03-02"); });
await t("mm/dd when dd/mm is impossible", () => assert.deepEqual(iso("12/25/1990"), ["1990-12-25"]));
await t("yyyy-mm-dd", () => assert.deepEqual(iso("born 1990-05-21"), ["1990-05-21"]));
await t("15 August 1987", () => assert.deepEqual(iso("I was born on 15 August 1987"), ["1987-08-15"]));
await t("August 15, 1987", () => assert.deepEqual(iso("August 15, 1987"), ["1987-08-15"]));
await t("Khmer month", () => assert.deepEqual(iso("ខ្ញុំកើតថ្ងៃទី 15 ខែសីហា ឆ្នាំ 1987"), ["1987-08-15"]));
await t("Khmer digits", () => assert.deepEqual(iso("ខ្ញុំកើត ១៥/០៨/១៩៨៧"), ["1987-08-15"]));
await t("Chinese date", () => assert.deepEqual(iso("我1987年8月15日出生"), ["1987-08-15"]));
await t("two dates", () => assert.deepEqual(iso("me 05/05/1990 and my wife 21/07/1992"), ["1990-05-05", "1992-07-21"]));
await t("future and impossible dates ignored", () => assert.deepEqual(iso("31/02/1990 and 01/01/2030"), []));
await t("year not taken from a date", () => assert.deepEqual(readMessage("05/05/1990", TODAY).years, []));
await t("year alone", () => { const r = readMessage("born in 1990", TODAY); assert.deepEqual(r.years, [1990]); assert.ok(r.bornWords); });

// ---- animals and topics
await t("English animals", () => assert.deepEqual(readMessage("Are tigers and monkeys a good match?", TODAY).animals, ["Tiger", "Monkey"]));
await t("Khmer animals", () => assert.deepEqual(readMessage("ឆ្នាំខាល និងឆ្នាំរោង ត្រូវគ្នាទេ?", TODAY).animals, ["Tiger", "Dragon"]));
await t("Khmer word with ច is not Dog", () => assert.deepEqual(readMessage("ឆ្នាំចាស់ និងរោងការ", TODAY).animals, []));
await t("Chinese animals", () => assert.deepEqual(readMessage("属龙和属狗合不合", TODAY).animals, ["Dragon", "Dog"]));
await t("topics", () => {
  assert.equal(readMessage("are we compatible in love?", TODAY).topic, "love");
  assert.equal(readMessage("good month for our wedding?", TODAY).topic, "wedding");
  assert.equal(readMessage("can we do business together", TODAY).topic, "business");
  assert.ok(readMessage("តើថ្ងៃនេះខ្ញុំមានសំណាងទេ?", TODAY).today);
});

// ---- remembering the chat
const step = (S, text) => updateState(S, { ...readMessage(text, TODAY), raw: text });
await t("first date is the user", () => assert.equal(step({}, "05/05/1990").dob, "1990-05-05"));
await t("partner after a love question", () => { let S = step({}, "05/05/1990"); S = step(S, "are we a love match?"); S = step(S, "21/07/1992"); assert.equal(S.dob, "1990-05-05"); assert.equal(S.partner, "1992-07-21"); });
await t("my wife's birthday", () => { const S = step({ dob: "1990-05-05" }, "my wife was born 21/07/1992"); assert.equal(S.partner, "1992-07-21"); });
await t("stated animal", () => assert.equal(step({}, "I'm a Rat, what are my lucky colors?").selfAnimal, "Rat"));

// ---- verified results are the website engine's own
await t("facts use the engine", () => {
  const S = { dob: "1987-08-15", partner: "1992-07-21", topic: "love" };
  const f = factsFor(S, readMessage("love?", TODAY), null, "en", TODAY).lines.join("\n");
  const z = E.zodiac("1987-08-15"), love = E.love("1987-08-15", "1992-07-21");
  assert.ok(f.includes(`"animal":"${z.animal}"`) && f.includes(`"element":"${z.element}"`), "own sign");
  assert.ok(f.includes(JSON.stringify(love)), "love result exactly as the engine gives it");
  assert.ok(f.includes("15/08/1987"), "dates shown as dd/mm/yyyy");
});
await t("ambiguous date is flagged when the sign differs", () => {
  const S = step({}, "02/01/1990");                  // 02 Jan 1990 is before Lunar New Year 1990, 01 Feb is after? check both readings
  const f = factsFor(S, readMessage("", TODAY), null, "en", TODAY).lines.join("\n");
  const a = E.zodiac("1990-01-02"), b = E.zodiac("1990-02-01");
  assert.equal(f.includes("Date check"), a.animal !== b.animal || a.element !== b.element);
});

// ---- site search
const raw = JSON.parse(fs.readFileSync("dist/data/bot/site-index.json", "utf8"));
const idx = buildSiteIndex(raw);
const top = (q, lang) => searchSite(idx, q, lang, 5).map((p) => p.url);
await t("index has all three languages", () => ["en", "km", "zh"].forEach((l) => assert.ok(idx.docs.some((d) => d.lang === l), l)));
await t("English search", () => assert.match(top("Why do Khmer weddings wait until after Buddhist Lent?", "en")[0], /khmer-weddings-after-buddhist-lent/));
await t("Khmer search finds Khmer pages", () => { const u = top("ហេតុអ្វីពិធីរៀបការខ្មែរ ធ្វើឡើងក្រោយចេញព្រះវស្សា", "km"); assert.match(u[0], /\/km\/blog\/khmer-weddings-after-buddhist-lent/); });
await t("Chinese search", () => assert.ok(top("2027年 属什么生肖", "zh").length > 0));
await t("search is quick", () => { const t0 = Date.now(); for (let i = 0; i < 5; i++) top("what is my lucky color as a Dragon born in 1988", "en"); top("តើឆ្នាំរោង ត្រូវគ្នាជាមួយឆ្នាំណា", "km"); const ms = (Date.now() - t0) / 6; assert.ok(ms < 400, ms + " ms per search"); console.log(`  search: ${ms.toFixed(0)} ms each over ${idx.docs.length} passages`); });
await t("no match, no passages", () => assert.deepEqual(top("qwxzv", "en"), []));

// ---- a whole answer, with a stand-in for the AI
await t("answer keeps the chat and gives the AI the facts and passages", async () => {
  let seen;
  const ai = async (system, messages) => { seen = { system, messages }; return "**Hello** there"; };
  const a = await answer({ text: "My birthday is 15/08/1987. What is my sign?", ai, siteIndex: idx, daily: null, today: TODAY });
  assert.equal(a.reply, "Hello there", "Markdown taken out");
  assert.equal(a.state.dob, "1987-08-15");
  assert.ok(seen.system.includes("VERIFIED RESULTS") && seen.system.includes(`"animal":"${E.zodiac("1987-08-15").animal}"`));
  assert.equal(seen.messages.at(-1).role, "user");
  const b = await answer({ text: "and my lucky days?", state: a.state, ai, siteIndex: idx, daily: null, today: TODAY });
  assert.equal(b.state.history.length, 4);
  assert.deepEqual(seen.messages.map((m) => m.role), ["user", "assistant", "user"]);
});
await t("AI down: the calculator result still goes out", async () => {
  const a = await answer({ text: "ខ្ញុំកើត 15/08/1987", ai: async () => { throw new Error("down"); }, siteIndex: idx, daily: null, today: TODAY });
  assert.ok(!a.usedAI && a.reply.includes({ Rat: "ជូត", Ox: "ឆ្លូវ", Tiger: "ខាល", Rabbit: "ថោះ", Dragon: "រោង", Snake: "ម្សាញ់", Horse: "មមី", Goat: "មមែ", Monkey: "វក", Rooster: "រកា", Dog: "ច", Pig: "កុរ" }[E.zodiac("1987-08-15").animal]) && a.reply.includes("https://mybirthsign.com/km/checker"), a.reply);
  assert.equal(a.lang, "km");
});
await t("language", () => { assert.equal(detectLang("សួស្តី"), "km"); assert.equal(detectLang("你好"), "zh"); assert.equal(detectLang("hi"), "en"); assert.equal(detectLang("05/05/1990", "km"), "km"); });
await t("tidy", () => assert.equal(tidy("## Title\n**bold** [page](https://mybirthsign.com/x)"), "Title\nbold page: https://mybirthsign.com/x"));
await t("fallback with nothing to go on shows what the bot can do", () => assert.ok(fallbackReply("zh", {}).includes("05/05/1990")));
await t("fallback answers from the site", async () => {
  const a = await answer({ text: "Why do Khmer weddings wait until after Buddhist Lent?", ai: async () => { throw new Error("401"); }, siteIndex: idx, daily: null, today: TODAY });
  assert.ok(a.reply.startsWith("📖 From MyBirthSign") && a.reply.includes("https://mybirthsign.com/blog/khmer-weddings-after-buddhist-lent"), a.reply);
});
await t("fallback gives the love match from the calculator", async () => {
  const a = await answer({ text: "Me 05/05/1990 and my wife 21/07/1992. Are we a good love match?", ai: async () => { throw new Error("401"); }, siteIndex: idx, daily: null, today: TODAY });
  const lv = E.love("1990-05-05", "1992-07-21");
  assert.ok(a.reply.includes(`Love match: ${lv.overall}%`) && a.reply.includes("/compatibility"), a.reply);
});
await t("fallback for today's luck uses the site's wording", async () => {
  const a = await answer({ text: "ថ្ងៃនេះ ឆ្នាំខាល មានសំណាងទេ?", ai: async () => { throw new Error("401"); }, siteIndex: idx, daily: null, today: TODAY });
  assert.ok(a.reply.includes("សរុប៖") && a.reply.includes("/km/blog"), a.reply);
});

console.log(`telegram-bot-test: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
