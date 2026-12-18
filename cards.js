// =====================================================
//  卡片系統：屬性、數值、遊戲相簿、出戰隊伍
//  ・每一個型態（幼體、成體、第三階段、之後的每次變型）都會收錄進相簿變成一張卡
//  ・卡片數值跟著那隻瞳靈「現在的」養成值走：親密→血量、活力→攻擊、智慧→攻擊速度
//  ・三種副本各有自己的隊伍（最多 4 張），可以互相複製
// =====================================================

const ELEMENTS = {
  fire: { name: '火', col: [235, 96, 70] },
  light: { name: '光', col: [240, 200, 70] },
  wood: { name: '木', col: [96, 190, 100] },
  water: { name: '水', col: [80, 150, 235] },
  dark: { name: '暗', col: [150, 100, 200] }
};
// 由（放大後的）色相決定屬性
function elementOf(hue) {
  const h = ((hue % 360) + 360) % 360;
  if (h < 35 || h >= 330) return 'fire';
  if (h < 75) return 'light';
  if (h < 170) return 'wood';
  if (h < 260) return 'water';
  return 'dark';
}
// 相剋：火剋木、木剋水、水剋火；光暗互剋
const BEATS = { fire: 'wood', wood: 'water', water: 'fire', light: 'dark', dark: 'light' };
function elemMult(atk, def) {
  if (BEATS[atk] === def) return 1.5;
  if (BEATS[def] === atk && atk !== 'light' && atk !== 'dark') return 0.7;
  return 1;
}

const STAGE_NAME = ['', '幼體', '成體', '第三階段'];
const STAGE_MULT = [0, 1, 1.45, 2];
const STAR_MULT = [0, 1, 1.8, 3];

let album = [];                                     // 相簿裡的卡片
let teams = { td: [], dungeon: [], expedition: [] };
let progress = { td: 0, dungeon: 0, expedition: 0 };  // 各副本已通過的最高關卡
const MODE_NAME = { td: '護城', dungeon: '地下城', expedition: '遠征' };

function addAlbumCard(snap, stageNo, persObj, eye) {
  const id = 'c' + Date.now().toString(36) + Math.floor(Math.random() * 1e4);
  album.push({
    id, eye, stageNo, sp: JSON.parse(JSON.stringify(snap)),
    pers: persObj ? persObj.title : '個性未定', persType: persObj ? persObj.type : null,
    element: elementOf(snap.hue), at: Date.now()
  });
  // 新卡自動放進還沒滿的隊伍
  Object.keys(teams).forEach(m => { if (teams[m].length < 4) teams[m].push(id); });
  return id;
}
function cardById(id) { return album.find(c => c.id === id) || (typeof borrowed !== 'undefined' && borrowed && borrowed.id === id ? borrowed : undefined); }
// 補齊相簿：一隻瞳靈曾經有過的型態都要在相簿裡（舊存檔在有相簿之前長大的，也從現在的樣子還原回去）
function ensureHistory(eye, d) {
  if (!d || !d.sp) return;
  const have = new Set(album.filter(c => c.eye === eye).map(c => c.stageNo));
  const cur = d.stage === 'baby' ? 1 : (d.sp.evo === 3 ? 3 : 2);
  const base = Math.min(...album.filter(c => c.eye === eye).map(c => c.at), Date.now());
  const add = (stageNo, snap, persObj, k) => { const id = addAlbumCard(snap, stageNo, persObj, eye); cardById(id).at = base - 10 + k; };
  if (!have.has(1)) {
    const babyLook = Object.assign(JSON.parse(JSON.stringify(d.sp)), { stage: 'baby', form: null });
    delete babyLook.evo;
    add(1, babyLook, null, 0);
  }
  if (cur >= 2 && !have.has(2)) add(2, Object.assign(JSON.parse(JSON.stringify(d.sp)), { stage: 'adult', evo: 2 }), d.pers, 1);
  if (cur >= 3 && !have.has(3)) add(3, d.sp, d.pers, 2);
  album.sort((a, b) => a.at - b.at);
}
function careOfEye(eye) {
  if (eye === activeEye) return care;
  return (slots[eye] && slots[eye].care) || { love: 0, vigor: 0, wisdom: 0 };
}
// 卡片數值（star：局內合成的星等）
function cardStats(card, star = 1) {
  const c = cardCare(card), m = STAGE_MULT[card.stageNo] * STAR_MULT[star];
  return {
    hp: Math.round((30 + c.love * 0.8) * m),
    atk: Math.round((6 + c.vigor * 0.18) * m),
    rate: Math.round(Math.max(26, 62 - c.wisdom * 0.3)),     // 攻擊間隔（越小越快）
    element: card.element
  };
}
function liveName(card) { const s = card.eye === activeEye ? sp : slots[card.eye] && slots[card.eye].sp; return (s && s.name) || card.sp.name; }
function cardName(card) { return `${liveName(card)}・${STAGE_NAME[card.stageNo]}`; }

