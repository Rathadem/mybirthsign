# Telegram bot (Kru Toch / គ្រូតូច)

People message the MyBirthSign bot in Telegram and get answers in the chat, in English, Khmer or Chinese. It is
the same bot that posts the daily fortune to the @MyBirthSign channel.

## How an answer is made

1. Telegram sends the message to `https://mybirthsign.com/api/telegram-bot`
   (`netlify/functions/telegram-bot/telegram-bot.mjs`). Only private chats are answered; groups are ignored.
2. `core.mjs` reads the message: birthdays (dd/mm/yyyy first, like the website; also 1990-05-05, 5 May 1990,
   Khmer months and digits, 1990年5月5日), birth years, zodiac animals, and the topic (love, business, wedding,
   today's luck).
3. The website's own calculators (`js/mbs-engine.js`, the same maths as the pages) give the zodiac sign, love,
   business and wedding results; today's reading comes from `data/daily/latest.json`. The AI never calculates.
4. It searches the site text for the passages that match the question. `scripts/bot-index.mjs` writes that text
   to `dist/data/bot/site-index.json` on every build, so new articles are included the day they go live.
5. Claude (Haiku, fast enough for Telegram) writes a short answer from those results and passages, with at most
   one link. If Claude is slow or not working, the bot answers from the site itself: the calculator's results
   for birthdays and birth years, the site's own day-luck wording, or the best matching passage with its link.

The chat remembers the birthdays it was given, the last 4 questions and answers, and a daily count (40 questions
per person per day) in Netlify Blobs (`telegram-bot` store). `/reset` deletes them. Message text is not logged.

Commands: `/start` or `/help` (how to use), `/today` (today's fortune), `/reset` (forget me).

## Settings (Netlify environment variables)

| Name | Needed | What |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | yes (already set) | the bot's token |
| `STUDIO_AI_KEY` or `ANTHROPIC_API_KEY` | yes (already set) | Anthropic key; `TELEGRAM_BOT_AI_KEY` overrides both |
| `TELEGRAM_BOT_MODEL` | no | default `claude-haiku-4-5-20251001` |
| `TELEGRAM_BOT_DAILY_LIMIT` | no | questions per person per day, default 40 |

## Owner actions

GitHub > Actions > **Telegram bot** > Run workflow:

- `setup`: connects the bot to the website and sets its commands and description (run once, or if it stops answering)
- `status`: bot name and link, connected or not, last error
- `test`: asks the live bot a question and prints the answer (nothing is sent to Telegram)
- `test-set`: a fixed set of English, Khmer and Chinese questions

The website only accepts these from this repository's main branch (GitHub's sign-in token), so no password exists.

## Changing what it knows

- New pages and articles: nothing to do; the next build indexes them.
- New calculator: add its maths to `js/mbs-engine.js`, then a few lines in `factsFor()` in `core.mjs`.
- Tone and rules: `SYSTEM` in `core.mjs`.
- Test before deploying: `node scripts/build-site.mjs && node scripts/bot-index.mjs && node tests/telegram-bot-test.mjs`
