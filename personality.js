// =====================================================
//  瞳靈個性系統
//  三種養成值：親密（互動）、活力（玩遊戲）、智慧（看書）
//  三者加總 = 成長值，滿 100 長大
//  長大時依三者「占比」在三角形上的位置決定個性：
//    ・方向 → 哪一種個性（3 個角＋3 條邊＝6 種，正中間＝悠哉）
//    ・離中心多遠 → 誇張程度 0–100（養得越偏，個性越誇張）
//    ・隱藏個性：放著不理太久 → 傲嬌
// =====================================================

// 留空 = 用本機規則；之後接上後端就填 API 網址
// 後端收到 { species, feats, care, ratio, local }，回傳 { type, intensity, secondary, title, description, lines:{idle:[],pet:[],feed:[],play:[],read:[],tired:[],charge:[]} }
const AI_ENDPOINT = '';

const STAT_KEYS = ['love', 'vigor', 'wisdom'];
const STAT_NAME = { love: '親密', vigor: '活力', wisdom: '智慧' };
const GROW_NEED = 100;

const PERS = {
  clingy:   { name: '黏人', desc: '最喜歡你，一刻都不想分開', from: '親密' },
  prank:    { name: '搞怪', desc: '精力旺盛又愛黏你，最愛惡作劇', from: '親密＋活力' },
  genki:    { name: '元氣', desc: '電力滿點，停不下來', from: '活力' },
  curious:  { name: '好奇', desc: '什麼都想試、什麼都想研究', from: '活力＋智慧' },
  scholar:  { name: '博學', desc: '講話像小老師，腦袋裝滿知識', from: '智慧' },
  gentle:   { name: '溫柔', desc: '體貼又懂事，總是輕聲細語', from: '智慧＋親密' },
  chill:    { name: '悠哉', desc: '什麼都會一點，凡事慢慢來', from: '三者平均' },
  tsundere: { name: '傲嬌', desc: '嘴上說不要，心裡很在意你', from: '隱藏：被放著不理太久' }
};
const PERS_KEYS = Object.keys(PERS);
// 三角形上 6 個方向（度）：親密在上、活力右下、智慧左下
const SECTORS = [['clingy', -90], ['prank', -30], ['genki', 30], ['curious', 90], ['scholar', 150], ['gentle', 210]];
const CORNER = { love: [0, -1], vigor: [0.866, 0.5], wisdom: [-0.866, 0.5] };

function intensityWord(v) { return v < 25 ? '有一點' : v < 50 ? '' : v < 75 ? '很' : v < 92 ? '超級' : '極度'; }
function intensityTier(v) { return v < 40 ? 0 : v < 75 ? 1 : 2; }
function persTitle(p) {
  if (!p) return '個性未定';
  return `${intensityWord(p.intensity)}${PERS[p.type].name}${p.secondary ? '・帶點' + PERS[p.secondary].name : ''}`;
}

// 占比 → 三角形上的點
function ratioOf(care) {
  const tot = STAT_KEYS.reduce((a, k) => a + care[k], 0) || 1;
  return Object.fromEntries(STAT_KEYS.map(k => [k, care[k] / tot]));
}
function ratioPoint(r) {
  return [STAT_KEYS.reduce((a, k) => a + r[k] * CORNER[k][0], 0), STAT_KEYS.reduce((a, k) => a + r[k] * CORNER[k][1], 0)];
}

