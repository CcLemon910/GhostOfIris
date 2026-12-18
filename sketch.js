// =====================================================
//  瞳靈 Iris Familiar — 期中 DEMO
//  p5.js + ml5.js FaceMesh
//  流程：開始 → 上傳眼睛照片 → 點 3 個校正點 → 分析 → 孵化 → 房間
//  房間：點瞳靈摸摸賺金幣、玩接星星、餵食、商店買家具拖曳布置
//        開啟攝影機後眨眼會幫瞳靈補體力（沒有鏡頭時按 B 模擬眨眼）
//        按 S 存下房間截圖
// =====================================================

const W = 1280, H = 720;
const LW = 320, LH = 180, PX = 4, WALL_H = 112, PET_Y = 100, FLOOR_Y = 150, FS = 3;   // 房間像素圖層：320x180，放大 4 倍
const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
const C = {};   // 顏色在 setup 裡建立

let scene = 'start';
let btns = [];
let fileInput;
let photo = null, photoRect = null, points = [];
let feats = null, sp = null;
let roomImg = null, layer;
let stamina = 6, coins = 20;
const MAX_STAMINA = 10;
let furniture = [];           // {key, x, y}（房間像素座標）
let dragging = null, dragOff = [0, 0];
let shopOpen = false;
let particles = [];
let toast = { text: '', t: 0 };
let pet = { x: 136, tx: 136, face: 1, happy: 0, glow: 0, jump: 0, nextMove: 0 };
let pushTask = null;   // 瞳靈要去推的家具 { f, dir, left }
let hatchT = 0;
let game = null;
// 養成 / 個性
const RENAME_COST = 30;
let stage = 'baby', pers = null, renameCount = 0;
let care = { love: 0, vigor: 0, wisdom: 0 };   // 親密 / 活力 / 智慧
let reading = null;                            // 看書中
let floats = [];
let babySnapshot = null;                       // 長大前的樣子（長大畫面用）                               // 飄出來的 +數值 文字
function growth() { return care.love + care.vigor + care.wisdom; }
let stats = null;
let modal = null;            // 'name' | 'grow' | null
let nameInput = null;
let bubble = { text: '', t: 0 };
let lastInteract = 0, lastPetClick = 0, nextTalk = 0, napping = 0;
function newStats() { return { pets: 0, feeds: 0, plays: 0, stars: 0, blinks: 0, drags: 0, buys: 0, ignoredSec: 0, sleepSec: 0, rapid: 0 }; }
function petScale() { return 3; }
function petDims() { const [w, h] = spriteDims(sp); return [w * petScale(), h * petScale()]; }
function petTop() { return FLOOR_Y - petDims()[1]; }

// webcam / FaceMesh
let video = null, faceMesh = null, faces = [], camOn = false, camStatus = '';
let ear = 0, earBase = 0, eyeClosed = false, lastBlink = 0, blinkCount = 0;
let earHist = [], blinkRatio = 0.8;   // 眨眼門檻：低於「張開基準 × 0.8」就算閉眼；按 [ ] 調整

// 預設的展示瞳靈（開始畫面用）
const DEMO_SP = { species: 'ghost', hue: 212, hue2: 30, eye: 'big', mouth: 'cat', pattern: 'tips', acc: 'flower', seed: 7, rare: false, name: '阿眠' };
const DEFAULT_NAME = '未命名瞳靈';

function setup() {
  const cnv = createCanvas(W, H);
  cnv.parent(document.querySelector('main'));
  pixelDensity(screenDensity());
  noSmooth();
  Object.assign(C, {
    ink: color('#22243F'), navy: color('#363A6B'), blue: color('#5A79B5'), light: color('#AFC3E6'),
    cream: color('#F3EEE2'), yellow: color('#F5C542'), pink: color('#F07AA0'), white: color(255), mint: color('#7FE0C8')
  });
  layer = createGraphics(LW, LH); layer.pixelDensity(1); layer.noSmooth();
  fileInput = createFileInput(handleFile); fileInput.id('fileInput'); fileInput.hide();
  textFont(FONT);
  fitCanvas();
}

// 依螢幕大小決定畫布解析度：畫面放大或高解析螢幕時不會糊
function screenDensity() {
  const fit = Math.min(windowWidth / W, windowHeight / H);
  return Math.max(1, Math.min(2, Math.ceil(fit * (window.devicePixelRatio || 1) - 0.05)));   // 最高 2 倍，避免太吃效能
}
function windowResized() { const d = screenDensity(); if (d !== pixelDensity()) pixelDensity(d); fitCanvas(); }
function fitCanvas() {
  const s = Math.min(windowWidth / W, windowHeight / H);
  const c = document.querySelector('canvas');
  c.style.width = (W * s) + 'px'; c.style.height = (H * s) + 'px';
}

function draw() {
  btns = [];
  cursor(ARROW);
  if (scene === 'start') drawStart();
  else if (scene === 'eyeselect') drawEyeSelect();
  else if (scene === 'upload') drawUpload();
  else if (scene === 'calib') drawCalib();
  else if (scene === 'analyze') drawAnalyze();
  else if (scene === 'hatch') drawHatch();
  else if (scene === 'room') drawRoom();
  else if (scene === 'game') drawGame();
  else if (scene === 'gamemenu') drawGameMenu();
  else if (scene === 'td') drawTD();
  else if (scene === 'album') drawAlbum();
  else if (scene === 'team') drawTeam();
  else if (scene === 'levels') drawLevels();
  else if (scene === 'dungeon') drawDungeon();
  else if (scene === 'expedition') drawExpedition();
  else if (scene === 'stare') drawStare();
  else if (scene === 'account') drawAccount();
  else if (scene === 'friends') drawFriends();
  else if (scene === 'pvp') drawPvp();
  if (scene !== 'account' && scene !== 'friends' && typeof hideAccInput === 'function') hideAccInput();
  if (!modal) drawNetOverlay();
  if (!modal) drawToast();
  if (frameCount % 180 === 0 && (scene === 'room')) saveState();
}

// =====================================================
//  UI 小工具
// =====================================================
function T(s, x, y, size, col, al = LEFT, bold = false) {
  noStroke(); fill(col); textFont(FONT); textSize(size); textStyle(bold ? BOLD : NORMAL);
  textAlign(al, BASELINE); text(s, x, y);
}
function pbox(x, y, w, h, f, border = C.ink, sh = 6) {
  noStroke(); fill(0, 0, 0, 70); rect(x + sh, y + sh, w, h);
  fill(border); rect(x, y, w, h); fill(f); rect(x + 4, y + 4, w - 8, h - 8);
}
function button(label, x, y, w, h, onClick, opts = {}) {
  const hover = mouseX > x && mouseX < x + w && mouseY > y && mouseY < y + h && !opts.disabled;
  const f = opts.disabled ? color(150, 150, 165) : (hover ? (opts.hoverCol || C.yellow) : (opts.col || C.light));
  pbox(x, y + (hover ? 2 : 0), w, h, f, C.ink, hover ? 3 : 5);
  T(label, x + w / 2, y + h / 2 + (opts.size || 22) * 0.36 + (hover ? 2 : 0), opts.size || 22, C.ink, CENTER, true);
  if (hover) cursor(HAND);
  btns.push({ x, y, w, h, onClick, disabled: opts.disabled });
}
function say(text, frames = 150) { toast.text = text; toast.t = frames; }
function drawToast() {
  if (toast.t <= 0) return;
  toast.t--;
  textSize(22); textStyle(BOLD);
  const tw = textWidth(toast.text) + 60;
  pbox(W / 2 - tw / 2, 96, tw, 58, C.cream);
  T(toast.text, W / 2, 134, 22, C.ink, CENTER, true);
}
function bgStars(col) {
  background(col);
  randomSeed(3); noStroke();
  for (let i = 0; i < 90; i++) {
    const x = random(W), y = random(H), s = random([4, 4, 8]);
    const tw = (sin(frameCount * 0.03 + i) + 1) / 2;
    fill(243, 238, 226, 40 + tw * 120); rect(Math.floor(x / 4) * 4, Math.floor(y / 4) * 4, s, s);
  }
}
// 把小圖用 nearest-neighbor 放大畫到主畫布
function blitSpirit(spr, cx, cy, s, opts = {}) {
  const [tw, th] = spriteDims(spr), gw = tw + 2 * PADX, gh = th + PADY + 4;
  const g = createGraphics(gw, gh); g.pixelDensity(1); g.noSmooth(); g.clear();
  drawSpirit(g, spr, PADX, PADY, 1, opts);
  // (cx, cy) 對準身體中心
  noSmooth(); image(g, cx - (PADX + tw / 2) * s, cy - (PADY + th / 2) * s, gw * s, gh * s);
  g.remove();
}
let audioCtx = null;
function beep(freq = 660, dur = 0.08, type = 'square', vol = 0.05) {
  if (typeof soundOn !== 'undefined' && !soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.value = freq; g.gain.value = vol;
    o.connect(g); g.connect(audioCtx.destination);
    o.start(); g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur); o.stop(audioCtx.currentTime + dur);
  } catch (e) { }
}

