// share-cards.js — "Share image" cards, drawn on the visitor's own device (nothing is uploaded or stored).
// Loaded only when someone asks for an image (see js/share.js). Every card uses the site's own results:
//   daily    one sign's daily fortune: date, rating, short fortune, trade today, love / career / money, lucky number /
//            color / direction / time, today's advice
//   lucky    "Who is lucky today": date, the top lucky signs (rules), the sign to take it easy, short note
//   sign     Zodiac Checker result: sign, element, traits, lucky numbers & colors, best matches, needs patience
//   pair     Compare Two Signs: traditional match type, star ratings, short explanation, love / friendship / business
//   love     Love compatibility: both signs, the page's own overall % and level, three category scores, strengths
//   business Business partner: both signs, the page's own overall %, strengths, areas to discuss
//   article  blog articles and anything else: title, short line, optional animal
//   guide    the four guide articles: picture band, title, line, the page's artwork row, three key points
// Formats (chosen by js/share.js for each action):
//   portrait 1080 x 1350 (up to 1620 tall when the text needs it)  feeds: Facebook, Telegram, WhatsApp, "Share image"
//   square   1080 x 1080 (shorter text)                             "Download image"
//   story    1080 x 1920                                            Instagram / TikTok
// English, Khmer or Simplified Chinese follows spec.lang. Khmer lines break at word boundaries (Intl.Segmenter).
(function () {
  "use strict";
  var W = 1080, PAD = 90, INNER = W - PAD * 2;
  var GOLD = "#f6dc9b", GOLD2 = "#e7c27a", INK = "#f4efff", SOFT = "#cfc6ee", PINK = "#ff8fbf", WARN = "#ff9aa8";
  var FORMATS = { portrait: { h: 1350, grow: 1620 }, square: { h: 1080 }, story: { h: 1920 } };
  var FOOT = 190;                                   // space kept for the brand footer

  function fam(lang, kind) {
    if (lang === "km") return kind === "head" ? "'Moul', 'Noto Sans Khmer', serif" : "'Noto Sans Khmer', 'Kantumruy Pro', sans-serif";
    if (lang === "zh") return "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', 'Noto Sans CJK SC', sans-serif";
    return kind === "head" ? "Georgia, 'Times New Roman', serif" : "system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif";
  }
  function font(ctx, lang, kind, size, weight) { ctx.font = (weight || 400) + " " + size + "px " + fam(lang, kind); }

  function tokens(text, lang) {
    text = String(text || "").replace(/\s+/g, " ").trim();
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      try {
        var seg = new Intl.Segmenter(lang === "km" ? "km" : lang === "zh" ? "zh" : "en", { granularity: "word" });
        var out = []; for (var it = seg.segment(text)[Symbol.iterator](), s = it.next(); !s.done; s = it.next()) out.push(s.value.segment);
        return out;
      } catch (e) { /* fall through */ }
    }
    return text.split(/(\s+)/);
  }
  function graphemes(word) {
    if (typeof Intl !== "undefined" && Intl.Segmenter) {
      try { var g = new Intl.Segmenter("km", { granularity: "grapheme" }), out = []; for (var it = g.segment(word)[Symbol.iterator](), s = it.next(); !s.done; s = it.next()) out.push(s.value.segment); return out; } catch (e) { /* ignore */ }
    }
    return Array.from(word);
  }
  function wrap(ctx, text, maxW, lang, maxLines) {
    var lines = [], line = "";
    tokens(text, lang).forEach(function (tk) {
      var test = line + tk;
      if (line.trim() && /^[\s។៕៖,.;:!?%)\]»”’…，。、；：！？）」』》]+$/.test(tk)) { line = test; return; }   // punctuation never starts a line
      if (ctx.measureText(test).width <= maxW || !line.trim()) {
        if (ctx.measureText(test).width > maxW) {
          graphemes(tk).forEach(function (g) { if (ctx.measureText(line + g).width > maxW && line) { lines.push(line); line = g; } else line += g; });
        } else line = test;
      } else { lines.push(line.trim()); line = tk.trim() ? tk : ""; }
    });
    if (line.trim()) lines.push(line.trim());
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = graphemes(last).slice(0, -1).join("");
      lines[maxLines - 1] = last.replace(/[\s,.;:،។，。、；：]+$/, "") + "…";
    }
    return lines;
  }
  function drawLines(ctx, lines, x, y, lh, align) { ctx.textAlign = align || "left"; lines.forEach(function (l, i) { ctx.fillText(l, x, y + i * lh); }); return y + lines.length * lh; }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function loadImg(src) { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = src; }); }
  function base() { var s = document.querySelector('script[src*="share.js"]'); return s ? s.src.replace(/js\/share\.js.*$/, "") : "/"; }
  var ANIMALS = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"];
  function medalSrc(a) { return ANIMALS.indexOf(a) < 0 ? null : base() + "images/business/animals/" + String(a).toLowerCase() + ".webp"; }
  function medals(list) { return Promise.all(list.map(function (a) { var s = medalSrc(a); return s ? loadImg(s) : Promise.resolve(null); })); }
  function fontsReady(lang, spec) {
    var want = lang === "km" ? ["400 30px 'Noto Sans Khmer'", "700 30px 'Noto Sans Khmer'", "400 30px 'Moul'"] : lang === "zh" ? ["400 30px 'Noto Sans SC'", "700 30px 'Noto Sans SC'"] : [];
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    // Chinese web fonts come in unicode-range slices, so ask for the slices this card's text needs
    var sample = lang === "zh" ? (JSON.stringify(spec || {}) + "今日运势配对生肖幸运数字颜色方位时间爱情事业财运建议") : undefined;
    return Promise.all(want.map(function (f) { return document.fonts.load(f, sample).catch(function () {}); })).then(function () { return document.fonts.ready; });
  }

  function background(ctx, H) {
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#22175a"); g.addColorStop(0.55, "#140d3a"); g.addColorStop(1, "#0a0722");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var r = ctx.createRadialGradient(W / 2, H * 0.25, 40, W / 2, H * 0.25, 560); r.addColorStop(0, "rgba(246,220,155,.20)"); r.addColorStop(1, "rgba(246,220,155,0)");
    ctx.fillStyle = r; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "rgba(255,255,255,.5)";
    for (var i = 0; i < 90; i++) { var x = (i * 977) % W, y = (i * 631) % Math.round(H * 0.45), s = (i % 3) + 1; ctx.fillRect(x, y, s, s); }
    ctx.strokeStyle = "rgba(246,220,155,.75)"; ctx.lineWidth = 3; roundRect(ctx, 34, 34, W - 68, H - 68, 36); ctx.stroke();
    ctx.strokeStyle = "rgba(246,220,155,.25)"; ctx.lineWidth = 1.5; roundRect(ctx, 48, 48, W - 96, H - 96, 28); ctx.stroke();
  }
  function medal(ctx, img, cx, cy, r) {
    ctx.save(); ctx.shadowColor = "rgba(246,220,155,.6)"; ctx.shadowBlur = 50; ctx.beginPath(); ctx.arc(cx, cy, r + 6, 0, Math.PI * 2); ctx.fillStyle = "rgba(246,220,155,.35)"; ctx.fill(); ctx.restore();
    if (img) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip(); ctx.drawImage(img, cx - r, cy - r, r * 2, r * 2); ctx.restore(); }
    else { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = "#2a1f63"; ctx.fill(); ctx.strokeStyle = GOLD; ctx.lineWidth = 3; ctx.stroke(); }
  }
  function pill(ctx, text, cx, y, lang, color) {
    font(ctx, lang, "body", 30, 700); var w = Math.min(INNER, ctx.measureText(text).width + 56);
    roundRect(ctx, cx - w / 2, y, w, 54, 27); ctx.fillStyle = "rgba(246,220,155,.12)"; ctx.fill(); ctx.strokeStyle = color || GOLD; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = color || GOLD; ctx.textAlign = "center"; ctx.fillText(text, cx, y + 37);
  }
  // QR code for https://mybirthsign.com (generated once, dark modules on a light tile so phone cameras read it)
  var QR_SRC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAPoAAAD6CAIAAAAHjs1qAAADu0lEQVR42u3dPW7cMBCAUStgu1U2l9lD+LC+VpwLuLHbVBJAcjBD8b3W2D/5AyFgQOp4Pl5v9/L330f3a//8ft/qc+O+VU2/3mAbckfuIHeQO8gd5A5yB7nDPO38z3ETuxEj076sSWHNzx35/67YhtUdNzMgd5A7yB3kDnIHuYPcoUMbeXHcpLDmxC7uapz/3vN3jpub3q8NqztuZkDuIHeQO8gd5A5yB7lDh+YSzJI1GV1x5mp1B7mD3EHuIHeQO3IHuYPcYSHbTVXjnn6adcbvyMzV6g5yB7mD3EHuIHeQO8gd5A6Xhqaqu+10HJlf7rbftOa3srrjZgbkDnIHuYPcQe4gd5A7dLiYqt5vp2Pc7DPrtTWvpNUd5A5yB7mD3EHuIHfkDnKH22i77TcdkXWt4ua1NX+v1R3kDnIHuSN3kDvIHeQOcodSjufjdfLnmnO1rH2fWTtKa+5kjXtCbdy3srrjZgbkDnIHuYPcQe4gd5A7dGgrfum4WW/WO488VzXuc1c8l9jqDnJH7iB3kDvIHeQOcge5w3TH99dn94tXfEZpTVl7N+O+c81prtUdNzMgd5A7yB3kDnIHuYPcocPFVHXF2WfNE3FrToJr7jeNO1vY6o6bGZA7yB3kDnIHuYPcQe7Qoa14BmzNZ6PWnFDWfAat1R3kDnIHuYPcQe7IHeQOcoeFHM/Hq/vFWTPXuL2Mu+03zbqScb/3/HOt7riZAbmD3EHuIHeQO8gd5A4d2vmfa85NdztNd+QXxc1N417rBGBwMwNyB7kjd5A7yB3kDnKHUi72qtZ8+mnczLXmZLSmmmcLm6qC3JE7yB3kDnIHuYPcQe4wXRt5cc29qnF2eyZrXBtZM1erO25mQO4gd5A7yB3kDnIHuUOH4/vrc6sfXPNpoOeyZpArXmerO8gduYPcQe4gd5A7yB3kDtO1++2SPJ/YZT1nNG6OmLWDtuaZxk4ABrkjd5A7yB3kDnIHuYPcYbqLE4BXnJzFiZvIrnjicc3/vhOAQe7IHeQOcge5g9xB7iB3mG7J56reT9bctOZO5bj9tVZ33MyA3EHuIHeQO8gd5A5yhw7NJfhf3Jm3NZ+NutuZxlZ33MyA3EHuIHeQO8gd5A5yhw6mqtPETSjP33lkEpy1JzjrWlndcTMDcge5g9xB7iB3kDvIHToMTVXvd05v1v7LOHG7b2vuc7W6g9yRO8gd5A5yB7mD3EHuMN3FVLXmczdHrHjGb9bnZk1k42auVnfczIDcQe4gd5A7yB3kDnKHDj9nL1x2Gaq1pQAAAABJRU5ErkJggg==";
  var qrReady = loadImg(QR_SRC);
  // card background picture (images/cards/card-bg-lotus.webp, owner's picture of 30/11/2026: Angkor temple across a lake at
  // dusk, fireworks, floating lotus candles, a silver water bowl, fruit and a sand stupa; 1080x1350, no frame of its own),
  // darkened so text stays readable. The earlier picture (card-bg.webp, with its own gold frame) stays in images/cards/.
  var bgReady = loadImg(base() + "images/cards/card-bg-lotus.webp");
  var BG_HAS_FRAME = false;
  function photoBackground(ctx, H, img) {
    var r = W / H, ir = img.width / img.height, framed = BG_HAS_FRAME && Math.abs(r - ir) < 0.08;
    if (framed) ctx.drawImage(img, 0, 0, W, H);                                  // close to the picture's shape: whole picture, its own gold frame
    else { var sc = Math.max(W / img.width, H / img.height), w = img.width * sc, h = img.height * sc; ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); }
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "rgba(12,7,34,.38)"); g.addColorStop(0.2, "rgba(12,7,34,.5)"); g.addColorStop(0.6, "rgba(12,7,34,.6)"); g.addColorStop(1, "rgba(12,7,34,.5)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    if (!framed) {                                                               // picture cropped or without a frame: draw a gold frame
      ctx.strokeStyle = "rgba(246,220,155,.85)"; ctx.lineWidth = 3; roundRect(ctx, 30, 30, W - 60, H - 60, 30); ctx.stroke();
      ctx.strokeStyle = "rgba(246,220,155,.3)"; ctx.lineWidth = 1.5; roundRect(ctx, 44, 44, W - 88, H - 88, 24); ctx.stroke();
    }
  }
  function qr(ctx, img, H) {
    if (!img) return;
    var s = 116, pad = 10, x = W - 62 - s - pad, y = H - 56 - s - pad;     // inside the frame, in the footer band
    roundRect(ctx, x - pad, y - pad, s + pad * 2, s + pad * 2, 16); ctx.fillStyle = "#fffaec"; ctx.fill();
    ctx.strokeStyle = "rgba(246,220,155,.9)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.imageSmoothingEnabled = false; ctx.drawImage(img, x, y, s, s); ctx.imageSmoothingEnabled = true;
  }
  function footer(ctx, lang, note, H) {
    ctx.textAlign = "center"; ctx.fillStyle = GOLD; font(ctx, "en", "head", 40, 700); ctx.fillText("MyBirthSign", W / 2, H - 132);
    font(ctx, "en", "body", 30, 600); ctx.fillStyle = GOLD2; ctx.fillText("mybirthsign.com", W / 2, H - 92);
    font(ctx, lang, "body", 20, 400); ctx.fillStyle = "rgba(207,198,238,.75)"; ctx.fillText(note, W / 2, H - 62);
  }
  function lh(L, en, km) { return L === "km" ? km : en; }
  // a dark panel of labelled rows (label + 1-3 lines of text each); measured first, then drawn
  function panel(ctx, L, rows, y, maxLines) {
    var lab = lh(L, 38, 42), line = lh(L, 36, 42);
    var heights = rows.map(function (rw) { font(ctx, L, "body", lh(L, 27, 26), 400); return wrap(ctx, rw[1], INNER - 48, L, maxLines).length; });
    var boxH = 30 + rows.reduce(function (acc, rw, i) { return acc + lab + heights[i] * line + 14; }, 0);
    roundRect(ctx, PAD, y, INNER, boxH, 22); ctx.fillStyle = "rgba(10,7,34,.55)"; ctx.fill(); ctx.strokeStyle = "rgba(246,220,155,.35)"; ctx.lineWidth = 1.5; ctx.stroke();
    var yy = y + 48;
    rows.forEach(function (rw) {
      font(ctx, L, "body", lh(L, 24, 25), 700); ctx.fillStyle = rw[2] || GOLD; ctx.textAlign = "left"; ctx.fillText(rw[0], PAD + 24, yy);
      font(ctx, L, "body", lh(L, 27, 26), 400); ctx.fillStyle = INK;
      yy = drawLines(ctx, wrap(ctx, rw[1], INNER - 48, L, maxLines), PAD + 24, yy + lab, line) + 14;
    });
    return y + boxH;
  }
  function bars(ctx, L, items, y) {                // [label, pct] rows with a gold bar
    items.forEach(function (it, i) {
      var yy = y + i * 76;
      font(ctx, L, "body", lh(L, 27, 26), 600); ctx.fillStyle = INK; ctx.textAlign = "left"; ctx.fillText(it[0], PAD + 10, yy + 26);
      font(ctx, "en", "body", 28, 700); ctx.fillStyle = GOLD; ctx.textAlign = "right"; ctx.fillText(numL(L, it[1]) + "%", W - PAD - 10, yy + 26);
      roundRect(ctx, PAD + 10, yy + 42, INNER - 20, 14, 7); ctx.fillStyle = "rgba(246,220,155,.15)"; ctx.fill();
      roundRect(ctx, PAD + 10, yy + 42, Math.max(14, (INNER - 20) * Math.max(0, Math.min(100, it[1])) / 100), 14, 7); ctx.fillStyle = GOLD2; ctx.fill();
    });
    return y + items.length * 76;
  }
  function cells(ctx, L, list, y, colorHex) {      // up to 4 small boxes in one row
    var cw = INNER / list.length;
    list.forEach(function (cell, i) {
      var cx = PAD + cw * i + cw / 2;
      roundRect(ctx, PAD + cw * i + 6, y, cw - 12, 100, 16); ctx.fillStyle = "rgba(246,220,155,.08)"; ctx.fill(); ctx.strokeStyle = "rgba(246,220,155,.4)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = "center"; font(ctx, L, "body", 22, 600); ctx.fillStyle = SOFT; ctx.fillText(cell[0], cx, y + 34);
      font(ctx, L, "body", String(cell[1]).length > 9 ? 22 : 28, 700); ctx.fillStyle = "#fff3d1";
      var v = wrap(ctx, String(cell[1]), cw - 30, L, 1)[0] || "";
      if (cell[2] && colorHex) { var tw = ctx.measureText(v).width; ctx.beginPath(); ctx.arc(cx - tw / 2 - 6, y + 72, 9, 0, Math.PI * 2); ctx.fillStyle = colorHex; ctx.fill(); ctx.fillStyle = "#fff3d1"; ctx.fillText(v, cx + 12, y + 80); }
      else ctx.fillText(v, cx, y + 80);
    });
    return y + 100;
  }
  var KD = "0123456789";
  function numL(L, v) { return L === "km" ? String(v).replace(/\d/g, function (c) { return KD[c]; }) : String(v); }

  // Draw the content once on a tall transparent canvas, then place it on the chosen format:
  // portrait grows (1350 -> 1620) before anything is scaled; square / story keep their size, and the
  // content is scaled down only if it still does not fit; shorter content is centred vertically.
  // Safari (iPhone / Mac) ignores textAlign "center" / "right" for some Khmer text, so every centred or
  // right-aligned line is positioned by hand from its measured width instead.
  function alignByHand(ctx) {
    var raw = ctx.fillText;
    ctx.fillText = function (t, x, y, maxW) {
      var a = this.textAlign;
      if (a === "center" || a === "right" || a === "end") {
        var w = this.measureText(t).width;
        this.textAlign = "left";
        raw.call(this, t, a === "center" ? x - w / 2 : x - w, y);
        this.textAlign = a;
      } else if (maxW === undefined) raw.call(this, t, x, y); else raw.call(this, t, x, y, maxW);
    };
    return ctx;
  }
  // Celebration frame (owner's request 02/12/2026): the owner's "Khmer Marriage" frame (images/cards/card-frame-khmer-marriage.webp,
  // 1080x1080: Cambodian flag and title on top, Angkor and lotus at the bottom, a blank cream window in the middle; the owner's
  // copy without the UNESCO logo since 02/12/2026)
  // for the days after UNESCO inscribed the traditional Khmer wedding on 02/12/2026. Feed (portrait) and story cards dated
  // FRAME.from to FRAME.to (Cambodia time) use it; square cards and every other day keep the lotus picture. The frame's rows
  // FRAME.top to FRAME.top + FRAME.band (straight sides only) stretch to the card's height; the card's own content sits in a
  // night-blue panel inside the window, and the brand line and QR code go on the cream below it, above the Angkor silhouette.
  var FRAME = { src: "images/cards/card-frame-khmer-marriage.webp?v=2", from: "2026-12-02", to: "2026-12-09", top: 500, band: 100,
                panel: { x: 84, y: 366, w: 906, bottom: 700, r: 64 } };
  var frameImg = null;
  function cardDay() {   // the card's day: scripts/telegram-cards.mjs sets window.MBS_CARD_DATE; otherwise today in Cambodia (UTC+7)
    var d = window.MBS_CARD_DATE;
    return /^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
  }
  function frameOn(format) { var d = cardDay(); return format !== "square" && d >= FRAME.from && d <= FRAME.to; }
  function framed(L, note, format, m, end, fr, qrImg) {
    var H = format === "story" ? FORMATS.story.h : FORMATS.portrait.grow, E = H - W, P = FRAME.panel, top = FRAME.top, band = FRAME.band;
    var c = document.createElement("canvas"); c.width = W; c.height = H; var ctx = alignByHand(c.getContext("2d"));
    var k = fr.width / W;
    ctx.drawImage(fr, 0, 0, fr.width, top * k, 0, 0, W, top);                                   // top: flag and title
    ctx.drawImage(fr, 0, top * k, fr.width, band * k, 0, top, W, band + E);                      // straight sides, stretched
    ctx.drawImage(fr, 0, (top + band) * k, fr.width, fr.height - (top + band) * k, 0, top + band + E, W, W - top - band);   // bottom: Angkor, lotus
    var py = P.y, ph = P.bottom + E - py;
    var g = ctx.createLinearGradient(0, py, 0, py + ph); g.addColorStop(0, "#2a1b66"); g.addColorStop(0.45, "#170f45"); g.addColorStop(1, "#0b0826");
    ctx.save(); ctx.shadowColor = "rgba(70,40,0,.35)"; ctx.shadowBlur = 18; roundRect(ctx, P.x, py, P.w, ph, P.r); ctx.fillStyle = g; ctx.fill(); ctx.restore();
    ctx.save(); roundRect(ctx, P.x, py, P.w, ph, P.r); ctx.clip();
    var glow = ctx.createRadialGradient(W / 2, py + 140, 20, W / 2, py + 140, 560); glow.addColorStop(0, "rgba(255,226,160,.24)"); glow.addColorStop(1, "rgba(255,226,160,0)");
    ctx.fillStyle = glow; ctx.fillRect(P.x, py, P.w, ph);
    for (var i = 0; i < 46; i++) { var sx = P.x + 24 + (i * 977 + 131) % (P.w - 48), sy = py + 24 + (i * 631) % Math.round(ph * 0.5), ss = (i % 3) + 1; ctx.fillStyle = "rgba(255,255,255," + (0.2 + (i % 4) * 0.1) + ")"; ctx.fillRect(sx, sy, ss, ss); }
    ctx.restore();
    ctx.strokeStyle = "#d9b25a"; ctx.lineWidth = 3; roundRect(ctx, P.x, py, P.w, ph, P.r); ctx.stroke();
    ctx.strokeStyle = "rgba(246,220,155,.45)"; ctx.lineWidth = 1.5; roundRect(ctx, P.x + 12, py + 12, P.w - 24, ph - 24, P.r - 10); ctx.stroke();
    var s = Math.min(0.93, (ph - 44) / end), dw = W * s, dh = end * s;                          // the card's own content, centred in the panel
    ctx.save(); ctx.shadowColor = "rgba(5,3,18,.85)"; ctx.shadowBlur = 8;
    ctx.drawImage(m, 0, 0, W, end, (W - dw) / 2, py + (ph - dh) / 2, dw, dh);
    ctx.restore();
    var fy = P.bottom + E, bx = 455;                                                           // brand line on the cream, QR to its right
    ctx.textAlign = "center"; ctx.fillStyle = "#8b1a1a"; font(ctx, "en", "head", 34, 700); ctx.fillText("MyBirthSign", bx, fy + 42);
    font(ctx, "en", "body", 24, 600); ctx.fillStyle = "#7a4b0e"; ctx.fillText("mybirthsign.com", bx, fy + 71);
    font(ctx, L, "body", 17, 400); ctx.fillStyle = "rgba(92,60,20,.9)"; ctx.fillText(wrap(ctx, note, 540, L, 1)[0] || "", bx, fy + 96);
    if (qrImg) {
      var q = 84, qx = 776, qy = fy + 12;
      roundRect(ctx, qx - 6, qy - 6, q + 12, q + 12, 12); ctx.fillStyle = "#fffaec"; ctx.fill(); ctx.strokeStyle = "#d9b25a"; ctx.lineWidth = 2; ctx.stroke();
      ctx.imageSmoothingEnabled = false; ctx.drawImage(qrImg, qx, qy, q, q); ctx.imageSmoothingEnabled = true;
    }
    return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/png"); });
  }
  function render(L, note, format, body, bg, growTo) {
    var F = FORMATS[format] || FORMATS.portrait;
    var opts = { compact: format === "square", story: format === "story" };
    var m = document.createElement("canvas"); m.width = W; m.height = 2300;
    var mctx = alignByHand(m.getContext("2d"));
    var end = Math.ceil(body(mctx, opts)) + 30;
    var H = F.h;
    if (F.grow) H = Math.max(F.h, Math.min(growTo || F.grow, Math.ceil((end + FOOT) / 10) * 10));
    var avail = H - FOOT, scale = Math.min(1, avail / end);
    var c = document.createElement("canvas"); c.width = W; c.height = H; var ctx = alignByHand(c.getContext("2d"));
    var dw = W * scale, dh = end * scale, dy = Math.max(0, (avail - dh) / 2 + (opts.story ? 20 : 0));   // short content sits in the middle, not at the top
    var useFrame = frameOn(format);
    if (useFrame && !frameImg) frameImg = loadImg(base() + FRAME.src);
    return Promise.all([qrReady, bgReady, useFrame ? frameImg : null]).then(function (im) {
      if (im[2]) return framed(L, note, format, m, end, im[2], im[0]);                 // celebration frame; lotus card if it cannot load
      if (im[1]) photoBackground(ctx, H, im[1]); else (bg || background)(ctx, H);   // the moonlit-lake picture; drawn background if it cannot load
      if (im[1]) { ctx.save(); ctx.shadowColor = "rgba(5,3,18,.85)"; ctx.shadowBlur = 10; }   // soft shadow keeps text clear over the picture
      ctx.drawImage(m, 0, 0, W, end, (W - dw) / 2, dy, dw, dh);
      footer(ctx, L, note, H);
      if (im[1]) ctx.restore();
      var img = im[0];
      qr(ctx, img, H);
      return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/png"); });
    });
  }

  var LBL = {
    en: { luckyNum: "Lucky number", trade: "Trade today", love: "Love", career: "Career", money: "Money", advice: "Today's advice", number: "Number", color: "Color", direction: "Direction", time: "Time",
          note: "Traditional Chinese zodiac reading for fun and self-reflection", friend: "Friendship", business: "Business", stars: "Love {L}  ·  Business {B}",
          luckyToday: "Who is lucky today", easy: "Take it easy today", sign: "Your Chinese zodiac sign", nums: "Lucky numbers", cols: "Lucky colors",
          matches: "Best matches", patience: "Needs patience", strengths: "Strengths", discuss: "Talk through", element: "Element" },
    km: { luckyNum: "លេខសំណាង", trade: "ការលក់ដូរថ្ងៃនេះ", love: "ស្នេហា", career: "ការងារ", money: "លុយកាក់", advice: "ដំបូន្មានថ្ងៃនេះ", number: "លេខ", color: "ពណ៌", direction: "ទិស", time: "ម៉ោង",
          note: "ការអានរាសីចិនតាមប្រពៃណី សម្រាប់ការកម្សាន្ត", friend: "មិត្តភាព", business: "អាជីវកម្ម", stars: "ស្នេហា {L}  ·  អាជីវកម្ម {B}",
          luckyToday: "តើអ្នកណាមានសំណាងថ្ងៃនេះ", easy: "ថ្ងៃនេះគួរប្រុងប្រយ័ត្ន", sign: "រាសីចិនរបស់អ្នក", nums: "លេខសំណាង", cols: "ពណ៌សំណាង",
          matches: "គូដែលត្រូវគ្នាបំផុត", patience: "ឆ្នាំខុង", strengths: "ចំណុចខ្លាំង", discuss: "គួរពិភាក្សា", element: "ធាតុ" },
    zh: { luckyNum: "幸运数字", trade: "今日买卖", love: "爱情", career: "事业", money: "财运", advice: "今日建议", number: "数字", color: "颜色", direction: "方位", time: "时间",
          note: "传统生肖解读，仅供娱乐与自我反思", friend: "友情", business: "生意", stars: "爱情 {L}  ·  生意 {B}",
          luckyToday: "今天谁最幸运", easy: "今天宜小心", sign: "你的生肖", nums: "幸运数字", cols: "幸运颜色",
          matches: "最佳配对", patience: "需要耐心", strengths: "优势", discuss: "需要沟通", element: "五行" }
  };
  function langOf(spec) { return spec && (spec.lang === "km" || spec.lang === "zh") ? spec.lang : "en"; }
  function head(ctx, L, text, y, size) { ctx.textAlign = "center"; ctx.fillStyle = "#fff6dc"; font(ctx, L, "head", size || lh(L, 66, 52), 700); return drawLines(ctx, wrap(ctx, text, INNER, L, 2), W / 2, y, lh(L, 74, 70), "center"); }
  function eyebrow(ctx, L, text, y) { ctx.textAlign = "center"; ctx.fillStyle = GOLD2; font(ctx, L, "body", 28, 600); ctx.fillText(text || "", W / 2, y); }
  function para(ctx, L, text, y, lines, size) { font(ctx, L, "body", size || lh(L, 31, 29), 400); ctx.fillStyle = INK; return drawLines(ctx, wrap(ctx, text, INNER, L, lines), W / 2, y, lh(L, 42, 46), "center"); }

  // ---------------------------------------------------------------- daily card artwork (drawn, no extra files)
  // night sky with a moon glow, sparkles, an Angkor-style temple silhouette on the horizon, gold frame with corner ornaments
  function goldGrad(ctx, y0, y1) { var g = ctx.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, "#fff1c4"); g.addColorStop(0.5, "#f2cf7c"); g.addColorStop(1, "#c9973a"); return g; }
  function sparkle(ctx, x, y, s, a) {
    ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = "#fff6dc"; ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s); ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill(); ctx.restore();
  }
  function tower(ctx, cx, base, w, h) {      // one Angkor-style tower: a rounded lotus-bud (ogive) outline on a short plinth
    var hw = w / 2, pl = h * 0.12;
    ctx.beginPath(); ctx.moveTo(cx - hw * 1.12, base); ctx.lineTo(cx - hw * 1.12, base - pl); ctx.lineTo(cx - hw, base - pl);
    ctx.bezierCurveTo(cx - hw * 1.08, base - h * 0.55, cx - hw * 0.55, base - h * 0.9, cx, base - h);
    ctx.bezierCurveTo(cx + hw * 0.55, base - h * 0.9, cx + hw * 1.08, base - h * 0.55, cx + hw, base - pl);
    ctx.lineTo(cx + hw * 1.12, base - pl); ctx.lineTo(cx + hw * 1.12, base); ctx.closePath();
  }
  function towerTiers(ctx, cx, base, w, h) {  // faint carved tiers across the tower
    ctx.save(); tower(ctx, cx, base, w, h); ctx.clip(); ctx.strokeStyle = "rgba(246,220,155,.22)"; ctx.lineWidth = 1.2;
    for (var i = 1; i <= 6; i++) { var y = base - h * 0.12 - i * h * 0.12; ctx.beginPath(); ctx.moveTo(cx - w, y); ctx.lineTo(cx + w, y); ctx.stroke(); }
    ctx.restore();
  }
  function temple(ctx, cx, base, scale) {
    var top = base - 236 * scale, g = ctx.createLinearGradient(0, top, 0, base);
    g.addColorStop(0, "rgba(14,9,44,.95)"); g.addColorStop(0.75, "rgba(14,9,44,.75)"); g.addColorStop(1, "rgba(14,9,44,0)");
    ctx.save(); ctx.fillStyle = g; ctx.strokeStyle = "rgba(246,220,155,.35)"; ctx.lineWidth = 1.5;
    [[-310, 62, 112], [-175, 84, 160], [175, 84, 160], [310, 62, 112]].forEach(function (t) { tower(ctx, cx + t[0] * scale, base, t[1] * scale, t[2] * scale); ctx.fill(); ctx.stroke(); towerTiers(ctx, cx + t[0] * scale, base, t[1] * scale, t[2] * scale); });
    ctx.beginPath(); ctx.moveTo(cx - 420 * scale, base); ctx.lineTo(cx - 400 * scale, base - 34 * scale); ctx.lineTo(cx + 400 * scale, base - 34 * scale); ctx.lineTo(cx + 420 * scale, base); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function dailyBackground(ctx, H, accent) {
    var g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#2a1b66"); g.addColorStop(0.42, "#170f45"); g.addColorStop(1, "#08061c");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    var moon = ctx.createRadialGradient(W / 2, 250, 30, W / 2, 250, 620); moon.addColorStop(0, "rgba(255,226,160,.34)"); moon.addColorStop(0.45, "rgba(255,190,140,.10)"); moon.addColorStop(1, "rgba(255,190,140,0)");
    ctx.fillStyle = moon; ctx.fillRect(0, 0, W, H);
    var side = ctx.createRadialGradient(W, H * 0.55, 20, W, H * 0.55, 520); side.addColorStop(0, accent.replace(")", ",.16)").replace("rgb", "rgba")); side.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = side; ctx.fillRect(0, 0, W, H);
    for (var i = 0; i < 70; i++) { var x = (i * 977 + 131) % W, y = 60 + (i * 631) % Math.round(H * 0.5), s = (i % 3) + 1; ctx.fillStyle = "rgba(255,255,255," + (0.25 + (i % 4) * 0.12) + ")"; ctx.fillRect(x, y, s, s); }
    [[150, 160, 13], [935, 215, 10], [72, 470, 8], [1008, 560, 10], [70, 900, 7], [1010, 1080, 8]].forEach(function (p) { sparkle(ctx, p[0], p[1], p[2], 0.85); });
    ctx.strokeStyle = "rgba(246,220,155,.8)"; ctx.lineWidth = 3; roundRect(ctx, 30, 30, W - 60, H - 60, 38); ctx.stroke();
    ctx.strokeStyle = "rgba(246,220,155,.28)"; ctx.lineWidth = 1.5; roundRect(ctx, 46, 46, W - 92, H - 92, 30); ctx.stroke();
    // gold corner flourishes
    ctx.strokeStyle = "#e9c77f"; ctx.lineWidth = 3; ctx.lineCap = "round";
    [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(function (d) {
      var x0 = d[0] > 0 ? 64 : W - 64, y0 = d[1] > 0 ? 64 : H - 64;
      ctx.beginPath(); ctx.moveTo(x0, y0 + d[1] * 70); ctx.quadraticCurveTo(x0, y0, x0 + d[0] * 70, y0); ctx.stroke();
      ctx.beginPath(); ctx.arc(x0 + d[0] * 16, y0 + d[1] * 16, 5, 0, Math.PI * 2); ctx.fillStyle = "#e9c77f"; ctx.fill();
    });
    ctx.lineCap = "butt";
  }
  function divider(ctx, cx, y, w) {          // thin gold rule with a small lotus in the middle
    var gl = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0); gl.addColorStop(0, "rgba(233,199,127,0)"); gl.addColorStop(0.5, "rgba(233,199,127,.9)"); gl.addColorStop(1, "rgba(233,199,127,0)");
    ctx.fillStyle = gl; ctx.fillRect(cx - w / 2, y - 1, w / 2 - 34, 2); ctx.fillRect(cx + 34, y - 1, w / 2 - 34, 2);
    ctx.fillStyle = "#f0cf86";
    [[-1, 0.9], [0, 1.25], [1, 0.9]].forEach(function (p) { ctx.save(); ctx.translate(cx + p[0] * 11, y + 6); ctx.rotate(p[0] * 0.5); ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-8 * p[1], -12 * p[1], 0, -22 * p[1]); ctx.quadraticCurveTo(8 * p[1], -12 * p[1], 0, 0); ctx.fill(); ctx.restore(); });
  }
  // small line icons in a gold disc: trade (shop awning), love (heart), career (briefcase), money (old round coin)
  function icon(ctx, kind, cx, cy, r) {
    var dg = ctx.createLinearGradient(0, cy - r, 0, cy + r); dg.addColorStop(0, "#f8dd97"); dg.addColorStop(1, "#c8923a");
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = dg; ctx.fill();
    ctx.strokeStyle = "#2b1c06"; ctx.fillStyle = "#2b1c06"; ctx.lineWidth = 3; ctx.lineJoin = "round"; ctx.lineCap = "round";
    var s = r * 0.5;
    if (kind === "trade") {
      ctx.beginPath(); ctx.moveTo(cx - s, cy - s * 0.35); ctx.lineTo(cx - s * 0.8, cy - s * 0.9); ctx.lineTo(cx + s * 0.8, cy - s * 0.9); ctx.lineTo(cx + s, cy - s * 0.35); ctx.stroke();
      for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(cx - s * 0.75 + i * s * 0.5, cy - s * 0.35, s * 0.25, 0, Math.PI); ctx.stroke(); }
      ctx.strokeRect(cx - s * 0.8, cy - s * 0.1, s * 1.6, s * 1.0); ctx.strokeRect(cx - s * 0.2, cy + s * 0.3, s * 0.4, s * 0.6);
    } else if (kind === "love") {
      ctx.beginPath(); ctx.moveTo(cx, cy + s * 0.85); ctx.bezierCurveTo(cx - s * 1.4, cy - s * 0.1, cx - s * 0.6, cy - s * 1.1, cx, cy - s * 0.35); ctx.bezierCurveTo(cx + s * 0.6, cy - s * 1.1, cx + s * 1.4, cy - s * 0.1, cx, cy + s * 0.85); ctx.fillStyle = "#b8325a"; ctx.fill();
    } else if (kind === "career") {
      roundRect(ctx, cx - s, cy - s * 0.45, s * 2, s * 1.35, 4); ctx.stroke(); roundRect(ctx, cx - s * 0.38, cy - s * 0.85, s * 0.76, s * 0.4, 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - s, cy + s * 0.1); ctx.lineTo(cx + s, cy + s * 0.1); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.95, 0, Math.PI * 2); ctx.stroke(); ctx.strokeRect(cx - s * 0.3, cy - s * 0.3, s * 0.6, s * 0.6);
    }
    ctx.lineCap = "butt"; ctx.lineJoin = "miter";
  }
  var DIRS = { north: 0, northeast: 45, east: 90, southeast: 135, south: 180, southwest: 225, west: 270, northwest: 315,
    "ជើង": 0, "ឦសាន": 45, "ឥសាន": 45, "កើត": 90, "អាគ្នេយ៍": 135, "ត្បូង": 180, "និរតី": 225, "លិច": 270, "ពាយព្យ": 315, "ពាយ័ព្យ": 315,
    "北": 0, "东北": 45, "东": 90, "东南": 135, "南": 180, "西南": 225, "西": 270, "西北": 315 };
  function dirAngle(t) { var k = String(t || "").toLowerCase().replace(/^(ទិស)?(ខាង)?/, "").replace(/^正/, "").replace(/方$/, "").trim(); return k in DIRS ? DIRS[k] : null; }
  // the four lucky tiles: number / colour / direction / time, each with its own picture. spec.noNumber: the three tiles
  // without the number (the cards posted on Facebook, owner's request 20/11/2026: Facebook made the Page harder to find
  // for people under 18, and big lucky numbers can look like lottery picks to its checks)
  function luckyTiles(ctx, L, T, spec, y) {
    var items = [[spec.lucky3 ? T.luckyNum : T.number, numL(L, spec.lucky3 || spec.number), "num"], [T.color, spec.color, "col"], [T.direction, spec.direction, "dir"], [T.time, numL(L, spec.time), "time"]];
    if (spec.noNumber) items = items.slice(1);
    var n = items.length, gap = 16, tw = (INNER - gap * (n - 1)) / n, th = 156;
    items.forEach(function (it, i) {
      var x = PAD + i * (tw + gap), cx = x + tw / 2, iy = y + 76;
      var bg = ctx.createLinearGradient(0, y, 0, y + th); bg.addColorStop(0, "rgba(246,220,155,.16)"); bg.addColorStop(1, "rgba(246,220,155,.04)");
      roundRect(ctx, x, y, tw, th, 20); ctx.fillStyle = "rgba(10,7,34,.5)"; ctx.fill();   // dark base: the background picture is busy behind the tiles
      ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = "rgba(246,220,155,.5)"; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.textAlign = "center"; font(ctx, L, "body", lh(L, 21, 22), 700); ctx.fillStyle = SOFT; ctx.fillText(L === "en" ? it[0].toUpperCase() : it[0], cx, y + 34);
      ctx.strokeStyle = "#f0cf86"; ctx.lineWidth = 3;
      if (it[2] === "num") { font(ctx, "en", "head", String(it[1]).length > 3 ? 54 : 70, 700); ctx.fillStyle = goldGrad(ctx, y + 64, y + th - 20); ctx.fillText(it[1], cx, y + th - 24); }
      else if (it[2] === "col") { ctx.beginPath(); ctx.arc(cx, iy, 26, 0, Math.PI * 2); ctx.fillStyle = spec.colorHex || "#f6dc9b"; ctx.fill(); ctx.stroke(); }
      else if (it[2] === "dir") {
        ctx.beginPath(); ctx.arc(cx, iy, 26, 0, Math.PI * 2); ctx.stroke();
        var a = dirAngle(spec.direction);
        ctx.beginPath(); ctx.moveTo(cx, iy - 32); ctx.lineTo(cx, iy - 22); ctx.stroke();
        if (a !== null) { ctx.save(); ctx.translate(cx, iy); ctx.rotate(a * Math.PI / 180); ctx.beginPath(); ctx.moveTo(0, -21); ctx.lineTo(7, 4); ctx.lineTo(0, 0); ctx.lineTo(-7, 4); ctx.closePath(); ctx.fillStyle = "#ff8f8f"; ctx.fill(); ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(5, 3); ctx.lineTo(-5, 3); ctx.closePath(); ctx.fillStyle = "#f0cf86"; ctx.fill(); ctx.restore(); }
      } else {
        ctx.beginPath(); ctx.arc(cx, iy, 26, 0, Math.PI * 2); ctx.stroke();
        var hr = parseInt(String(spec.time), 10); if (isNaN(hr)) hr = 12;
        ctx.save(); ctx.translate(cx, iy); ctx.lineCap = "round";
        ctx.rotate((hr % 12) / 12 * Math.PI * 2); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -13); ctx.stroke(); ctx.rotate(-(hr % 12) / 12 * Math.PI * 2);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -20); ctx.stroke(); ctx.restore(); ctx.lineCap = "butt";
      }
      var v = String(it[1]); font(ctx, L, "body", v.length > 9 ? (L === "km" ? 22 : 23) : (L === "km" ? 27 : 29), 700); ctx.fillStyle = "#fff3d1";
      if (it[2] !== "num") ctx.fillText(wrap(ctx, v, tw - 20, L, 1)[0] || "", cx, y + th - 22);
    });
    return y + th;
  }
  var TIER = { great: ["rgb(246,211,120)", "#3a2706"], good: ["rgb(140,224,170)", "#0c2e1a"], ordinary: ["rgb(190,170,250)", "#1d1340"], caution: ["rgb(255,160,170)", "#3d0f18"] };

  // ---------------------------------------------------------------- card types
  // the 3-digit lucky number of the day: from the card (newer pages) or js/lucky-digits.js for this page's date
  // (older pages); used only when its first digit is the card's own lucky number, so it always matches the page
  function lucky3(spec) {
    if (spec.lucky3) return Promise.resolve(spec);
    var iso = spec.iso || ((location.pathname.match(/daily-fortune-(\d{4}-\d{2}-\d{2})/) || [])[1]);
    if (!iso) return Promise.resolve(spec);
    var ready = window.MBSLuckyDigits ? Promise.resolve() : new Promise(function (ok) { var s = document.createElement("script"); s.src = base() + "js/lucky-digits.js"; s.onload = ok; s.onerror = ok; document.head.appendChild(s); });
    return ready.then(function () {
      var v = window.MBSLuckyDigits && window.MBSLuckyDigits.forSign(spec.animal, iso);
      if (v && String(v.d1) === String(spec.number)) spec = Object.assign({}, spec, { lucky3: v.d3 });
      return spec;
    });
  }
  function daily(spec0, format) {
    var spec, L = langOf(spec0), T = LBL[L], tc = TIER[spec0.tier] || TIER.ordinary;
    return Promise.all([medals([spec0.animal]), fontsReady(L, spec0), spec0.noNumber ? spec0 : lucky3(spec0)]).then(function (r) {
      spec = r[2];
      return render(L, T.note, format, function (ctx, o) {
        var R = o.compact ? 88 : 108, my = o.compact ? 214 : 262;
        // date between two short gold rules
        font(ctx, L, "body", 28, 600); var dw = ctx.measureText(spec.date || "").width;
        ctx.fillStyle = GOLD2; ctx.textAlign = "center"; ctx.fillText(spec.date || "", W / 2, 112);
        ctx.fillStyle = "rgba(233,199,127,.75)"; ctx.fillRect(W / 2 - dw / 2 - 74, 102, 52, 2); ctx.fillRect(W / 2 + dw / 2 + 22, 102, 52, 2);
        sparkle(ctx, W / 2 - dw / 2 - 84, 103, 7, 1); sparkle(ctx, W / 2 + dw / 2 + 84, 103, 7, 1);
        // temple on the moonlit horizon behind the medal, then the medal with a halo and a double gold ring
        var halo = ctx.createRadialGradient(W / 2, my, R * 0.8, W / 2, my, R * 1.9); halo.addColorStop(0, "rgba(255,226,160,.45)"); halo.addColorStop(1, "rgba(255,226,160,0)");
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(W / 2, my, R * 1.9, 0, Math.PI * 2); ctx.fill();
        medal(ctx, r[0][0], W / 2, my, R);
        ctx.lineWidth = 6; ctx.strokeStyle = goldGrad(ctx, my - R, my + R); ctx.beginPath(); ctx.arc(W / 2, my, R + 4, 0, Math.PI * 2); ctx.stroke();
        ctx.lineWidth = 1.5; ctx.strokeStyle = "rgba(246,220,155,.6)"; ctx.beginPath(); ctx.arc(W / 2, my, R + 16, 0, Math.PI * 2); ctx.stroke();
        // name in gold, rating as a filled ribbon in the day's colour
        var y = my + R + (o.compact ? 80 : 90);
        ctx.textAlign = "center"; font(ctx, L, "head", lh(L, o.compact ? 62 : 72, o.compact ? 48 : 56), 700);
        ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 14; ctx.fillStyle = goldGrad(ctx, y - 60, y + 6); ctx.fillText(spec.name || spec.animal, W / 2, y); ctx.restore();
        font(ctx, L, "body", 29, 700); var pw = Math.min(INNER, ctx.measureText(spec.label || "").width + 64), py = y + 26;
        roundRect(ctx, W / 2 - pw / 2, py, pw, 54, 27); ctx.fillStyle = tc[0]; ctx.fill();
        ctx.fillStyle = tc[1]; ctx.fillText(spec.label || "", W / 2, py + 37);
        // the short fortune, in full (shorter type before cutting anything)
        y = py + 54 + 52;
        font(ctx, L, "body", lh(L, 30, 28), 400); var fl = wrap(ctx, spec.fortune, INNER, L);
        if (fl.length > 3) { font(ctx, L, "body", lh(L, 28, 27), 400); fl = wrap(ctx, spec.fortune, INNER, L, o.compact ? 2 : 4); }
        else if (o.compact) fl = wrap(ctx, spec.fortune, INNER, L, 2);
        ctx.fillStyle = INK; y = drawLines(ctx, fl, W / 2, y, lh(L, 40, 46), "center") + 2;
        // trade / love / career / money: one row each with its icon, thin gold lines between rows
        var rows = [["trade", spec.tradeLabel || T.trade, spec.trade], ["love", T.love, spec.love], ["career", T.career, spec.career], ["money", T.money, spec.money]].filter(function (rw) { return rw[2]; });
        if (o.compact) rows = rows.slice(0, 2);
        if (rows.length) {
          var tx = PAD + 96, tw2 = INNER - 96 - 26, size = lh(L, 25, 24), line = lh(L, 34, 40), lab = lh(L, 34, 40), maxL = o.compact ? 2 : 4, padT = 22, gapR = 20;
          var hs = rows.map(function (rw) { font(ctx, L, "body", size, 400); return wrap(ctx, rw[2], tw2, L, maxL).length; });
          // each row: label baseline at top + 26, text lines below it, then the gap to the next row
          var rowH = function (n) { return 26 + lab + (n - 1) * line + 12; };
          var boxH = padT + rows.reduce(function (a, rw, i) { return a + rowH(hs[i]); }, 0) + gapR * (rows.length - 1) + padT;
          ctx.save(); ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = 30; roundRect(ctx, PAD, y, INNER, boxH, 26); ctx.fillStyle = "rgba(12,8,40,.72)"; ctx.fill(); ctx.restore();
          ctx.strokeStyle = "rgba(246,220,155,.45)"; ctx.lineWidth = 1.5; roundRect(ctx, PAD, y, INNER, boxH, 26); ctx.stroke();
          var yy = y + padT;
          rows.forEach(function (rw, i) {
            if (i) { ctx.fillStyle = "rgba(246,220,155,.18)"; ctx.fillRect(tx, yy - gapR / 2 - 1, tw2, 1.5); }
            icon(ctx, rw[0], PAD + 50, yy + 26, 27);
            font(ctx, L, "body", lh(L, 23, 24), 700); ctx.fillStyle = GOLD; ctx.textAlign = "left"; ctx.fillText(rw[1], tx, yy + 26);
            font(ctx, L, "body", size, 400); ctx.fillStyle = INK;
            drawLines(ctx, wrap(ctx, rw[2], tw2, L, maxL), tx, yy + 26 + lab, line);
            yy += rowH(hs[i]) + gapR;
          });
          y += boxH + 22;
        }
        y = luckyTiles(ctx, L, T, spec, y);
        if (o.compact || !spec.advice) return y;
        // today's advice under a lotus divider, in large quotation marks
        y += 46; divider(ctx, W / 2, y, 520); y += 46;
        ctx.textAlign = "center"; font(ctx, L, "body", 24, 700); ctx.fillStyle = GOLD; ctx.fillText(L === "en" ? T.advice.toUpperCase() : T.advice, W / 2, y);
        font(ctx, L, "body", lh(L, 29, 28), 500); ctx.fillStyle = "#fff6dc";
        return drawLines(ctx, wrap(ctx, spec.advice, INNER - 60, L, 3), W / 2, y + 46, lh(L, 40, 46), "center");
      }, function (ctx, H) { dailyBackground(ctx, H, tc[0]); }, 1800);
    });
  }

  function lucky(spec, format) {
    var L = langOf(spec), T = LBL[L], top = (spec.top || []).slice(0, 3), names = spec.topNames || top;
    return Promise.all([medals(top), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        eyebrow(ctx, L, spec.date, 116);
        var y = head(ctx, L, spec.heading || T.luckyToday, 206, lh(L, 60, 46));
        var R = o.compact ? 96 : 116, cy = y + R + 30, gap = (INNER - 40) / 3;
        top.forEach(function (a, i) {
          var cx = PAD + 20 + gap * i + gap / 2; medal(ctx, r[0][i], cx, cy, i === 0 ? R : R - 14);
          ctx.textAlign = "center"; ctx.fillStyle = i === 0 ? "#fff6dc" : GOLD; font(ctx, L, "head", lh(L, i === 0 ? 46 : 40, i === 0 ? 38 : 32), 700);
          ctx.fillText(names[i] || a, cx, cy + R + 62);
        });
        y = cy + R + 110;
        if (spec.text) y = para(ctx, L, spec.text, y + 10, o.compact ? 2 : 4) + 10;
        if (spec.careful && spec.careful.length) { pill(ctx, T.easy + (L === "zh" ? "：" : ": ") + spec.careful.join(L === "zh" ? "、" : ", "), W / 2, y + 10, L, WARN); y += 74; }
        return y;
      });
    });
  }

  function sign(spec, format) {
    var L = langOf(spec), T = LBL[L];
    return Promise.all([medals([spec.animal]), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        eyebrow(ctx, L, T.sign, 112);
        var R = o.compact ? 88 : 112, my = o.compact ? 214 : 256; medal(ctx, r[0][0], W / 2, my, R);
        var y = head(ctx, L, spec.name || spec.animal, my + R + 84, lh(L, 70, 58));
        if (spec.element) { pill(ctx, (spec.elementLabel || T.element) + (L === "zh" ? "：" : ": ") + spec.element, W / 2, y - 26, L, GOLD); y += 52; }
        y = para(ctx, L, spec.traits, y + 26, o.compact ? 2 : 3, lh(L, 34, 32)) + 22;
        // big badges instead of a small list (same data as the Checker result)
        if (spec.numbers && spec.numbers.length) y = badges(ctx, L, T.nums, spec.numbers.map(function (n) { return numL(L, n); }), y, GOLD);
        if (spec.colors && spec.colors.length) y = badges(ctx, L, T.cols, spec.colors, y, GOLD2);
        if (!o.compact && spec.matches && spec.matches.length) y = badges(ctx, L, T.matches, spec.matches, y, GOLD);
        if (!o.compact && spec.patience) y = badges(ctx, L, T.patience, [spec.patience], y, WARN);
        return y;
      });
    });
  }

  function pair(spec, format) {
    var L = langOf(spec), T = LBL[L];
    return Promise.all([medals([spec.a, spec.b]), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        var R = o.compact ? 104 : 128, my = o.compact ? 200 : 240;
        medal(ctx, r[0][0], W / 2 - 220, my, R); medal(ctx, r[0][1], W / 2 + 220, my, R);
        ctx.textAlign = "center"; ctx.fillStyle = GOLD; font(ctx, "en", "head", 84, 700); ctx.fillText("&", W / 2, my + 30);
        ctx.fillStyle = "#fff6dc"; font(ctx, L, "head", lh(L, 52, 40), 700);
        ctx.fillText(spec.nameA, W / 2 - 220, my + R + 64); ctx.fillText(spec.nameB, W / 2 + 220, my + R + 64);
        var y = my + R + 100; pill(ctx, spec.label, W / 2, y, L, spec.type === "clash" ? WARN : GOLD);
        var star = function (n) { return "★★★★★".slice(0, n) + "☆☆☆☆☆".slice(0, 5 - n); };
        y += 112; ctx.textAlign = "center"; font(ctx, L, "body", 28, 600); ctx.fillStyle = GOLD2;
        if (spec.starsLove != null) { ctx.fillText(T.stars.replace("{L}", star(spec.starsLove)).replace("{B}", star(spec.starsBiz)), W / 2, y); y += 66; }
        y = para(ctx, L, spec.intro, y, o.compact ? 2 : 3) + 8;
        var rows = [[T.love, spec.love], [T.friend, spec.friendship], [T.business, spec.business]].filter(function (rw) { return rw[1]; });
        return rows.length ? panel(ctx, L, rows, y, o.compact ? 1 : 3) : y;
      });
    });
  }

  function twoSigns(spec, format, accent, rowsFn) {  // love + business share one layout
    var L = langOf(spec), T = LBL[L];
    return Promise.all([medals([spec.a, spec.b]), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        if (spec.eyebrow) eyebrow(ctx, L, spec.eyebrow, 112);
        var R = o.compact ? 96 : 118, my = o.compact ? 230 : 262;
        medal(ctx, r[0][0], W / 2 - 280, my, R); medal(ctx, r[0][1], W / 2 + 280, my, R);
        // the page's own overall score in a ring between the two signs
        ctx.beginPath(); ctx.arc(W / 2, my, 98, 0, Math.PI * 2); ctx.fillStyle = "rgba(10,7,34,.7)"; ctx.fill();
        ctx.beginPath(); ctx.arc(W / 2, my, 98, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(100, spec.overall)) / 100); ctx.strokeStyle = accent; ctx.lineWidth = 12; ctx.stroke();
        ctx.textAlign = "center"; ctx.fillStyle = "#fff6dc"; font(ctx, "en", "head", 58, 700); ctx.fillText(numL(L, spec.overall) + "%", W / 2, my + 20);
        ctx.fillStyle = "#fff6dc"; font(ctx, L, "head", lh(L, 44, 36), 700);
        ctx.fillText(spec.nameA, W / 2 - 280, my + R + 60); ctx.fillText(spec.nameB, W / 2 + 280, my + R + 60);
        var y = my + R + 92;
        if (spec.level) { pill(ctx, spec.level, W / 2, y, L, accent); y += 92; } else y += 30;
        if (spec.desc) y = para(ctx, L, spec.desc, y + 10, o.compact ? 2 : 3) + 14;
        return rowsFn(ctx, L, T, y, o);
      });
    });
  }
  function love(spec, format) {
    return twoSigns(spec, format, PINK, function (ctx, L, T, y, o) {
      if (spec.cats && spec.cats.length) y = bars(ctx, L, spec.cats.slice(0, o.compact ? 2 : 3), y + 6) + 10;
      if (!o.compact && spec.strengths && spec.strengths.length) y = panel(ctx, L, [[T.strengths, spec.strengths.slice(0, 2).join(" · ")]], y + 10, 3);
      return y;
    });
  }
  function business(spec, format) {
    return twoSigns(spec, format, GOLD2, function (ctx, L, T, y, o) {
      if (spec.cats && spec.cats.length) y = bars(ctx, L, spec.cats.slice(0, o.compact ? 2 : 3), y + 6) + 10;
      if (!o.compact && spec.discuss) y = panel(ctx, L, [[T.discuss, spec.discuss, WARN]], y + 10, 2);
      return y;
    });
  }

  function article(spec, format) {
    var L = langOf(spec), T = LBL[L], list = spec.animal ? [spec.animal] : ["Rat", "Dragon", "Horse", "Monkey"];
    return Promise.all([medals(list), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        var y;
        if (list.length === 1) { medal(ctx, r[0][0], W / 2, 250, o.compact ? 100 : 130); y = 450; }
        else { list.forEach(function (a, i) { medal(ctx, r[0][i], PAD + 105 + i * ((INNER - 210) / 3), 230, 78); }); y = 400; }
        if (spec.eyebrow) { eyebrow(ctx, L, spec.eyebrow, y - 20); y += 40; }
        ctx.textAlign = "center"; ctx.fillStyle = "#fff6dc"; font(ctx, L, "head", lh(L, 58, 44), 700);
        y = drawLines(ctx, wrap(ctx, spec.title || "", INNER, L, 4), W / 2, y + 40, lh(L, 70, 72), "center") + 10;
        if (spec.sub) y = para(ctx, L, spec.sub, y + 20, o.compact ? 2 : 4);
        return y;
      });
    });
  }

  // Dream Fortune (Checker page): sign, chosen dream, headline, short text, supportive years / lucky colors
  // only when the page had them, one tip. All text comes from the site's own templates.
  // a row of large "badges" (years, colors) under a small label
  function badges(ctx, L, label, items, y, color) {
    ctx.textAlign = "center"; font(ctx, L, "body", lh(L, 27, 27), 700); ctx.fillStyle = color;
    ctx.fillText("✦  " + label + "  ✦", W / 2, y + 30);
    font(ctx, "en", "head", 46, 700);
    var big = L === "km" ? function () { font(ctx, L, "body", 42, 700); } : function () { font(ctx, "en", "head", 46, 700); };
    big();
    var ws = items.map(function (t) { return Math.min(INNER, ctx.measureText(t).width + 64); }), gap = 22;
    var rows = [[]], rw = [0];
    ws.forEach(function (w, k) { var r = rows.length - 1; if (rw[r] && rw[r] + gap + w > INNER) { rows.push([]); rw.push(0); r++; } rows[r].push(k); rw[r] += (rw[r] ? gap : 0) + w; });
    var yy = y + 58;
    rows.forEach(function (row, r) {
      var x = W / 2 - rw[r] / 2;
      row.forEach(function (k) {
        var w = ws[k], g = ctx.createLinearGradient(0, yy, 0, yy + 78);
        g.addColorStop(0, "rgba(246,220,155,.20)"); g.addColorStop(1, "rgba(246,220,155,.06)");
        roundRect(ctx, x, yy, w, 78, 39); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.stroke();
        big(); ctx.fillStyle = "#fff6dc"; ctx.textAlign = "center"; ctx.fillText(items[k], x + w / 2, yy + 54);
        x += w + gap;
      });
      yy += 96;
    });
    return yy + 6;
  }
  // a framed note with a coloured label and larger text
  function note(ctx, L, mark, label, text, y, color) {
    font(ctx, L, "body", lh(L, 31, 30), 400);
    var lines = wrap(ctx, text, INNER - 76, L, 3), lineH = lh(L, 44, 50);
    var h = 76 + lines.length * lineH;
    roundRect(ctx, PAD, y, INNER, h, 26); ctx.fillStyle = "rgba(10,7,34,.62)"; ctx.fill();
    ctx.strokeStyle = color; ctx.globalAlpha = .55; ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    roundRect(ctx, PAD, y + 18, 8, h - 36, 4); ctx.fillStyle = color; ctx.fill();          // accent bar
    ctx.textAlign = "left"; font(ctx, L, "body", lh(L, 28, 28), 700); ctx.fillStyle = color;
    ctx.fillText(mark + "  " + label, PAD + 38, y + 50);
    font(ctx, L, "body", lh(L, 31, 30), 400); ctx.fillStyle = INK;
    drawLines(ctx, lines, PAD + 38, y + 50 + lineH, lineH);
    return y + h + 18;
  }
  // Dream Fortune (Checker page): sign, chosen dream, headline, short text, supportive / careful years and lucky
  // colors only when the page had them, a watch-out and one tip. All text comes from the site's own templates.
  function dream(spec, format) {
    var L = langOf(spec), T = LBL[L];
    return Promise.all([medals([spec.animal]), fontsReady(L, spec)]).then(function (r) {
      return render(L, T.note, format, function (ctx, o) {
        eyebrow(ctx, L, (spec.category || ""), 112);
        var R = o.compact ? 88 : 108, my = o.compact ? 214 : 250; medal(ctx, r[0][0], W / 2, my, R);
        ctx.textAlign = "center"; ctx.fillStyle = GOLD; font(ctx, L, "body", 28, 700); ctx.fillText("✦  " + (spec.name || spec.animal) + "  ✦", W / 2, my + R + 52);
        var y = head(ctx, L, spec.title || "", my + R + 126, lh(L, 58, 46));
        y = para(ctx, L, spec.desc, y + 12, o.compact ? 2 : 3, lh(L, 33, 31)) + 18;
        if (spec.years && spec.years.length) y = badges(ctx, L, spec.yearsLabel, spec.years, y, GOLD);
        if (spec.careYear) y = badges(ctx, L, spec.careLabel, [spec.careYear], y, WARN);
        if (spec.colors && spec.colors.length && !(spec.years && spec.years.length)) y = badges(ctx, L, spec.colorsLabel, spec.colors, y, GOLD2);   // years first: keeps the text large
        if (!o.compact && spec.watch) y = note(ctx, L, "⚠", spec.watchLabel, spec.watch, y + 6, WARN);
        if (!o.compact && spec.tip) y = note(ctx, L, "✦", spec.tipLabel || "", spec.tip, y, GOLD);
        return y;
      });
    });
  }


  // lunar: "Khmer Lunar Calendar: Today" (blog card) — the owner's Angkor Wat picture on top, the day's lunar date in a gold-framed
  // panel below. Every value comes from the spec (worked out by js/khmer-lunar.js for Cambodia's date); nothing is baked into art.
  function lunar(spec, format) {
    var L = langOf(spec), F = FORMATS[format] || FORMATS.portrait, H = F.h;
    var KMF = "'Kantumruy Pro', 'Noto Sans Khmer', sans-serif";
    var want = ["400 30px 'Noto Sans Khmer'", "700 30px 'Noto Sans Khmer'", "400 30px 'Moul'", "700 30px 'Kantumruy Pro'"];
    var fl = document.fonts && document.fonts.load ? Promise.all(want.map(function (f) { return document.fonts.load(f).catch(function () {}); })) : Promise.resolve();
    return Promise.all([loadImg(base() + "images/guides/khmer-lunar-wide.webp"), fl]).then(function (r) {
      var art = r[0], c = document.createElement("canvas"); c.width = W; c.height = H;
      var ctx = alignByHand(c.getContext("2d"));
      ctx.fillStyle = "#0b0826"; ctx.fillRect(0, 0, W, H);
      // picture band (taller on the story format), fading into navy
      var bandH = format === "story" ? 820 : format === "square" ? 400 : 450;
      if (art) {
        var sc = Math.max(W / art.width, bandH / art.height), dw = art.width * sc, dh = art.height * sc;
        ctx.drawImage(art, (W - dw) * 0.62, (bandH - dh) / 2, dw, dh);
      }
      var fade = ctx.createLinearGradient(0, bandH * 0.45, 0, bandH); fade.addColorStop(0, "rgba(11,8,38,0)"); fade.addColorStop(1, "rgba(11,8,38,1)");
      ctx.fillStyle = fade; ctx.fillRect(0, 0, W, bandH + 2);
      // content measured on a spare canvas first, then placed in the panel (scaled down only if needed)
      var m = document.createElement("canvas"); m.width = W; m.height = 1600; var mx = alignByHand(m.getContext("2d"));
      var compact = format === "square", PX = 120, IW = W - PX * 2, y = 70;
      mx.textAlign = "center"; mx.fillStyle = "#f6dc9b"; if (L === "en") { mx.font = "700 " + (compact ? 30 : 34) + "px Georgia, serif"; mx.fillText("KHMER LUNAR CALENDAR", W / 2, y + 10); } else { mx.font = "400 " + (compact ? 38 : 44) + "px 'Moul', 'Noto Sans Khmer', serif"; mx.fillText("ប្រតិទិនចន្ទគតិខ្មែរ", W / 2, y + 10); }
      y += compact ? 54 : 62; mx.fillStyle = "#fff3d1"; mx.font = "700 " + (compact ? 30 : 34) + "px " + (L === "km" ? KMF : L === "zh" ? fam("zh") : "Georgia, serif"); mx.fillText(spec.heading || "Khmer Lunar Calendar · Today", W / 2, y);
      y += 30; mx.strokeStyle = "rgba(246,220,155,.45)"; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(PX + 40, y); mx.lineTo(W - PX - 40, y); mx.stroke();
      y += compact ? 82 : 100; mx.fillStyle = "#fff3d1"; mx.font = "700 " + (compact ? 66 : 78) + "px " + KMF;
      mx.shadowColor = "rgba(246,210,130,.45)"; mx.shadowBlur = 24; mx.fillText(spec.big || "", W / 2, y); mx.shadowBlur = 0;
      y += compact ? 36 : 46;
      (spec.rows || []).forEach(function (rw, i) {
        if (compact && i === 0) return;                       // square: the date line below already carries the day
        var rowH = rw[2] ? (compact ? 104 : 126) : (compact ? 80 : 94);
        mx.textAlign = "left"; mx.fillStyle = "#c9b98a"; mx.font = "400 " + (compact ? 22 : 25) + "px " + KMF + ", system-ui, sans-serif";
        mx.fillText(rw[0], PX + 92, y + 30);
        mx.fillStyle = "#ffffff"; mx.font = "700 " + (compact ? 32 : 36) + "px " + KMF; mx.fillText(wrap(mx, rw[1], IW - 100, "km", 1)[0] || "", PX + 92, y + (compact ? 66 : 76));
        if (rw[2]) { mx.fillStyle = "#cfc6ee"; mx.font = "400 " + (compact ? 22 : 25) + "px " + KMF + ", system-ui, sans-serif"; mx.fillText(wrap(mx, rw[2], IW - 100, L, 1)[0] || "", PX + 92, y + (compact ? 94 : 112)); }
        // icon: the moon for the lunar-day row, a gold dot otherwise
        var cx = PX + 40, cy = y + rowH / 2 + 2;
        if (i === 1 && typeof Path2D !== "undefined") {
          mx.save(); mx.translate(cx - 26, cy - 26); mx.scale(52 / 44, 52 / 44);
          mx.beginPath(); mx.arc(22, 22, 20, 0, Math.PI * 2); mx.fillStyle = "#1a1040"; mx.fill(); mx.strokeStyle = "rgba(231,194,122,.8)"; mx.lineWidth = 1.5; mx.stroke();
          if (spec.moonD) { mx.fillStyle = "#f6d282"; mx.fill(new Path2D(spec.moonD)); } mx.restore();
        } else { mx.beginPath(); mx.arc(cx, cy, 9, 0, Math.PI * 2); mx.fillStyle = "#e7c27a"; mx.fill(); }
        y += rowH;
        if (i < spec.rows.length - 1) { mx.strokeStyle = "rgba(231,194,122,.22)"; mx.lineWidth = 1.5; mx.beginPath(); mx.moveTo(PX, y); mx.lineTo(W - PX, y); mx.stroke(); }
      });
      if (spec.full && format === "story") {
        y += 22; mx.font = "400 30px " + KMF; var fl2 = wrap(mx, spec.full, IW - 60, "km", 2);
        roundRect(mx, PX, y, IW, 40 + fl2.length * 46, 18); mx.fillStyle = "rgba(231,194,122,.12)"; mx.fill();
        mx.fillStyle = "#fff3d1"; mx.textAlign = "center"; fl2.forEach(function (ln, k) { mx.fillText(ln, W / 2, y + 54 + k * 46); });
        y += 40 + fl2.length * 46;
      }
      var end = y + 40;
      // panel (gold double frame + corner marks), overlapping the bottom of the picture
      var top = Math.max(bandH - (compact ? 130 : 150), 40), avail = H - FOOT - top - 10, scl = Math.min(1.15, avail / end);
      var pw = (W - 120) , ph = end * scl, px = 60;
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40;
      roundRect(ctx, px, top, pw, ph, 30); ctx.fillStyle = "rgba(14,10,46,.93)"; ctx.fill(); ctx.restore();
      ctx.strokeStyle = "rgba(231,194,122,.85)"; ctx.lineWidth = 2.5; roundRect(ctx, px, top, pw, ph, 30); ctx.stroke();
      ctx.strokeStyle = "rgba(231,194,122,.3)"; ctx.lineWidth = 1.5; roundRect(ctx, px + 10, top + 10, pw - 20, ph - 20, 22); ctx.stroke();
      ctx.strokeStyle = "#e7c27a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px + 22, top + 64); ctx.lineTo(px + 22, top + 30); ctx.quadraticCurveTo(px + 22, top + 22, px + 30, top + 22); ctx.lineTo(px + 64, top + 22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + pw - 22, top + ph - 64); ctx.lineTo(px + pw - 22, top + ph - 30); ctx.quadraticCurveTo(px + pw - 22, top + ph - 22, px + pw - 30, top + ph - 22); ctx.lineTo(px + pw - 64, top + ph - 22); ctx.stroke();
      ctx.drawImage(m, 0, 0, W, end, (W - W * scl) / 2, top, W * scl, end * scl);
      // outer frame + brand footer + QR, same as every other card
      ctx.strokeStyle = "rgba(246,220,155,.75)"; ctx.lineWidth = 3; roundRect(ctx, 34, 34, W - 68, H - 68, 36); ctx.stroke();
      footer(ctx, L, spec.note || LBL[L].note, H);
      return qrReady.then(function (img) {
        qr(ctx, img, H);
        return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/png"); });
      });
    });
  }

  // Guide articles (five elements, compatibility, calculate, personality): Angkor picture band, title, short line,
  // a row of the page's own artwork (element circles or zodiac medallions) and three key points.
  // spec: { lang, eyebrow, title, sub, icons: [[imagePath, label, color?], ...], points: [..] }
  // Khmer card titles: Moul, served from this site under its own family name (so no phone font called "Moul" can stand in
  // for it) and drawn only once it has really loaded. If it cannot load, the bold regular Khmer face is used instead.
  var khTitle = null;
  function khTitleFont() {
    if (!khTitle) khTitle = (typeof FontFace === "undefined" || !document.fonts) ? Promise.resolve(false) :
      new FontFace("MBS Moul", "url(" + base() + "css/fonts/moul-khmer-400.woff2) format('woff2')", { weight: "400", display: "block" })
        .load().then(function (f) { document.fonts.add(f); return true; }, function () { return false; });
    return khTitle;
  }
  function guide(spec, format) {
    var L = langOf(spec), F = FORMATS[format] || FORMATS.portrait, H = F.h, compact = format === "square", story = format === "story";
    var icons = (spec.icons || []).slice(0, 12), pts = (spec.points || []).slice(0, compact ? 2 : 3);
    return Promise.all([loadImg(base() + "images/guides/khmer-lunar-wide.webp"), Promise.all(icons.map(function (ic) { return loadImg(base() + ic[0]); })), fontsReady(L, spec), L === "km" ? khTitleFont() : false]).then(function (r) {
      var art = r[0], imgs = r[1], moul = r[3] === true;
      // content first, on a spare canvas, so it can be fitted into the panel
      var m = document.createElement("canvas"); m.width = W; m.height = 1800; var mx = alignByHand(m.getContext("2d"));
      var PX = 120, IW = W - PX * 2, y = 74;
      if (spec.eyebrow) { mx.textAlign = "center"; mx.fillStyle = GOLD2; font(mx, L, "body", L === "km" ? 28 : 26, 700); mx.fillText(L !== "en" ? spec.eyebrow : String(spec.eyebrow).toUpperCase().split("").join(String.fromCharCode(8202)), W / 2, y); y += 30; }
      var tg = mx.createLinearGradient(0, y, 0, y + 160); tg.addColorStop(0, "#fff1c8"); tg.addColorStop(1, "#e7c27a");
      // Khmer titles: the regular Khmer face in a solid colour. The display face with a gradient fill dropped all but the
      // first letter of each line on some phones (same choice as the "big" Khmer lines further up).
      mx.fillStyle = L === "km" ? "#fff1c8" : tg; mx.textAlign = "center";
      if (L === "km" && moul) mx.font = "400 " + (compact ? 42 : 48) + "px 'MBS Moul', 'Noto Sans Khmer', serif";
      else if (L === "km") font(mx, L, "body", compact ? 46 : 52, 700); else font(mx, L, "head", compact ? 56 : 64, 700);
      if (L === "km") { mx.save(); mx.shadowColor = "rgba(0,0,0,.45)"; mx.shadowBlur = 10; mx.shadowOffsetY = 3; }
      y = drawLines(mx, wrap(mx, spec.title || "", IW, L, 3), W / 2, y + (L === "km" ? (moul ? 70 : 62) : 64), L === "km" ? (moul ? 88 : 78) : 72, "center");
      if (L === "km") { mx.restore(); y += moul ? 8 : 0; }
      if (spec.sub) { font(mx, L, "body", L === "km" ? 28 : 30, 400); mx.fillStyle = INK; y = drawLines(mx, wrap(mx, spec.sub, IW, L, 2), W / 2, y + 18, L === "km" ? 46 : 42, "center"); }
      // ornament
      y += 26; mx.strokeStyle = "rgba(231,194,122,.6)"; mx.lineWidth = 2; mx.beginPath(); mx.moveTo(W / 2 - 150, y); mx.lineTo(W / 2 - 18, y); mx.moveTo(W / 2 + 18, y); mx.lineTo(W / 2 + 150, y); mx.stroke();
      mx.beginPath(); mx.arc(W / 2, y, 6, 0, Math.PI * 2); mx.fillStyle = GOLD2; mx.fill(); y += 30;
      // artwork row(s): up to 6 per row
      if (icons.length) {
        var per = icons.length <= 6 ? icons.length : 6, rows = Math.ceil(icons.length / per), big = icons.length <= 6;
        var R = big ? (compact ? 62 : 72) : (compact ? 46 : 54), gap = (IW - per * R * 2) / Math.max(1, per - 1);
        for (var k = 0; k < icons.length; k++) {
          var row = Math.floor(k / per), col = k % per, inRow = Math.min(per, icons.length - row * per);
          var rowW = inRow * R * 2 + (inRow - 1) * gap, cx = (W - rowW) / 2 + R + col * (R * 2 + gap), cy = y + R + row * (R * 2 + (big ? 70 : 54));
          var col0 = icons[k][2] || GOLD2;
          mx.save(); mx.shadowColor = col0; mx.shadowBlur = 28; mx.beginPath(); mx.arc(cx, cy, R + 4, 0, Math.PI * 2); mx.fillStyle = col0; mx.globalAlpha = .55; mx.fill(); mx.restore();
          if (imgs[k]) { mx.save(); mx.beginPath(); mx.arc(cx, cy, R, 0, Math.PI * 2); mx.clip(); mx.drawImage(imgs[k], cx - R, cy - R, R * 2, R * 2); mx.restore(); }
          if (icons[k][1]) { mx.textAlign = "center"; mx.fillStyle = icons[k][2] || "#fff3d1"; font(mx, L, "body", big ? (L === "km" ? 26 : 27) : (L === "km" ? 21 : 22), 700); mx.fillText(icons[k][1], cx, cy + R + (big ? 40 : 30)); }
        }
        y += rows * R * 2 + (rows - 1) * (big ? 70 : 54) + (big ? 96 : 80);
      }
      // key points with gold check marks
      pts.forEach(function (t) {
        font(mx, L, "body", L === "km" ? 27 : 29, 500); var ls = wrap(mx, t, IW - 70, L, 2), x0 = PX + 10;
        mx.beginPath(); mx.arc(x0 + 18, y + 6, 18, 0, Math.PI * 2); var cg = mx.createLinearGradient(0, y - 12, 0, y + 24); cg.addColorStop(0, "#f6d98d"); cg.addColorStop(1, "#d4a43c"); mx.fillStyle = cg; mx.fill();
        mx.strokeStyle = "#2a1d05"; mx.lineWidth = 4; mx.lineCap = "round"; mx.beginPath(); mx.moveTo(x0 + 9, y + 6); mx.lineTo(x0 + 16, y + 13); mx.lineTo(x0 + 28, y - 1); mx.stroke(); mx.lineCap = "butt";
        mx.textAlign = "left"; mx.fillStyle = INK; y = drawLines(mx, ls, x0 + 54, y + 16, L === "km" ? 44 : 40, "left") + 18;
      });
      var end = y + 30;
      // card: picture band, then the content in a gold-framed panel overlapping it
      var c = document.createElement("canvas"); c.width = W; c.height = H; var ctx = alignByHand(c.getContext("2d"));
      ctx.fillStyle = "#0b0826"; ctx.fillRect(0, 0, W, H);
      // the panel sits just above the footer; whatever room is left above it shows more of the picture
      var minTop = compact ? 120 : 170, room = H - FOOT - 26, scl = Math.min(1, (room - minTop) / end);
      var top = Math.max(minTop, room - end * scl), bandH = Math.min(top + 230, Math.round(H * 0.62));
      if (art) {
        var sc = Math.max(W / art.width, bandH / art.height), dw = art.width * sc, dh = art.height * sc;
        ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, bandH); ctx.clip(); ctx.drawImage(art, (W - dw) * 0.62, (bandH - dh) * 0.7, dw, dh); ctx.restore();
      }
      var fade = ctx.createLinearGradient(0, bandH * 0.45, 0, bandH); fade.addColorStop(0, "rgba(11,8,38,0)"); fade.addColorStop(1, "rgba(11,8,38,1)");
      ctx.fillStyle = fade; ctx.fillRect(0, 0, W, bandH + 2);
      var px = 60, pw = W - 120, ph = end * scl;
      ctx.save(); ctx.shadowColor = "rgba(0,0,0,.55)"; ctx.shadowBlur = 40; roundRect(ctx, px, top, pw, ph, 30); ctx.fillStyle = "rgba(14,10,46,.94)"; ctx.fill(); ctx.restore();
      ctx.strokeStyle = "rgba(231,194,122,.85)"; ctx.lineWidth = 2.5; roundRect(ctx, px, top, pw, ph, 30); ctx.stroke();
      ctx.strokeStyle = "rgba(231,194,122,.3)"; ctx.lineWidth = 1.5; roundRect(ctx, px + 10, top + 10, pw - 20, ph - 20, 22); ctx.stroke();
      ctx.strokeStyle = "#e7c27a"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px + 22, top + 64); ctx.lineTo(px + 22, top + 30); ctx.quadraticCurveTo(px + 22, top + 22, px + 30, top + 22); ctx.lineTo(px + 64, top + 22); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + pw - 22, top + ph - 64); ctx.lineTo(px + pw - 22, top + ph - 30); ctx.quadraticCurveTo(px + pw - 22, top + ph - 22, px + pw - 30, top + ph - 22); ctx.lineTo(px + pw - 64, top + ph - 22); ctx.stroke();
      var dw2 = W * scl; ctx.drawImage(m, 0, 0, W, end, (W - dw2) / 2, top, dw2, ph);
      // outer frame like the other cards, then the footer
      ctx.strokeStyle = "rgba(246,220,155,.55)"; ctx.lineWidth = 2; roundRect(ctx, 24, 24, W - 48, H - 48, 34); ctx.stroke();
      footer(ctx, L, spec.note || LBL[L].note, H);
      return qrReady.then(function (img) { qr(ctx, img, H); return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, "image/png"); }); });
    });
  }
  window.MBSShareCards = { guide: guide, lunar: lunar, dream: dream, daily: daily, lucky: lucky, sign: sign, pair: pair, love: love, business: business, article: article, FORMATS: FORMATS, _wrap: wrap };
})();