function computeAdult(care, ignoredSec, seed) {
  const r = ratioOf(care);
  // 離中心多遠：沿著同方向走到三角形邊界的比例（角落和邊上都是 100）
  let tmax = Infinity;
  STAT_KEYS.forEach(k => { if (r[k] < 1 / 3 - 1e-6) tmax = Math.min(tmax, (1 / 3) / (1 / 3 - r[k])); });
  const dist01 = tmax === Infinity ? 0 : 1 / tmax;
  const [x, y] = ratioPoint(r);
  let ang = Math.atan2(y, x) * 180 / Math.PI;
  const diff = a => { let d = ((ang - a) % 360 + 540) % 360 - 180; return d; };
  const ranked = SECTORS.map(([k, a]) => [k, diff(a)]).sort((p, q) => Math.abs(p[1]) - Math.abs(q[1]));
  const jitter = ((seed % 11) - 5);
  let type, intensity, secondary = null;
  if (dist01 < 0.2) {
    type = 'chill';
    intensity = Math.round(constrain(map(dist01, 0.2, 0, 30, 95) + jitter, 5, 100));   // 越平均越悠哉
    if (dist01 > 0.1) secondary = ranked[0][0];
  } else {
    type = ranked[0][0];
    intensity = Math.round(constrain(map(dist01, 0.2, 1, 15, 100) + jitter, 5, 100));
    if (Math.abs(ranked[0][1]) > 14) secondary = ranked[1][0];        // 偏向隔壁的個性
  }
  // 隱藏個性：被放著不理超過 5 分鐘
  if (ignoredSec > 300) { secondary = type; type = 'tsundere'; intensity = Math.round(constrain(map(ignoredSec, 300, 1200, 40, 100), 40, 100)); }
  return { type, intensity, secondary, ratio: r };
}

async function finalizeAdult(local, species, feats, care) {
  const p = Object.assign({}, local);
  p.title = persTitle(p);
  p.description = `${PERS[p.type].desc}。${p.secondary ? '偶爾也會有點' + PERS[p.secondary].name + '。' : ''}`;
  if (!AI_ENDPOINT) return p;
  try {
    const res = await fetch(AI_ENDPOINT, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ species, feats, care, ratio: local.ratio, local: { type: p.type, intensity: p.intensity, secondary: p.secondary } })
    });
    const ai = await res.json();
    if (ai && PERS[ai.type]) {
      p.type = ai.type;
      p.intensity = constrain(+ai.intensity || p.intensity, 0, 100);
      p.secondary = PERS[ai.secondary] ? ai.secondary : p.secondary;
      p.title = ai.title || persTitle(p);
      p.description = ai.description || p.description;
      if (ai.lines) p.lines = ai.lines;
    }
  } catch (e) { console.warn('AI 個性產生失敗，改用本機規則', e); }
  return p;
}

// 幼體起始值：由眼睛數值給一點點底（總共 6），之後全看你怎麼養
function eyeStartCare(f) {
  const love = 1 + (f.ratio >= 0.36 ? 1.5 : 0) + (f.tilt < -4 ? 1 : 0);
  const vigor = 1 + (f.tilt > 4 ? 1.5 : 0) + constrain(map(f.pupilRatio, 0.25, 0.65, 0, 1), 0, 1);
  const wisdom = 1 + constrain(map(f.texture, 0.02, 0.14, 0, 1.5), 0, 1.5) + (f.ratio < 0.36 ? 0.5 : 0);
  const k = 6 / (love + vigor + wisdom);
  return { love: love * k, vigor: vigor * k, wisdom: wisdom * k };
}