// =====================================================
//  1. 開始畫面
// =====================================================
// =====================================================
//  2. 上傳照片
// =====================================================
function drawUpload() {
  bgStars(C.navy);
  T('瞳靈孵化所', 70, 90, 44, C.cream, LEFT, true);
  T(`STEP 1　上傳一張你的${EYE_SIDE_NAME[pendingEye] || '眼睛'}特寫照片`, 70, 132, 22, C.light);
  pbox(240, 190, 800, 380, C.cream);
  T(`請拍你的${EYE_SIDE_NAME[pendingEye] || '眼睛'}：光線充足、正面、只拍一隻眼睛`, W / 2, 270, 24, C.ink, CENTER, true);
  T('照片會變成瞳靈房間的牆面，也是瞳靈長相的依據', W / 2, 310, 20, C.navy, CENTER);
  button('選擇照片', W / 2 - 160, 360, 320, 70, () => fileInput.elt.click(), { size: 28, col: C.yellow, hoverCol: C.white });
  button('沒有照片？使用範例眼睛', W / 2 - 160, 460, 320, 56, () => {
    setPhoto(makeSampleEye(900, 600, 26));
  }, { size: 20 });
  button('← 換一隻眼睛', 70, 630, 200, 52, () => enterEyeSelect(), { size: 20 });
}
function handleFile(file) {
  if (file.type !== 'image') { say('請選擇圖片檔'); return; }
  loadImage(file.data, img => setPhoto(img), () => say('照片讀取失敗'));
}
function setPhoto(img) {
  // 縮到最長邊 900px，分析比較快
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  img.resize(Math.round(img.width * k), Math.round(img.height * k));
  img.loadPixels();
  photo = img; points = []; feats = null;
  const maxW = 760, maxH = 520;
  const s = Math.min(maxW / img.width, maxH / img.height);
  photoRect = { x: 70 + (maxW - img.width * s) / 2, y: 160 + (maxH - img.height * s) / 2, w: img.width * s, h: img.height * s, s };
  scene = 'calib'; beep(660);
}

// =====================================================
//  3. 點 3 個校正點
// =====================================================
const CALIB_LABEL = ['外眼角', '內眼角', '瞳孔中心'];
const CALIB_HINT = ['靠耳朵那一側的眼角', '靠鼻子那一側的眼角', '黑色瞳孔的正中間'];
function drawCalib() {
  bgStars(C.navy);
  T('瞳靈孵化所', 70, 90, 44, C.cream, LEFT, true);
  T('STEP 2　依序點選 3 個校正點', 70, 132, 22, C.light);
  drawPhotoWithPoints();
  // 右側說明
  pbox(880, 160, 330, 520, C.cream);
  T('校正點', 910, 210, 26, C.ink, LEFT, true);
  CALIB_LABEL.forEach((l, i) => {
    const y = 260 + i * 90, done = i < points.length, now = i === points.length;
    fill(done ? C.blue : now ? C.pink : color(200)); noStroke(); rect(910, y - 26, 36, 36);
    T(String(i + 1), 928, y, 22, C.white, CENTER, true);
    T(l, 962, y - 2, 22, C.ink, LEFT, true);
    T(CALIB_HINT[i], 962, y + 26, 16, C.navy);
  });
  if (points.length > 0) button('重新點選', 910, 540, 270, 50, () => { points = []; }, { size: 20 });
  button('換一張照片', 910, 605, 270, 50, () => { scene = 'upload'; }, { size: 20 });
  if (points.length < 3 && insidePhoto(mouseX, mouseY)) cursor(CROSS);
}
function drawPhotoWithPoints() {
  const r = photoRect;
  pbox(r.x - 8, r.y - 8, r.w + 16, r.h + 16, C.cream);
  smooth(); image(photo, r.x, r.y, r.w, r.h); noSmooth();
  points.forEach((p, i) => {
    const x = r.x + p.x * r.s, y = r.y + p.y * r.s;
    stroke(C.pink); strokeWeight(4); noFill();
    line(x - 16, y, x + 16, y); line(x, y - 16, x, y + 16); rect(x - 8, y - 8, 16, 16);
    noStroke(); fill(C.pink); rect(x - 46, y + 18, 92, 30);
    T(CALIB_LABEL[i], x, y + 40, 16, C.white, CENTER, true);
  });
}
function insidePhoto(x, y) { const r = photoRect; return r && x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h; }

// =====================================================
//  4. 分析眼睛 → 瞳靈參數
// =====================================================
function px(x, y) {
  x = constrain(Math.round(x), 0, photo.width - 1); y = constrain(Math.round(y), 0, photo.height - 1);
  const i = 4 * (y * photo.width + x), d = photo.pixels;
  return [d[i], d[i + 1], d[i + 2]];
}
function bri([r, g, b]) { return 0.299 * r + 0.587 * g + 0.114 * b; }
function rgb2hsb(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; if (h < 0) h += 360; }
  return [h, mx === 0 ? 0 : d / mx * 100, mx * 100];
}
function avgRGB(list) { const s = [0, 0, 0]; list.forEach(c => { s[0] += c[0]; s[1] += c[1]; s[2] += c[2]; }); return s.map(v => v / Math.max(1, list.length)); }

function analyzeEye() {
  const [O, I, P] = points;
  const w = dist(O.x, O.y, I.x, I.y);
  const ux = (I.x - O.x) / w, uy = (I.y - O.y) / w;   // 眼睛軸向
  const vx = -uy, vy = ux;                              // 垂直方向
  const at = (d, e) => px(P.x + ux * d + vx * e, P.y + uy * d + vy * e);

  // 眼角角度：外眼角比內眼角高 → 上揚（正值）
  const tilt = degrees(Math.atan2(I.y - O.y, Math.abs(I.x - O.x)));

  // 沿眼睛軸向的亮度剖面 → 虹膜半徑、瞳孔半徑
  const prof = [];
  for (let d = 0; d <= 0.45 * w; d += 1) prof.push((bri(at(d, 0)) + bri(at(-d, 0))) / 2);
  const bmax = Math.max(...prof), bmin = Math.min(...prof.slice(0, Math.floor(prof.length * 0.3)));
  let r = 0.22 * w, pr = 0.08 * w;
  for (let d = Math.floor(0.08 * w); d < prof.length; d++) if (prof[d] > bmin + 0.6 * (bmax - bmin)) { r = d; break; }
  r = constrain(r, 0.12 * w, 0.4 * w);
  for (let d = 2; d < r; d++) if (prof[d] > bmin + 0.22 * (bmax - bmin)) { pr = d; break; }
  pr = constrain(pr, 0.2 * r, 0.75 * r);

  // 皮膚顏色：眼角外側
  const skinList = [];
  for (let k = 0; k < 6; k++) {
    skinList.push(px(O.x - ux * w * (0.1 + k * 0.02), O.y - uy * w * (0.1 + k * 0.02)));
    skinList.push(px(I.x + ux * w * (0.1 + k * 0.02), I.y + uy * w * (0.1 + k * 0.02)));
  }
  const skin = avgRGB(skinList);
  const cdist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

  // 上下眼瞼：從瞳孔往上/往下找到皮膚或睫毛線
  const lid = dir => {
    for (let e = 0.05 * w; e < 0.6 * w; e += 1) {
      const c = at(0, dir * e);
      if (e > r * 0.3 && (cdist(c, skin) < 45 || bri(c) < 28 && e > r * 0.9)) return e;
    }
    return 0.25 * w;
  };
  const up = lid(-1), down = lid(1);
  const ratio = constrain((up + down) / w, 0.15, 0.65);

  // 虹膜顏色與紋理（環狀取樣，略過反光）
  const iris = [], irisB = [];
  for (let a = 0; a < 360; a += 6) for (let k = 0.5; k <= 0.9; k += 0.1) {
    const e = Math.sin(radians(a)) * r * k;
    if (e < -up * 0.9 || e > down * 0.9) continue;
    const c = at(Math.cos(radians(a)) * r * k, e);
    const b = bri(c); if (b > 210) continue;
    iris.push(c); irisB.push(b);
  }
  const irisRGB = avgRGB(iris.length ? iris : [at(r * 0.7, 0)]);
  const [irisHue, irisSat, irisBri] = rgb2hsb(...irisRGB);
  const meanB = irisB.reduce((s, v) => s + v, 0) / Math.max(1, irisB.length);
  const texture = Math.sqrt(irisB.reduce((s, v) => s + (v - meanB) ** 2, 0) / Math.max(1, irisB.length)) / 255;

  // 睫毛濃密度：上眼瞼上方的深色像素比例
  let dark = 0, tot = 0;
  for (let d = -0.4 * w; d <= 0.4 * w; d += 3) for (let e = up; e < up + 0.12 * w; e += 2) { tot++; if (bri(at(d, -e)) < 60) dark++; }
  const lash = dark / Math.max(1, tot);

  // 整張照片亮度
  let sumB = 0, n = 0;
  for (let y = 0; y < photo.height; y += 12) for (let x = 0; x < photo.width; x += 12) { sumB += bri(px(x, y)); n++; }
  const photoBri = sumB / n / 255;
  const [skinHue] = rgb2hsb(...skin);

  feats = { tilt, ratio, irisHue, irisSat, irisBri, irisRatio: r / w, pupilRatio: pr / r, texture, lash, skinHue, photoBri, w, r, up, down };
  sp = featsToSpirit(feats);
  roomImg = makeRoomImage();
}

