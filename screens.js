// =====================================================
//  開始畫面、選眼睛畫面、兩隻瞳靈的存檔（左眼 / 右眼）
//  介面圖為 CcLemon 手繪（assets.js）
// =====================================================

const IMG = {};
function preload() {
  Object.entries(ASSET_DATA).forEach(([k, v]) => IMG[k] = loadImage(v));
}

const EYE_SIDE_NAME = { left: '左眼', right: '右眼' };
const SAVE_KEY = 'tongling_v2';
let slots = { left: null, right: null };   // 每隻眼睛一隻瞳靈
let activeEye = null;                       // 目前在照顧哪一隻
let pendingEye = null;                      // 正在孵化的是哪隻眼睛
let saveLoaded = false;
let eyeSel = null;                          // 選眼睛畫面的動畫狀態

// ---------------- 存檔 ----------------
function packSlot() {
  roomImg.loadPixels();
  return {
    sp, feats, stamina, furniture, stage: stage === 'growing' ? 'baby' : stage, care, pers, renameCount, stats,
    room: roomImg.canvas.toDataURL('image/png')
  };
}
function saveState() {
  if (!sp || !roomImg || !activeEye) return;
  try {
    slots[activeEye] = packSlot();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ coins, activeEye, slots, album, teams, progress }));
  } catch (e) { console.warn('存檔失敗', e); }
}
function loadSave() {
  if (saveLoaded) return;
  saveLoaded = true;
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    if (d) { slots = Object.assign({ left: null, right: null }, d.slots); coins = d.coins ?? 20; activeEye = d.activeEye; album = d.album || []; teams = Object.assign({ td: [], dungeon: [], expedition: [] }, d.teams); progress = Object.assign({ td: 0, dungeon: 0, expedition: 0 }, d.progress);
      ['left', 'right'].forEach(e => ensureHistory(e, slots[e])); }
  } catch (e) { }
}
function hasAnySpirit() { return !!(slots.left || slots.right); }
function openSlot(eye) {
  const d = slots[eye]; if (!d) return;
  loadImage(d.room, img => {
    activeEye = eye;
    roomImg = img; sp = d.sp; feats = d.feats; stamina = d.stamina; furniture = d.furniture || [];
    stage = d.stage || 'baby'; care = d.care || eyeStartCare(feats); pers = d.pers || null; renameCount = d.renameCount || 0;
    stats = Object.assign(newStats(), d.stats || {}); lastInteract = millis(); modal = null; reading = null; pushTask = null;
    particles = []; floats = []; pet.x = pet.tx = 136; scene = 'room';
    ensureHistory(eye, { sp, stage, pers });   // 舊存檔補上以前的型態
    say(`${sp.name}等你好久了！`);
    saveState();
  });
}
function resetAll() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) { }
  slots = { left: null, right: null }; activeEye = null; coins = 20; sp = null;
  album = []; teams = { td: [], dungeon: [], expedition: [] }; progress = { td: 0, dungeon: 0, expedition: 0 };
}
// 第二隻瞳靈：已有的那隻長大後才解鎖
function canHatchSecond() {
  const own = ['left', 'right'].filter(e => slots[e]);
  if (own.length !== 1) return false;
  const d = own[0] === activeEye ? { stage } : slots[own[0]];
  return d.stage === 'adult';
}
function otherEye(e) { return e === 'left' ? 'right' : 'left'; }

// ---------------- 開始畫面 ----------------
const START_BTN = { x: 380, y: 548, w: 520, h: 92 };   // 封面上 START 字和金線的位置（畫面 1280x720）
// 右上角三顆圓形按鈕
const TOP_BTNS = [
  { key: 'account', label: '帳號', x: 1012 },
  { key: 'friends', label: '好友', x: 1098 },
  { key: 'settings', label: '設定', x: 1184 }
];
let settingsOpen = false, startGlow = 0;
// 柔和光暈（放射漸層，中間亮、往外淡出）
function softGlow(x, y, r, rgb, alpha, mode, mid = 0.55) {
  const ctx = drawingContext, g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`);
  g.addColorStop(0.4, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha * mid})`);
  g.addColorStop(1, `rgba(${rgb[0]},${rgb[1]},${rgb[2]},0)`);
  ctx.save(); ctx.globalCompositeOperation = mode || 'source-over'; ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
