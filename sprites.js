// =====================================================
//  瞳靈 sprites：物種本體 + 眼型 / 嘴型 / 花紋 / 頭飾
//  o 外框  b 身體  l 亮部  d 暗部  e 眼睛格  p 腮紅  m 嘴
//  y 金色  r 角(紅)  w 白(翅膀)  a 強調色  t 尾巴
// =====================================================
// 幼體 16×16（新版像素圖：正面對稱、低眼位、眼睛 2×2）
const SPR = {
  ghost: [
    "................",
    "................",
    ".....oooooo.....",
    "...oolllllboo...",
    "..olllbbbbbbbo..",
    "..olbbbbbbbbbo..",
    ".oobbbbbbbbbboo.",
    ".obbbeebbeebbbo.",
    ".obbbeebbeebbbo.",
    ".obbpbbmmbbpbbo.",
    "..obbbbbbbbbbo..",
    "..odbbbbbbbbdo..",
    "...oddbbbbddo...",
    "....ooddbddoo...",
    "..v...oooddo..v.",
    "........ooo....."
  ],
  angel: [
    ".....yyyyyy.....",
    "....y......y....",
    ".....oooooo.....",
    "...oolllllboo...",
    "..olllbbbbbbbo..",
    ".v.olbbbbbbbbo.v",
    "vv.obbbbbbbbbo.v",
    "vv.obbeebbeebovv",
    ".v.obbeebbeebov.",
    "...obpbbmmbbpo..",
    "...obbbbbbbbbo..",
    "...odbbbbbbbdo..",
    "....oddbbbddo...",
    ".....oodddoo....",
    ".......ooo......",
    "................"
  ],
  demon: [
    "................",
    "...oo......oo...",
    "...oso....oso...",
    "...osoooooooso..",
    "...olllllbbbo...",
    "..olllbbbbbbbo..",
    ".oolbbbbbbbbboo.",
    "od.obbeebbeeb.do",
    "oo.obbeebbeeb.oo",
    "...obpbbmmbbpo..",
    "...obbbbbbbbbo..",
    "...odbbbbbbbdo..",
    "....oddbbbddo...",
    ".....oodddoo....",
    ".......ooo......",
    "................"
  ],
  fairy: [
    ".....o....o.....",
    "......o..o......",
    ".....oooooo.....",
    "..vvoolllboovv..",
    ".vvvolbbbbboovv.",
    ".vvobbbbbbbbovv.",
    ".vvobeebbeebovv.",
    ".vvobeebbeebovv.",
    ".vvobpbmmbbpovv.",
    "..vvobbbbbboov..",
    "...vobbbbbbo.v..",
    "....odbbbbdo....",
    ".....oddddo.....",
    "......oooo......",
    "................",
    "................"
  ],
  slime: [
    "................",
    "................",
    "................",
    "................",
    ".....oooooo.....",
    "...oolllllboo...",
    "..olllbbbbbbbo..",
    "..olbbbbbbbbbo..",
    ".oobbbbbbbbbboo.",
    ".obbbeebbeebbbo.",
    ".obbbeebbeebbbo.",
    ".obbpbbmmbbpbbo.",
    ".odbbbbbbbbbbdo.",
    ".oddbbbbbbbbddo.",
    "..oooooooooooo..",
    "................"
  ],
  cat: [
    "................",
    "..oo........oo..",
    ".osso......osso.",
    ".osbsoooooosbso.",
    ".osbbbbbbbbbbso.",
    "..olllbbbbbbbo..",
    "..olbbbbbbbbbo..",
    "..obbeebbeebbo..",
    "..obbeebbeebbo..",
    "..obpbbmmbbpbo..",
    "..obbbbbbbbbbo..",
    "..odbbbbbbbbdo..",
    "..oddbbbbbdddo..",
    "..ooobbbbboooo..",
    "...oo......oo...",
    "................"
  ]
};

const SPECIES_NAME = { ghost: '幽靈', angel: '天使', demon: '惡魔', fairy: '妖精', slime: '史萊姆', cat: '貓妖' };
const EYES = ['round', 'slit', 'happy', 'sparkle', 'big', 'dot'];
const EYE_NAME = { round: '圓眼', slit: '瞇瞇眼', happy: '笑眼', sparkle: '星星眼', big: '大眼', dot: '豆豆眼' };
const MOUTHS = ['dot', 'smile', 'cat', 'fang', 'open'];
const MOUTH_NAME = { dot: '點嘴', smile: '微笑', cat: 'ω 嘴', fang: '小虎牙', open: '張嘴' };
const PATTERNS = ['plain', 'spots', 'stripes', 'belly', 'patch', 'tips'];
const PATTERN_NAME = { plain: '素色', spots: '斑點', stripes: '條紋', belly: '白肚', patch: '眼罩', tips: '漸層' };
const ACCS = ['none', 'flower', 'bow', 'sprout', 'star', 'hat'];
const ACC_NAME = { none: '無', flower: '小花', bow: '蝴蝶結', sprout: '嫩芽', star: '星星', hat: '禮帽' };
const ACC_MAP = {
  flower: [".f.", "fyf", ".f."], bow: ["f.f", "fyf", "f.f"], sprout: ["gg.", ".gg", "..g"],
  star: [".y.", "yyy", ".y."], hat: [".oo.", "oaao", "oooo"]
};