function featsToSpirit(f) {
  const tiltClass = f.tilt > 4 ? 'up' : f.tilt < -4 ? 'down' : 'flat';
  const round = f.ratio >= 0.36;
  const species = { up: round ? 'fairy' : 'demon', flat: round ? 'slime' : 'cat', down: round ? 'angel' : 'ghost' }[tiltClass];
  // 色相：大家的虹膜多在 5°–45° 的棕色區間 → 放大到整個色環
  let hue;
  if (f.irisHue <= 60) hue = map(constrain(f.irisHue, 5, 45), 5, 45, 0, 360) + map(f.irisBri, 0, 100, -25, 25);
  else hue = f.irisHue * 2;
  hue = ((hue % 360) + 360) % 360;
  const pick = (arr, v, lo, hi) => arr[constrain(Math.floor(map(v, lo, hi, 0, arr.length)), 0, arr.length - 1)];
  const seed = hashInt(Math.round(f.tilt * 10) * 7 + Math.round(f.ratio * 1000) * 13 + Math.round(f.irisHue * 10) * 17 + Math.round(f.texture * 1000) * 19 + Math.round(f.lash * 1000));
  const names = ['阿眠', '小瞳', '啾啾', '咪嚕', '布丁', '團子', '泡泡', '麻糬', '可可', '嘟嘟', '露露', '皮皮', '小丸', '芝麻'];
  return {
    species, hue,
    hue2: (map(constrain(f.skinHue, 0, 50), 0, 50, 0, 360) + 180) % 360,
    eye: pick(EYES, f.irisRatio, 0.14, 0.36),
    mouth: pick(MOUTHS, f.pupilRatio, 0.25, 0.65),
    pattern: pick(PATTERNS, f.texture, 0.02, 0.14),
    acc: pick(ACCS, f.lash, 0.03, 0.45),
    seed, rare: f.irisSat > 72 || seed % 23 === 0,
    name: DEFAULT_NAME,
    tiltClass, round
  };
}

// 照片 → 像素化房間牆面
function makeRoomImage() {
  const [O, I, P] = points;
  const w = feats.w;
  let cw = Math.min(photo.width, w * 2.6), ch = cw * WALL_H / LW;
  if (ch > photo.height) { ch = photo.height; cw = ch * LW / WALL_H; }
  const cx = constrain(P.x - cw / 2, 0, photo.width - cw), cy = constrain(P.y - ch / 2, 0, photo.height - ch);
  const img = photo.get(Math.round(cx), Math.round(cy), Math.round(cw), Math.round(ch));
  img.resize(LW / 2, WALL_H / 2);
  img.filter(POSTERIZE, 6);
  return img;
}

function drawAnalyze() {
  bgStars(C.navy);
  T('瞳靈孵化所', 70, 90, 44, C.cream, LEFT, true);
  T('STEP 3　眼睛分析完成', 70, 132, 22, C.light);
  drawPhotoWithPoints();
  pbox(870, 120, 370, 470, color('#454A80'));
  T('眼睛分析', 900, 168, 26, C.cream, LEFT, true);
  const f = feats;
  const rows = [
    ['眼角角度', `${f.tilt >= 0 ? '+' : ''}${f.tilt.toFixed(1)}° ${{ up: '上揚', flat: '平', down: '下垂' }[sp.tiltClass]}`],
    ['眼睛長寬比', `${f.ratio.toFixed(2)} ${sp.round ? '圓' : '細長'}`],
    ['虹膜色相', `${Math.round(f.irisHue)}° → ${Math.round(sp.hue)}°`],
    ['虹膜佔比', `${f.irisRatio.toFixed(2)} → ${EYE_NAME[sp.eye]}`],
    ['瞳孔比例', `${f.pupilRatio.toFixed(2)} → ${MOUTH_NAME[sp.mouth]}`],
    ['虹膜紋理', `${f.texture.toFixed(3)} → ${PATTERN_NAME[sp.pattern]}`],
    ['睫毛濃密度', `${f.lash.toFixed(2)} → ${ACC_NAME[sp.acc]}`],
    ['照片亮度', `${f.photoBri.toFixed(2)} → ${f.photoBri < 0.45 ? '夜晚' : '白天'}房間`]
  ];
  rows.forEach((r, i) => {
    const y = 210 + i * 34;
    T(r[0], 900, y, 17, C.light);
    T(r[1], 1210, y, 17, C.yellow, RIGHT, true);
  });
  noStroke(); fill(C.ink); rect(900, 488, 310, 3);
  T('物種判定', 900, 522, 17, C.light);
  T(SPECIES_NAME[sp.species], 900, 566, 40, C.white, LEFT, true);
  blitSpirit(sp, 1140, 535, 4, { noShadow: true, dy: Math.round(sin(frameCount * 0.08)) });
  button('孵化！', 990, 615, 250, 64, () => { scene = 'hatch'; hatchT = 0; beep(523); }, { size: 28, col: C.yellow, hoverCol: C.white });
  button('重新點選', 870, 625, 100, 46, () => { points = []; scene = 'calib'; }, { size: 16 });
}

// =====================================================
//  5. 孵化動畫
// =====================================================
function drawHatch() {
  bgStars(C.navy);
  hatchT++;
  const g = createGraphics(16, 16); g.pixelDensity(1); g.noSmooth(); g.clear();
  const cx = W / 2, cy = 360;
  if (hatchT < 120) {
    const wob = hatchT > 40 ? Math.round(sin(hatchT * 0.6) * 3) : 0;
    drawIcon(g, ICON_EGG, { o: C.ink, w: C.cream, b: hsbCol(sp.hue, 45, 90) }, 2, 1, 1);
    push(); translate(cx + wob * 4, cy); image(g, -112, -112, 224, 224); pop();
    if (hatchT % 30 === 0) beep(300 + hatchT * 3, 0.06);
    T('瞳靈正在孵化…', W / 2, 560, 28, C.cream, CENTER, true);
  } else {
    if (hatchT === 120) { beep(988, 0.15, 'triangle', 0.08); }
    const k = constrain((hatchT - 120) / 20, 0, 1);
    if (hatchT < 132) { fill(255, 255, 255, 255 * (1 - (hatchT - 120) / 12)); rect(0, 0, W, H); }
    blitSpirit(sp, cx, cy, 8 * k + 0.01, { noShadow: true, dy: Math.round(sin(frameCount * 0.08)) });
    T(`${SPECIES_NAME[sp.species]}・${sp.name} 誕生了！`, W / 2, 540, 40, C.yellow, CENTER, true);
    T(`${EYE_NAME[sp.eye]}・${MOUTH_NAME[sp.mouth]}・${PATTERN_NAME[sp.pattern]}${sp.acc !== 'none' ? '・' + ACC_NAME[sp.acc] : ''}${sp.rare ? '・稀有閃光' : ''}`, W / 2, 585, 22, C.light, CENTER);
    if (hatchT > 150) button('進入房間', W / 2 - 130, 620, 260, 64, () => { enterRoom(); }, { size: 26, col: C.yellow, hoverCol: C.white });
  }
  g.remove();
}
function enterRoom() {
  if (!hasAnySpirit()) coins = 20;                 // 金幣是整個帳號共用的
  activeEye = pendingEye || 'right'; sp.side = activeEye;
  scene = 'room'; pet.x = pet.tx = 136; stamina = 6; furniture = []; particles = []; floats = []; pushTask = null;
  stage = 'baby'; pers = null; renameCount = 0; stats = newStats(); reading = null;
  care = eyeStartCare(feats); lastInteract = millis();
  addAlbumCard(sp, 1, null, activeEye);
  openNaming();
  saveState();
}

