"""Write the Chinese (Simplified) versions of the twelve "<Animal> Horoscope 2027" articles
(scripts/content/zh/<animal>-horoscope-2027.json).

    python3 scripts/content/horoscope-2027-zh.py

Mirrors horoscope-2027.py and horoscope-2027-km.py: the same shared templates (in Chinese) filled with the same data,
plus the per-animal texts (lead, relationship with the Goat year, love, work) translated from the English by hand.
Nothing here writes the English or Khmer specs.
  - data: ANIMAL_INFO and CNY_DATES from js/zodiac-data.js (as the English generator); Chinese names, colors and days
    from js/i18n.js (ZH_ANIMAL_NAMES, ZH_ELEMENT_NAMES, ZH_COLOR_NAMES, ZH_DAY_NAMES) so the pages match the zodiac
    checker in Chinese;
  - the "published" date and the image object are copied from each English spec, so the Chinese page goes live with it;
  - the year table, month table and lucky numbers are checked against the English spec before anything is written.
Terms: triangle = 三合, clash = 相冲, own year = 本命年, solar term = 节气 (jie = 节), Lichun = 立春, Xiaohan = 小寒.
Dates are written 2027年2月6日. Check with:  python3 scripts/content/zh-check.py <animal>-horoscope-2027 ...
"""
import json, os, re, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
A = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake", "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"]
data = json.loads(subprocess.run(["node", "-e", """
const fs=require('fs'); const z=fs.readFileSync(process.argv[1],'utf8'); const k=fs.readFileSync(process.argv[2],'utf8');
const AI=eval('('+z.match(/const ANIMAL_INFO = (\\{[\\s\\S]*?\\n\\});/)[1]+')');
const C=eval('('+z.match(/const CNY_DATES = (\\{[^}]*\\})/)[1]+')');
const g=n=>eval('('+k.match(new RegExp('const '+n+' = (\\\\{[\\\\s\\\\S]*?\\\\n?\\\\});'))[1]+')');
console.log(JSON.stringify({AI, C, ZN:g('ZH_ANIMAL_NAMES'), ZE:g('ZH_ELEMENT_NAMES'), ZCOL:g('ZH_COLOR_NAMES'), ZDAY:g('ZH_DAY_NAMES')}));""",
    os.path.join(ROOT, "js", "zodiac-data.js"), os.path.join(ROOT, "js", "i18n.js")], capture_output=True, text=True, check=True).stdout)
AI, CNY = data["AI"], {int(k): v for k, v in data["C"].items()}
ZN, ZE, ZCOL, ZDAY = data["ZN"], data["ZE"], data["ZCOL"], data["ZDAY"]
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
ELEM = {0: "Metal", 1: "Metal", 2: "Water", 3: "Water", 4: "Wood", 5: "Wood", 6: "Fire", 7: "Fire", 8: "Earth", 9: "Earth"}
WITH_FIRE = {   # the English WITH_FIRE of horoscope-2027.py
    "Wood": "木生火：你的五行滋养流年",
    "Fire": "火遇火：与流年的五行相同",
    "Earth": "火生土：流年滋养你的五行",
    "Metal": "火克金（或炼金）：流年作用于你的五行",
    "Water": "水克火：你的五行作用于流年",
}
TRI = [["Rat", "Dragon", "Monkey"], ["Ox", "Snake", "Rooster"], ["Tiger", "Horse", "Dog"], ["Rabbit", "Goat", "Pig"]]
tri = lambda a: next(t for t in TRI if a in t)
clash = lambda a: A[(A.index(a) + 6) % 12]
# zodiac months of the Goat year 2027 (same dates as horoscope-2027.py), as (day, month, year)
ZMONTHS = [("Tiger", (4, 2, 2027), (5, 3, 2027)), ("Rabbit", (6, 3, 2027), (4, 4, 2027)), ("Dragon", (5, 4, 2027), (5, 5, 2027)),
           ("Snake", (6, 5, 2027), (5, 6, 2027)), ("Horse", (6, 6, 2027), (6, 7, 2027)), ("Goat", (7, 7, 2027), (7, 8, 2027)),
           ("Monkey", (8, 8, 2027), (7, 9, 2027)), ("Rooster", (8, 9, 2027), (7, 10, 2027)), ("Dog", (8, 10, 2027), (6, 11, 2027)),
           ("Pig", (7, 11, 2027), (6, 12, 2027)), ("Rat", (7, 12, 2027), (5, 1, 2028)), ("Ox", (6, 1, 2028), (3, 2, 2028))]
