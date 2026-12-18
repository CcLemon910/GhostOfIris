// =====================================================
//  乾瞪眼（眼睛 PVP 小遊戲）
//  ・跟你的瞳靈比，或兩個人一起擠在鏡頭前比：誰先眨眼誰就輸
//  ・用攝影機的 FaceMesh 偵測眨眼（最多 2 張臉，畫面左邊的人是 1P）
//  ・瞳靈會一直做鬼臉、講話想讓你眨眼；臉離開鏡頭太久也算輸
//  ・免體力；鍵盤 B ＝ 1P 眨眼、N ＝ 2P 眨眼（沒有攝影機時測試用）
// =====================================================

let stare = null;
const STARE_TEASE = ['眨一下嘛～', '你的眼睛好乾喔', '我可以撐很久喔！', '看這邊看這邊！', '嘿嘿嘿…', '眼淚快流出來了吧？', '咕嚕咕嚕～', '偷偷眨一下沒關係啦'];
function openStare() {
  loadAccount();
  stare = { phase: 'menu', mode: 1, t: 0, players: [stareP(), stareP()], loser: -1, tease: '', teaseT: 0, wiggle: 0, reward: null };
  scene = 'stare';
}
function stareP() { return { hist: [], base: 0, closed: false, ear: 0, seen: 0, lost: 0 }; }
function stareStart(mode) {
  stare.mode = mode; stare.phase = 'count'; stare.t = 0; stare.loser = -1; stare.reward = null;
  stare.players.forEach(p => { p.lost = 0; });
  // 瞳靈什麼時候會眨眼：悠哉的撐比較久、元氣的撐不久
  const k = { chill: 1.5, scholar: 1.25, tsundere: 1.2, gentle: 1.1, curious: 0.95, clingy: 0.9, prank: 0.9, genki: 0.75 }[pers && pers.type] || 1;
  stare.spiritAt = Math.round(60 * random(6, 22) * k);
  if (!camOn) toggleCam();
  beep(660);
}
// 由 sketch.js 的 FaceMesh 結果轉進來
function stareFaces(results) {
  if (!stare) return;
  const list = (results || []).filter(f => f.keypoints && f.keypoints.length >= 400)
    .map(f => ({ f, x: f.keypoints[1].x }))
    .sort((a, b) => b.x - a.x);            // 鏡像後：原始影像 x 大的人在畫面左邊 → 1P
  stare.faceN = list.length;
  list.slice(0, 2).forEach(({ f }, i) => {
    const k = f.keypoints, p = stare.players[i];
    const d = (a, b) => dist(k[a].x, k[a].y, k[b].x, k[b].y);
    const r = (d(160, 144) + d(159, 145) + d(158, 153)) / (3 * Math.max(1, d(33, 133)));
    const l = (d(385, 380) + d(386, 374) + d(387, 373)) / (3 * Math.max(1, d(362, 263)));
    p.ear = (r + l) / 2; p.seen = millis();
    p.hist.push(p.ear); if (p.hist.length > 90) p.hist.shift();
    const s = p.hist.slice().sort((a, b) => a - b); p.base = s[Math.floor(s.length * 0.8)];
    if (p.hist.length < 15) return;
    const closeTh = p.base * blinkRatio, openTh = p.base * (blinkRatio + 0.1);
    if (!p.closed && p.ear < closeTh) { p.closed = true; stareBlink(i); }
    else if (p.closed && p.ear > openTh) p.closed = false;
  });
}
function stareBlink(i) {
  if (stare && stare.online) { if (i === 0) stareOnlineBlink('blink'); return; }
  if (!stare || stare.phase !== 'play') return;
  if (stare.mode === 1 && i > 0) return;
  stareEnd(i, '眨眼了！');
}
function stareEnd(loser, why) {
  stare.phase = 'result'; stare.loser = loser; stare.why = why;
  const sec = Math.round(stare.t / 6) / 10;
  stare.sec = sec;
  if (stare.mode === 1) {
    const win = loser === 1;
    const c = win ? 5 + Math.floor(sec / 3) : 1 + Math.floor(sec / 6), l = win ? 3 : 1;
    stare.reward = { coins: c, love: l };
    coins += c; addCare('love', l);
    if (win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else beep(200, 0.3, 'sawtooth');
  } else {
    stare.reward = { coins: 3, love: 1 }; coins += 3; addCare('love', 1);
    beep(988); setTimeout(() => beep(1318, 0.2, 'triangle'), 120);
  }
  if (typeof account !== 'undefined' && account) {
    if (!account.stareBest || sec > account.stareBest) account.stareBest = sec;
    if (stare.mode === 1 && loser === 1) account.stareWins = (account.stareWins || 0) + 1;
    saveAccount();
  }
  saveState();
}
function stareUpdate() {
  stare.t++;
  if (stare.phase === 'count' && stare.t >= 180) { stare.phase = 'play'; stare.t = 0; beep(1046, 0.15); }
  if (stare.phase !== 'play') return;
  // 臉離開鏡頭 1.5 秒以上算輸（有開攝影機、而且偵測過臉才算）
  const need = stare.mode;
  for (let i = 0; i < need; i++) {
    const p = stare.players[i];
    if (camOn && p.seen && millis() - p.seen > 1500) { stareEnd(i, '眼睛離開鏡頭了！'); return; }
  }
  if (stare.mode === 1) {
    if (stare.t >= stare.spiritAt) { stareEnd(1, `${sp.name}忍不住眨眼了！`); return; }
    if (stare.t % 150 === 75 && random() < 0.7) { stare.tease = random(STARE_TEASE); stare.teaseT = 110; stare.wiggle = 40; beep(500 + random(400), 0.05, 'triangle'); }
  }
}
function drawStare() {
  if (stare.online) { drawStareOnline(); return; }
  stareUpdate();
  bgStars(color(52, 40, 84));
  T('乾瞪眼', 60, 84, 44, C.cream, LEFT, true);
  T('誰先眨眼誰就輸！（遊戲中眨眼不會補體力）', 60, 120, 18, C.light);
  // 攝影機畫面
  const vx = 860, vy = 40, vw = 380, vh = 285;
  pbox(vx, vy, vw, vh, C.ink);
  if (camOn && video && video.loadedmetadata) {
    push(); translate(vx + 4 + vw - 8, vy + 4); scale(-1, 1); smooth(); image(video, 0, 0, vw - 8, vh - 8); noSmooth(); pop();
    T(`偵測到 ${stare.faceN || 0} 張臉`, vx + 14, vy + 28, 15, C.yellow, LEFT, true);
  } else {
    T(camStatus || '攝影機還沒開', vx + vw / 2, vy + vh / 2, 18, C.light, CENTER, true);
  }
  // 每位玩家的眼睛開合
  for (let i = 0; i < stare.mode; i++) {
    const p = stare.players[i], y = vy + vh + 22 + i * 30;
    T(`${i + 1}P`, vx, y + 14, 16, C.cream, LEFT, true);
    fill(C.ink); rect(vx + 40, y, 300, 18, 5);
    const v = p.base ? constrain(p.ear / p.base, 0, 1.2) / 1.2 : 0;
    fill(p.closed ? color(250, 110, 120) : color(130, 220, 150)); rect(vx + 42, y + 2, 296 * v, 14, 4);
    stroke(255, 230, 120); strokeWeight(2); const tx = vx + 42 + 296 * blinkRatio / 1.2; line(tx, y - 2, tx, y + 20); noStroke();
  }
  if (stare.phase === 'menu') {
    pbox(60, 160, 360, 300, C.cream);
    T('一個人', 240, 210, 30, C.ink, CENTER, true);
    blitSpirit(sp, 240, 300, 5, { noShadow: true });
    T(`跟${sp.name}比賽`, 240, 400, 17, C.navy, CENTER, true);
    button('開始', 160, 412, 160, 40, () => stareStart(1), { size: 19, col: C.yellow, hoverCol: C.white });
    pbox(450, 160, 360, 300, C.cream);
    T('兩個人', 630, 210, 30, C.ink, CENTER, true);
    T('兩個人一起擠到鏡頭前', 630, 280, 18, C.navy, CENTER, true);
    T('畫面左邊是 1P、右邊是 2P', 630, 312, 18, C.navy, CENTER, true);
    T('先眨眼的人輸', 630, 344, 18, C.navy, CENTER, true);
    button('開始', 550, 412, 160, 40, () => stareStart(2), { size: 19, col: C.yellow, hoverCol: C.white });
    T(`最佳紀錄：${account && account.stareBest ? account.stareBest + ' 秒' : '還沒有'}　贏過瞳靈 ${account ? account.stareWins || 0 : 0} 次`, 60, 500, 17, C.light, LEFT, true);
    T('小提醒：眼睛很乾的話就休息一下，不要硬撐喔', 60, 530, 15, C.light);
    button('← 回小遊戲', 60, 640, 200, 56, () => { scene = 'gamemenu'; stare = null; }, { size: 20 });
    return;
  }
  // 對戰中
  const big = stare.mode === 1;
  if (big) {
    const closed = stare.phase === 'result' && stare.loser === 1;
    const wig = stare.wiggle > 0 ? Math.sin(frameCount * 0.6) * 10 : 0; if (stare.wiggle > 0) stare.wiggle--;
    blitSpirit(sp, 420 + wig, 380, 11, { noShadow: true, closed });
    if (stare.teaseT > 0 && stare.phase === 'play') { stare.teaseT--; pbox(560, 170, 260, 64, C.white); T(stare.tease, 690, 210, 20, C.ink, CENTER, true); }
  } else {
    T('1P', 230, 330, 80, C.pink, CENTER, true); T('VS', 430, 330, 50, C.cream, CENTER, true); T('2P', 630, 330, 80, color(120, 180, 255), CENTER, true);
  }
  if (stare.phase === 'count') {
    const n = 3 - Math.floor(stare.t / 60);
    fill(20, 20, 40, 120); rect(0, 0, 840, H);
    T(String(n), 420, 360, 140, C.yellow, CENTER, true);
    T('睜大眼睛，準備…', 420, 440, 26, C.cream, CENTER, true);
  }
  if (stare.phase === 'play') {
    T(`${(stare.t / 60).toFixed(1)} 秒`, 420, 640, 48, C.yellow, CENTER, true);
    if (camOn && (stare.faceN || 0) < stare.mode) T(stare.mode === 2 ? '需要兩張臉都在鏡頭裡' : '請看著鏡頭', 420, 690, 18, color(255, 160, 140), CENTER, true);
  }
  if (stare.phase === 'result') {
    fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 280, 170, 560, 370, C.cream);
    let title;
    if (stare.mode === 1) title = stare.loser === 1 ? '你贏了！' : `${sp.name}贏了！`;
    else title = `${stare.loser === 0 ? '2P' : '1P'} 獲勝！`;
    T(title, W / 2, 240, 40, C.ink, CENTER, true);
    T(stare.mode === 2 ? `${stare.loser + 1}P ${stare.why}` : stare.why, W / 2, 288, 20, C.navy, CENTER, true);
    T(`撐了 ${stare.sec} 秒`, W / 2, 330, 24, C.navy, CENTER, true);
    T(`金幣 +${stare.reward.coins}　親密 +${stare.reward.love}`, W / 2, 378, 24, color(180, 120, 20), CENTER, true);
    button('再一次', W / 2 - 250, 430, 230, 64, () => stareStart(stare.mode), { size: 22, col: C.yellow, hoverCol: C.white });
    button('不玩了', W / 2 + 20, 430, 230, 64, () => { stare.phase = 'menu'; }, { size: 22 });
  }
}
function stareKey(k) {
  if (k === 'b' || k === 'B') stareBlink(0);
  if (k === 'n' || k === 'N') stareBlink(1);
  if (k === ']') blinkRatio = Math.min(0.95, blinkRatio + 0.02);
  if (k === '[') blinkRatio = Math.max(0.5, blinkRatio - 0.02);
}