// ---------- 取名 ----------
function openNaming() {
  modal = 'name';
  if (!nameInput) {
    nameInput = createInput('');
    nameInput.attribute('maxlength', '8');
    nameInput.attribute('placeholder', DEFAULT_NAME);
    nameInput.style('position', 'fixed'); nameInput.style('font-size', '28px'); nameInput.style('text-align', 'center');
    nameInput.style('border', '4px solid #22243F'); nameInput.style('background', '#FFFFFF'); nameInput.style('color', '#22243F');
    nameInput.style('font-family', FONT); nameInput.style('outline', 'none'); nameInput.style('padding', '6px');
    nameInput.elt.addEventListener('keydown', e => { if (e.key === 'Enter') confirmName(); e.stopPropagation(); });
  }
  nameInput.value(sp.name === DEFAULT_NAME ? '' : sp.name);
  nameInput.show(); placeNameInput();
  setTimeout(() => nameInput.elt.focus(), 50);
}
function placeNameInput() {
  if (!nameInput) return;
  const r = document.querySelector('canvas').getBoundingClientRect(), k = r.width / W;
  nameInput.position(r.left + (W / 2 - 220) * k, r.top + 300 * k);
  nameInput.style('width', (440 * k - 20) + 'px'); nameInput.style('height', (60 * k - 20) + 'px');
  nameInput.style('font-size', Math.round(28 * k) + 'px');
}
function confirmName() {
  const v = (nameInput.value() || '').trim() || DEFAULT_NAME;
  const changed = v !== sp.name;
  if (changed && renameCount > 0) {
    if (coins < RENAME_COST) { say(`改名需要 ${RENAME_COST} 金幣`); beep(200); return; }
    coins -= RENAME_COST;
  }
  if (changed) { sp.name = v; renameCount++; }
  nameInput.hide(); modal = null; beep(988); beep(1318, 0.12, 'triangle');
  showBubble(persLine(pers, 'pet'), 120);
  say(stage === 'baby' ? '好好照顧牠，你的養法會決定牠長大後的個性！' : `${sp.name}，好名字！`, 200);
  saveState();
}
function drawNamingModal() {
  fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
  pbox(W / 2 - 300, 150, 600, 360, C.cream);
  T('幫你的瞳靈取個名字吧', W / 2, 215, 32, C.ink, CENTER, true);
  T(renameCount === 0 ? '第一次取名免費！最多 8 個字' : `改名需要 ${RENAME_COST} 金幣（目前 ${coins}）`, W / 2, 260, 18, renameCount === 0 ? C.blue : color(180, 110, 20), CENTER, true);
  blitSpirit(sp, W / 2 - 240, 225, 3, { noShadow: true });
  T('不填就叫「' + DEFAULT_NAME + '」', W / 2, 400, 16, C.navy, CENTER);
  button('決定！', W / 2 - 110, 440, 220, 56, () => confirmName(), { size: 24, col: C.yellow, hoverCol: C.white });
  if (renameCount > 0) button('取消', W / 2 + 130, 440, 120, 56, () => { nameInput.hide(); modal = null; }, { size: 20 });
}

// ---------- 成長 ----------
const STAT_COL = () => ({ love: C.pink, vigor: C.yellow, wisdom: color('#7FB2FF') });
function addCare(stat, amount) {
  lastInteract = millis();
  if (modal) return;
  if (stat && amount && stage !== 'growing') {
    if (stage === 'baby') amount = Math.min(amount, GROW_NEED - growth());
    care[stat] += amount;
    floats.push({ text: `${STAT_NAME[stat]} +${Math.round(amount * 10) / 10}`, x: petCenter() * PX, y: (petTop() - pet.jump) * PX - 20, t: 70, col: STAT_COL()[stat] });
  }
  if (stage === 'baby' && growth() >= GROW_NEED - 1e-6) grow();
  else if (stage === 'adult' && nextGrowAt() && growth() >= nextGrowAt() - 1e-6) transform();
}
// 成長節點：100 長大、300 進化成第三階段，之後每 200 改變一次型態
const EVO3_AT = 300, FORM_STEP = 200;
function nextGrowAt() {
  if (stage === 'baby') return GROW_NEED;
  if ((sp.evo || 2) === 2) return EVO3_AT;
  return sp.nextFormAt || (EVO3_AT + FORM_STEP);
}
let growTitle = '';
async function transform() {
  const toEvo3 = (sp.evo || 2) === 2;
  stage = 'growing'; modal = 'grow'; reading = null;
  const mark = sp.careMark || { love: 0, vigor: 0, wisdom: 0 };
  const delta = { love: care.love - mark.love, vigor: care.vigor - mark.vigor, wisdom: care.wisdom - mark.wisdom };
  const local = computeAdult(delta, stats.ignoredSec, sp.seed + Math.round(growth()));
  pers = await finalizeAdult(local, sp.species, feats, delta);
  pers.sample = persLine(pers, 'idle');
  babySnapshot = JSON.parse(JSON.stringify(sp));
  sp.evo = 3;
  sp.form = { type: pers.type, tier: intensityTier(pers.intensity), intensity: pers.intensity, secondary: pers.secondary };
  sp.careMark = { ...care };
  sp.nextFormAt = (toEvo3 ? EVO3_AT : sp.nextFormAt || EVO3_AT + FORM_STEP) + FORM_STEP;
  growTitle = toEvo3 ? `${sp.name} 進化成第三階段！` : `${sp.name} 改變了型態！`;
  addAlbumCard(sp, 3, pers, activeEye);
  stage = 'adult'; beep(784); setTimeout(() => beep(1046), 120); setTimeout(() => beep(1568, 0.25, 'triangle'), 240);
  saveState();
}
function drawFloats() {
  floats = floats.filter(f => f.t > 0);
  floats.forEach(f => { f.t--; f.y -= 0.8; const a = constrain(f.t * 6, 0, 255);
    textSize(20); textStyle(BOLD); textAlign(CENTER, BASELINE);
    fill(34, 36, 63, a); text(f.text, f.x + 2, f.y + 2); fill(red(f.col), green(f.col), blue(f.col), a); text(f.text, f.x, f.y); });
}
async function grow() {
  if (stage !== 'baby') return;
  stage = 'growing'; modal = 'grow';
  reading = null;
  const local = computeAdult(care, stats.ignoredSec, sp.seed);
  pers = await finalizeAdult(local, sp.species, feats, care);
  pers.sample = persLine(pers, 'idle');
  babySnapshot = Object.assign({}, sp);
  sp.stage = 'adult'; sp.evo = 2; sp.careMark = { ...care };
  sp.form = { type: pers.type, tier: intensityTier(pers.intensity), intensity: pers.intensity, secondary: pers.secondary };
  growTitle = `${sp.name} 長大了！`;
  addAlbumCard(sp, 2, pers, activeEye);
  stage = 'adult'; beep(784); setTimeout(() => beep(1046), 120); setTimeout(() => beep(1318, 0.2, 'triangle'), 240);
  saveState();
}
function drawGrowModal() {
  fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
  pbox(W / 2 - 340, 110, 680, 500, C.cream);
  if (stage !== 'adult') { T('長大中…', W / 2, 360, 32, C.ink, CENTER, true); return; }
  T(growTitle || `${sp.name} 長大了！`, W / 2, 175, 36, C.ink, CENTER, true);
  if (babySnapshot) blitSpirit(babySnapshot, W / 2 - 280, 290, 3, { noShadow: true });
  T('→', W / 2 - 225, 300, 30, C.navy, CENTER, true);
  blitSpirit(sp, W / 2 - 135, 285, 4, { noShadow: true, dy: Math.round(sin(frameCount * 0.08)) });
  T('新特徵：' + FORM_NAME[pers.type][intensityTier(pers.intensity)] + '・已收進相簿', W / 2 - 205, 395, 15, C.blue, CENTER, true);
  drawTernary(W / 2 - 205, 490, 62, care, true);
  T('個性', W / 2 - 20, 250, 18, C.blue, LEFT, true);
  T(pers.title, W / 2 - 20, 295, 32, C.ink, LEFT, true);
  // 誇張程度量表
  T('誇張程度', W / 2 - 20, 340, 16, C.navy, LEFT, true);
  noStroke(); fill(C.ink); rect(W / 2 - 20, 350, 280, 24); fill(220, 214, 230); rect(W / 2 - 16, 354, 272, 16);
  fill(C.pink); rect(W / 2 - 16, 354, 272 * pers.intensity / 100, 16);
  T(String(pers.intensity), W / 2 + 268, 368, 18, C.ink, LEFT, true);
  textSize(18); textStyle(NORMAL); fill(C.ink); textAlign(LEFT, TOP); textWrap(CHAR); text(pers.description, W / 2 - 20, 392, 330, 90); textWrap(WORD);
  T('「' + (pers.sample || '') + '」', W / 2 + 145, 505, 18, C.blue, CENTER, true);
  button('繼續', W / 2 + 45, 530, 200, 56, () => { modal = null; showBubble(persLine(pers, 'pet'), 150); }, { size: 24, col: C.yellow, hoverCol: C.white });
}
// 三角形：親密（上）、活力（右下）、智慧（左下），點的位置＝三者占比
function drawTernary(cx, cy, R, c, labels) {
  const r = ratioOf(c), [px_, py_] = ratioPoint(r);
  const P = k => [cx + CORNER[k][0] * R, cy + CORNER[k][1] * R];
  stroke(C.ink); strokeWeight(3); fill(255, 255, 255, 160);
  triangle(...P('love'), ...P('vigor'), ...P('wisdom'));
  strokeWeight(1); stroke(34, 36, 63, 70);
  SECTORS.forEach(([, a]) => line(cx, cy, cx + Math.cos(a * Math.PI / 180) * R * 0.5, cy + Math.sin(a * Math.PI / 180) * R * 0.5));
  noFill(); circle(cx, cy, R * 0.3);
  noStroke(); fill(C.pink); circle(cx + px_ * R, cy + py_ * R, 14);
  if (labels) {
    const col = STAT_COL();
    T(`親密 ${Math.round(r.love * 100)}%`, cx, cy - R - 10, 15, C.ink, CENTER, true);
    T(`活力 ${Math.round(r.vigor * 100)}%`, cx + R * 0.87 + 8, cy + R * 0.5 + 26, 15, C.ink, CENTER, true);
    T(`智慧 ${Math.round(r.wisdom * 100)}%`, cx - R * 0.87 - 8, cy + R * 0.5 + 26, 15, C.ink, CENTER, true);
  }
}
function showBubble(text, t = 150) { bubble.text = text; bubble.t = t; }
function drawBubble() {
  if (bubble.t <= 0 || !bubble.text) return;
  bubble.t--;
  textSize(20); textStyle(BOLD);
  const tw = Math.min(460, textWidth(bubble.text) + 40);
  const cx = petCenter() * PX, top = (petTop() - pet.jump) * PX - 76;
  const x = constrain(cx - tw / 2, 10, W - tw - 10);
  pbox(x, top, tw, 52, C.white, C.ink, 4);
  noStroke(); fill(C.ink); triangle(cx - 10, top + 48, cx + 10, top + 48, cx, top + 66); fill(C.white); triangle(cx - 6, top + 44, cx + 6, top + 44, cx, top + 58);
  T(bubble.text, x + tw / 2, top + 34, 20, C.ink, CENTER, true);
}

