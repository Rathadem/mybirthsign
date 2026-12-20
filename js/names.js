// js/names.js — the name tools page (names.html): baby names, the meaning of a name, shop names.
// Sends the form to /api/names (netlify/functions/names.mjs) and draws the answer. All text from the server is put on
// the page as text, never as HTML.
(function () {
  "use strict";
  var root = document.documentElement;
  var L = root.getAttribute("data-site-lang") || (typeof getLang === "function" ? getLang() : "en");
  if (["en", "km", "zh"].indexOf(L) < 0) L = "en";
  var $ = function (id) { return document.getElementById(id); };

  var T = {
    en: {
      sign: function (z) { return (z.future ? "Due " : "Born ") + dmy(z.date) + ": " + z.label + " year"; },
      lny: function (z) { return z.bornBeforeLunarNewYear ? "Before Lunar New Year (" + dmy(z.lunarNewYear) + "), so the previous year's animal." : ""; },
      colors: "Lucky colours", numbers: "Lucky numbers", guide: function (a) { return "Read the " + a + " guide →"; },
      lang: { km: "Khmer", en: "English", zh: "Chinese", mix: "Combine", other: "" }, gender: { boy: "Boy", girl: "Girl", any: "Boy or girl" },
      also: "Same meaning", origin: "Origin", from: function (o) { return "From " + o; }, meaning: "Meaning", notes: "Also", fit: "Zodiac",
      claude: "Ideas written by Claude (AI). Please check a name with someone you trust before you use it.", gemini: "Ideas written by Google Gemini (AI). Please check a name with someone you trust before you use it.", list: "From MyBirthSign's name list.",
      more: "More names", noMore: "That's all the names for now.", loading: "Finding names…",
      unknown: function (n) { return "We couldn't find a meaning we're sure of for \"" + n + "\". Try another spelling."; },
      none: "No names for this request.",
      err: { "bad-date": "Please enter a real date (dd/mm/yyyy), no more than 2 years ahead.", "no-name": "Please type a name.", "no-business": "Please tell us what you sell or do.", "no-lang": "Please choose at least one name language.", net: "Sorry, something went wrong. Please try again." },
    },
    km: {
      sign: function (z) { return (z.future ? "គ្រប់ខែ " : "កើតថ្ងៃ ") + dmy(z.date) + "៖ " + z.label; },
      lny: function (z) { return z.bornBeforeLunarNewYear ? "មុនថ្ងៃចូលឆ្នាំចិន (" + dmy(z.lunarNewYear) + ") ដូច្នេះជាសត្វរាសីនៃឆ្នាំមុន។" : ""; },
      colors: "ពណ៌សំណាង", numbers: "លេខសំណាង", guide: function (a) { return "អានអំពីឆ្នាំ" + a + " →"; },
      lang: { km: "ខ្មែរ", en: "អង់គ្លេស", zh: "ចិន", mix: "បញ្ចូលគ្នា", other: "" }, gender: { boy: "ប្រុស", girl: "ស្រី", any: "ប្រុស ឬស្រី" },
      also: "អត្ថន័យដូចគ្នា", origin: "ប្រភព", from: function (o) { return "មកពីភាសា" + o; }, meaning: "អត្ថន័យ", notes: "ផ្សេងទៀត", fit: "រាសី",
      claude: "គំនិតឈ្មោះសរសេរដោយ Claude (AI)។ សូមពិនិត្យឈ្មោះជាមួយអ្នកដែលអ្នកទុកចិត្ត មុនពេលប្រើ។", gemini: "គំនិតឈ្មោះសរសេរដោយ Google Gemini (AI)។ សូមពិនិត្យឈ្មោះជាមួយអ្នកដែលអ្នកទុកចិត្ត មុនពេលប្រើ។", list: "ពីបញ្ជីឈ្មោះរបស់ ផ្កាយកំណើត។",
      more: "ឈ្មោះបន្ថែម", noMore: "នេះជាឈ្មោះទាំងអស់សម្រាប់ពេលនេះ។", loading: "កំពុងស្វែងរកឈ្មោះ…",
      unknown: function (n) { return "យើងរកមិនឃើញអត្ថន័យដែលប្រាកដសម្រាប់ «" + n + "» ទេ។ សូមសាកល្បងអក្ខរាវិរុទ្ធផ្សេង។"; },
      none: "មិនមានឈ្មោះសម្រាប់សំណើនេះទេ។",
      err: { "bad-date": "សូមបញ្ចូលកាលបរិច្ឆេទពិតប្រាកដ (ថ្ងៃ/ខែ/ឆ្នាំ) មិនលើសពី 2 ឆ្នាំខាងមុខ។", "no-name": "សូមវាយបញ្ចូលឈ្មោះ។", "no-business": "សូមប្រាប់ថាអ្នកលក់ ឬធ្វើអ្វី។", "no-lang": "សូមជ្រើសភាសាឈ្មោះយ៉ាងហោចណាស់មួយ។", net: "សូមទោស មានបញ្ហា។ សូមព្យាយាមម្ដងទៀត។" },
    },
    zh: {
      sign: function (z) { return (z.future ? "预产期 " : "生于 ") + dmy(z.date) + "：" + z.label + "年"; },
      lny: function (z) { return z.bornBeforeLunarNewYear ? "在农历新年（" + dmy(z.lunarNewYear) + "）之前，所以属上一年的生肖。" : ""; },
      colors: "幸运色", numbers: "幸运数字", guide: function (a) { return "阅读属" + a + "指南 →"; },
      lang: { km: "高棉语", en: "英文", zh: "中文", mix: "组合", other: "" }, gender: { boy: "男孩", girl: "女孩", any: "男女皆可" },
      also: "同样含义", origin: "来源", from: function (o) { return "源自" + o; }, meaning: "含义", notes: "另外", fit: "生肖",
      claude: "名字建议由 Claude（人工智能）撰写。使用前请向你信任的人确认。", gemini: "名字建议由 Google Gemini（人工智能）撰写。使用前请向你信任的人确认。", list: "来自 MyBirthSign 名字库。",
      more: "更多名字", noMore: "目前就这些名字。", loading: "正在起名…",
      unknown: function (n) { return "我们没有找到\"" + n + "\"可靠的含义。请试试其他写法。"; },
      none: "这次没有合适的名字。",
      err: { "bad-date": "请输入真实的日期（日/月/年），最多2年以后。", "no-name": "请输入名字。", "no-business": "请告诉我们你经营什么。", "no-lang": "请至少选择一种名字语言。", net: "抱歉，出了点问题，请再试一次。" },
    },
  }[L];
  function dmy(iso) { var p = String(iso || "").split("-"); return p.length === 3 ? p[2] + "/" + p[1] + "/" + p[0] : String(iso || ""); }
  function el(tag, cls, text, attrs) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null && text !== "") e.textContent = text;
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  var NAME_LANG_ATTR = { km: "km", mix: "km", zh: "zh-Hans", en: "en" };

  // due dates up to the end of the year after next
  var maxDate = (new Date().getFullYear() + 2) + "-12-31";
  ["nm-baby-date"].forEach(function (id) { var x = $(id); if (x) x.setAttribute("max", maxDate); });
  var todayIso = new Date().toISOString().slice(0, 10);
  ["nm-name-date", "nm-owner-date"].forEach(function (id) { var x = $(id); if (x) x.setAttribute("max", todayIso); });

  // ---------------------------------------------------------------- tabs
  var tabs = Array.prototype.slice.call(document.querySelectorAll(".nm-tab"));
  function showTab(name, focus) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-tab") === name;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      var p = $("nm-panel-" + t.getAttribute("data-tab"));
      if (p) p.hidden = !on;
      if (on && focus) t.focus();
    });
    hideError();
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { showTab(t.getAttribute("data-tab")); });
    t.addEventListener("keydown", function (e) {
      var k = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!k) return;
      e.preventDefault();
      showTab(tabs[(i + k + tabs.length) % tabs.length].getAttribute("data-tab"), true);
    });
  });
  var want = (location.hash || "").replace("#", "");
  if (["baby", "meaning", "business"].indexOf(want) > -1) showTab(want);

  // ---------------------------------------------------------------- errors
  var errBox = $("nm-error");
  function showError(code) { if (!errBox) return; errBox.textContent = T.err[code] || T.err.net; errBox.hidden = false; }
  function hideError() { if (errBox) errBox.hidden = true; }

  // ---------------------------------------------------------------- results
  var out = $("nm-result"), last = null, shown = [];

  function signCard(z) {
    var box = el("section", "nm-sign");
    box.appendChild(el("h2", "nm-sign-h", T.sign(z)));
    var lny = T.lny(z);
    if (lny) box.appendChild(el("p", "nm-sign-note", lny));
    var ul = el("ul", "nm-sign-facts");
    if (z.colorsText) { var li = el("li"); li.appendChild(el("strong", "", T.colors + ": ")); li.appendChild(document.createTextNode(z.colorsText)); ul.appendChild(li); }
    if (z.numbersText) { var li2 = el("li"); li2.appendChild(el("strong", "", T.numbers + ": ")); li2.appendChild(document.createTextNode(z.numbersText)); ul.appendChild(li2); }
    box.appendChild(ul);
    var a = el("a", "nm-sign-link", T.guide(z.animalName), { href: "blog/zodiac-year-" + String(z.animal).toLowerCase() });
    box.appendChild(a);
    return box;
  }
  function nameCard(n) {
    var c = el("article", "nm-card");
    var head = el("div", "nm-card-head");
    head.appendChild(el("span", "nm-name", n.name, { lang: NAME_LANG_ATTR[n.lang] || "en" }));
    if (n.roman) head.appendChild(el("span", "nm-roman", n.roman));
    c.appendChild(head);
    var tags = el("div", "nm-tags");
    if (T.lang[n.lang]) tags.appendChild(el("span", "nm-tag", T.lang[n.lang]));
    if (n.gender && T.gender[n.gender]) tags.appendChild(el("span", "nm-tag", T.gender[n.gender]));
    if (n.origin) tags.appendChild(el("span", "nm-tag", T.from(n.origin)));
    if (tags.childNodes.length) c.appendChild(tags);
    c.appendChild(el("p", "nm-meaning", n.meaning));
    if (n.also && n.also.length) {
      var p = el("p", "nm-also");
      p.appendChild(el("strong", "", T.also + ": "));
      n.also.forEach(function (a, i) {
        if (i) p.appendChild(document.createTextNode(" · "));
        p.appendChild(el("span", "", a.name, { lang: NAME_LANG_ATTR[a.lang] || "en" }));
        if (a.roman) p.appendChild(document.createTextNode(" (" + a.roman + ")"));
      });
      c.appendChild(p);
    }
    if (n.why) c.appendChild(el("p", "nm-why", n.why));
    return c;
  }
  function meaningCard(m) {
    var c = el("article", "nm-card nm-card-wide");
    if (!m.known) { c.appendChild(el("p", "nm-meaning", T.unknown(m.name || ""))); return c; }
    var head = el("div", "nm-card-head");
    head.appendChild(el("span", "nm-name", m.name, { lang: NAME_LANG_ATTR[m.lang] || "en" }));
    if (m.roman) head.appendChild(el("span", "nm-roman", m.roman));
    c.appendChild(head);
    var dl = el("dl", "nm-dl");
    [[T.meaning, m.meaning], [T.origin, m.origin], [T.notes, m.notes], [T.fit, m.fit]].forEach(function (r) {
      if (!r[1]) return;
      dl.appendChild(el("dt", "", r[0])); dl.appendChild(el("dd", "", r[1]));
    });
    c.appendChild(dl);
    return c;
  }
  function render(res, append) {
    if (!append) { out.textContent = ""; shown = []; }
    var oldMore = out.querySelector(".nm-foot"); if (oldMore) oldMore.remove();
    if (!append && res.zodiac) out.appendChild(signCard(res.zodiac));
    var grid = out.querySelector(".nm-grid");
    if (!grid) { grid = el("div", "nm-grid"); out.appendChild(grid); }
    if (res.mode === "meaning") grid.appendChild(meaningCard(res.meaning || {}));
    else if (!res.names || !res.names.length) { if (!append) grid.appendChild(el("p", "nm-empty", T.none)); }
    else res.names.forEach(function (n) { shown.push(n.name); grid.appendChild(nameCard(n)); });
    var foot = el("div", "nm-foot");
    if (res.tip) foot.appendChild(el("p", "nm-tip", "💡 " + res.tip));
    foot.appendChild(el("p", "nm-source", res.source === "gemini" ? T.gemini : res.source === "claude" ? T.claude : T.list));
    if (res.mode !== "meaning") {
      if (res.more) {
        var b = el("button", "nm-more", T.more, { type: "button" });
        b.addEventListener("click", function () { b.disabled = true; b.textContent = T.loading; send(Object.assign({}, last, { page: (last.page || 0) + 1, exclude: shown.slice(-40) }), true); });
        foot.appendChild(b);
      } else if (append) foot.appendChild(el("p", "nm-source", T.noMore));
    }
    out.appendChild(foot);
  }

  // ---------------------------------------------------------------- send
  var busy = false;
  function send(body, append) {
    if (busy) return;
    busy = true; hideError();
    if (!append) { out.textContent = ""; out.appendChild(el("p", "nm-loading", T.loading)); }
    fetch("/api/names", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: "net" }; }); })
      .then(function (res) {
        busy = false;
        if (!res || !res.ok) { if (!append) out.textContent = ""; showError(res && res.error); return; }
        last = body;
        render(res, append);
        if (!append) out.scrollIntoView({ behavior: "smooth", block: "start" });
      })
      .catch(function () { busy = false; if (!append) out.textContent = ""; showError("net"); });
  }
  function checked(name) {
    return Array.prototype.slice.call(document.querySelectorAll('input[name="' + name + '"]:checked')).map(function (x) { return x.value; });
  }
  function onSubmit(e) {
    e.preventDefault();
    var mode = e.currentTarget.getAttribute("data-mode"), body = { mode: mode, ui: L, page: 0 };
    if (mode === "baby") {
      body.date = ($("nm-baby-date") || {}).value || "";
      if (!body.date) { showError("bad-date"); return; }
      body.gender = ($("nm-gender") || {}).value || "any";
      body.family = ($("nm-family") || {}).value || "";
      body.langs = checked("baby-lang");
      if (!body.langs.length) { showError("no-lang"); return; }
    } else if (mode === "meaning") {
      body.name = (($("nm-name") || {}).value || "").trim();
      if (!body.name) { showError("no-name"); return; }
      body.date = ($("nm-name-date") || {}).value || "";
    } else {
      body.what = (($("nm-what") || {}).value || "").trim();
      if (!body.what) { showError("no-business"); return; }
      body.date = ($("nm-owner-date") || {}).value || "";
      body.langs = checked("business-lang");
      if (!body.langs.length) { showError("no-lang"); return; }
    }
    if (!body.date) delete body.date;
    send(body, false);
  }
  Array.prototype.forEach.call(document.querySelectorAll(".nm-panel"), function (f) { f.addEventListener("submit", onSubmit); });
})();
