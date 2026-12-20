// scripts/names-page.mjs — writes names.html (the name tools page: baby names, name meaning, shop names).
//   node scripts/names-page.mjs
// The page keeps its English, Khmer and Chinese text side by side in data-lang-content blocks (like the articles), so
// build-site publishes /names, /km/names and /zh/names. The answers come from /api/names (netlify/functions/names.mjs)
// and are drawn by js/names.js. Header, footer and head links are copied from wedding-date.html, so they stay the same.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tpl = fs.readFileSync(path.join(ROOT, "wedding-date.html"), "utf8");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const TITLE = "Baby Name Ideas & Name Meanings by Chinese Zodiac | MyBirthSign";
const DESC = "Free baby name ideas in Khmer, English and Chinese matched to your baby's Chinese zodiac sign, the meaning of a name, and shop name ideas.";

const W = {
  en: {
    h1: "Name Ideas & Meanings",
    sub: "Baby names in Khmer, English and Chinese matched to the Chinese zodiac, the meaning of a name, and shop names for your business.",
    tabs: ["👶 Baby names", "📖 Name meaning", "🏪 Shop names"],
    date: "Baby's birth date or due date", gender: "Boy or girl", genders: ["Not sure yet", "Boy", "Girl"],
    langs: "Name language", langOpts: ["Khmer", "English", "Chinese", "Combine (all three)"], family: "Family name (optional)", familyPh: "e.g. Chan, Smith, 王",
    babyBtn: "Find Baby Names →",
    name: "Name", namePh: "e.g. Sokha, Sophia, 欣怡", nameDate: "Birth date (optional, to see how it fits the zodiac)", meanBtn: "Explain This Name →",
    what: "What do you sell or do?", whatPh: "e.g. coffee shop, phone repair, beauty salon", owner: "Owner's birth date (optional)", bizBtn: "Find Shop Names →",
    hint: "Free. Ideas come from an AI (Google Gemini) or MyBirthSign's name list, matched with the zodiac sign from our own calculator. Dates are dd/mm/yyyy.",
    howH: "How It Works",
    how: [["Your zodiac sign", "We find the Chinese zodiac animal and element from the date, using that year's real Lunar New Year date, the same as our Zodiac Checker."],
      ["Names with meanings", "Every name comes with its common meaning. Khmer names often come from Pali and Sanskrit words; Chinese names from the meaning of their characters."],
      ["Matched by element", "Names whose meaning fits the year's element (for example \"light\" for a Fire year) come first. This is a cultural idea for fun, not a prediction."]],
    toolsH: "Related Tools",
    tools: [["Chinese Zodiac Checker", "Find your zodiac animal and element.", "checker.html"], ["Compatibility Calculator", "See how two signs get along.", "compatibility.html"],
      ["Wedding Date Calculator", "Find favourable wedding months.", "wedding-date.html"], ["Business Partner Match", "Check a business partnership.", "business-partner.html"]],
    faqH: "Frequently Asked Questions",
    faq: [["Is it free?", "Yes. The name tools are free, like everything on MyBirthSign."],
      ["Which zodiac sign does a baby born in January or early February get?", "The sign changes at Lunar New Year, not on 1 January, so a baby born before that year's Lunar New Year has the previous year's animal. The tool checks the real date for you."],
      ["Where do the meanings come from?", "Khmer names: the usual meaning of their Pali or Sanskrit words. English names: their commonly given origin. Chinese names: the dictionary meaning of their characters. When the AI writes the ideas, it is told to leave out any name it is not sure about. Please check a name with someone you trust, such as an elder, a teacher or an achar, before you register it."],
      ["Do you keep my birth date?", "No. The date is only used to work out the zodiac sign. When the AI writes the ideas, Google receives the sign (not the date) and what you typed, such as a name or a kind of business, and may use that text to improve its products. Please don't type anything private. See our privacy page."]],
    disc: "Name ideas and their zodiac links are traditional cultural ideas shared for inspiration and entertainment. They do not predict luck. Choose a name that you and your family love.",
    tg: "Also on Telegram: send /babyname, /namemeaning or /shopname to",
  },
  km: {
    h1: "ជ្រើសឈ្មោះ និងអត្ថន័យឈ្មោះ",
    sub: "ឈ្មោះកូនជាភាសាខ្មែរ អង់គ្លេស និងចិន ដែលត្រូវនឹងរាសីចិន អត្ថន័យនៃឈ្មោះ និងឈ្មោះហាងសម្រាប់អាជីវកម្មរបស់អ្នក។",
    tabs: ["👶 ឈ្មោះកូន", "📖 អត្ថន័យឈ្មោះ", "🏪 ឈ្មោះហាង"],
    date: "ថ្ងៃកំណើត ឬថ្ងៃគ្រប់ខែរបស់កូន", gender: "ភេទ", genders: ["មិនទាន់ដឹង", "ប្រុស", "ស្រី"],
    langs: "ភាសាឈ្មោះ", langOpts: ["ខ្មែរ", "អង់គ្លេស", "ចិន", "បញ្ចូលគ្នា (ទាំងបី)"], family: "នាមត្រកូល (មិនចាំបាច់)", familyPh: "ឧ. ចាន់ សុខ លី",
    babyBtn: "ស្វែងរកឈ្មោះកូន →",
    name: "ឈ្មោះ", namePh: "ឧ. សុខា, Sophia, 欣怡", nameDate: "ថ្ងៃកំណើត (មិនចាំបាច់ ដើម្បីមើលថាត្រូវនឹងរាសីឬទេ)", meanBtn: "ពន្យល់ឈ្មោះនេះ →",
    what: "អ្នកលក់ ឬធ្វើអ្វី?", whatPh: "ឧ. ហាងកាហ្វេ ជួសជុលទូរស័ព្ទ ហាងសម្អាង", owner: "ថ្ងៃកំណើតម្ចាស់ហាង (មិនចាំបាច់)", bizBtn: "ស្វែងរកឈ្មោះហាង →",
    hint: "ឥតគិតថ្លៃ។ គំនិតឈ្មោះមកពី AI (Google Gemini) ឬបញ្ជីឈ្មោះរបស់ ផ្កាយកំណើត ដោយផ្គូផ្គងនឹងរាសីពីកម្មវិធីគណនារបស់យើងផ្ទាល់។ កាលបរិច្ឆេទជា ថ្ងៃ/ខែ/ឆ្នាំ។",
    howH: "របៀបដំណើរការ",
    how: [["រាសីរបស់អ្នក", "យើងរកសត្វរាសី និងធាតុ ពីកាលបរិច្ឆេទ ដោយប្រើថ្ងៃចូលឆ្នាំចិនពិតប្រាកដនៃឆ្នាំនោះ ដូចកម្មវិធីពិនិត្យរាសីរបស់យើង។"],
      ["ឈ្មោះមានអត្ថន័យ", "ឈ្មោះនីមួយៗ មានអត្ថន័យទូទៅរបស់វា។ ឈ្មោះខ្មែរច្រើនមកពីពាក្យបាលី និងសំស្ក្រឹត ឈ្មោះចិនមកពីអត្ថន័យនៃតួអក្សរ។"],
      ["ផ្គូផ្គងតាមធាតុ", "ឈ្មោះដែលអត្ថន័យត្រូវនឹងធាតុនៃឆ្នាំ (ឧ. «ពន្លឺ» សម្រាប់ឆ្នាំធាតុភ្លើង) បង្ហាញមុនគេ។ នេះជាគំនិតបែបវប្បធម៌ សម្រាប់ការកម្សាន្ត មិនមែនជាការទស្សន៍ទាយទេ។"]],
    toolsH: "កម្មវិធីពាក់ព័ន្ធ",
    tools: [["ពិនិត្យរាសីចិន", "ស្វែងរកសត្វរាសី និងធាតុរបស់អ្នក។", "checker.html"], ["គណនាភាពស៊ីគ្នា", "មើលថារាសីពីរត្រូវគ្នាយ៉ាងណា។", "compatibility.html"],
      ["គណនាថ្ងៃរៀបការ", "ស្វែងរកខែល្អសម្រាប់រៀបការ។", "wedding-date.html"], ["ដៃគូអាជីវកម្ម", "ពិនិត្យភាពជាដៃគូអាជីវកម្ម។", "business-partner.html"]],
    faqH: "សំណួរដែលសួរញឹកញាប់",
    faq: [["តើឥតគិតថ្លៃទេ?", "បាទ/ចាស។ កម្មវិធីជ្រើសឈ្មោះឥតគិតថ្លៃ ដូចអ្វីៗទាំងអស់នៅលើ ផ្កាយកំណើត។"],
      ["កូនកើតខែមករា ឬដើមខែកុម្ភៈ បានរាសីអ្វី?", "រាសីប្ដូរនៅថ្ងៃចូលឆ្នាំចិន មិនមែនថ្ងៃទី 1 មករាទេ ដូច្នេះកូនដែលកើតមុនថ្ងៃចូលឆ្នាំចិននៃឆ្នាំនោះ មានសត្វរាសីនៃឆ្នាំមុន។ កម្មវិធីនេះពិនិត្យកាលបរិច្ឆេទពិតប្រាកដជូនអ្នក។"],
      ["អត្ថន័យទាំងនេះមកពីណា?", "ឈ្មោះខ្មែរ៖ អត្ថន័យទូទៅនៃពាក្យបាលី ឬសំស្ក្រឹត។ ឈ្មោះអង់គ្លេស៖ ប្រភពដែលគេនិយាយជាទូទៅ។ ឈ្មោះចិន៖ អត្ថន័យតួអក្សរតាមវចនានុក្រម។ ពេល AI សរសេរគំនិតឈ្មោះ វាត្រូវបានប្រាប់ឲ្យទុកចោលឈ្មោះណាដែលវាមិនប្រាកដ។ សូមពិនិត្យឈ្មោះជាមួយអ្នកដែលអ្នកទុកចិត្ត ដូចជាចាស់ទុំ គ្រូ ឬអាចារ្យ មុននឹងចុះបញ្ជី។"],
      ["តើអ្នករក្សាទុកថ្ងៃកំណើតខ្ញុំទេ?", "ទេ។ កាលបរិច្ឆេទប្រើតែដើម្បីរករាសីប៉ុណ្ណោះ។ ពេល AI សរសេរគំនិតឈ្មោះ Google ទទួលបានរាសី (មិនមែនកាលបរិច្ឆេទ) និងអ្វីដែលអ្នកវាយបញ្ចូល ដូចជាឈ្មោះ ឬប្រភេទអាជីវកម្ម ហើយអាចប្រើអត្ថបទនោះដើម្បីកែលម្អផលិតផលរបស់ខ្លួន។ សូមកុំវាយបញ្ចូលព័ត៌មានឯកជន។ សូមមើលទំព័រគោលការណ៍ឯកជនភាពរបស់យើង។"]],
    disc: "គំនិតឈ្មោះ និងការភ្ជាប់ជាមួយរាសី ជាគំនិតបែបវប្បធម៌ប្រពៃណី ចែករំលែកសម្រាប់ជាគំនិត និងការកម្សាន្ត។ វាមិនទស្សន៍ទាយសំណាងទេ។ សូមជ្រើសឈ្មោះដែលអ្នក និងគ្រួសារស្រលាញ់។",
    tg: "មានក្នុង Telegram ផងដែរ៖ ផ្ញើ /babyname /namemeaning ឬ /shopname ទៅ",
  },
  zh: {
    h1: "起名与名字含义",
    sub: "按生肖推荐高棉语、英文和中文宝宝名字，查询名字含义，并为你的生意起店名。",
    tabs: ["👶 宝宝起名", "📖 名字含义", "🏪 店铺起名"],
    date: "宝宝的出生日期或预产期", gender: "性别", genders: ["还不确定", "男孩", "女孩"],
    langs: "名字语言", langOpts: ["高棉语", "英文", "中文", "组合（三种语言）"], family: "姓氏（选填）", familyPh: "例如：王、陈、Chan",
    babyBtn: "开始起名 →",
    name: "名字", namePh: "例如：欣怡、Sokha、Sophia", nameDate: "出生日期（选填，看看与生肖是否相合）", meanBtn: "查看名字含义 →",
    what: "你经营什么？", whatPh: "例如：咖啡店、手机维修、美容院", owner: "店主出生日期（选填）", bizBtn: "开始起店名 →",
    hint: "免费。名字建议来自人工智能（Google Gemini）或 MyBirthSign 的名字库，并结合我们自己的计算器得出的生肖。日期格式为 日/月/年。",
    howH: "使用说明",
    how: [["你的生肖", "我们按照当年真实的农历新年日期，从日期算出生肖和五行，与我们的生肖查询相同。"],
      ["名字的含义", "每个名字都附有常见含义。高棉名字多源自巴利语和梵语，中文名字则取自汉字的含义。"],
      ["按五行搭配", "含义与当年五行相合的名字（例如火年配\"光\"）会排在前面。这只是有趣的文化说法，并非预测。"]],
    toolsH: "相关工具",
    tools: [["生肖查询", "查出你的生肖和五行。", "checker.html"], ["配对计算器", "看看两个生肖是否相合。", "compatibility.html"],
      ["婚期计算器", "找出适合结婚的月份。", "wedding-date.html"], ["事业伙伴配对", "看看合作伙伴是否相合。", "business-partner.html"]],
    faqH: "常见问题",
    faq: [["收费吗？", "免费。和 MyBirthSign 上的所有内容一样，起名工具完全免费。"],
      ["一月或二月初出生的宝宝属什么？", "生肖在农历新年更替，而不是在1月1日，所以在当年农历新年之前出生的宝宝属于上一年的生肖。工具会按真实日期帮你判断。"],
      ["名字的含义从哪里来？", "高棉名字：其巴利语或梵语词的常见含义。英文名字：常见的来源说法。中文名字：汉字的字典含义。由人工智能撰写建议时，它被要求略去任何没有把握的名字。登记名字之前，请向你信任的人（例如长辈或老师）确认。"],
      ["你们会保存我的出生日期吗？", "不会。日期只用来算出生肖。由人工智能撰写建议时，Google 收到的是生肖（不是日期）以及你输入的内容，例如名字或生意类型，并可能用这些文字改进其产品。请不要输入隐私信息。详见我们的隐私政策页面。"]],
    disc: "名字建议及其与生肖的联系是传统文化说法，仅供参考和娱乐，并不预测运气。请选择你和家人都喜欢的名字。",
    tg: "Telegram 上也能用：发送 /babyname、/namemeaning 或 /shopname 给",
  },
};
const LANG_ATTR = { en: "", km: ' lang="km"', zh: ' lang="zh-Hans"' };
const DEF_LANG = { en: "en", km: "km", zh: "zh" };