// =====================================================
//  6. 房間
// =====================================================
function renderRoomLayer(withPet = true) {
  const g = layer;
  g.clear(); g.noStroke();
  // 牆：像素化的眼睛照片
  g.image(roomImg, 0, 0, LW, WALL_H);
  g.fill(243, 238, 226, 60); g.rect(0, 0, LW, WALL_H);
  if (feats.photoBri < 0.45) { g.fill(30, 34, 80, 70); g.rect(0, 0, LW, WALL_H); }
  g.fill(34, 36, 63, 110); g.rect(0, 0, LW, 4); g.rect(0, 0, 4, WALL_H); g.rect(LW - 4, 0, 4, WALL_H);
  // 木地板
  for (let y = WALL_H; y < LH; y += 6) for (let x = -24; x < LW; x += 24) {
    const off = ((y - WALL_H) / 6) % 2 ? 12 : 0;
    g.fill(150, 104, 72); g.rect(x + off, y, 24, 6);
    g.fill(122, 82, 56); g.rect(x + off, y, 24, 1); g.rect(x + off + 23, y, 1, 6);
  }
  g.fill(90, 60, 45); g.rect(0, WALL_H - 2, LW, 2);
  // 家具（地毯先畫）
  furniture.slice().sort((a, b) => (a.key === 'rug' ? -1 : 0) - (b.key === 'rug' ? -1 : 0)).forEach(f => drawFurn(g, f.key, Math.round(f.x), Math.round(f.y), FS));
  if (withPet) drawPet(g);
  drawParticles(g);
}
function petBox() { const [w, h] = petDims(); return { x: pet.x, y: petTop() - pet.jump, w, h }; }
function drawPet(g) {
  const s = petScale(), pw = petDims()[0], B = behavior(pers);
  const sleeping = stamina <= 0, busy = modal || dragging || reading;
  if (napping > 0) napping--;
  const lx = mouseX / PX, ly = mouseY / PX, mouseIn = ly < LH - 20 && ly > 0;
  if (!sleeping && !busy && napping <= 0) {
    if (B.followMouse && mouseIn && random() < 0.02) pet.tx = constrain(lx - pw / 2, 4, LW - pw - 4);
    if (B.runFromMouse && mouseIn && Math.abs(lx - (pet.x + pw / 2)) < 40 && Math.abs(movedX) > 12 && random() < B.runFromMouse * 0.2) {
      pet.tx = lx < pet.x + pw / 2 ? LW - pw - 8 : 8; pet.jump = 6; showBubble(random(['嚇！', '哇！', '……！']), 50);
    }
    if (frameCount > pet.nextMove && !pushTask) {
      pet.tx = random(4, LW - pw - 4);
      if (B.toFurniture && furniture.length && random() < B.toFurniture) { const f = random(furniture); pet.tx = constrain(f.x, 4, LW - pw - 4); if (random() < 0.4) showBubble(persLine(pers, 'idle'), 120); }
      pet.nextMove = frameCount + random(B.moveEvery[0], B.moveEvery[1]);
      if (B.napWhenIdle && random() < B.napWhenIdle * 0.3) napping = 240;
    }
    // 決定要去推哪個家具（只推地上的，掛畫不推）
    if (!pushTask && B.pushFurniture && random() < B.pushFurniture) {
      const floorItems = furniture.filter(f => f.key !== 'frame');
      if (floorItems.length) {
        const f = random(floorItems), fw = furnSize(f.key)[0] * FS;
        let dir = f.x + fw / 2 > LW / 2 ? -1 : 1;                   // 往房間中間推
        if (dir > 0 && f.x - pw < 0) dir = -1;                       // 旁邊站不下就換邊推
        if (dir < 0 && f.x + fw + pw > LW) dir = 1;
        pushTask = { f, dir, left: random(14, 30) };
        pet.tx = dir > 0 ? f.x - pw : f.x + fw;                      // 走到家具旁邊，身體貼著家具
      }
    }
    if (pushTask) {
      const f = pushTask.f, fw = furnSize(f.key)[0] * FS;
      if (!furniture.includes(f)) pushTask = null;
      else {
        const contactX = pushTask.dir > 0 ? f.x - pw : f.x + fw;   // 身體剛好碰到家具的位置
        pet.tx = contactX;
        const touching = Math.abs(pet.x - contactX) <= 2;
        if (touching) {
          // 本體碰到家具 → 一起往前推
          const step = 0.5 * pushTask.dir;
          const nx = f.x + step;
          if (nx < 0 || nx > LW - fw || pushTask.left <= 0) { showBubble(persLine(pers, 'idle'), 110); pushTask = null; pet.nextMove = frameCount + 120; }
          else { f.x = nx; pet.x = (pushTask.dir > 0 ? f.x - pw : f.x + fw); pet.tx = pet.x; pushTask.left -= Math.abs(step); if (frameCount % 20 === 0) burst(pushTask.dir > 0 ? f.x : f.x + fw, FLOOR_Y - 4, 1, 'star'); }
        } else {
          pet.x = lerp(pet.x, pet.tx, Math.max(0.02, B.speed));
          if (Math.abs(pet.x - pet.tx) < 1.5) pet.x = pet.tx;
        }
      }
    } else pet.x = lerp(pet.x, pet.tx, Math.max(0.004, B.speed));
    if (random() < B.jumpChance && !pushTask) pet.jump = 8 + 6 * (pers ? pers.intensity / 100 : 0);
    if (frameCount > nextTalk) { nextTalk = frameCount + B.talkEvery + random(200); if (bubble.t <= 0) showBubble(persLine(pers, 'idle'), 150); }
  }
  pet.jump = Math.max(0, pet.jump * 0.85 - 0.2);
  const dy = sleeping || napping > 0 ? 0 : Math.round(sin(frameCount * (pers && pers.type === 'genki' ? 0.25 : 0.12)) * 1.5);
  const blinkNow = eyeClosed || (frameCount % 200) < 6;
  drawSpirit(g, sp, Math.round(pet.x), petTop() - Math.round(pet.jump), s, { closed: sleeping || napping > 0 || blinkNow, glow: pet.glow > 0, dy });
  if (reading || (B.readWhenIdle && !sleeping && napping <= 0 && (frameCount % 1200) < 1200 * B.readWhenIdle * 0.4)) {
    const flip = reading && (reading.t % 60) < 8;
    drawIcon(g, flip ? ICON_BOOK2 : ICON_BOOK, { o: color(60, 40, 70), w: color(250, 246, 240), a: color(150, 160, 200), r: color(90, 121, 181) }, Math.round(petCenter() - 11), Math.round(petTop() + petDims()[1] - 16), 2);
  }
  if (pet.glow > 0) pet.glow--;
  if ((sleeping || napping > 0) && frameCount % 50 === 0) particles.push({ x: pet.x + pw - 4, y: petTop() - 6, vx: 0.15, vy: -0.25, life: 90, type: 'z' });
}
function burst(x, y, n, type) { for (let i = 0; i < n; i++) particles.push({ x, y, vx: random(-1, 1), vy: random(-1.6, -0.4), life: random(40, 70), type }); }
function drawParticles(g) {
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.x += p.vx; p.y += p.vy; p.life--;
    if (p.type === 'heart') drawIcon(g, ICON_HEART, { o: color(120, 30, 60), p: color(255, 110, 150) }, Math.round(p.x), Math.round(p.y), 1);
    if (p.type === 'star') drawIcon(g, ICON_STAR, { o: color(120, 80, 10), y: C.yellow }, Math.round(p.x), Math.round(p.y), 1);
    if (p.type === 'coin') drawIcon(g, ICON_COIN, { o: color(150, 90, 20), y: C.yellow, w: color(255, 245, 200) }, Math.round(p.x), Math.round(p.y), 1);
    if (p.type === 'bolt') drawIcon(g, ICON_BOLT, { o: color(120, 80, 10), y: color(255, 220, 70) }, Math.round(p.x), Math.round(p.y), 1);
    if (p.type === 'z') { g.fill(243, 238, 226, map(p.life, 0, 90, 0, 255)); g.textSize(10); g.textStyle(BOLD); g.text('z', p.x, p.y); }
  });
}