// ---------------- 畫一張卡 ----------------
function drawCard(card, x, y, w, h, opts = {}) {
  const E = ELEMENTS[card.element], ec = color(...E.col);
  const sel = opts.selected, star = opts.star || 1;
  noStroke(); fill(0, 0, 0, 70); rect(x + 4, y + 5, w, h, 10);
  fill(sel ? C.yellow : C.ink); rect(x, y, w, h, 10);
  fill(lerpColor(C.cream, ec, 0.18)); rect(x + 4, y + 4, w - 8, h - 8, 8);
  // 屬性標籤
  fill(ec); rect(x + 8, y + 8, 30, 24, 6); T(E.name, x + 23, y + 26, 16, C.white, CENTER, true);
  if (opts.showStage !== false) T(STAGE_NAME[card.stageNo], x + w - 10, y + 26, 13, C.navy, RIGHT, true);
  // 瞳靈
  const s = Math.max(1.5, Math.min(w / 30, (h - 70) / 28));
  blitSpirit(card.sp, x + w / 2, y + 38 + (h - 90) / 2, s, { noShadow: true });
  if (star > 1) T('★'.repeat(star), x + w / 2, y + 48, 16, color(230, 160, 20), CENTER, true);
  if (!opts.compact) {
    const st = cardStats(card, star);
    T(liveName(card), x + w / 2, y + h - 42, 15, C.ink, CENTER, true);
    T(`♥${st.hp}  ⚔${st.atk}`, x + w / 2, y + h - 16, 14, C.navy, CENTER, true);
  }
}

// ---------------- 相簿 ----------------
let albumBack = 'room';
// 相簿：卡片太多時可以用滾輪或右邊的捲軸捲動
let albumScroll = 0, teamScroll = 0;
const ALBUM_TOP = 140, ALBUM_BOTTOM = 630, ALBUM_CW = 170, ALBUM_CH = 230, ALBUM_ROW = 270;
function albumMaxScroll() { return Math.max(0, Math.ceil(album.length / 6) * ALBUM_ROW + 10 - (ALBUM_BOTTOM - ALBUM_TOP)); }
function drawScrollbar(x, top, bottom, scroll, maxScroll, onSet) {
  if (maxScroll <= 0) return;
  const h = bottom - top, bh = Math.max(40, h * h / (h + maxScroll)), by = top + (h - bh) * scroll / maxScroll;
  noStroke(); fill(255, 255, 255, 40); rect(x, top, 10, h, 5);
  fill(C.yellow); rect(x, by, 10, bh, 5);
  if (mouseIsPressed && mouseX > x - 12 && mouseX < x + 22 && mouseY > top && mouseY < bottom) onSet(constrain((mouseY - top - bh / 2) / (h - bh), 0, 1) * maxScroll);
}
function drawAlbum() {
  bgStars(C.navy);
  albumScroll = constrain(albumScroll, 0, albumMaxScroll());
  push();
  drawingContext.save(); drawingContext.beginPath(); drawingContext.rect(0, ALBUM_TOP, W, ALBUM_BOTTOM - ALBUM_TOP); drawingContext.clip();
  album.forEach((c, i) => {
    const x = 60 + (i % 6) * (ALBUM_CW + 22), y = ALBUM_TOP + 10 + Math.floor(i / 6) * ALBUM_ROW - albumScroll;
    if (y > ALBUM_BOTTOM || y + ALBUM_ROW < ALBUM_TOP) return;
    drawCard(c, x, y, ALBUM_CW, ALBUM_CH);
    T(EYE_SIDE_NAME[c.eye] + '・' + c.pers, x + ALBUM_CW / 2, y + ALBUM_CH + 18, 13, C.light, CENTER);
  });
  drawingContext.restore(); pop();
  drawScrollbar(W - 40, ALBUM_TOP, ALBUM_BOTTOM, albumScroll, albumMaxScroll(), v => albumScroll = v);
  T('遊戲相簿', 60, 86, 44, C.cream, LEFT, true);
  T(`收集到 ${album.length} 個型態・每個型態都是一張可以出戰的卡` + (albumMaxScroll() > 0 ? '・用滾輪往下看更多' : ''), 60, 124, 18, C.light);
  T('屬性相剋：火 → 木 → 水 → 火　光 ⇄ 暗（剋制時傷害 ×1.5）', W - 60, 124, 16, C.yellow, RIGHT, true);
  button('← 返回', 40, 650, 150, 52, () => scene = albumBack, { size: 20 });
}