function block(L) {
  const w = W[L], A = LANG_ATTR[L];
  const langBoxes = (form) => `<fieldset class="nm-langs"><legend>${esc(w.langs)}</legend>${["km", "en", "zh", "mix"].map((v, i) =>
    `<label class="nm-chip"><input type="checkbox" name="${form}-lang" value="${v}"${v === DEF_LANG[L] ? " checked" : ""}><span>${esc(w.langOpts[i])}</span></label>`).join("")}</fieldset>`;
  return `<div data-lang-content="${L}"${A}>
<section class="chk-hero wed-hero nm-hero">
  <div class="container chk-hero-inner">
    <h1 class="chk-h1">${esc(w.h1)}</h1>
    <p class="chk-sub">${esc(w.sub)}</p>
    <div class="checker-form chk-form wed-form nm-form">
      <div class="nm-tabs" role="tablist" aria-label="${esc(w.h1)}">
        ${["baby", "meaning", "business"].map((t, i) => `<button type="button" role="tab" class="nm-tab" id="nm-tab-${t}" data-tab="${t}" aria-controls="nm-panel-${t}" aria-selected="${i ? "false" : "true"}"${i ? ' tabindex="-1"' : ""}>${esc(w.tabs[i])}</button>`).join("\n        ")}
      </div>
      <form id="nm-panel-baby" class="nm-panel" role="tabpanel" aria-labelledby="nm-tab-baby" data-mode="baby" novalidate>
        <div class="wed-opt-row">
          <div class="chk-field"><label for="nm-baby-date">${esc(w.date)}</label><input type="date" lang="en-GB" id="nm-baby-date" min="1920-01-01" max="2028-12-31"></div>
          <div class="chk-field"><label for="nm-gender">${esc(w.gender)}</label><select id="nm-gender" class="wed-select"><option value="any">${esc(w.genders[0])}</option><option value="boy">${esc(w.genders[1])}</option><option value="girl">${esc(w.genders[2])}</option></select></div>
        </div>
        ${langBoxes("baby")}
        <div class="chk-field nm-field"><label for="nm-family">${esc(w.family)}</label><input type="text" id="nm-family" class="nm-input" maxlength="30" autocomplete="family-name" placeholder="${esc(w.familyPh)}"></div>
        <button type="submit">${esc(w.babyBtn)}</button>
      </form>
      <form id="nm-panel-meaning" class="nm-panel" role="tabpanel" aria-labelledby="nm-tab-meaning" data-mode="meaning" novalidate hidden>
        <div class="wed-opt-row">
          <div class="chk-field"><label for="nm-name">${esc(w.name)}</label><input type="text" id="nm-name" class="nm-input" maxlength="40" autocomplete="off" placeholder="${esc(w.namePh)}"></div>
          <div class="chk-field"><label for="nm-name-date">${esc(w.nameDate)}</label><input type="date" lang="en-GB" id="nm-name-date" min="1920-01-01" max="2028-12-31"></div>
        </div>
        <button type="submit">${esc(w.meanBtn)}</button>
      </form>
      <form id="nm-panel-business" class="nm-panel" role="tabpanel" aria-labelledby="nm-tab-business" data-mode="business" novalidate hidden>
        <div class="wed-opt-row">
          <div class="chk-field"><label for="nm-what">${esc(w.what)}</label><input type="text" id="nm-what" class="nm-input" maxlength="60" autocomplete="off" placeholder="${esc(w.whatPh)}"></div>
          <div class="chk-field"><label for="nm-owner-date">${esc(w.owner)}</label><input type="date" lang="en-GB" id="nm-owner-date" min="1920-01-01" max="2028-12-31"></div>
        </div>
        ${langBoxes("business")}
        <button type="submit">${esc(w.bizBtn)}</button>
      </form>
      <p id="nm-error" class="cmp-error" role="alert" hidden></p>
      <p class="chk-hint">${esc(w.hint)}</p>
    </div>
  </div>
</section>

<div id="nm-result" class="container chk-wrap nm-wrap" aria-live="polite"></div>

<section class="container chk-wrap wed-sec" aria-labelledby="nm-how-h-${L}">
  <h2 id="nm-how-h-${L}" class="cmp-h2">${esc(w.howH)}</h2>
  <div class="wed-why">${w.how.map((x) => `<article class="wed-why-card"><h3>${esc(x[0])}</h3><p>${esc(x[1])}</p></article>`).join("")}</div>
</section>

<section class="container chk-wrap wed-sec" aria-labelledby="nm-tools-h-${L}">
  <h2 id="nm-tools-h-${L}" class="cmp-h2">${esc(w.toolsH)}</h2>
  <div class="wed-tools">${w.tools.map((x) => `<a class="wed-tool" href="${x[2]}"><strong>${esc(x[0])}</strong><span>${esc(x[1])}</span></a>`).join("")}</div>
</section>

<div class="chk-seo container">
  <h2 class="cmp-h2">${esc(w.faqH)}</h2>
  <div>${w.faq.map((q) => `<details class="chk-faq-item"><summary>${esc(q[0])}</summary><p>${esc(q[1]).replace(esc("privacy page"), '<a href="privacy.html">privacy page</a>').replace("ទំព័រគោលការណ៍ឯកជនភាព", '<a href="privacy.html">ទំព័រគោលការណ៍ឯកជនភាព</a>').replace("隐私政策页面", '<a href="privacy.html">隐私政策页面</a>')}</p></details>`).join("")}</div>
  <p class="nm-tg">${esc(w.tg)} <a href="https://t.me/mybirthsign_bot" rel="noopener">@mybirthsign_bot</a></p>
  <p class="chk-disclaimer">${esc(w.disc)}</p>
</div>
</div>`;
}