function hsbCol(h, s, b, a = 255) {
  colorMode(HSB, 360, 100, 100, 255);
  const c = color(((h % 360) + 360) % 360, s, b, a);
  colorMode(RGB, 255);
  return c;
}
function hashInt(a) { a = Math.imul(a ^ 0x9e3779b9, 2654435761); a ^= a >>> 15; return Math.abs(a); }

// ---------------- 成體（左半邊 10×20 → 鏡像成 20×20）、第三階段（左半邊 12×24 → 鏡像成 24×24）----------------
// 眼睛 3×3；v = 半透明翅膀／漂浮靈氣，y = 金色光環／印記，s = 第二顏色（角、貓耳內側）
const ADULT_HALF = {
  ghost: [
    "..........",
    ".......ooo",
    ".....oolll",
    "....olllbb",
    "...olbbbbb",
    "...obbbbbb",
    "..oobbbbbb",
    "..obbeeebb",
    "..obbeeebb",
    "..obbeeebb",
    ".oobpbbbbm",
    "oobbbbbbbb",
    ".oobbbbbbb",
    "..obbbbbbb",
    "..odbbbbbb",
    "..oddbbbbb",
    "..oodbbdbb",
    "...o.ood.o",
    ".......o..",
    ".........."
  ],
  angel: [
    "......yyyy",
    ".....y....",
    "......yyyy",
    "......oooo",
    "....oollll",
    "...olllbbb",
    ".vv.olbbbb",
    "vvv.obbbbb",
    "vvv.obeeeb",
    "vvv.obeeeb",
    ".vv.obeeeb",
    "..v.obpbbm",
    "....obbbbb",
    "....odbbbb",
    ".....oddbb",
    "......oodd",
    "........oo",
    "..........",
    "..........",
    ".........."
  ],
  demon: [
    "..........",
    "...oo.....",
    "...oso....",
    "...osoo...",
    "....osoooo",
    "....ollllb",
    "...olllbbb",
    ".oo.olbbbb",
    "oddoobeeeb",
    "oddoobeeeb",
    "o.ooobeeeb",
    "....obpbbm",
    "....obbbbb",
    "....odbbbb",
    ".....oddbb",
    "......oodd",
    "........oo",
    "..........",
    "..........",
    ".........."
  ],
  fairy: [
    "......o...",
    ".......o..",
    ".......o..",
    "......oooo",
    "..vv.oolll",
    ".vvv.olllb",
    "vvvv.olbbb",
    "vvvv.obbbb",
    ".vvvobeeeb",
    "..vvobeeeb",
    ".vvvobeeeb",
    ".vvvobpbbm",
    "..vv.obbbb",
    "....odbbbb",
    ".....oddbb",
    "......oodd",
    "........oo",
    "..........",
    "..........",
    ".........."
  ],
  slime: [
    "..........",
    "..........",
    "..........",
    "..........",
    "..........",
    "......oooo",
    "....oollll",
    "...olllbbb",
    "..ollbbbbb",
    "..olbbbbbb",
    ".oobbbbbbb",
    ".obbbeeebb",
    ".obbbeeebb",
    ".obbbeeebb",
    ".obbpbbbbm",
    ".odbbbbbbb",
    ".oddbbbbbb",
    "..oooooooo",
    "..........",
    ".........."
  ],
  cat: [
    "..........",
    "..oo......",
    "..oso.....",
    ".osbso....",
    ".osbbsoooo",
    ".osbbbllll",
    "..olllbbbb",
    "..olbbbbbb",
    "..obbeeebb",
    "..obbeeebb",
    "..obbeeebb",
    "..obpbbbbm",
    "..obbbbbbb",
    "..odbbbbbb",
    "..oddbbbbb",
    "..ooobbbbb",
    "..obbooooo",
    "...oo.....",
    "..........",
    ".........."
  ]
};
const STAGE3_HALF = {
  ghost: [
    "............",
    "........yyyy",
    ".......y....",
    "........oooo",
    "......oollll",
    ".....olllbby",
    "....olbbbbby",
    "..v.obbbbbbb",
    ".vv.obbbbbbb",
    "..v.obbeeebb",
    "....obbeeebb",
    "....obbeeebb",
    "..ooobpbbbbm",
    ".obbbbbbbbbb",
    "oobbbbbbbbbb",
    ".oobbbbbbbbb",
    "..oobbbbbbbb",
    "...odbbbbbbb",
    "...oddbbbbbb",
    "..v.oddbbbbb",
    "...oodbbdbbd",
    "....oo.ood.o",
    ".........o..",
    "............"
  ],
  angel: [
    ".......yyyyy",
    "......y.....",
    ".......yyyyy",
    ".......ooooo",
    ".....oolllll",
    "....olllbbby",
    ".vv.olbbbbby",
    "vvvv.obbbbbb",
    "vvvv.obbbbbb",
    "vvvv.obbeeeb",
    ".vvv.obbeeeb",
    ".vvv.obbeeeb",
    "..vv.obpbbbm",
    ".v...obbbbbb",
    ".....obbbbbb",
    ".....odbbbbb",
    "......oddbbb",
    "..v....ooddd",
    ".........ooo",
    "............",
    "............",
    "............",
    "............",
    "............"
  ],
  demon: [
    "............",
    "..oo........",
    "..oso.......",
    "...osoo.....",
    "...osso.....",
    "....osoooooo",
    "....ollllbby",
    ".oo.olbbbbby",
    "oddo.obbbbbb",
    "odddoobbeeeb",
    "odddoobbeeeb",
    "o.odoobbeeeb",
    "..o..obpbbbm",
    ".v...obbbbbb",
    ".....obbbbbb",
    ".....odbbbbb",
    "......oddbbb",
    "..v....ooddd",
    ".........ooo",
    "............",
    "............",
    "............",
    "............",
    "............"
  ],
  fairy: [
    ".......o....",
    "........o...",
    "........o...",
    ".......ooooo",
    ".vv..oolllll",
    "vvvy.olllbby",
    "vvvvyolbbbby",
    "vvvvvobbbbbb",
    ".vvvvobbeeeb",
    "..vvvobbeeeb",
    ".vvvvobbeeeb",
    "vvvvyobpbbbm",
    ".vvv.obbbbbb",
    "..v..odbbbbb",
    "......oddbbb",
    ".v.....ooddd",
    ".........ooo",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............",
    "............"
  ],
  slime: [
    "............",
    "............",
    "........y.y.",
    "........yyyy",
    "........yyyy",
    "............",
    ".......ooooo",
    ".....oolllll",
    "....olllbbbb",
    "..v.ollbbbbb",
    "...olbbbbbbb",
    "..oobbbbbbbb",
    "..obbbeeebbb",
    "..obbbeeebbb",
    "..obbbeeebbb",
    "..obbpbbbbbm",
    ".v.odbbbbbbb",
    "..oddbbbbbbb",
    "...ooooooooo",
    "............",
    "............",
    "............",
    "............",
    "............"
  ],
  cat: [
    "............",
    "..oo........",
    ".osso.......",
    ".osbso..v...",
    ".osbbso.....",
    ".osbbbsooooo",
    "..osbbblllly",
    "..olllbbbbby",
    "..olbbbbbbbb",
    "...obbeeebbb",
    "...obbeeebbb",
    "...obbeeebbb",
    "...obpbbbbbm",
    "...obbbbbbbb",
    "...odbbbbbbb",
    "...oddbbbbbb",
    "...ooobbbbbb",
    "...obboooooo",
    "....oo......",
    "............",
    "............",
    "............",
    "............",
    "............"
  ]
};
// 不對稱的部分（貓妖尾巴）[列, 欄, 字元]，套在鏡像後的完整圖上
const ADULT_EXTRA = { cat: [[14, 17, "o"], [13, 18, "o"], [12, 18, "o"], [11, 17, "o"], [13, 17, "b"], [12, 17, "s"]] };
const STAGE3_EXTRA = { cat: [[15, 20, "o"], [14, 21, "o"], [13, 22, "o"], [12, 22, "o"], [11, 21, "o"], [14, 20, "b"], [13, 21, "b"], [12, 21, "s"], [10, 21, "v"], [16, 20, "o"], [17, 21, "o"], [18, 22, "o"], [17, 22, "o"], [17, 20, "b"], [18, 21, "s"], [19, 22, "v"]] };
function mirrorHalf(half, extra) {
  const rows = half.map(h => (h + h.split('').reverse().join('').replace(/m/g, 'b')).split(''));
  (extra || []).forEach(([j, i, c]) => { if (rows[j] && i < rows[j].length) rows[j][i] = c; });
  return rows.map(r => r.join(''));
}
const SPR_ADULT = {}, SPR_STAGE3 = {};
Object.keys(ADULT_HALF).forEach(k => { SPR_ADULT[k] = mirrorHalf(ADULT_HALF[k], ADULT_EXTRA[k]); SPR_STAGE3[k] = mirrorHalf(STAGE3_HALF[k], STAGE3_EXTRA[k]); });