function drawRoom() {
  // 計時：放著不理、睡著的時間（會影響長大後的個性）
  if (!modal && stats) {
    if (millis() - lastInteract > 15000) stats.ignoredSec += deltaTime / 1000;
    if (stamina <= 0) stats.sleepSec += deltaTime / 1000;
  }
  renderRoomLayer();
  noSmooth(); image(layer, 0, 0, W, H);
  drawBubble();
  drawFloats();
  drawHUD();
  updateReading();
  // 底部按鈕
  const y = 640;
  const busy = !!reading;
  button('摸摸 ♥親密', 30, y, 160, 58, () => petPet(), { size: 19, disabled: busy });
  button('看書 ♦智慧', 200, y, 160, 58, () => startRead(), { size: 19, disabled: stamina < 2 || busy });
  button('玩耍 ★活力', 370, y, 160, 58, () => { shopOpen = false; scene = 'gamemenu'; beep(700); }, { size: 19, disabled: stamina < 3 || busy });
  button('餵食 5金', 540, y, 130, 58, () => feed(), { size: 19, disabled: coins < 5 || busy });
  button('商店', 680, y, 100, 58, () => { shopOpen = !shopOpen; beep(700); }, { size: 19, col: shopOpen ? C.yellow : C.light });
  button(camOn ? '關攝影機' : '開攝影機', 790, y, 140, 58, () => toggleCam(), { size: 19, col: camOn ? C.mint : C.light });
  button('截圖 S', 940, y, 120, 58, () => snap(), { size: 19 });
  button('重來', 1070, y, 90, 58, () => { resetAll(); scene = 'start'; }, { size: 17 });
  T('體力：看書 2・玩耍 3・摸摸 1', 1250, 708, 13, C.cream, RIGHT);
  if (shopOpen) drawShop();
  if (modal === 'name') { drawNamingModal(); placeNameInput(); return; }
  if (modal === 'grow') { drawGrowModal(); return; }
  // 滑鼠移到瞳靈上 → 手指
  const b = petBox(), lx = mouseX / PX, ly = mouseY / PX;
  if (lx > b.x && lx < b.x + b.w && ly > b.y && ly < b.y + b.h) cursor(HAND);
  if (hitFurniture(lx, ly) && !shopOpen) cursor(MOVE);
}

function drawHUD() {
  pbox(24, 24, 400, 250, color('#454A80'));
  T(sp.name, 48, 66, 26, C.white, LEFT, true);
  textSize(26); textStyle(BOLD); const nw = textWidth(sp.name);
  T(`${SPECIES_NAME[sp.species]}・${stage === 'baby' ? '幼體' : (sp.evo || 2) === 3 ? '第三階段' : '成體'}`, 56 + nw, 64, 15, C.light, LEFT, true);
  button('改名', 340, 38, 68, 34, () => openNaming(), { size: 15 });
  T(EYE_SIDE_NAME[activeEye] || '', 48, 290 + (stamina <= 0 ? 22 : 0), 14, C.cream, LEFT, true);
  const other = otherEye(activeEye);
  button('相簿', 440, 80, 110, 40, () => { albumBack = 'room'; scene = 'album'; }, { size: 16 });
  button('← 首頁', 560, 80, 110, 40, () => { saveState(); shopOpen = false; if (camOn) toggleCam(); scene = 'start'; beep(600); }, { size: 16 });
  if (slots[other]) button(`切換到${EYE_SIDE_NAME[other]}的 ${slots[other].sp.name}`, 440, 28, 300, 44, () => { saveState(); openSlot(other); }, { size: 17 });
  else if (canHatchSecond()) button(`孵化${EYE_SIDE_NAME[other]}的瞳靈 ✦`, 440, 28, 260, 44, () => { saveState(); enterEyeSelect(); }, { size: 17, col: C.yellow, hoverCol: C.white });
  T(stamina <= 0 ? '睡著了… 眨眨眼叫醒牠' : '', 48, 290, 15, C.yellow, LEFT, true);
  // 三種養成值
  const col = STAT_COL();
  STAT_KEYS.forEach((k, i) => {
    const yy = 132 + i * 30;
    T(STAT_NAME[k], 48, yy + 15, 15, col[k], LEFT, true);
    noStroke(); fill(C.ink); rect(96, yy, 230, 20); fill(80, 84, 120); rect(99, yy + 3, 224, 14);
    fill(col[k]); rect(99, yy + 3, 224 * constrain(care[k] / 60, 0, 1), 14);
    T(String(Math.floor(care[k])), 336, yy + 16, 15, C.cream, LEFT, true);
  });
  drawTernary(380, 165, 26, care, false);
  {
    const nx = nextGrowAt(), prev = stage === 'baby' ? 0 : ((sp.evo || 2) === 2 ? GROW_NEED : nx - FORM_STEP);
    T(stage === 'baby' ? '成長' : (sp.evo || 2) === 2 ? '進化' : '變型', 48, 256, 15, C.light, LEFT, true);
    noStroke(); fill(C.ink); rect(96, 241, 230, 20); fill(80, 84, 120); rect(99, 244, 224, 14);
    fill(C.mint); rect(99, 244, 224 * constrain((growth() - prev) / (nx - prev), 0, 1), 14);
    T(`${Math.floor(growth())}/${nx}`, 336, 257, 15, C.cream, LEFT, true);
    if (pers) T(pers.title, 410, 222 + 68, 14, C.yellow, RIGHT, true);
  }
  const g = createGraphics(8, 8); g.pixelDensity(1); g.noSmooth(); g.clear();
  drawIcon(g, ICON_BOLT, { o: color(120, 80, 10), y: color(255, 220, 70) }, 1, 0, 1);
  image(g, 44, 80, 32, 32); g.remove();
  for (let i = 0; i < MAX_STAMINA; i++) {
    noStroke(); fill(C.ink); rect(86 + i * 32, 84, 28, 26);
    fill(i < stamina ? C.yellow : color(80, 84, 120)); rect(89 + i * 32, 87, 22, 20);
  }
  // 金幣
  pbox(W - 244, 24, 220, 72, color('#454A80'));
  const cg = createGraphics(8, 8); cg.pixelDensity(1); cg.noSmooth(); cg.clear();
  drawIcon(cg, ICON_COIN, { o: color(150, 90, 20), y: C.yellow, w: color(255, 245, 200) }, 0, 0, 1);
  image(cg, W - 226, 40, 40, 40); cg.remove();
  T(String(coins), W - 44, 76, 32, C.yellow, RIGHT, true);
  // webcam 小視窗
  if (camOn) {
    const x = W - 244, y = 110, w = 220, h = 165;
    pbox(x, y, w, h, C.ink);
    if (video && video.loadedmetadata) {
      push(); translate(x + 4 + w - 8, y + 4); scale(-1, 1); smooth(); image(video, 0, 0, w - 8, h - 8); noSmooth();
      if (faces.length) {
        const k = faces[0].keypoints, sx = (w - 8) / video.width, sy = (h - 8) / video.height;
        noStroke(); fill(eyeClosed ? C.pink : C.mint);
        [33, 133, 159, 145, 362, 263, 386, 374].forEach(i => { if (k[i]) rect(k[i].x * sx - 2, k[i].y * sy - 2, 4, 4); });
      }
      pop();
    }
    noStroke(); fill(255, 80, 90); rect(x + 12, y + 12, 10, 10);
    T(camStatus || (faces.length ? `眨眼 ${blinkCount} 次` : '找不到臉…請正對鏡頭'), x + 28, y + 23, 13, C.white, LEFT, true);
    // 眨眼偵測量表：白條＝目前張開程度，粉紅線＝閉眼門檻
    const by = y + h + 6, bw = w;
    pbox(x, by, bw, 62, C.ink, C.ink, 4);
    if (faces.length && earBase) {
      const sc = v => constrain(v / (earBase * 1.3), 0, 1) * (bw - 24);
      noStroke(); fill(70, 74, 110); rect(x + 12, by + 12, bw - 24, 14);
      fill(eyeClosed ? C.pink : C.mint); rect(x + 12, by + 12, sc(ear), 14);
      fill(C.yellow); rect(x + 12 + sc(earBase * blinkRatio) - 1, by + 8, 3, 22);
      T(`開合 ${ear.toFixed(3)}　門檻 ${(earBase * blinkRatio).toFixed(3)}`, x + 12, by + 46, 12, C.cream);
      T(`敏感度 [ ] ${blinkRatio.toFixed(2)}`, x + bw - 12, by + 46, 12, C.yellow, RIGHT);
    } else T('等待偵測到臉…', x + 12, by + 40, 13, C.cream);
  } else {
    T('沒有鏡頭？按 B 模擬眨眼', W - 24, 122, 14, C.cream, RIGHT);
  }
}