// ---------------- 選隊伍 ----------------
let teamMode = 'td', teamNext = null;
function openTeam(mode, next) { teamMode = mode; teamNext = next; if (!teams[mode].length && album.length) teams[mode] = album.slice(0, 4).map(c => c.id); scene = 'team'; }
const TEAM_TOP = 378;
function teamMaxScroll() { return Math.max(0, Math.ceil(album.length / 8) * 196 + 10 - (H - 10 - TEAM_TOP)); }
function drawTeam() {
  bgStars(C.navy);
  const team = teams[teamMode] = teams[teamMode].filter(id => cardById(id));
  T(`${MODE_NAME[teamMode]}・出戰隊伍`, 60, 86, 42, C.cream, LEFT, true);
  T('點卡片加入／移出隊伍（最多 4 張）。戰鬥中會從這 4 種裡隨機抽卡', 60, 122, 18, C.light);
  // 隊伍格
  for (let i = 0; i < 4; i++) {
    const x = 60 + i * 150, y = 145;
    noStroke(); fill(255, 255, 255, 30); rect(x, y, 136, 180, 10);
    const c = cardById(team[i]);
    if (c) { drawCard(c, x, y, 136, 180, { compact: false }); btns.push({ x, y, w: 136, h: 180, onClick: () => { team.splice(i, 1); beep(500); } }); }
    else T('空', x + 68, y + 98, 22, C.light, CENTER, true);
  }
  if (borrowed) T(`＋ 借來的瞳靈：${borrowed.sp.name}（${borrowed.owner}），這一場會多帶這張`, 60, 346, 16, C.yellow, LEFT, true);
  else T('＋ 借來的瞳靈：到「好友」頁借好友的瞳靈，下一場可多帶 1 張', 60, 346, 15, C.light);
  // 複製到其他副本
  let bx = 680;
  Object.keys(MODE_NAME).filter(m => m !== teamMode).forEach(m => {
    button(`複製到${MODE_NAME[m]}`, bx, 160, 200, 48, () => { teams[m] = team.slice(); say(`已複製到${MODE_NAME[m]}的隊伍`); beep(880); saveState(); }, { size: 17 });
    bx += 214;
  });
  // 相簿
  T('相簿', 60, 368, 22, C.cream, LEFT, true);
  if (teamMaxScroll() > 0) T('用滾輪往下看更多', 130, 368, 15, C.light);
  teamScroll = constrain(teamScroll, 0, teamMaxScroll());
  push();
  drawingContext.save(); drawingContext.beginPath(); drawingContext.rect(0, TEAM_TOP, W, H - TEAM_TOP); drawingContext.clip();
  album.forEach((c, i) => {
    const x = 60 + (i % 8) * 146, y = TEAM_TOP + 6 + Math.floor(i / 8) * 196 - teamScroll;
    if (y > H || y + 196 < TEAM_TOP) return;
    const inTeam = team.includes(c.id);
    drawCard(c, x, y, 132, 180, { selected: inTeam });
    // 只有看得到的部分可以點
    const vy = Math.max(y, TEAM_TOP), vh = Math.min(y + 180, H) - vy;
    if (vh > 10) btns.push({ x, y: vy, w: 132, h: vh, onClick: () => {
      if (inTeam) team.splice(team.indexOf(c.id), 1);
      else if (team.length < 4) team.push(c.id); else { say('隊伍最多 4 張'); return; }
      beep(inTeam ? 500 : 800); saveState();
    } });
  });
  drawingContext.restore(); pop();
  drawScrollbar(W - 30, TEAM_TOP, H - 10, teamScroll, teamMaxScroll(), v => teamScroll = v);
  button('← 返回', 680, 250, 150, 52, () => { scene = 'gamemenu'; saveState(); }, { size: 20 });
  if (teamNext) button('選關卡 →', 1080, 250, 160, 52, () => { if (!team.length) { say('至少要放一張卡'); return; } saveState(); teamNext(); }, { size: 20, col: C.yellow, hoverCol: C.white });
}