// 成體的個性特徵：依個性長出不同部位；誇張程度越高，長出越多（tier 0 / 1 / 2）
const FORM_NAME = {
  clingy: ['愛心胎記', '愛心胸章', '愛心光環'], prank: ['OK 繃', '吐舌頭', '小丑領'], genki: ['閃電紋', '火焰呆毛', '速度線'],
  curious: ['問號觸角', '放大鏡', '雙觸角'], scholar: ['圓眼鏡', '學士帽', '抱著書'], gentle: ['小葉子', '花冠', '圍巾'],
  chill: ['睡帽尖', '睡帽', '枕頭'], tsundere: ['生氣記號', '抱胸', '冒煙']
};

const PADX = 4, PADY = 5;

// 成體身形：依個性把身體拉寬、拉高、放大頭（誇張程度越高變形越多）
const _tplCache = {};
function adultTemplate(sp) {
  const f = sp.form || {}, k = (f.intensity == null ? 50 : f.intensity) / 100;
  const key = sp.species + '|' + f.type + '|' + Math.round(k * 20) + '|' + (sp.evo || 2);
  if (_tplCache[key]) return _tplCache[key];
  const src = ((sp.evo === 3 ? SPR_STAGE3 : SPR_ADULT)[sp.species]).map(r => r.split(''));
  const SH = src.length, SW = src[0].length;
  // 記下眼睛、嘴巴的位置，先填成身體再變形，最後放回去（避免眼睛被拉歪）
  const eyes = [], mouth = [];
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) {
    if (src[j][i] === 'e' && src[j][i - 1] !== 'e' && (!src[j - 1] || src[j - 1][i] !== 'e')) {
      let ew = 0, eh = 0; while (src[j][i + ew] === 'e') ew++; while (src[j + eh] && src[j + eh][i] === 'e') eh++;
      eyes.push([i, j, ew, eh]);
    }
    if (src[j][i] === 'm' && !mouth.length) mouth.push([i, j]);
  }
  for (let j = 0; j < SH; j++) for (let i = 0; i < SW; i++) if ('em'.includes(src[j][i])) src[j][i] = 'b';
  // 博學：兩眼往外各移 1 格，讓眼鏡的兩個鏡框分得開
  if (f.type === 'scholar' && eyes.length === 2 && eyes[0][2] < 3) { eyes.sort((p, q) => p[0] - q[0]); eyes[0][0] -= 1; eyes[1][0] += 1; }
  let sx = 1, sy = 1, headSx = 1;
  const t = f.type;
  if (t === 'clingy') { sx = 1 + 0.18 * k; sy = 1 - 0.08 * k; }
  if (t === 'chill') { sx = 1 + 0.3 * k; sy = 1 - 0.2 * k; }
  if (t === 'scholar') { sx = 1; sy = 1 + 0.2 * k; }          // 只拉高、不變窄，臉才放得下眼鏡
  if (t === 'gentle') { sx = 1 - 0.04 * k; sy = 1 + 0.12 * k; }
  if (t === 'genki') { sx = 1 - 0.1 * k; sy = 1 + 0.08 * k; }
  if (t === 'curious') { headSx = 1 + 0.3 * k; }
  const headEnd = eyes.length ? eyes[0][1] + 3 : SH / 2;
  const NH = Math.round(SH * sy), NW = Math.round(SW * sx * Math.max(1, headSx));
  const cxS = (SW - 1) / 2, cxN = (NW - 1) / 2;
  const out = [];
  for (let j = 0; j < NH; j++) {
    const sj = Math.min(SH - 1, Math.floor((j + 0.5) / sy));
    const rsx = sx * (sj < headEnd ? headSx : 1);
    const row = [];
    for (let i = 0; i < NW; i++) {
      const si = Math.round(cxS + (i - cxN) / rsx);
      row.push(si >= 0 && si < SW ? src[sj][si] : '.');
    }
    out.push(row);
  }
  // 以「格線座標」對稱地換算位置（cell i 佔 [i, i+1]）
  const mapX = (X, j) => NW / 2 + (X - SW / 2) * sx * (j < headEnd ? headSx : 1);
  eyes.forEach(([i, j, ew, eh]) => {
    // 以眼睛中心換算位置，眼睛本身維持原大小（不會被拉歪）
    const ti = Math.round(mapX(i + ew / 2, j) - ew / 2), tj = Math.round((j + eh / 2) * sy - eh / 2);
    for (let dy = 0; dy < eh; dy++) for (let dx = 0; dx < ew; dx++) if (out[tj + dy] && out[tj + dy][ti + dx] !== undefined) out[tj + dy][ti + dx] = 'e';
  });
  mouth.forEach(([i, j]) => { const tj = Math.round(j * sy); if (out[tj]) out[tj][Math.floor((NW - 1) / 2)] = 'm'; });
  return (_tplCache[key] = out.map(r => r.join('')));
}
function spriteDims(sp) {
  if (sp.stage !== 'adult') return [16, 16];
  const t = adultTemplate(sp); return [t[0].length, t.length];
}