function petCenter() { return pet.x + petDims()[0] / 2; }
// ---------- 看書 ----------
function startRead() {
  if (modal || reading) return;
  if (stamina < 2) { say('體力不夠，先眨眨眼幫牠充電'); return; }
  stamina -= 2; shopOpen = false; napping = 0;
  reading = { t: 0, dur: 300, pages: 0 };
  showBubble(persLine(pers, 'read'), 140); beep(520, 0.05);
}
function updateReading() {
  if (!reading || modal) return;
  reading.t++;
  if (reading.t % 60 === 0) { reading.pages++; beep(1400, 0.02, 'sine', 0.03); }
  if (reading.t === 150) showBubble(persLine(pers, 'read'), 120);
  if (reading.t >= reading.dur) {
    reading = null; stats.reads = (stats.reads || 0) + 1;
    burst(petCenter(), petTop() - 5, 2, 'star');
    addCare('wisdom', 6);
    say('看完一本書了！', 80);
    saveState();
  }
}
function petPet() {
  if (modal || reading) return;
  if (stamina <= 0) { showBubble(persLine(pers, 'tired'), 100); say('牠累到睡著了，對著鏡頭眨眨眼幫牠充電！'); beep(220); return; }
  const now = millis();
  if (now - lastPetClick < 400) stats.rapid++;
  lastPetClick = now; napping = 0;
  stamina--; coins += 2; stats.pets++; pet.jump = 10;
  const B = behavior(pers); const extra = B.heartsExtra;
  if (B.ignorePet && random() < B.ignorePet) { showBubble(persLine(pers, 'pet'), 110); burst(petCenter(), petTop() - 5, 1, 'coin'); beep(440, 0.06); }
  else { burst(petCenter(), petTop() - 5, 3 + extra, 'heart'); burst(petCenter(), petTop() - 5, 1, 'coin'); beep(880, 0.06); setTimeout(() => beep(1175, 0.06), 70); showBubble(persLine(pers, 'pet'), 110); }
  addCare('love', 2);
}
function feed() {
  if (coins < 5 || modal) return;
  coins -= 5; stats.feeds++; pet.jump = 14; napping = 0;
  burst(petCenter(), petTop() - 5, 5, 'heart'); beep(660); beep(990, 0.1, 'triangle');
  const gain = Math.min(MAX_STAMINA - stamina, random() < 0.5 ? 2 : 1);
  stamina += gain;
  showBubble(persLine(pers, 'feed'), 120);
  if (gain > 0) say(`好吃！體力 +${gain}`, 80);
  addCare('love', 1);
}
const BATTLE_SCENES = ['td', 'dungeon', 'expedition'];
function onBlink() {
  if (scene === 'stare') { stareBlink(0); return; }
  if (BATTLE_SCENES.includes(scene)) return;   // 戰鬥中眨眼不補體力（太累也太強）
  blinkCount++;
  if (stats) stats.blinks++;
  if (stamina >= MAX_STAMINA) { if (scene === 'room') say('體力滿滿！', 60); return; }
  stamina++; pet.glow = 40;
  if (scene === 'room' && !modal) { burst(petCenter(), petTop() - 6, 1, 'bolt'); say('眨眼偵測！體力 +1', 80); if (random() < 0.4) showBubble(persLine(pers, 'charge'), 90); }
  beep(1320, 0.05, 'triangle');
  lastInteract = millis();
}
function snap() { saveCanvas(`瞳靈_${sp.name}`, 'png'); say('已存下房間截圖！'); }

// ---------- 商店 ----------
const SHOP_KEYS = ['bed', 'plant', 'lamp', 'rug', 'frame', 'shelf'];
function drawShop() {
  const x0 = 830, y0 = 150;
  pbox(x0, y0, 420, 470, C.cream);
  T('家具商店', x0 + 30, y0 + 50, 28, C.ink, LEFT, true);
  T('買了之後拖曳擺放', x0 + 390, y0 + 48, 15, C.navy, RIGHT);
  SHOP_KEYS.forEach((k, i) => {
    const x = x0 + 30 + (i % 2) * 185, y = y0 + 75 + Math.floor(i / 2) * 125;
    const can = coins >= FURN[k].price;
    const hover = mouseX > x && mouseX < x + 170 && mouseY > y && mouseY < y + 112;
    noStroke(); fill(hover && can ? color('#DDE6F6') : color(232, 228, 238)); rect(x, y, 170, 112);
    const [fw, fh] = furnSize(k);
    const g = createGraphics(fw, fh); g.pixelDensity(1); g.noSmooth(); g.clear(); drawFurn(g, k, 0, 0, 1);
    const s = Math.min(110 / fw, 62 / fh); image(g, x + 85 - fw * s / 2, y + 10, fw * s, fh * s); g.remove();
    T(FURN[k].name, x + 12, y + 100, 18, C.ink, LEFT, true);
    T(`${FURN[k].price} 金幣`, x + 160, y + 100, 15, can ? color(170, 110, 20) : color(170), RIGHT, true);
    if (hover && can) cursor(HAND);
    btns.push({ x, y, w: 170, h: 112, onClick: () => buy(k) });
  });
}
function buy(k) {
  const it = FURN[k];
  if (coins < it.price) { say('金幣不夠，多摸摸或玩耍賺金幣吧'); beep(200); return; }
  coins -= it.price;
  const [fw, fh] = furnSize(k);
  const y = k === 'frame' ? 40 : (k === 'rug' ? FLOOR_Y + 6 - fh * FS : FLOOR_Y - fh * FS);
  furniture.push({ key: k, x: random(k === 'frame' ? 120 : 10, 250 - fw * FS), y });
  say(`買了${it.name}！拖曳它來擺放`); beep(988); beep(1318, 0.12, 'triangle');
  stats.buys++; lastInteract = millis();
  saveState();
}
function hitFurniture(lx, ly) {
  for (let i = furniture.length - 1; i >= 0; i--) {
    const f = furniture[i], [fw, fh] = furnSize(f.key);
    if (lx >= f.x && lx <= f.x + fw * FS && ly >= f.y && ly <= f.y + fh * FS) return f;
  }
  return null;
}