// ---------------- 選關卡 ----------------
let levelMode = 'td', levelStart = null;
function openLevels(mode, start) { levelMode = mode; levelStart = start; scene = 'levels'; }
function drawLevels() {
  bgStars(C.navy);
  T(`${MODE_NAME[levelMode]}・選擇關卡`, 60, 90, 42, C.cream, LEFT, true);
  T(`已通過第 ${progress[levelMode]} 關・通過後才能挑戰下一關`, 60, 128, 18, C.light);
  for (let i = 1; i <= 10; i++) {
    const x = 90 + ((i - 1) % 5) * 220, y = 170 + Math.floor((i - 1) / 5) * 230;
    const open = i <= progress[levelMode] + 1, done = i <= progress[levelMode];
    button(open ? (levelMode === 'dungeon' ? `第 ${i} 層` : `第 ${i} 關`) : '未開放', x, y, 190, 150, () => { if (open) levelStart(i); }, { size: 28, disabled: !open, col: done ? C.mint : C.light });
    if (open) T('難度 ' + '◆'.repeat(Math.ceil(i / 2)), x + 95, y + 128, 14, C.navy, CENTER, true);
    if (open && levelMode === 'td') {
      T(TD_MAPS[i - 1].name + (TD_MAPS[i - 1].routes.length > 1 ? `（${TD_MAPS[i - 1].routes.length} 條路）` : ''), x + 95, y + 172, 14, C.cream, CENTER, true);
      if (TD_NEW[i]) T('新敵人：' + MON_TYPES[TD_NEW[i]].name, x + 95, y + 192, 13, C.yellow, CENTER, true);
    }
    if (open && levelMode === 'dungeon') { const B = DG_BOSSES[i - 1]; T('BOSS：' + B.name, x + 95, y + 172, 14, C.cream, CENTER, true); T(ELEMENTS[B.el].name + '屬性', x + 95, y + 192, 13, color(...ELEMENTS[B.el].col), CENTER, true); }
    if (open && levelMode === 'expedition') { const E = EX_STAGES[i - 1]; T(E.name, x + 95, y + 172, 14, C.cream, CENTER, true); if (E.newMsg) T(E.newMsg, x + 95, y + 192, 13, C.yellow, CENTER, true); }
  }
  if (levelMode === 'dungeon') {
    const ok = progress.dungeon >= 10;
    button(ok ? 'PVP 對戰' : 'PVP（通關第 10 層開放）', 900, 640, 320, 52, () => { say('PVP 對戰開發中，需要雲端伺服器'); beep(600); }, { size: 18, col: ok ? C.pink : C.light, disabled: !ok });
  }
  button('← 換隊伍', 60, 640, 180, 52, () => openTeam(levelMode, () => openLevels(levelMode, levelStart)), { size: 20 });
}