REL = {"Ox": "clash", "Rabbit": "triangle", "Pig": "triangle", "Horse": "supportive", "Goat": "own"}
REL_LABEL = {"clash": "相冲之年", "triangle": "与羊同属三合", "supportive": "与羊相互扶持", "own": "本命年", "neutral": "中性之年"}

cd = lambda t: f"{t[2]}年{t[1]}月{t[0]}日"                                       # 2027年2月6日
cdm = lambda t: (f"{t[2]}年" if t[2] == 2028 else "") + f"{t[1]}月{t[0]}日"       # 2月4日, 2028年1月5日 (as the English "7 Dec", "5 Jan 2028")
rng = lambda f, to: f"{cdm(f)} – {cdm(to)}"
en_d = lambda t: f"{t[0]} {MON[t[1] - 1]}" + (f" {t[2]}" if t[2] == 2028 else "")
TAIL = "下面来看属{n}的人在2027年的解读、你出生年份的五行带来的影响，以及值得留意的月份。"
NEUTRAL_REL = "按照我们的计算器所用的规则，{n}与羊在传统上没有特别的关系：{n}既不在羊的三合组里，也不是与羊相冲的生肖。"

# ---- the per-animal texts (English: T in horoscope-2027.py), translated ----
T = {
 "Rat": dict(
  lead="2027年是火羊年，对属鼠的人来说是中性的一年：传统上鼠与羊没有特别的关系，好坏都谈不上。" + TAIL.format(n="鼠"),
  rel=["按照我们的计算器所用的规则，鼠与羊在传统上没有特别的关系。鼠不在羊的三合组（兔、羊、猪）里，也不是与羊相冲的生肖（那是牛）。中性之年通常被解读为一年的走向更多取决于你自己的选择，而不是当年的生肖。",
       "羊年也紧跟在2026年马年之后，而马正好与鼠相冲，所以2026年是鼠的相冲之年。这样看来，2027年是经历一段颠簸之后比较平静的时期。对机智、足智多谋的属鼠人来说，节奏较慢的一年正好可以把马年开始的事情做完，而不是去追逐每一个新机会。"],
  love="在我们的指南中，与鼠天生相配的是同属三合的龙和猴，以及牛。羊年通常被描述为温和、善于交际的一年，适合建立在相互关心而非刺激之上的感情。属鼠的人需要留意的是对信任过于谨慎：在温暖的一年里，早一点向别人敞开心扉，往往会有好的回报。与鼠相冲的马，是传统上最难相处的配对。",
  work="我们的指南把鼠与商业、写作、研究和贸易联系在一起，这些工作都奖励能发现别人错过之处的人。在一个重合作多于速度的年份里，机会更可能通过人脉而来，而不是靠快速的交易。属鼠的人对金钱的谨慎在任何年份都是优点；2027年正适合把它用在一份计划里，而不是一场赌注上。"),
 "Ox": dict(
  lead="对属牛的人来说，2027年是相冲之年：在生肖圆圈中，羊正好位于牛的对面。传统上把相冲解读为摩擦与变化，而不是厄运。下面来看这对属牛的人意味着什么、你出生年份的五行带来的影响，以及值得留意的月份。",
  rel=["在十二生肖的圆圈中，牛和羊相隔六位，这就是传统上所说的相冲。我们的<a href=\"zodiac-clashes-explained\">生肖相冲指南</a>解释了相冲的解读方式：计划会被打乱，固执会遇到阻力。对于靠稳定规律立身的属牛人来说，这意味着这一年需要比平时更多的灵活性。",
       "运用这种解读的一个实际方法是：在计划里留出余地，协议多核对一遍，小分歧在变僵之前就放下。属牛的人自身的长处——耐心和可靠——正是多变之年最需要的。"],
  love="在我们的指南中，与牛天生相配的是同属三合的蛇和鸡，以及鼠。在相冲之年，传统上建议在家里多一些耐心，因为属牛的人说话直接，听起来可能比本意更生硬。在我们的指南中，羊本身就是与牛最难相处的配对，所以一方属牛、一方属羊的伴侣可能会发现，2027年需要彼此多一些倾听。",
  work="我们的指南把牛与农业、工程、金融和医学联系在一起，这些领域都奖励坚持不懈。相冲之年常被解读为工作上发生变化的时期：新的职位、新的团队，或需要重新搭建的项目。属牛的人最好把变化本身当作一个项目，一步一个脚印地推进，并在一个更难预料的年份里保持一贯的理财谨慎。"),
 "Tiger": dict(
  lead="2027年火羊年对属虎的人来说是中性的一年：传统上这两个生肖没有特别的关系。经历了热闹的2026年之后，这一年被解读为比较安静的一年。" + TAIL.format(n="虎"),
  rel=[NEUTRAL_REL.format(n="虎") + "相比之下，2026年马年与虎同属一个三合组（虎、马、狗），传统上算是虎较为顺利的年份之一。",
       "所以2027年通常被解读为节奏的转变：速度慢一些，人际多一些。属虎的人的勇气依然重要，但羊年往往更奖励那些能带着别人一起前进的人。属虎的人一贯需要留意的地方——对动作较慢的人缺乏耐心——正是这一年需要把握的。"],
  love="在我们的指南中，与虎天生相配的是同属三合的马和狗，以及猪。温和的一年适合在感情中放慢脚步：多倾听，而不只是主导。与虎相冲的猴，是传统上最难相处的配对。",
  work="我们的指南把虎与创业、体育、法律和管理联系在一起，这些领域都看重果敢的决定。在羊年里，最有力的举动很可能是与团队一起完成的，而不是独自行动。在金钱方面，属虎的人敢于冒险，最好用一份即使某次押注失败也依然行得通的计划来平衡。"),
 "Rabbit": dict(
  lead="属兔的人有好消息：2027年火羊年在传统上是兔较为顺利的年份之一，因为兔与羊同属一个三合组。" + TAIL.format(n="兔"),
  rel=["兔、羊、猪组成十二生肖四个三合组之一，传统上这些生肖彼此相处融洽。由你的三合伙伴主宰的一年被解读为有助力的一年：事情往往更顺畅，别人也更愿意伸出援手。",
       "平静而富有创意的羊年，正合属兔的人对和谐的喜爱。属兔的人需要留意的是回避艰难的对话；有助力的一年正适合在小问题变大之前，温和地把该说的话说出来。"],
  love="在我们的指南中，与兔天生相配的是同属三合的羊和猪，以及狗。由羊主宰这一年，传统上把2027年解读为感情温暖的一年：适合加深一段关系，或通过朋友认识新的人。与兔相冲的鸡，是传统上最难相处的配对。",
  work="我们的指南把兔与外交、咨询、设计和服务接待业联系在一起，这些工作需要细心与体贴，而这正是据说羊年会奖励的。顺利的一年正适合主动争取你想要的机会，而不是等着被人注意到。在金钱方面，属兔的人的谨慎是明智的；风险在于过于谨慎，以致不敢把好主意付诸行动。"),
 "Dragon": dict(
  lead="2027年火羊年对属龙的人来说是中性的一年：传统上龙与羊没有特别的关系。远大的抱负依然有施展空间，但这一年被解读为更看重用心而不是用力。" + TAIL.format(n="龙"),
  rel=["按照我们的计算器所用的规则，龙与羊在传统上没有特别的关系：龙既不在羊的三合组（兔、羊、猪）里，也不是与羊相冲的生肖（那是牛）。中性之年让龙自己的长处——自信和抱负——来决定节奏。",
       "改变的是气氛。羊年通常被描述为温和、重合作的一年，而属龙的人的高标准在别人眼里可能显得不耐烦。分享功劳、放慢脚步去倾听，是最有可能帮助计划落地的习惯。"],
  love="在我们的指南中，与龙天生相配的是同属三合的鼠和猴，以及鸡。在感情上，羊年奖励对日常小事的用心，多过轰轰烈烈的表示。与龙相冲的狗，是传统上最难相处的配对。",
  work="我们的指南把龙与领导、创业、娱乐和房地产联系在一起。2027年依然可以是做大项目的一年，但最好是与伙伴一起打造，而不是独自硬推。在金钱方面，属龙的人的自信在做重大决定时，配上第二个人的意见效果最好。"),
 "Snake": dict(
  lead="对属蛇的人来说，2027年火羊年在传统上是中性的一年，与羊没有特别的关系。这一年稳定的节奏正适合属蛇的人谨慎的风格。" + TAIL.format(n="蛇"),
  rel=[NEUTRAL_REL.format(n="蛇") + "中性之年被解读为结果取决于你自己的规划，而规划正是属蛇的人的长处。",
       "风险在于把计划藏得太紧。在一个看重温暖与合作的年份里，尽早让信任的人参与进来，可能会打开属蛇的人独自找不到的门。"],
  love="在我们的指南中，与蛇天生相配的是同属三合的牛和鸡，以及猴。属蛇的人在感情中需要留意的是过于隐秘：在温暖的羊年里，多分享一点你的想法和感受，往往能让人更亲近你。与蛇相冲的猪，是传统上最难相处的配对。",
  work="我们的指南把蛇与金融、研究、心理学和战略联系在一起，这些工作都奖励耐心和判断力。2027年适合做长期规划和认真钻研。在金钱方面，属蛇的人的谨慎很适合平静的一年；需要留意的是对一个决定想得太久，以致错过时机。"),
 "Horse": dict(
  lead="在2026年本命年之后，马在2027年2月6日把接力棒交给羊，而传统上把羊年解读为对属马的人友好的一年。" + TAIL.format(n="马"),
  rel=["2026年是马的本命年，传统上对此会多一分谨慎。接下来的羊年则被解读得更为友善：我们的羊年指南把马列为与羊相互扶持的配对之一，所以2027年算是属马的人较为顺利的年份之一。",
       "善用这份助力的好方法，是把去年的干劲变成能长久留下的成果。属马的人喜欢新的开始；2027年则奖励把事情做完、稳定下来，并在已有进展的基础上继续发展。"],
  love="在我们的指南中，与马天生相配的是同属三合的虎和狗，以及羊本身。由一个相互扶持的生肖主宰这一年，传统上把2027年解读为适合许下承诺的一年，而这正是属马的人常常觉得最难的方面。与马相冲的鼠，是传统上最难相处的配对。",
  work="我们的指南把马与旅行、销售、体育和媒体联系在一起，这些工作充满变化和移动。2027年的建议是：遇到好项目就坚持足够长的时间，等它开花结果，而不是急着跳到下一个。在金钱方面，属马的人需要留意的是急躁；慢慢地、稳定地储蓄，最适合这一年。"),
 "Goat": dict(
  lead="2027年是属羊的人的本命年。传统上对本命年会多一分谨慎，但把它看作一种习俗，而不是诅咒。下面来看属羊的人在2027年的解读、你出生年份的五行带来的影响，以及值得留意的月份。",
  rel=["China Highlights 解释了这样一种说法：处在本命年的人会犯太岁；并介绍了一些习俗，例如穿红色（最好是家人或朋友送的）和佩戴玉。把这些当作文化来看，而不是警告。",
       "处在本命年，也让属羊的人的性格成为焦点。一个实际的解读是：发挥属羊的人的创造力和关怀之心，并在需要时寻求支持，而不是独自扛起一切。我们的<a href=\"year-of-the-goat-sheep-or-ram-2027\">山羊、绵羊还是公羊指南</a>解释了这个生肖的名称和日期。"],
  love="在我们的指南中，与羊天生相配的是同属三合的兔和猪，以及马。据说属羊的人在安稳、相互支持的关系中最能发光发热，而本命年正适合依靠那些能给予这种支持的人。与羊相冲的牛，是传统上最难相处的配对。",
  work="我们的指南把羊与艺术、设计、咨询和非营利工作联系在一起。在本命年里，属羊的人需要留意的是犹豫不决，以及为别人揽下太多事；挑选少数几件事、对其余的说不，能为属羊的人最擅长的创意工作留出空间。在金钱方面，当慷慨跑在计划前面时，一份简单的预算会很有帮助。"),
 "Monkey": dict(
  lead="2027年火羊年在传统上对属猴的人来说是中性的一年。点子不会缺，难的是把它们做完。" + TAIL.format(n="猴"),
  rel=[NEUTRAL_REL.format(n="猴") + "中性之年让属猴的人灵活的头脑自由地决定自己的方向。",
       "较为平静的羊年，正适合挑选一两个项目并坚持做完，而不是跳到下一个聪明的点子。属猴的人解决问题的天赋，在瞄准一个目标时能走得最远。"],
  love="在我们的指南中，与猴天生相配的是同属三合的鼠和龙，以及蛇。在温和的一年里，用心陪伴是最好的礼物：属猴的人顽皮的一面能赢得人心，但稳定的陪伴才能留住人心。与猴相冲的虎，是传统上最难相处的配对。",
  work="我们的指南把猴与科技、市场营销、喜剧和咨询联系在一起，这些工作都奖励反应敏捷。在2027年，优势来自专注：把事情做完、做精，而不是不断开新头。在金钱方面，属猴的人喜欢走聪明的捷径，最好用实实在在的数字再核对一遍。"),
 "Rooster": dict(
  lead="对属鸡的人来说，2027年火羊年在传统上是中性的一年，与羊没有特别的关系。属鸡的人注重细节的眼光，正适合一个看重用心和手艺的年份。" + TAIL.format(n="鸡"),
  rel=[NEUTRAL_REL.format(n="鸡") + "中性之年让属鸡的人自己的标准来定调。",
       "需要留意的是批评。在温和的羊年里，你指出错误的方式和发现错误同样重要，一句温和的话比一句正确的话走得更远。"],
  love="在我们的指南中，与鸡天生相配的是同属三合的牛和蛇，以及龙。在感情上，2027年奖励欣赏：像发现不对的地方一样，也随时看到对的地方。与鸡相冲的兔，是传统上最难相处的配对。",
  work="我们的指南把鸡与会计、新闻、质量管控和公开演讲联系在一起，这些工作都讲究精确。羊年看重手艺，所以用心、做工精良的作品会脱颖而出。在金钱方面，属鸡的人注重细节是一大长处；需要留意的是在“够好就行”的地方为追求完美而花钱。"),
 "Dog": dict(
  lead="2027年火羊年在传统上对属狗的人来说是中性的一年。经历了顺利的2026年之后，这一年被解读为建立在人际关系之上的平稳之年，忠诚在其中格外重要。" + TAIL.format(n="狗"),
  rel=[NEUTRAL_REL.format(n="狗") + "2026年马年与狗同属一个三合组（虎、马、狗），传统上算是狗较为顺利的年份之一。",
       "忠诚和诚实，正适合一个以人际关系为本的年份。属狗的人对新的人或新的情况常有的担心，不妨试着放下：安静的一年，正适合给新认识的人一个公平的机会。"],
  love="在我们的指南中，与狗天生相配的是同属三合的虎和马，以及兔。温和的一年适合属狗的人专一的一面，只要担忧不要挤掉信任。与狗相冲的龙，是传统上最难相处的配对。",
  work="我们的指南把狗与法律、安保、社会工作和教育联系在一起，这些工作以公平和保护他人为本。在2027年，踏实的努力和良好的职场关系，很可能比大胆的举动更重要。在金钱方面，属狗的人的谨慎是明智的；对未来的担心，最好用一份简单的计划来回应。"),
 "Pig": dict(
  lead="属猪的人有好消息：2027年火羊年在传统上是猪较为顺利的年份之一，因为猪与羊同属一个三合组。" + TAIL.format(n="猪"),
  rel=["兔、羊、猪组成十二生肖四个三合组之一，传统上这些生肖彼此相处融洽。由你的三合伙伴主宰的一年被解读为有助力的一年：别人给的帮助更多，阻碍更少。",
       "温暖、热闹的羊年，正合属猪的人慷慨的天性。需要留意的是过于信任别人或花钱过多：享受好的相聚，同时看好预算。"],
  love="在我们的指南中，与猪天生相配的是同属三合的兔和羊，以及虎。由一个三合伙伴主宰这一年，传统上把2027年解读为爱情和友情都温暖的一年。与猪相冲的蛇，是传统上最难相处的配对。",
  work="我们的指南把猪与服务接待业、餐饮业、教学和医疗保健联系在一起，这些工作都建立在关心他人之上。有助力的一年，正适合承担更多责任，或与信任的人一起开始一件事。在金钱方面，属猪的人的慷慨是一大长处，但需要有限度；一份预算能保护它。"),
}