// 依參數組出字元格（含四周留白，方便放頭飾和特徵）
function buildSpriteGrid(sp, closed) {
  const adult = sp.stage === 'adult';
  const tpl = adult ? adultTemplate(sp) : SPR[sp.species];
  const TW = tpl[0].length, GW = TW + PADX * 2;
  const blank = () => '.'.repeat(GW).split('');
  const grid = [...Array(PADY)].map(blank)
    .concat(tpl.map(r => ('.'.repeat(PADX) + r.padEnd(TW, '.').slice(0, TW) + '.'.repeat(PADX)).split('')))
    .concat([blank(), blank()]);
  const H = grid.length, isBody = c => 'bld'.includes(c);
  const at = (i, j) => (grid[j] && grid[j][i]) || '.';
  const put = (i, j, c, onlyEmpty) => { if (grid[j] && i >= 0 && i < GW && (!onlyEmpty || grid[j][i] === '.')) grid[j][i] = c; };
  // 嘴巴錨點
  let mx = -1, my = -1;
  for (let j = 0; j < H; j++) for (let i = 0; i < GW; i++) if (grid[j][i] === 'm') { if (mx < 0) { mx = i; my = j; } grid[j][i] = 'b'; }
  // 花紋
  let top = H, bot = 0, left = GW, right = 0;
  for (let j = 0; j < H; j++) for (let i = 0; i < GW; i++) if (isBody(grid[j][i])) { top = Math.min(top, j); bot = Math.max(bot, j); left = Math.min(left, i); right = Math.max(right, i); }
  const cy = (top + bot) / 2, cx = (left + right) / 2;
  for (let j = 0; j < H; j++) for (let i = 0; i < GW; i++) {
    if (grid[j][i] !== 'b') continue;
    const pt = sp.pattern;
    if (pt === 'spots' && hashInt(i * 31 + j * 17 + sp.seed) % 6 === 0) grid[j][i] = 's';
    if (pt === 'stripes' && (j - top) % 3 === 2 && j > top + 1) grid[j][i] = 's';
    if (pt === 'belly' && ((i - cx) ** 2 / 10 + (j - (cy + 2)) ** 2 / 5) < 1) grid[j][i] = 'l';
    if (pt === 'tips' && j >= bot - 2) grid[j][i] = 's';
  }
  // 眼睛
  const eyeTL = [];
  for (let j = 1; j < H; j++) for (let i = 1; i < GW; i++) if (grid[j][i] === 'e' && grid[j][i - 1] !== 'e' && grid[j - 1][i] !== 'e') eyeTL.push([i, j]);
  if (sp.pattern === 'patch' && eyeTL.length) {
    const [ex, ey] = eyeTL[0];
    for (let j = ey - 1; j <= ey + 2; j++) for (let i = ex - 1; i <= ex + 2; i++) if (isBody(at(i, j))) grid[j][i] = 's';
  }
  const EYE2 = {
    round: ['wk', 'kk'], slit: ['bb', 'kk'], happy: ['kk', 'bb'], sparkle: ['wk', 'kw'], big: ['kk', 'wk', 'ka'], dot: ['bb', 'kb']
  };
  const EYE3 = {
    round: ['wkk', 'kkk', 'kkk'], slit: ['bbb', 'kkk', 'bbb'], happy: ['bkb', 'kbk', 'bbb'],
    sparkle: ['wkk', 'kkk', 'kkw'], big: ['kkk', 'wkk', 'kkk', 'kka'], dot: ['bbb', 'wkb', 'kkb']
  };
  eyeTL.forEach(([ex, ey]) => {
    let ew = 0; while (at(ex + ew, ey) === 'e') ew++;
    const E = closed ? 'slit' : sp.eye;
    const pat = (ew >= 3 ? EYE3 : EYE2)[E] || (ew >= 3 ? EYE3 : EYE2).round;
    const up = pat.length > ew ? 1 : 0;     // 大眼往上多一列
    pat.forEach((row, dy) => { for (let dx = 0; dx < row.length; dx++) put(ex + dx, ey + dy - up, row[dx]); });
  });
  const MO = {
    dot: [[0, 0, 'm']], smile: [[-1, 0, 'm'], [0, 1, 'm'], [1, 1, 'm'], [2, 0, 'm']],
    cat: [[-1, 0, 'm'], [0, 1, 'm'], [1, 0, 'm'], [2, 1, 'm'], [3, 0, 'm']],
    fang: [[-1, 0, 'm'], [0, 0, 'm'], [1, 0, 'm'], [2, 0, 'm'], [0, 1, 'w']],
    open: [[0, 0, 'm'], [1, 0, 'm'], [0, 1, 'p'], [1, 1, 'p']]
  };
  if (mx >= 0) (MO[sp.mouth] || MO.dot).forEach(([dx, dy, c]) => { if ('bldsp'.includes(at(mx + dx, my + dy))) put(mx + dx, my + dy, c); });
  // 頭頂位置
  let ty = -1;
  for (let j = 0; j < H && ty < 0; j++) if (grid[j].some(c => c === 'o')) ty = j;
  let tx0 = GW, tx1 = 0; for (let i = 0; i < GW; i++) if (grid[ty][i] === 'o') { tx0 = Math.min(tx0, i); tx1 = Math.max(tx1, i); }
  const headC = Math.round((tx0 + tx1) / 2);
  const stamp = (map, ox, oy, onlyEmpty) => map.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') put(ox + i, oy + j, r[i], onlyEmpty); });
  // 頭飾（頭頂右側）
  if (sp.acc !== 'none') {
    const A = ACC_MAP[sp.acc];
    if (sp.acc === 'hat') stamp(A, headC - 2, ty - A.length + 1); else stamp(A, tx1 - 1, ty - A.length + 1);
  }
  // 成體身形加料：元氣長尖刺、搞怪長一支歪角、傲嬌長尖耳
  if (adult && sp.form) {
    const t = sp.form.type, tier = sp.form.tier || 0;
    const spike = (x, hgt) => { for (let d = 1; d <= hgt; d++) { const w = hgt - d; for (let i = x - w; i <= x + w; i++) put(i, ty - d + 1, d === hgt || i === x - w || i === x + w ? 'o' : 'b'); } };
    if (t === 'genki') { const n = 1 + tier; for (let q = 0; q < n; q++) spike(Math.round(tx0 + (q + 1) * (tx1 - tx0) / (n + 1)), 2 + tier); }
    if (t === 'prank') { const x = tx0 + 1; for (let d = 1; d <= 3 + tier; d++) { put(x - Math.floor(d / 2), ty - d + 1, 'q'); } }
    if (t === 'tsundere') { spike(tx0 + 1, 2 + tier); spike(tx1 - 1, 2 + tier); }
    for (let j = 0; j < H && ty >= 0; j++) if (grid[j].some(c => c === 'o')) { ty = j; break; }
  }
  // 成體個性特徵
  if (adult && sp.form) {
    const feats = [[sp.form.type, sp.form.tier]];
    if (sp.form.secondary) feats.push([sp.form.secondary, 0]);
    const [lx, ly] = eyeTL[0] || [cx - 3, cy], [rx] = eyeTL[1] || [cx + 2, cy];
    const by = Math.round(cy + 3);
    feats.forEach(([t, tier]) => {
      const T = k => tier >= k;
      if (t === 'clingy') {
        stamp(["h.h", "hhh", ".h."], lx - 3, ly + 3);
        if (T(1)) stamp([".o.o.", "ohoho", "ohhho", ".oho.", "..o.."], Math.round(cx) - 2, by);
        if (T(2)) { stamp(["h.h", ".h."], 1, ty - 1, true); stamp(["h.h", ".h."], GW - 4, ty + 1, true); }
      }
      if (t === 'prank') {
        stamp(["w.w", ".w.", "w.w"], rx + 2, ly + 2);
        if (T(1) && mx >= 0) { put(mx, my + 1, 'p'); put(mx + 1, my + 1, 'p'); put(mx, my + 2, 'p'); }
        if (T(2)) stamp(["qyqyqyqyq", ".q.q.q.q."], Math.round(cx) - 4, by + 1);
      }
      if (t === 'genki') {
        stamp(["..y", ".y.", "yyy", ".y.", "y.."], Math.round(cx) + 2, by - 1);
        if (T(1)) stamp([".q.q", "qqq.", ".qq."], headC - 1, ty - 2);
        if (T(2)) { stamp(["ww..", "....", "www.", "....", "ww.."], 0, by - 2, true); }
      }
      if (t === 'curious') {
        stamp([".yy", "..y", ".y.", ".o.", ".o."], headC - 1, ty - 5);
        if (T(1)) stamp([".ooo.", "owwwo", "owawo", "owwwo", ".ooo.", "....o", ".....o"].map(r => r.slice(0, 5)), GW - 6, by - 1, true);
        if (T(2)) stamp([".yy", "..y", ".y.", ".o."], headC - 5, ty - 4);
      }
      if (t === 'scholar') {
        const gy = sp.eye === 'big' ? -2 : -1;
        // 每隻眼睛一個鏡框（眼睛已在身形階段往外移），中間用鼻橋連起來
        const lens = [], E = eyeTL.slice().sort((p, q) => p[0] - q[0]);
        // 先算好兩個鏡框的範圍；太近就從中間切開，保證中間至少空 2 格
        const box = E.map(([ex, ey]) => { let ew = 0; while ('wkab'.includes(at(ex + ew, ey)) && ew < 3) ew++; ew = Math.max(2, ew); return { x0: ex - 1, x1: ex + ew, ey, eh: ew }; });
        if (box.length === 2 && box[0].x1 >= box[1].x0 - 2) {
          const mid = (E[0][0] + 1 + E[1][0]) / 2;
          box[0].x1 = Math.min(box[0].x1, Math.floor(mid) - 1); box[1].x0 = Math.max(box[1].x0, Math.ceil(mid) + 1);
          if (box[0].x1 <= box[0].x0 + 1) box[0].x0 = box[0].x1 - 3;
          if (box[1].x0 >= box[1].x1 - 1) box[1].x1 = box[1].x0 + 3;
        }
        box.forEach(({ x0, x1, ey, eh }) => {
          const y0 = ey + gy, y1 = ey + eh;
          for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
            const edge = x === x0 || x === x1 || y === y0 || y === y1, corner = (x === x0 || x === x1) && (y === y0 || y === y1);
            if (edge && !corner && !'wekap'.includes(at(x, y))) put(x, y, 'G');   // 金色細框，跟黑眼睛分得開
          }
          lens.push([x0, x1]);
        });
        if (lens.length === 2) for (let i = lens[0][1] + 1; i < lens[1][0]; i++) put(i, E[0][1], 'G');
        if (T(1)) stamp(["kkkkkkk", "..kkk.y", "..kkk.y"], headC - 3, ty - 2);
        if (T(2)) stamp(["rrrrr", "rwwwr", "rwwwr", "rrrrr"], Math.round(cx) - 2, by + 1);
      }
      if (t === 'gentle') {
        stamp([".g", "gg"], headC + 1, ty - 1);
        if (T(1)) stamp(["f.y.f.y.f", "ggggggggg"], headC - 4, ty - 1);
        if (T(2)) stamp(["qqqqqqqqq", "qq.....qq", ".......qq"], Math.round(cx) - 4, my + 2);
      }
      if (t === 'chill') {
        stamp(["....w", "...q.", "..q.."], headC + 1, ty - 3);
        if (T(1)) stamp(["....w", "...qq", "..qqq", ".qqqq", "wwwwww"], headC - 3, ty - 4);
        if (T(2)) stamp(["wwwwwwwwwwwwww", "wllllllllllllw"], Math.round(cx) - 7, bot + 1);
      }
      if (t === 'tsundere') {
        stamp(["r.r", ".r.", "r.r"], tx1 - 1, ty + 1);
        if (T(1)) stamp(["ddddddd", ".ddddd."], Math.round(cx) - 3, by + 1);
        if (T(2)) { stamp(["w.", ".w", "w."], tx0 - 2, ty - 2, true); stamp([".w", "w.", ".w"], tx1 + 1, ty - 2, true); }
      }
    });
  }
  // 第三階段：額頭多一顆寶石
  // 自動描邊：翅膀、光環、尾巴旁的空格補上外框
  if (adult) {
    const need = c => c === 't';
    const add = [];
    for (let j = 0; j < H; j++) for (let i = 0; i < GW; i++) if (grid[j][i] === '.' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => need(at(i + dx, j + dy)))) add.push([i, j]);
    add.forEach(([i, j]) => grid[j][i] = 'o');
  }
  return grid;
}