// ---------------- 台詞（低 / 中 / 高 誇張程度） ----------------
const LINES = {
  clingy: {
    idle: [['你在嗎？'], ['陪我玩嘛～'], ['不要走！不准走！一直待在這裡！！']],
    pet: [['嘿嘿…'], ['再摸一下嘛～'], ['最喜歡你了！！！再摸一百下！！！']],
    feed: [['謝謝你'], ['你餵的最好吃了～'], ['只吃你給的！別人給的都不要！！']],
    play: [['一起玩'], ['跟你玩最開心了！'], ['玩一整天！不，玩一輩子！！']],
    read: [['你唸給我聽'], ['我要坐在你旁邊看'], ['書沒有你好看！我要看你！！']],
    tired: [['想睡了…'], ['你陪我睡好不好…'], ['睡著了也要夢到你…不准走…']],
    charge: [['謝謝…'], ['你一眨眼我就有力氣了！'], ['你的眼睛就是我的全世界！！']]
  },
  prank: {
    idle: [['嘻嘻'], ['我剛剛有沒有動過你的家具？'], ['嘻嘻嘻！我把你的床藏起來了！（騙你的）']],
    pet: [['嘿～'], ['抓到你了！'], ['摸到我就要被我惡作劇三次！！']],
    feed: [['謝啦'], ['裡面沒有加芥末吧？'], ['我在你的點心裡加了芥末！…騙你的啦嘻嘻']],
    play: [['來比賽！'], ['我會偷偷把星星吹走喔'], ['星星都是我變出來的！哈哈哈！']],
    read: [['好無聊'], ['我在書裡畫了鬍子'], ['這本書的每一頁都被我畫了愛心！嘻嘻']],
    tired: [['累了'], ['假裝睡著…其實沒有'], ['zzz…（其實在偷看你）']],
    charge: [['嘿'], ['你眨眼的樣子好好笑'], ['再眨一次！我要拍下來！！']]
  },
  genki: {
    idle: [['嘿！'], ['今天也要衝衝衝！'], ['跑跑跑跑跑跑！！停不下來！！！']],
    pet: [['嘿嘿！'], ['好耶！再來！'], ['哇啊啊啊好開心！！我要繞房間十圈！！']],
    feed: [['好吃！'], ['吃飽了就有力氣啦！'], ['一口吞掉！再來十份！！']],
    play: [['玩吧！'], ['我最會接星星了！'], ['全部接住！！我是星星之王！！！']],
    read: [['坐不住…'], ['看書的時候可以跑步嗎？'], ['我已經用跑的看完三本了！！']],
    tired: [['有點累'], ['我還可以…再一下下…'], ['沒電了…但我的心還在跑…']],
    charge: [['充電！'], ['元氣回來了！'], ['滿電！！！可以跑到月球了！！！']]
  },
  curious: {
    idle: [['那是什麼？'], ['這個房間好多祕密喔'], ['牆上那個巨大的眼睛…是在看我嗎？！']],
    pet: [['咦？'], ['你的手好神奇'], ['為什麼被摸會開心？我要研究一下！']],
    feed: [['這是什麼味道？'], ['這個是用什麼做的？'], ['我要寫一本點心研究報告！']],
    play: [['星星從哪裡來？'], ['星星吃起來是什麼味道呢'], ['我要找到星星掉下來的祕密基地！']],
    read: [['這頁好有趣'], ['書上說的地方我想去看看！'], ['我要把書裡寫的全部親自試一遍！！']],
    tired: [['想睡…'], ['明天再繼續研究…'], ['夢裡也要繼續觀察…']],
    charge: [['好神奇'], ['眨眼為什麼會有電？'], ['你的眼睛是發電廠嗎？！我要研究！！']]
  },
  scholar: {
    idle: [['嗯…'], ['你知道嗎？瞳孔會隨光線變大變小'], ['根據我的研究，今天你已經眨眼 2,847 次了']],
    pet: [['謝謝'], ['摸頭可以讓大腦放鬆，很合理'], ['此行為可提升本瞳靈幸福指數 37.2%']],
    feed: [['好吃'], ['補充糖分，有助思考'], ['本點心熱量為 128 大卡，我已經算好了']],
    play: [['好'], ['星星的落下速度可以計算出來'], ['依拋物線預測，下一顆在左邊三格！']],
    read: [['安靜…'], ['這本我第二次讀了'], ['已讀完房間裡所有書，請再買一百本']],
    tired: [['休息一下'], ['睡眠有助於記憶整理'], ['進入 REM 睡眠階段，請勿打擾 zzz']],
    charge: [['謝謝'], ['眨眼平均每次 0.3 秒'], ['你的眨眼頻率很健康，我記下來了']]
  },
  gentle: {
    idle: [['今天好嗎？'], ['累了就休息一下喔'], ['不管發生什麼事，我都會在這裡陪你']],
    pet: [['呵呵'], ['你的手好溫暖'], ['被你摸頭是我最幸福的時候…謝謝你']],
    feed: [['謝謝'], ['你也要記得吃飯喔'], ['我分一半給你好不好？我們一起吃']],
    play: [['好呀'], ['你開心我就開心'], ['輸贏不重要，跟你玩就很好了']],
    read: [['我唸給你聽'], ['這個故事好溫柔'], ['我讀到一句話，想送給你：你很棒']],
    tired: [['晚安'], ['你也早點睡喔'], ['晚安…明天也要好好的喔…']],
    charge: [['謝謝你'], ['你的眼睛好溫柔'], ['謝謝你一直照顧我，我也會照顧你']]
  },
  chill: {
    idle: [['嗯～'], ['今天天氣不錯呢'], ['人生嘛，慢慢來就好～～～']],
    pet: [['好～'], ['摸摸也不錯～'], ['隨便摸～我都可以～～']],
    feed: [['謝啦'], ['什麼都好吃～'], ['吃什麼都行，有吃就好～～']],
    play: [['好啊'], ['輸了也沒關係啦'], ['接不到就算了～星星又不會跑～']],
    read: [['翻翻'], ['看一頁休息一下'], ['這本書…先蓋在臉上睡一下～']],
    tired: [['睡了'], ['終於可以睡了～'], ['睡覺是我的終身志業 zzz']],
    charge: [['嗯'], ['有電了～'], ['充飽了…那我可以繼續耍廢了吧～']]
  },
  tsundere: {
    idle: [['…幹嘛。'], ['才、才沒有在等你。'], ['哼！你這麼久都不來！我一點都不想你！！']],
    pet: [['…還可以。'], ['只、只准摸一下喔！'], ['誰准你摸的！…但不准停下來！']],
    feed: [['普通。'], ['勉強吃一點好了。'], ['我才不是因為好吃才吃完的！哼！！']],
    play: [['隨便。'], ['我是陪你玩的，不是我想玩！'], ['輸給你是因為我讓你！！聽到沒！！']],
    read: [['不用你管'], ['我自己會看！'], ['我才沒有在等你一起看書！哼！']],
    tired: [['我沒有累。'], ['…稍微休息一下而已。'], ['我才沒有睏！…呼…呼…']],
    charge: [['…謝了。'], ['不用你幫我…不過謝謝。'], ['別以為這樣我就會原諒你！！…謝謝。']]
  }
};
const BABY_LINES = {
  idle: ['噗？', '咿～', '（滾來滾去）', '啾！'], pet: ['咿嘻嘻', '啾啾！', '噗噗～'], feed: ['嗯嗯！', '啊嗚'],
  play: ['咿咿！'], read: ['（啃書）', '咿？'], tired: ['呼…呼…'], charge: ['啾！亮亮！']
};