def yrs(a):   # birth years of the sign from 1936 to 2027, with the date each year starts (as horoscope-2027.py)
    base = 1936 + (A.index(a) - A.index("Rat")) % 12
    out = []
    for y in range(base, 2028, 12):
        md = CNY[y]; m, d = int(md[:2]), int(md[3:])
        out.append((y, (d, m, y), ELEM[y % 10]))
    return out


def verify(a, en, years, nums):
    """the tables and numbers must be the ones of the English spec"""
    h1, h4 = en["sections"][1]["html"], en["sections"][4]["html"]
    rows = re.findall(r'<tr><th scope="row">(\d+)</th><td>(\d+) (\w+) (\d+)</td><td>(\w+) \w+</td>', h1)
    assert rows == [(str(y), str(d[0]), MONTHS[d[1] - 1], str(y), el) for y, d, el in years], f"{a}: year table differs from the English spec"
    mrows = re.findall(r'<tr><th scope="row">(\w+)</th><td>([^<]*)</td>', h4)
    assert mrows == [(m, f"{en_d(f)} – {en_d(to)}") for m, f, to in ZMONTHS], f"{a}: month table differs from the English spec"
    assert en["facts"][2][1] == nums, f"{a}: lucky numbers differ from the English spec"
    info = AI[a]
    return [ZCOL[c] for c in info["luckyColors"]], [ZDAY[d] for d in info["luckyDays"]]