function spritePalette(sp) {
  const h = sp.hue;
  const formCol = { clingy: color(255, 120, 160), prank: color(150, 110, 230), genki: color(255, 140, 50), curious: color(90, 200, 220), scholar: color(60, 60, 90), gentle: color(130, 200, 150), chill: color(120, 130, 220), tsundere: color(230, 80, 90) };
  return {
    o: hsbCol(h + 10, 70, 38), b: hsbCol(h, 45, 95), l: hsbCol(h - 8, 18, 100), d: hsbCol(h + 12, 60, 75),
    p: color(255, 150, 175), m: color(60, 30, 60), y: color(245, 197, 66), r: color(214, 58, 70),
    w: color(250, 250, 255), a: hsbCol(h + 150, 40, 100), t: hsbCol(h + 12, 60, 75),
    s: hsbCol(sp.hue2, 50, 88), f: hsbCol(sp.hue2 + 20, 55, 100), g: color(96, 200, 110),
    v: color(225, 242, 255, 175),
    h: color(255, 90, 140), k: color(40, 36, 60), G: color(196, 132, 40), q: sp.form ? formCol[sp.form.type] : color(255, 140, 50)
  };
}

// 在 graphics g 上畫瞳靈；(x,y) 為本體左上角，s 為像素大小
function drawSpirit(g, sp, x, y, s, opts = {}) {
  const grid = buildSpriteGrid(sp, opts.closed);
  const P = spritePalette(sp);
  const [tw, th] = spriteDims(sp);
  g.noStroke();
  if (!opts.noShadow) { g.fill(0, 0, 0, 60); g.rect(x + Math.round(tw * 0.2) * s, y + (th - 1) * s + (opts.shadowDy || 0), Math.round(tw * 0.6) * s, s); }
  const ox = x - PADX * s, oy = y - PADY * s + (opts.dy || 0);
  // 第三階段：身體外圍一圈微光
  if (sp.evo === 3) {
    const a = 70 + 40 * Math.sin(frameCount * 0.08);
    g.fill(255, 240, 180, a);
    for (let j = 0; j < grid.length; j++) for (let i = 0; i < grid[j].length; i++) if (grid[j][i] !== '.') { g.rect(ox + (i - 1) * s, oy + j * s, s * 3, s); g.rect(ox + i * s, oy + (j - 1) * s, s, s * 3); }
  }
  for (let j = 0; j < grid.length; j++) for (let i = 0; i < grid[j].length; i++) {
    const ch = grid[j][i]; if (ch === '.') continue;
    let c = P[ch] || P.b;
    if (ch === 'w' && sp.species === 'fairy' && sp.stage !== 'adult' && !(j > PADY + 4 && i > PADX + 3 && i < PADX + 12)) c = color(200, 240, 255, 170);
    if (opts.glow && 'bl'.includes(ch)) c = lerpColor(c, color(255, 245, 190), 0.45);
    g.fill(c); g.rect(ox + i * s, oy + j * s, s, s);
  }
  if (sp.rare) {
    g.fill(245, 197, 66);
    const t = frameCount * 0.08;
    [[-2, 2], [tw, 4], [-1, th - 4], [tw + 1, th - 5], [tw / 2, -4]].forEach(([i, j], k) => {
      if (Math.sin(t + k * 1.7) < 0) return;
      const px = x + i * s, py = y + j * s;
      g.rect(px, py - s, s, 3 * s); g.rect(px - s, py, 3 * s, s);
    });
  }
}