// ---------- 小遊戲：接星星 ----------
function startGame() {
  if (stamina < 3) { say('體力不夠，先眨眨眼幫牠充電'); return; }
  stamina -= 3; shopOpen = false; stats.plays++;
  game = { t: 0, dur: 60 * 15, stars: [], caught: 0 };
  scene = 'game'; beep(523); beep(784, 0.12);
}
function drawGame() {
  renderRoomLayer(false);
  const g = layer;
  g.fill(34, 36, 63, 120); g.noStroke(); g.rect(0, 0, LW, LH);
  game.t++;
  if (game.t % 16 === 0) game.stars.push({ x: random(8, LW - 16), y: -8, v: random(0.9, 1.8) });
  const s3 = petScale(), pw = petDims()[0];
  const px_ = constrain(mouseX / PX - pw / 2, 0, LW - pw);
  pet.x = px_;
  drawSpirit(g, sp, Math.round(px_), petTop(), s3, { dy: Math.round(sin(frameCount * 0.3)) });
  game.stars.forEach(s => {
    s.y += s.v;
    drawIcon(g, ICON_STAR, { o: color(120, 80, 10), y: C.yellow }, Math.round(s.x), Math.round(s.y), 1);
    if (s.y > petTop() - 6 && s.y < petTop() + pw / 2 && s.x + 7 > px_ + 4 && s.x < px_ + pw - 4) { s.hit = true; game.caught++; burst(s.x, s.y, 2, 'star'); beep(1046 + game.caught * 20, 0.05); }
  });
  game.stars = game.stars.filter(s => !s.hit && s.y < LH);
  drawParticles(g);
  noSmooth(); image(layer, 0, 0, W, H);
  const left = Math.ceil((game.dur - game.t) / 60);
  pbox(W / 2 - 220, 24, 440, 80, C.cream);
  T(`接星星！　剩 ${left} 秒　★ ${game.caught}`, W / 2, 76, 28, C.ink, CENTER, true);
  T('移動滑鼠讓瞳靈接住星星', W / 2, 140, 18, C.cream, CENTER);
  if (game.t >= game.dur) {
    coins += game.caught; scene = 'room'; stats.stars += game.caught;
    say(`接到 ${game.caught} 顆星星，金幣 +${game.caught}！`, 180);
    showBubble(persLine(pers, 'play'), 150);
    addCare('vigor', Math.round((3 + game.caught * 0.4) * 10) / 10);
    beep(784); setTimeout(() => beep(1046, 0.15, 'triangle'), 120);
    saveState();
  }
}

// =====================================================
//  Webcam + FaceMesh 眨眼偵測
// =====================================================
function toggleCam() {
  if (camOn) {
    camOn = false;
    if (faceMesh && faceMesh.detectStop) faceMesh.detectStop();
    if (video) { video.remove(); video = null; }
    faces = []; return;
  }
  camOn = true; camStatus = '開啟攝影機中…'; earHist = []; earBase = 0; eyeClosed = false;
  video = createCapture(VIDEO, () => { camStatus = '載入 FaceMesh 中…'; });
  video.size(320, 240); video.hide();
  if (typeof ml5 === 'undefined') { camStatus = 'ml5 載入失敗（按 B 模擬）'; return; }
  if (!faceMesh) {
    faceMesh = ml5.faceMesh({ maxFaces: 2, refineLandmarks: true, flipped: false }, () => {
      camStatus = ''; faceMesh.detectStart(video, gotFaces);
    });
  } else { camStatus = ''; faceMesh.detectStart(video, gotFaces); }
}
function gotFaces(results) {
  faces = results || [];
  if (scene === 'stare') { stareFaces(faces); return; }
  if (!faces.length || !faces[0].keypoints || faces[0].keypoints.length < 400) return;
  const k = faces[0].keypoints;
  const d = (a, b) => dist(k[a].x, k[a].y, k[b].x, k[b].y);
  // 每隻眼睛取 3 組上下眼瞼的距離平均，再除以眼寬（Eye Aspect Ratio）
  const right = (d(160, 144) + d(159, 145) + d(158, 153)) / (3 * Math.max(1, d(33, 133)));
  const left = (d(385, 380) + d(386, 374) + d(387, 373)) / (3 * Math.max(1, d(362, 263)));
  ear = (right + left) / 2;
  // 用最近約 3 秒的數值估「張開」的基準（取第 80 百分位）
  earHist.push(ear); if (earHist.length > 90) earHist.shift();
  const sorted = earHist.slice().sort((a, b) => a - b);
  earBase = sorted[Math.floor(sorted.length * 0.8)];
  if (earHist.length < 15) return;                 // 先收集一下資料
  const closeTh = earBase * blinkRatio, openTh = earBase * (blinkRatio + 0.1);
  if (!eyeClosed && ear < closeTh) {
    eyeClosed = true;
    if (millis() - lastBlink > 200) { lastBlink = millis(); onBlink(); }
  } else if (eyeClosed && ear > openTh) {
    eyeClosed = false;
  }
}

// =====================================================
//  滑鼠 / 鍵盤
// =====================================================
function mousePressed(e) {
  if (e && e.target && e.target.tagName === 'INPUT') return;
  for (let i = btns.length - 1; i >= 0; i--) {
    const b = btns[i];
    if (mouseX > b.x && mouseX < b.x + b.w && mouseY > b.y && mouseY < b.y + b.h) { if (!b.disabled) b.onClick(); return false; }
  }
  if (scene === 'calib' && points.length < 3 && insidePhoto(mouseX, mouseY)) {
    points.push({ x: (mouseX - photoRect.x) / photoRect.s, y: (mouseY - photoRect.y) / photoRect.s });
    beep(600 + points.length * 120);
    if (points.length === 3) {
      if (dist(points[0].x, points[0].y, points[1].x, points[1].y) < 20) { say('兩個眼角離太近了，請重新點選'); points = []; return false; }
      analyzeEye(); scene = 'analyze';
    }
    return false;
  }
  if (scene === 'td' && td) { tdPress(); return false; }
  if (scene === 'dungeon' && dg) { dgPress(); return false; }
  if (scene === 'room' && !modal) {
    const lx = mouseX / PX, ly = mouseY / PX;
    if (shopOpen && mouseX > 830 && mouseY > 150 && mouseY < 620) return false;
    const b = petBox();
    if (lx > b.x && lx < b.x + b.w && ly > b.y && ly < b.y + b.h) { petPet(); return false; }
    const f = hitFurniture(lx, ly);
    if (f) { if (pushTask && pushTask.f === f) pushTask = null; dragging = f; dragOff = [lx - f.x, ly - f.y]; furniture.splice(furniture.indexOf(f), 1); furniture.push(f); }
  }
  if (scene === 'hatch' && hatchT > 150) { /* 按鈕處理 */ }
  return false;
}
// 相簿、選隊伍畫面可以用滾輪上下捲動
function mouseWheel(e) {
  if (scene === 'album') { albumScroll = constrain(albumScroll + e.delta, 0, albumMaxScroll()); return false; }
  if (scene === 'team') { teamScroll = constrain(teamScroll + e.delta, 0, teamMaxScroll()); return false; }
}
function mouseDragged() {
  if (dragging) {
    const [fw, fh] = furnSize(dragging.key);
    dragging.x = constrain(mouseX / PX - dragOff[0], 0, LW - fw * FS);
    dragging.y = constrain(mouseY / PX - dragOff[1], 0, LH - fh * FS);
  }
  return false;
}
function mouseReleased() {
  if (scene === 'td') { tdRelease(); return; }
  if (scene === 'dungeon') { dgRelease(); return; } if (dragging) { dragging = null; beep(500, 0.04); stats.drags++; lastInteract = millis(); saveState(); } }
function keyPressed() {
  if (modal === 'name') return;
  if (scene === 'expedition') { exKey(key); return false; }
  if (scene === 'stare') { stareKey(key); return false; }
  if ((scene === 'account' || scene === 'friends') && accountKey(key, keyCode)) return false;
  // DEMO 用：1 / 2 / 3 直接加親密 / 活力 / 智慧 10 點；G 照目前比例直接長大
  if (scene === 'room' && stage === 'adult' && !modal && (key === 'g' || key === 'G')) { const k = nextGrowAt() / growth(); STAT_KEYS.forEach(s => care[s] *= k); addCare(null, 0); return; }
  if (scene === 'room' && stage !== 'growing' && !modal) {
    if (key === '1') { addCare('love', 10); return; }
    if (key === '2') { addCare('vigor', 10); return; }
    if (key === '3') { addCare('wisdom', 10); return; }
    if (key === 'g' || key === 'G') { const k = GROW_NEED / growth(); STAT_KEYS.forEach(s => care[s] *= k); addCare(null, 0); return; }
  }
  if ((key === 's' || key === 'S') && scene === 'room') snap();
  if (key === ']') { blinkRatio = Math.min(0.95, blinkRatio + 0.02); say(`眨眼敏感度 ${blinkRatio.toFixed(2)}（越高越容易觸發）`, 60); }
  if (key === '[') { blinkRatio = Math.max(0.5, blinkRatio - 0.02); say(`眨眼敏感度 ${blinkRatio.toFixed(2)}（越高越容易觸發）`, 60); }
  if ((key === 'b' || key === 'B') && (scene === 'room' || scene === 'game')) { eyeClosed = true; onBlink(); setTimeout(() => eyeClosed = false, 150); }
}

// =====================================================
//  存檔（瀏覽器 localStorage）
// =====================================================