function drawStart() {
  loadSave(); loadAccount();
  background(30, 58, 138);
  smooth(); image(IMG.cover, 0, 0, W, H);
  // 封面上的星星：柔和的光暈一閃一閃（疊加發光）
  [[333, 125, 0, 26], [366, 172, 1.3, 16], [278, 221, 2.2, 20], [198, 368, 3.4, 34], [1005, 352, 4.1, 26], [1068, 410, 5.3, 20], [415, 612, 0.7, 30], [865, 612, 2.9, 30]].forEach(([x, y, ph, r]) => {
    const a = 0.35 + 0.65 * (Math.sin(frameCount * 0.045 + ph) + 1) / 2;
    softGlow(x, y, r * (1.5 + 0.5 * a), [255, 205, 110], 0.45 * a, 'lighter', 0.4);
  });
  // START：深藍色光暈，平常淡淡地呼吸，滑鼠移上去變明顯
  const hover = !settingsOpen && mouseX > START_BTN.x && mouseX < START_BTN.x + START_BTN.w && mouseY > START_BTN.y && mouseY < START_BTN.y + START_BTN.h;
  const breathe = (Math.sin(frameCount * 0.04) + 1) / 2;
  startGlow = lerp(startGlow, hover ? 1 : 0, 0.12);
  const ga = 0.35 + 0.1 * breathe + 0.55 * startGlow;
  push(); drawingContext.save(); drawingContext.translate(640, 590); drawingContext.scale(2.6, 1);
  softGlow(0, 0, 80 + 14 * startGlow, [6, 16, 60], ga, 'source-over', 0.8);
  drawingContext.restore(); pop();
  smooth(); image(IMG.start_fg, 370, 555, 540, 100);       // 把 START 字和金線再疊回最上面
  if (hover) cursor(HAND);
  if (!settingsOpen) btns.push({ ...START_BTN, onClick: () => {
    beep(880);
    if (hasAnySpirit()) openSlot(slots[activeEye] ? activeEye : (slots.right ? 'right' : 'left'));
    else enterEyeSelect();
  } });
  // 右上：帳號、好友、設定
  TOP_BTNS.forEach(b => {
    const cx = b.x + 36, cy = 62, hv = !settingsOpen && dist(mouseX, mouseY, cx, cy) < 36;
    stroke(245, 215, 138); strokeWeight(2); fill(hv ? color(35, 62, 140) : color(21, 44, 110)); ellipse(cx, cy, 72, 72);
    noFill(); strokeWeight(2.2); stroke(245, 215, 138);
    if (b.key === 'account') { ellipse(cx, cy - 12, 13, 13); arc(cx, cy + 6, 24, 18, PI, TWO_PI); }
    if (b.key === 'friends') { ellipse(cx - 6, cy - 12, 11, 11); ellipse(cx + 8, cy - 10, 9, 9); arc(cx - 6, cy + 5, 20, 16, PI, TWO_PI); arc(cx + 9, cy + 5, 14, 12, PI, TWO_PI); }
    if (b.key === 'settings') { ellipse(cx, cy - 4, 10, 10); for (let k = 0; k < 8; k++) { const an = k * QUARTER_PI; line(cx + Math.cos(an) * 8, cy - 4 + Math.sin(an) * 8, cx + Math.cos(an) * 12, cy - 4 + Math.sin(an) * 12); } }
    noStroke(); T(b.label, cx, cy + 25, 12, color(255, 246, 227), CENTER, true);
    if (hv) cursor(HAND);
    if (!settingsOpen) btns.push({ x: b.x, y: 26, w: 72, h: 72, onClick: () => {
      beep(600);
      if (b.key === 'account') openAccount('start');
      if (b.key === 'friends') openFriends('start');
      if (b.key === 'settings') settingsOpen = true;
    } });
  });
  if (settingsOpen) drawSettings();
}
// 設定：音效開關、全螢幕
function drawSettings() {
  fill(10, 20, 60, 170); noStroke(); rect(0, 0, W, H);
  pbox(W / 2 - 220, 190, 440, 320, C.cream);
  T('設定', W / 2, 250, 32, C.ink, CENTER, true);
  button(`音效：${soundOn ? '開' : '關'}`, W / 2 - 140, 290, 280, 56, () => { soundOn = !soundOn; saveSettings(); beep(880); }, { size: 22, col: soundOn ? C.mint : C.light });
  button(fullscreen() ? '離開全螢幕' : '全螢幕', W / 2 - 140, 360, 280, 56, () => fullscreen(!fullscreen()), { size: 22 });
  button('關閉', W / 2 - 140, 430, 280, 56, () => { settingsOpen = false; }, { size: 22, col: C.yellow, hoverCol: C.white });
}
let soundOn = true;
try { const st = JSON.parse(localStorage.getItem('tongling_settings') || 'null'); if (st && st.soundOn === false) soundOn = false; } catch (e) { }
function saveSettings() { try { localStorage.setItem('tongling_settings', JSON.stringify({ soundOn })); } catch (e) { } }