// ---------------- 家具 ----------------
const FURN = {
  bed: { name: '小床', price: 40, map: ["oooooooooooooo", "owwwwwwbbbbbbo", "owwwwwwbbbbbbo", "oooooooooooooo", "oddddddddddddo", "o.o........o.o"] },
  plant: { name: '盆栽', price: 15, map: ["..gg.gg..", "...ggg...", ".gggggg..", "..ggggg..", "...ggg...", "..ooooo..", "..ottto..", "..ottto..", "...ooo..."] },
  lamp: { name: '檯燈', price: 20, map: ["..ooooo..", ".oyyyyyo.", "oyyyyyyyo", "ooooooooo", "....o....", "....o....", "....o....", "..ooooo.."] },
  rug: { name: '地毯', price: 25, map: ["..ooooooooooo..", ".oppppppppppppo", "oppwppwppwppwpo", ".oppppppppppppo", "..ooooooooooo.."] },
  frame: { name: '掛畫', price: 18, map: ["ooooooooo", "oyyyyyyyo", "oyaaaaayo", "oyaagaayo", "oyggggayo", "oyyyyyyyo", "ooooooooo"] },
  shelf: { name: '書櫃', price: 60, map: ["oooooooooo", "otttttttto", "obrybgrayo", "oooooooooo", "oyagbrtyao", "oooooooooo", "o........o"] }
};
function furnPal() {
  return { o: color(54, 36, 40), w: color(250, 246, 240), b: color(90, 121, 181), d: color(150, 100, 70), g: color(92, 190, 110), t: color(170, 110, 70), y: color(245, 197, 66), p: color(255, 140, 170), a: color(175, 195, 230), r: color(220, 80, 80) };
}
function drawFurn(g, key, x, y, s) {
  const P = furnPal(); g.noStroke();
  FURN[key].map.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.') continue; g.fill(P[ch] || P.o); g.rect(x + i * s, y + j * s, s, s); } });
}
function furnSize(key) { const m = FURN[key].map; return [m[0].length, m.length]; }

