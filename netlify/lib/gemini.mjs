// netlify/lib/gemini.mjs — calls Google's Gemini API (generateContent) for the name tools.
//
// Key: Netlify environment variable GEMINI_API_KEY (a free key from Google AI Studio, aistudio.google.com).
// Model: GEMINI_MODEL if set, else the first of MODELS that this key may use. A model that is not found (404) or not
// available to the key (429 with no quota) is skipped and the next one tried; the one that works is remembered.
// On Google's free tier, Google's terms let it use the text sent to improve its products (see privacy.html).
//
// Gemini 3.5 Flash-Lite ignores temperature/top-p and rejects penalties, so none are sent; it defaults to minimal
// thinking, which suits short JSON answers.
export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.1-flash-lite"];
const ENDPOINT = (m) => `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(m)}:generateContent`;

let workingModel = "";
let refusedUntil = 0;                 // a refused key (400 API_KEY_INVALID / 401 / 403) is not tried again for 10 minutes

// -> async (system, messages) => text. Throws an Error with .code when Gemini can't answer.
export function geminiCaller({ key, model = "", deadline, maxTokens = 1500 }) {
  return async (system, messages) => {
    if (!key) throw Object.assign(new Error("no Gemini key"), { code: "no-ai-key" });
    if (Date.now() < refusedUntil) throw Object.assign(new Error("key refused"), { code: "key-refused" });
    const list = model ? [model] : workingModel ? [workingModel, ...MODELS.filter((m) => m !== workingModel)] : MODELS;
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content) }] })),
      generationConfig: { maxOutputTokens: maxTokens, responseMimeType: "application/json" },
    });
    let lastCode = "gemini-error";
    for (const m of list) {
      const ms = deadline - Date.now() - 300;
      if (ms < 1500) { lastCode = "gemini-timeout"; break; }
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
      let r;
      try {
        r = await fetch(ENDPOINT(m), { method: "POST", signal: ctl.signal, headers: { "content-type": "application/json", "x-goog-api-key": key }, body });
      } catch (e) {
        clearTimeout(t);
        throw Object.assign(new Error("Gemini fetch failed"), { code: e && e.name === "AbortError" ? "gemini-timeout" : "gemini-network" });
      }
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json().catch(() => ({}));
        const c = (j.candidates || [])[0];
        const text = ((c && c.content && c.content.parts) || []).filter((p) => !p.thought && typeof p.text === "string").map((p) => p.text).join("").trim();
        if (!text) throw Object.assign(new Error("Gemini empty"), { code: "gemini-empty-" + ((c && c.finishReason) || (j.promptFeedback && j.promptFeedback.blockReason) || "none") });
        workingModel = m;
        return text;
      }
      const tx = await r.text().catch(() => "");
      console.error("gemini:", m, r.status, tx.replace(/key=[^&\s"]+/g, "key=…").slice(0, 200));
      lastCode = "gemini-" + r.status;
      if (r.status === 401 || r.status === 403 || (r.status === 400 && /API_KEY_INVALID|API key not valid/i.test(tx))) { refusedUntil = Date.now() + 600e3; break; }
      if (r.status === 404 || (r.status === 429 && /limit: 0\b|free_tier/i.test(tx))) continue;   // try the next model
      break;                                                     // busy (429), Google error (5xx) or a bad request: give up
    }
    throw Object.assign(new Error("Gemini failed"), { code: lastCode });
  };
}

// for tests
export function _resetGemini() { workingModel = ""; refusedUntil = 0; }