const ld = { "@context": "https://schema.org", "@graph": [
  { "@type": "WebPage", name: "Name Ideas & Meanings", url: "https://mybirthsign.com/names", description: DESC },
  { "@type": "FAQPage", mainEntity: W.en.faq.map((q) => ({ "@type": "Question", name: q[0], acceptedAnswer: { "@type": "Answer", text: q[1] } })) },
] };

let html = tpl;
const swap = (re, to) => { if (!re.test(html)) throw new Error("template changed: " + re); html = html.replace(re, to); };
swap(/<title>[\s\S]*?<\/title>/, `<title>${esc(TITLE)}</title>`);
swap(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="https://mybirthsign.com/names">');
swap(/<meta name="description" content="[^"]*">/, `<meta name="description" content="${esc(DESC)}">`);
swap(/<meta property="og:url" content="[^"]*">/, '<meta property="og:url" content="https://mybirthsign.com/names">');
swap(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${esc(TITLE)}">`);
swap(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${esc(DESC)}">`);
swap(/<meta name="twitter:title" content="[^"]*">/, `<meta name="twitter:title" content="${esc(TITLE)}">`);
swap(/<meta name="twitter:description" content="[^"]*">/, `<meta name="twitter:description" content="${esc(DESC)}">`);
swap(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
swap(/<body class="[^"]*">/, '<body class="chk-page wed-page nm-page">');
swap(/<main id="main">[\s\S]*?<\/main>/, `<main id="main">\n${["en", "km", "zh"].map(block).join("\n")}\n</main>`);
swap(/<script src="js\/khmer-lunar\.js" defer><\/script>[\s\S]*?<\/body>/, `<script src="js/i18n.js"></script>
<script src="js/names.js"></script>
<script src="js/datepicker.js"></script>
</body>`);
fs.writeFileSync(path.join(ROOT, "names.html"), html);
console.log("names-page: wrote names.html");