function drawIcon(g, rows, pal, x, y, s) {
  g.noStroke();
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === '.') continue; g.fill(pal[ch]); g.rect(x + i * s, y + j * s, s, s); } });
}
const ICON_COIN = ["..oooo..", ".oyyyyo.", "oyywyyyo", "oyywyyyo", "oyyyyyyo", ".oyyyyo.", "..oooo.."];
const ICON_HEART = [".oo.oo.", "oppoppo", "oppppppo", ".oppppo", "..oppo.", "...oo.."];
const ICON_BOLT = ["...oo", "..oyo", ".oyo.", "oyyyo", ".oyo.", "oyo..", "oo..."];
const ICON_STAR = ["...o...", "..oyo..", "ooyyyoo", "oyyyyyo", ".oyyyo.", "oyo.oyo", "oo...oo"];
const ICON_BOOK = ["ooooo.ooooo", "owwwwowwwwo", "owaawowaawo", "owwwwowwwwo", "owaawowaawo", "owwwwowwwwo", "rrrrrorrrrr", "ooooooooooo"];
const ICON_BOOK2 = ["ooooo......", "owwwwo.....", "owaawoooooo", "owwwwowwwwo", "owaawowaawo", "owwwwowwwwo", "rrrrrorrrrr", "ooooooooooo"];
const ICON_EGG = ["....oooo....", "...owwwwo...", "..owwwwwwo..", ".owwbwwwwwo.", ".owwwwwwbwo.", "owwwwwwwwwwo", "owbwwwwwwwwo", "owwwwwwbwwwo", "owwwwwwwwwwo", ".owwwbwwwwo.", ".owwwwwwwwo.", "..oowwwwoo..", "....oooo...."];