def page(a, en):
    s = a.lower(); n = ZN[a]; info = AI[a]; rel = REL.get(a, "neutral"); t = T[a]
    mates = [x for x in tri(a) if x != a]; opp = clash(a)
    nums = ", ".join(str(x) for x in info["luckyNumbers"])
    years = yrs(a)
    zcols, zdays = verify(a, en, years, nums)
    cols = "、".join(zcols); days = "和".join(zdays)
    znums = "、".join(str(x) for x in info["luckyNumbers"])   # Chinese list punctuation; the check above uses the English "2, 3"
    trow = "".join(f'<tr><th scope="row">{y}</th><td>{cd(d)}</td><td>{ZE[el]}{n}</td>'
                   f'<td>{"2027年出生" if y == 2027 else f"满{2027 - y}岁"}</td><td>{WITH_FIRE[el]}</td></tr>' for y, d, el in years)
    ytable = ('<div class="table-wrap"><table class="data"><thead><tr><th scope="col">出生年份</th><th scope="col">该年起始日</th><th scope="col">五行</th>'
              '<th scope="col">2027年</th><th scope="col">你的五行与流年之火</th></tr></thead><tbody>' + trow + "</tbody></table></div>")
    def mark(m):
        if m == a: return "<strong>本命月</strong>"
        if m in mates: return "<strong>三合月</strong>：传统上较为顺利"
        if m == opp: return "<strong>相冲月</strong>：需要格外小心"
        return ""
    mrow = "".join(f'<tr><th scope="row">{ZN[m]}月</th><td>{rng(f, to)}</td><td>{mark(m)}</td></tr>' for m, f, to in ZMONTHS)
    mtable = ('<div class="table-wrap"><table class="data narrow"><thead><tr><th scope="col">月份</th><th scope="col">2027年日期</th>'
              f'<th scope="col">对属{n}的人</th></tr></thead><tbody>' + mrow + "</tbody></table></div>")
    zm = {m: (f, to) for m, f, to in ZMONTHS}
    month_note = (f"按照与流年相同的规则来看，你的三合伙伴的月份——{ZN[mates[0]]}月（{rng(*zm[mates[0]])}）"
                  f"和{ZN[mates[1]]}月（{rng(*zm[mates[1]])}）——传统上对属{n}的人较为顺利；而与你相冲的生肖的月份，"
                  f"{ZN[opp]}月（{rng(*zm[opp])}），则需要格外小心。")
    extra_month = {"Ox": "在2027年，这个月也正好是羊月，即月份的生肖与年份的生肖相同：按传统，这是属牛的人一年中最敏感的一段时间。",
                   "Goat": f"羊月（{rng(*zm['Goat'])}）是你本命年里的本命月。",
                   "Horse": f"马月（{rng(*zm['Horse'])}）是你的本命月。"}.get(a, "")
    rel_short = {"clash": f"2027年是属{n}的人的相冲之年：羊是与{n}相对的生肖。传统上把这一年解读为变化与摩擦之年，而不是厄运之年。",
                 "triangle": f"按传统来说，是的：{n}与羊同属一个三合组（兔、羊、猪），所以2027年被视为属{n}的人较为顺利的年份之一。",
                 "supportive": "按传统来说，是的：我们的羊年指南把马列为与羊相互扶持的配对之一，而且2027年紧接在马的本命年之后。",
                 "own": "这是属羊的人的本命年。传统上对本命年会多一分谨慎，并建议穿红色等习俗，但把它看作文化，而不是厄运。",
                 "neutral": f"按传统，这是中性的一年：{n}与羊没有特别的关系，所以这一年更多被解读为由你自己的选择来决定。"}[rel]
    born_note = (f"在1月或2月初出生？生肖年从农历新年开始，所以请查看表中的起始日期：如果你在那一天之前出生，你属于排在{n}之前的那个生肖。"
                 f"我们的<a href=\"chinese-zodiac-born-in-january\">1月出生指南</a>和<a href=\"../checker\">生肖查询</a>有详细说明。")
    source_notes = [
        "2027年2月6日为丁未羊年的第一天，立春为2027年2月4日。",
        "五行的相生与相克、丁为火干，以及按年份最后一位数字确定每年的五行。",
        "十二个生肖月，从立春开始的虎月到小寒开始的牛月，每个月都从一个“节”开始。",
        "相合的四个三合组，以及六组相冲的生肖。",
    ]
    if a == "Goat":
        source_notes.append("本命年的人犯太岁的说法，以及穿红色和佩戴玉的习俗。")
    assert len(source_notes) == len(en["sources"])
    image = dict(en["image"])
    image["alt"] = f"中国十二生肖中的金色{n}，背后是月光下的寺庙"
    image["caption"] = "插图来自 MyBirthSign 的生肖艺术作品，并非照片。"
    return {
        "title": f"2027年属{n}运势：火羊年对属{n}的人意味着什么",
        "eyebrow": "2027年生肖运势", "kicker": "2027年生肖运势",
        "card_text": f"2027火羊年的属{n}：爱情、事业、按出生年份的五行，以及值得留意的月份。",
        "lead": t["lead"],
        "published": en["published"],
        "facts": [["年份", "火羊年，从2027年2月6日开始"], [f"2027年的属{n}", REL_LABEL[rel]], ["幸运数字", znums]],
        "image": image,
        "sections": [
            {"h2": f"{n}与羊年", "paras": t["rel"],
             "after": ["根据香港天文台的资料，2027年是<strong>丁未</strong>年：丁属火，未为羊，所以这是<strong>火羊</strong>年，"
                       "从2027年2月6日起，到2028年1月25日止。以上是文化上的解读，并非预测：没有证据表明一年的生肖能决定任何人的运气。"
                       "不妨把它当作思考自己计划的一个起点。"]},
            {"h2": f"2027年你的五行：{years[0][0]}年以来的每一个{n}年",
             "paras": [f"每一个{n}年都有自己的五行，由年份的最后一位数字决定。到了2027年，这个五行会遇上流年的火，五行生克是这样描述的："],
             "html": ytable,
             "after": ["根据维基百科对五行生克的说明，木生火，火生土，火克金（也可以说炼金），水克火（也可以说调节火）。"
                       "这些关系是传统上描述各个五行如何与流年相遇的方式，并非预测。",
                       born_note]},
            {"h2": f"属{n}的爱情与人际关系", "paras": [t["love"]]},
            {"h2": f"属{n}的事业与财运", "paras": [t["work"]]},
            {"h2": "2027年值得留意的月份",
             "paras": ["每个生肖年还分为十二个生肖月。每个月从一个节气开始，而不是从新月开始，第一个是虎月，始于2027年2月4日的立春。"
                       "下面的日期是2027年的节气，按北京时间计算；在其他时区可能相差一天。"],
             "html": mtable,
             "after": [month_note + extra_month]},
            {"h2": f"属{n}的幸运颜色、数字和日子",
             "paras": [f"在我们的{n}年指南中，属{n}的幸运颜色是<strong>{cols}</strong>，幸运数字是<strong>{znums}</strong>，幸运日是<strong>{days}</strong>。"
                       f"想了解完整介绍，请阅读<a href=\"zodiac-year-{s}\">{n}年指南</a>；想看2027年所有生肖的解读，请看<a href=\"chinese-zodiac-2027-predictions\">2027年生肖预测</a>。"]},
        ],
        "faq": [
            [f"2027年对属{n}的人来说是好年份吗？", rel_short],
            [f"2027年属{n}的相冲月是哪个月？",
             f"{ZN[opp]}月，从{cd(zm[opp][0])}到{cd(zm[opp][1])}。{ZN[opp]}是与{n}相冲的生肖，传统上它所在的月份需要格外小心。"],
            [f"我属{n}，我是什么五行？",
             "取决于你出生的年份：" + "；".join(f"{y}年是{ZE[el]}{n}" for y, d, el in years if y < 2027) + "。"
             + ("2027年是火羊年。" if a == "Goat" else "")],
            [f"属{n}的幸运颜色和数字是什么？",
             f"根据我们的{n}年指南：颜色是{cols}；数字是{znums}；幸运日是{days}。"],
        ],
        "source_notes": source_notes,
        "related": [["2027年各生肖预测", "chinese-zodiac-2027-predictions"], [f"{n}年指南", f"zodiac-year-{s}"],
                    ["2027年农历新年", "chinese-new-year-2027-year-of-the-goat"], ["生肖配对计算器", "../compatibility.html"]],
        "note": "这些解读采用与本站计算器相同的规则；每年的起始日期取自我们的生肖查询所用的农历新年表。"
                "生肖在这里作为文化与传统来分享，而不是预测。",
    }


if __name__ == "__main__":
    os.makedirs(os.path.join(HERE, "zh"), exist_ok=True)
    for a in A:
        slug = f"{a.lower()}-horoscope-2027"
        en = json.load(open(os.path.join(HERE, "weekly", slug + ".json"), encoding="utf-8"))
        zh = page(a, en)
        p = os.path.join(HERE, "zh", slug + ".json")
        json.dump(zh, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(zh["published"], slug)