// ---------------- 選左右眼 ----------------
// 眼睛在畫面上的位置（對應手繪圖）
// 選眼睛畫面（像素風）：兩隻像素眼睛，滑鼠移上去會亮，選中的會一格一格閉上
const EYE_PX = 10, EYE_GW = 32, EYE_GH = 24;           // 每一格 10px，眼睛 32×24 格（圓一點比較可愛）
const EYES_POS = { left: { cx: 380, cy: 350, rx: 170, ry: 125 }, right: { cx: 900, cy: 350, rx: 170, ry: 125 } };
function enterEyeSelect() { eyeSel = { chosen: null, t: 0, lit: { left: 0, right: 0 } }; scene = 'eyeselect'; toast.t = 0; bubble.t = 0; }
function eyeHover(e) { const p = EYES_POS[e]; return ((mouseX - p.cx) / p.rx) ** 2 + ((mouseY - p.cy) / p.ry) ** 2 < 1; }
// 眼睛外形：上眼皮比較圓、下眼皮比較平
function eyeShapeF(u, upper) { const f = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.6)), 0.55); return upper ? f : f * 0.9; }
// 先算好每一格是什麼（眼白／虹膜／瞳孔／描邊…），之後每幀只換顏色
let _eyeCells = null;
function eyeCells() {
  if (_eyeCells) return _eyeCells;
  const cells = [];
  const inside = (i, j) => {
    if (i < 0 || j < 0 || i >= EYE_GW || j >= EYE_GH) return false;
    const u = (i + 0.5 - EYE_GW / 2) / (EYE_GW / 2), v = (j + 0.5 - EYE_GH / 2) / (EYE_GH / 2);
    return Math.abs(v) <= eyeShapeF(u, v < 0);
  };
  for (let j = 0; j < EYE_GH; j++) for (let i = 0; i < EYE_GW; i++) {
    if (!inside(i, j)) continue;
    const u = (i + 0.5 - EYE_GW / 2) / (EYE_GW / 2), v = (j + 0.5 - EYE_GH / 2) / (EYE_GH / 2);
    const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1);
    const topEdge = !inside(i, j - 2) && v < 0;                     // 上眼皮線畫粗一點
    const dx = i + 0.5 - EYE_GW / 2, dy = j + 0.5 - EYE_GH / 2, r = Math.sqrt(dx * dx + dy * dy);
    let k = 'sclera';
    if (r <= 9.8 && dy > -11) k = r <= 4.6 ? 'pupil' : (r > 8.9 ? 'ring' : 'iris');
    if (edge || topEdge) k = 'line';
    else if (k === 'sclera' && !inside(i, j - 3) && v < 0) k = 'shade'; // 上眼皮下的陰影
    // 虹膜紋理：依角度分成放射狀條紋
    const ang = Math.atan2(dy, dx), tex = dy < -3 ? 2 : (dy > 4 ? 1 : (hashInt(Math.floor((ang + Math.PI) * 5) * 7 + Math.floor(r / 2)) % 2 ? 0 : 1));   // 上面深、下面亮（動漫眼）
    cells.push({ i, j, u, v, k, tex, dx, dy });
  }
  // 睫毛：沿著上眼皮往上、往外翹
  const lashes = [];
  [-0.8, -0.62, 0.62, 0.8].forEach(u => {
    const i = Math.round((u + 1) * EYE_GW / 2 - 0.5);
    let top = 0; while (top < EYE_GH && !cells.some(c => c.i === i && c.j === top)) top++;
    const dir = Math.sign(u);
    for (let s = 1; s <= 2 + (Math.abs(u) > 0.7 ? 1 : 0); s++) lashes.push([i + dir * Math.floor(s / 2) * (Math.abs(u) > 0.4 ? 1 : 0), top - s]);
  });
  // 外眼角的小翹尾
  lashes.push([EYE_GW, Math.floor(EYE_GH / 2) - 3], [EYE_GW + 1, Math.floor(EYE_GH / 2) - 4], [-1, Math.floor(EYE_GH / 2) - 3], [-2, Math.floor(EYE_GH / 2) - 4]);
  return (_eyeCells = { cells, lashes });
}
// lit：0 暗 → 1 亮；close：0 張開 → 1 閉上
function drawPixelEye(e, lit, close) {
  const p = EYES_POS[e], ox = p.cx - EYE_GW * EYE_PX / 2, oy = p.cy - EYE_GH * EYE_PX / 2;
  const { cells, lashes } = eyeCells();
  const L = (a, b) => lerpColor(a, b, lit);
  const pal = {
    line: color(16, 24, 62), sclera: L(color(206, 212, 232), color(250, 246, 234)), shade: L(color(170, 178, 210), color(214, 214, 232)),
    ring: L(color(34, 58, 120), color(36, 70, 150)), pupil: color(12, 16, 40),
    iris: [L(color(70, 100, 170), color(90, 150, 240)), L(color(96, 132, 200), color(140, 200, 255)), L(color(48, 64, 130), color(58, 80, 180))],
    lid: color(112, 120, 178), lidD: color(92, 100, 160)
  };
  // 亮起來時，眼睛後面有一圈金色光暈
  if (lit > 0.01) {
    push(); drawingContext.save(); drawingContext.translate(p.cx, p.cy); drawingContext.scale(2.2, 1);
    softGlow(0, 0, 130, [255, 214, 120], 0.35 * lit, 'lighter', 0.5);
    drawingContext.restore(); pop();
  }
  noStroke();
  const pupilR = 4.6 + lit * 0.5 * (0.5 + 0.5 * Math.sin(frameCount * 0.08));
  if (close >= 1) {
    // 完全閉上：只畫一條往下彎的眼縫（像睡著的 ︶），不畫整塊眼皮
    fill(220, 226, 250);
    for (let i = 1; i < EYE_GW - 1; i++) {
      const u = (i + 0.5 - EYE_GW / 2) / (EYE_GW / 2), j = Math.round(EYE_GH / 2 - 2 + 4 * (1 - u * u));
      rect(ox + i * EYE_PX, oy + j * EYE_PX, EYE_PX, EYE_PX * 2);
    }
  } else cells.forEach(c => {
    const fU = eyeShapeF(c.u, true);
    const lidEdge = -fU + close * 1.35 * fU;          // 眼皮下緣：閉上時停在中間偏下，形成一條往下彎的縫
    let col;
    if (c.k === 'line') col = pal.line;                                            // 外框永遠在最上層
    else if (c.v < lidEdge) col = c.v < lidEdge - 0.3 ? pal.lid : pal.lidD;         // 上眼皮
    else if (close > 0 && c.v < lidEdge + 0.2) col = pal.line;                      // 眼皮邊緣（睫毛線）
    else if (close >= 1) col = pal.lidD;                                            // 完全閉上：下眼皮也蓋住
    else if (c.k === 'pupil' || c.k === 'iris') {
      const r = Math.sqrt(c.dx * c.dx + c.dy * c.dy);
      col = r <= pupilR ? pal.pupil : pal.iris[c.tex];
    } else col = pal[c.k];
    fill(col); rect(ox + c.i * EYE_PX, oy + c.j * EYE_PX, EYE_PX, EYE_PX);
  });
  // 高光（眼睛張開時才看得到）：左上一顆大的、右下一顆小的，閃閃發亮
  if (close < 0.35) {
    const a = 255 * (1 - close / 0.35), cx0 = EYE_GW / 2, cy0 = EYE_GH / 2 + 1;
    fill(255, 255, 255, a);
    rect(ox + (cx0 - 5) * EYE_PX, oy + (cy0 - 6) * EYE_PX, EYE_PX * 3, EYE_PX * 3);
    rect(ox + (cx0 - 6) * EYE_PX, oy + (cy0 - 5) * EYE_PX, EYE_PX * 5, EYE_PX);
    rect(ox + (cx0 - 4) * EYE_PX, oy + (cy0 - 7) * EYE_PX, EYE_PX, EYE_PX * 5);
    rect(ox + (cx0 + 3) * EYE_PX, oy + (cy0 + 2) * EYE_PX, EYE_PX * 2, EYE_PX * 2);
    fill(255, 255, 255, a * (0.5 + 0.5 * Math.sin(frameCount * 0.1)));
    rect(ox + (cx0 - 1) * EYE_PX, oy + (cy0 + 4) * EYE_PX, EYE_PX, EYE_PX);
  }
  // 腮紅
  fill(255, 150, 180, 110 + 80 * lit);
  [[2, EYE_GH], [EYE_GW - 8, EYE_GH]].forEach(([i, j]) => { rect(ox + (i + 1) * EYE_PX, oy + j * EYE_PX, EYE_PX * 4, EYE_PX); rect(ox + i * EYE_PX, oy + (j + 1) * EYE_PX, EYE_PX * 6, EYE_PX); rect(ox + (i + 1) * EYE_PX, oy + (j + 2) * EYE_PX, EYE_PX * 4, EYE_PX); });
  // 睫毛：張開時往上翹；閉上時換成下面一排往下的睫毛
  fill(close >= 1 ? color(220, 226, 250) : pal.line);
  if (close < 0.98) lashes.forEach(([i, j]) => rect(ox + i * EYE_PX, oy + j * EYE_PX, EYE_PX, EYE_PX));
  else [-0.55, -0.3, 0.3, 0.55].forEach(u => {
    // 閉眼：從眼縫往下垂的睫毛
    const i = Math.round((u + 1) * EYE_GW / 2 - 0.5), seam = Math.round(EYE_GH / 2 - 2 + 4 * (1 - u * u));
    rect(ox + (i + Math.sign(u)) * EYE_PX, oy + (seam + 2) * EYE_PX, EYE_PX, EYE_PX * 2);
  });
  // 亮的時候周圍冒出像素星星
  if (lit > 0.5) {
    fill(255, 226, 140, 255 * (lit - 0.5) * 2);
    [[-1, -2, 0], [EYE_GW + 1, -1, 1.3], [EYE_GW + 2, EYE_GH, 2.6], [-2, EYE_GH - 1, 3.9]].forEach(([i, j, ph]) => {
      if (Math.sin(frameCount * 0.12 + ph) < -0.2) return;
      const x = ox + i * EYE_PX, y = oy + j * EYE_PX;
      rect(x, y - EYE_PX, EYE_PX, EYE_PX * 3); rect(x - EYE_PX, y, EYE_PX * 3, EYE_PX);
    });
  }
}
// 像素風的框：四個角切掉一格
function pixelBox(x, y, w, h, fillCol, lineCol, u = 6) {
  noStroke(); fill(lineCol);
  rect(x + u, y, w - 2 * u, h); rect(x, y + u, w, h - 2 * u);
  fill(fillCol);
  rect(x + u, y + u, w - 2 * u, h - 2 * u); rect(x + 2 * u, y + u / 2 + u / 2, w - 4 * u, h - 2 * u);
}
function drawEyeSelect() {
  loadSave();
  const owned = { left: !!slots.left, right: !!slots.right };
  let hv = null;
  if (!eyeSel.chosen) ['left', 'right'].forEach(e => { if (!owned[e] && eyeHover(e)) hv = e; });
  // 背景：深藍，一格一格的星星
  noStroke();
  for (let y = 0; y < H; y += 20) { fill(lerpColor(color(30, 58, 138), color(16, 30, 84), y / H)); rect(0, y, W, 20); }
  for (let n = 0; n < 46; n++) {
    const x = Math.floor((hashInt(n * 13 + 1) % 1280) / 8) * 8, y = Math.floor((hashInt(n * 29 + 7) % 720) / 8) * 8;
    const a = (Math.sin(frameCount * 0.04 + n) + 1) / 2, s = n % 5 === 0 ? 8 : 4;
    fill(255, 236, 190, 60 + 150 * a); rect(x, y, s, s);
    if (n % 5 === 0 && a > 0.7) { rect(x - 8, y + 2, 24, 4); rect(x + 2, y - 8, 4, 24); }
  }
  // 標題
  pixelBox(W / 2 - 250, 50, 500, 74, color(21, 44, 110), color(245, 215, 138));
  T(owned.left || owned.right ? '選擇要孵化第二隻瞳靈的眼睛' : '你要用哪一隻眼睛孵化瞳靈？', W / 2, 98, 26, color(255, 236, 190), CENTER, true);
  // 兩隻眼睛
  ['left', 'right'].forEach(e => {
    const p = EYES_POS[e];
    const target = eyeSel.chosen === e || hv === e ? 1 : 0;
    eyeSel.lit[e] = lerp(eyeSel.lit[e] || 0, target, 0.15);
    let close = owned[e] ? 1 : 0;
    if (eyeSel.chosen === e) { const k = constrain(eyeSel.t / 40, 0, 1); close = Math.floor((1 - Math.pow(1 - k, 3)) * 8) / 8; }  // 一格一格閉上
    drawPixelEye(e, owned[e] ? 0 : eyeSel.lit[e], close);
    // 名牌
    const label = owned[e] ? `${EYE_SIDE_NAME[e]}・${slots[e].sp.name} 在睡覺` : EYE_SIDE_NAME[e];
    const lw = owned[e] ? 260 : 120, lit = !owned[e] && eyeSel.lit[e] > 0.5;
    pixelBox(p.cx - lw / 2, p.cy + 175, lw, 48, lit ? color(245, 215, 138) : color(21, 44, 110), lit ? color(255, 246, 227) : color(120, 140, 200));
    T(label, p.cx, p.cy + 206, 20, lit ? color(21, 44, 110) : color(230, 232, 250), CENTER, true);
    if (owned[e]) blitSpirit(slots[e].sp, p.cx + 150, p.cy - 120, 4, { closed: true, noShadow: true });
  });
  if (eyeSel.chosen) {
    eyeSel.t++;
    if (eyeSel.t > 60) { fill(30, 58, 138, map(eyeSel.t, 60, 90, 0, 255)); noStroke(); rect(0, 0, W, H); }
    if (eyeSel.t >= 90) { pendingEye = eyeSel.chosen; scene = 'upload'; }
  } else {
    const msg = hv ? `用${EYE_SIDE_NAME[hv]}孵化！` : '把滑鼠移到眼睛上';
    pixelBox(W / 2 - 200, 640, 400, 52, color(21, 44, 110), hv ? color(245, 215, 138) : color(120, 140, 200));
    T(msg, W / 2, 674, 22, hv ? color(255, 226, 140) : color(230, 232, 250), CENTER, true);
    if (hv) cursor(HAND);
    ['left', 'right'].forEach(e => {
      if (!owned[e]) btns.push({ x: EYES_POS[e].cx - EYES_POS[e].rx, y: EYES_POS[e].cy - EYES_POS[e].ry, w: EYES_POS[e].rx * 2, h: EYES_POS[e].ry * 2,
        onClick: () => { if (eyeHover(e)) { eyeSel.chosen = e; eyeSel.t = 0; beep(523); setTimeout(() => beep(392, 0.15), 300); } } });
    });
    button('← 返回', 40, 640, 150, 52, () => { scene = hasAnySpirit() && sp ? 'room' : 'start'; }, { size: 20 });
  }
}