// 範例眼睛照片（沒有照片也能測試）
function makeSampleEye(w, h, irisHue) {
  const g = createGraphics(w, h); g.pixelDensity(1);
  g.colorMode(HSB, 360, 100, 100, 1);
  const cx = w / 2, cy = h / 2, ew = w * 0.8, eh = ew * 0.36;
  g.background(24, 30, 80);
  const sk = g.drawingContext.createRadialGradient(cx, cy, 10, cx, cy, w * 0.7);
  sk.addColorStop(0, g.color(24, 30, 88).toString()); sk.addColorStop(1, g.color(20, 42, 58).toString());
  g.drawingContext.fillStyle = sk; g.noStroke(); g.rect(0, 0, w, h);
  g.push(); g.translate(cx, cy);
  const shape = () => { g.beginShape(); g.vertex(-ew / 2, eh * 0.15); g.bezierVertex(-ew * 0.25, -eh * 1.0, ew * 0.22, -eh * 1.05, ew / 2, eh * 0.05);
    g.bezierVertex(ew * 0.25, eh * 0.95, -ew * 0.25, eh * 0.95, -ew / 2, eh * 0.15); g.endShape(g.CLOSE); };
  g.fill(30, 8, 92); shape();
  g.drawingContext.save(); shape(); g.drawingContext.clip();
  const ir = eh * 0.92;
  const gr = g.drawingContext.createRadialGradient(0, 0, ir * 0.1, 0, 0, ir);
  gr.addColorStop(0, g.color(irisHue + 6, 55, 44).toString()); gr.addColorStop(0.7, g.color(irisHue, 70, 28).toString()); gr.addColorStop(1, g.color(irisHue - 5, 70, 11).toString());
  g.drawingContext.fillStyle = gr; g.ellipse(0, 0, ir * 2);
  g.stroke(irisHue - 10, 30, 70, 0.35); g.strokeWeight(1.2); g.randomSeed(4);
  for (let i = 0; i < 70; i++) { const a = g.random(g.TWO_PI); g.line(Math.cos(a) * ir * 0.4, Math.sin(a) * ir * 0.4, Math.cos(a) * ir * 0.95, Math.sin(a) * ir * 0.95); }
  g.noStroke(); g.fill(0, 0, 4); g.ellipse(0, 0, ir * 0.72);
  g.fill(0, 0, 100, 0.9); g.ellipse(-ir * 0.3, -ir * 0.32, ir * 0.22);
  g.fill(0, 0, 0, 0.2); g.ellipse(0, -eh * 0.95, ew * 1.1, eh * 0.8);
  g.drawingContext.restore();
  g.noFill(); g.stroke(15, 40, 12); g.strokeWeight(ew * 0.014);
  g.bezier(-ew / 2, eh * 0.15, -ew * 0.25, -eh * 1.0, ew * 0.22, -eh * 1.05, ew / 2, eh * 0.05);
  g.strokeWeight(ew * 0.006);
  for (let i = 0; i <= 12; i++) { const u = 0.1 + i * 0.066; const px = g.bezierPoint(-ew / 2, -ew * 0.25, ew * 0.22, ew / 2, u), py = g.bezierPoint(eh * 0.15, -eh * 1.0, -eh * 1.05, eh * 0.05, u); const a = -2.3 + u * 1.6; g.line(px, py, px + Math.cos(a) * ew * 0.07, py + Math.sin(a) * ew * 0.07); }
  g.pop();
  const img = g.get(); g.remove();
  return img;
}