function persLine(p, event) {
  if (!p) return random(BABY_LINES[event] || BABY_LINES.idle);
  if (p.lines && p.lines[event] && p.lines[event].length) return random(p.lines[event]);   // AI 產生的台詞
  let t = p.type;
  if (p.secondary && random() < 0.25) t = p.secondary;        // 偶爾冒出副個性
  const tier = t === p.type ? intensityTier(p.intensity) : 0;
  return random(LINES[t][event][tier]);
}

// 個性 → 行為參數
function behavior(p) {
  const k = p ? p.intensity / 100 : 0.3, t = p ? p.type : null;
  return {
    speed: t === 'genki' ? 0.025 + 0.03 * k : t === 'chill' ? 0.012 - 0.008 * k : t === 'gentle' ? 0.01 : 0.015,
    moveEvery: t === 'genki' ? [40, 140] : t === 'chill' ? [300 + 400 * k, 900] : [120, 360],
    jumpChance: t === 'genki' ? 0.004 + 0.01 * k : t === 'prank' ? 0.003 + 0.004 * k : 0.0008,
    followMouse: t === 'clingy' ? 0.3 + 0.6 * k : t === 'gentle' ? 0.2 : 0,
    toFurniture: t === 'curious' ? 0.4 + 0.5 * k : 0,
    napWhenIdle: t === 'chill' ? 0.3 + 0.7 * k : 0,
    readWhenIdle: t === 'scholar' ? 0.3 + 0.6 * k : 0,
    ignorePet: t === 'tsundere' ? 0.15 + 0.45 * k : 0,
    pushFurniture: t === 'prank' ? 0.0015 + 0.004 * k : 0,
    heartsExtra: t === 'gentle' || t === 'clingy' ? Math.round(2 * k) : 0,
    talkEvery: p ? Math.round(900 - 500 * k) : 700
  };
}
