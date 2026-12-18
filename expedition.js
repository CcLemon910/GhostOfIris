// =====================================================
//  遠征（橫向推進）
//  ・左邊是我方的「瞳之屋」，右邊是敵人的塔；打掉敵人的塔就贏
//  ・不用抽卡：下面 4 個按鈕就是隊伍裡的 4 張卡，魔力夠、冷卻好了就能按，派出去的瞳靈會自己往前走、碰到敵人就打
//  ・魔力每局從 0 開始自動增加；可以花魔力升級「魔力瓶」，回得更快、存得更多
//  ・瞳靈的角色跟著養成值：親密最高＝坦克（血厚走慢）、活力最高＝突擊（走快打痛）、智慧最高＝遠程（站後面打）
//  ・「瞳光砲」充好之後可以把畫面上的敵人全部往後推並造成傷害
//  ・敵人的塔血量剩一半時，會一口氣衝出一大波（第 5、10 關還會出現隊長）
// =====================================================

const EX_GROUND = 470, EX_BASE_X = 110, EX_TOWER_X = 1170;
const EX_COST = [0, 15, 30, 50], EX_CD = [0, 120, 240, 360];       // 依階段：魔力花費、冷卻（幀）
const EX_WALLET = [{ cap: 50, every: 20 }, { cap: 80, every: 16 }, { cap: 120, every: 13 }, { cap: 170, every: 10 }, { cap: 230, every: 8 }];
const EX_WALLET_COST = [20, 35, 55, 80];
const EX_CANNON = 60 * 25;

const EX_ROLE = {
  love: { name: '坦克', hp: 1.5, atk: 0.8, speed: 0.9, range: 34 },
  vigor: { name: '突擊', hp: 0.9, atk: 1.3, speed: 1.6, range: 30 },
  wisdom: { name: '遠程', hp: 0.65, atk: 1.0, speed: 1.1, range: 160 }
};
// 敵人種類（倍率）
const EX_ENEMY = {
  grunt: { name: '影子兵', hp: 1, atk: 1, speed: 0.8, range: 30, rate: 50 },
  runner: { name: '快腳影', hp: 0.5, atk: 0.7, speed: 1.8, range: 26, rate: 36 },
  brute: { name: '大塊頭', hp: 3.2, atk: 1.8, speed: 0.5, range: 40, rate: 70, big: 1.6 },
  archer: { name: '影弓手', hp: 0.7, atk: 0.9, speed: 0.7, range: 150, rate: 60 },
  shield: { name: '盾影', hp: 1.6, atk: 0.8, speed: 0.65, range: 30, rate: 55, shield: true },
  captain: { name: '影子隊長', hp: 16, atk: 3, speed: 0.45, range: 50, rate: 70, big: 2.4 }
};
const EX_STAGES = [
  { name: '黃昏草原', sky: [250, 196, 150], gnd: [120, 170, 100], els: ['wood'], types: ['grunt'] },
  { name: '風車小丘', sky: [190, 220, 250], gnd: [130, 180, 90], els: ['wood', 'water'], types: ['grunt', 'runner'], newMsg: '新敵人：快腳影' },
  { name: '海邊沙灘', sky: [150, 210, 240], gnd: [230, 210, 150], els: ['water'], types: ['grunt', 'runner', 'brute'], newMsg: '新敵人：大塊頭' },
  { name: '火山腳下', sky: [210, 120, 100], gnd: [110, 80, 70], els: ['fire'], types: ['grunt', 'brute', 'archer'], newMsg: '新敵人：影弓手' },
  { name: '光之神殿', sky: [250, 236, 180], gnd: [220, 200, 160], els: ['light', 'fire'], types: ['grunt', 'runner', 'archer', 'brute'], captain: true, newMsg: '影子隊長登場' },
  { name: '霧之森', sky: [150, 170, 160], gnd: [70, 110, 80], els: ['wood', 'dark'], types: ['grunt', 'runner', 'shield', 'archer'], newMsg: '新敵人：盾影' },
  { name: '冰原', sky: [200, 225, 245], gnd: [235, 240, 250], els: ['water', 'light'], types: ['runner', 'brute', 'shield', 'archer'] },
  { name: '影之城下町', sky: [120, 100, 150], gnd: [90, 80, 100], els: ['dark', 'fire'], types: ['grunt', 'brute', 'shield', 'archer', 'runner'] },
  { name: '月夜荒野', sky: [60, 60, 110], gnd: [70, 70, 90], els: ['dark', 'water', 'wood'], types: ['runner', 'brute', 'shield', 'archer'], captain: true },
  { name: '瞳之塔', sky: [40, 30, 70], gnd: [60, 50, 80], els: ['dark', 'light', 'fire', 'water', 'wood'], types: ['grunt', 'runner', 'brute', 'shield', 'archer'], captain: true, newMsg: '最終關' }
];
function exStageStats(n) {
  return {
    eHp: 38 * Math.pow(1.28, n - 1), eAtk: 6 * Math.pow(1.22, n - 1),
    towerHp: Math.round(700 * Math.pow(1.28, n - 1)),
    gap: Math.max(70, 230 - n * 16)          // 平常出兵間隔（幀）
  };
}

let ex = null, exGfxCache = {};
function exRoleOf(card) {
  const c = cardCare(card);
  const k = STAT_KEYS.reduce((a, b) => (c[b] > c[a] ? b : a), 'love');
  return k;
}
function startExpedition(n) {
  Object.values(exGfxCache).forEach(g => g.remove()); exGfxCache = {};
  const S = EX_STAGES[n - 1], st = exStageStats(n);
  const team = withBorrowed(teams.expedition.map(cardById).filter(Boolean).slice(0, 4));
  ex = {
    n, S, st, team, t: 0, mana: 0, wallet: 0, cds: team.map(() => 0),
    base: { hp: 500, maxHp: 500 }, tower: { hp: st.towerHp, maxHp: st.towerHp, shake: 0 },
    units: [], enemies: [], shots: [], fx: [], spawnT: 90, rushDone: false, cannon: 0, cannonFx: 0, pending: [], over: null, sent: 0, killed: 0
  };
  scene = 'expedition';
}
function exSprite(card) {
  if (exGfxCache[card.id]) return exGfxCache[card.id];
  const spr = card.sp, [tw, th] = spriteDims(spr), gw = tw + 2 * PADX, gh = th + PADY + 4;
  const g = createGraphics(gw, gh); g.pixelDensity(1); g.noSmooth(); g.clear();
  drawSpirit(g, spr, PADX, PADY, 1, { noShadow: true });
  g.footY = PADY + th; g.cx = PADX + tw / 2;
  return exGfxCache[card.id] = g;
}
function exEnemyGfx(el) {
  const key = 'e_' + el;
  if (exGfxCache[key]) return exGfxCache[key];
  const g = createGraphics(10, 10); g.pixelDensity(1); g.noSmooth(); g.clear();
  drawIcon(g, TD_MON_SPR, { o: color(30, 26, 44), b: lerpColor(color(60, 50, 85), color(...ELEMENTS[el].col), 0.5), w: color(255), k: color(20), m: color(250, 80, 120) }, 0, 0, 1);
  return exGfxCache[key] = g;
}

// ---------------- 操作 ----------------
function exSend(i) {
  if (!ex || ex.over) return;
  const card = ex.team[i]; if (!card) return;
  const cost = EX_COST[card.stageNo];
  if (ex.cds[i] > 0) return;
  if (ex.mana < cost) { beep(200); return; }
  ex.mana -= cost; ex.cds[i] = EX_CD[card.stageNo];
  const st = cardStats(card, 1), R = EX_ROLE[exRoleOf(card)];
  const hp = Math.round(st.hp * R.hp);
  ex.units.push({ card, x: EX_BASE_X + 40, hp, maxHp: hp, atk: Math.max(1, Math.round(st.atk * R.atk)), rate: st.rate, el: st.element, speed: R.speed, range: R.range, ranged: R.range > 100, cd: 0, kb: 0, kbDone: false, yOff: random(-10, 10), bob: random(TWO_PI), scale: card.stageNo === 1 ? 2.2 : 2 });
  ex.sent++;
  beep(660, 0.05); beep(990, 0.07, 'triangle');
}
function exUpgradeWallet() {
  if (!ex || ex.over || ex.wallet >= EX_WALLET.length - 1) return;
  const c = EX_WALLET_COST[ex.wallet];
  if (ex.mana < c) { beep(200); return; }
  ex.mana -= c; ex.wallet++; beep(880); beep(1320, 0.1, 'triangle');
}
function exFireCannon() {
  if (!ex || ex.over || ex.cannon < EX_CANNON) return;
  ex.cannon = 0; ex.cannonFx = 40;
  ex.enemies.forEach(e => { e.hp -= Math.round(e.maxHp * 0.25 + ex.st.eAtk * 3); e.x = Math.min(EX_TOWER_X - 30, e.x + 120); e.kb = 12; });
  exCleanup();
  beep(220, 0.3, 'sawtooth', 0.07); beep(1760, 0.2, 'triangle');
}

// ---------------- 更新 ----------------
function exSpawn(type, el) {
  const E = EX_ENEMY[type], st = ex.st;
  const hp = Math.round(st.eHp * E.hp);
  ex.enemies.push({ type, x: EX_TOWER_X - 40, hp, maxHp: hp, atk: Math.max(1, Math.round(st.eAtk * E.atk)), rate: E.rate, el: el || random(ex.S.els), speed: E.speed, range: E.range, ranged: E.range > 100, shield: !!E.shield, cd: 0, kb: 0, kbDone: false, yOff: random(-8, 8), big: E.big || 1 });
}
function exCleanup() {
  const before = ex.enemies.length;
  ex.enemies = ex.enemies.filter(e => e.hp > 0);
  const k = before - ex.enemies.length;
  if (k > 0) { ex.killed += k; ex.mana = Math.min(EX_WALLET[ex.wallet].cap, ex.mana + k * (2 + ex.n)); }
  ex.units = ex.units.filter(u => u.hp > 0);
}
function exHit(target, dmg, isEnemy) {
  target.hp -= dmg;
  // 血量掉到一半時被擊退一次（像貓咪大戰爭）
  if (!target.kbDone && target.hp < target.maxHp / 2 && target.hp > 0) { target.kbDone = true; target.kb = 14; }
  ex.fx.push({ x: target.x, y: EX_GROUND - 50 + target.yOff, t: 30, text: '-' + dmg, col: isEnemy ? [255, 240, 140] : [255, 120, 120] });
}
function exUpdate() {
  if (ex.over) return;
  ex.t++;
  const Wt = EX_WALLET[ex.wallet];
  if (ex.t % Wt.every === 0) ex.mana = Math.min(Wt.cap, ex.mana + 1);
  ex.cds = ex.cds.map(c => Math.max(0, c - 1));
  ex.cannon = Math.min(EX_CANNON, ex.cannon + 1);
  // 出兵
  ex.pending = ex.pending.filter(p => { if (p.t <= ex.t) { exSpawn(p.type); return false; } return true; });
  if (--ex.spawnT <= 0) {
    const late = ex.t > 60 * 50 ? 0.75 : 1;
    ex.spawnT = Math.round(ex.st.gap * late * random(0.7, 1.3));
    const types = ex.S.types, pick = ex.t < 60 * 8 ? types[0] : random(types);
    exSpawn(pick);
    if (ex.n >= 6 && random() < 0.25) exSpawn(random(types));
  }
  if (!ex.rushDone && ex.tower.hp < ex.tower.maxHp / 2) {
    ex.rushDone = true;
    ex.fx.push({ x: 900, y: 200, t: 90, text: '敵人大舉進攻！', col: [255, 120, 100], big: true });
    const cnt = 3 + Math.floor(ex.n / 2);
    for (let k = 0; k < cnt; k++) ex.pending.push({ t: ex.t + k * 24, type: random(ex.S.types) });
    if (ex.S.captain) ex.pending.push({ t: ex.t + cnt * 24 + 20, type: 'captain' });
    beep(140, 0.4, 'sawtooth', 0.06);
  }
  // 我方瞳靈
  const frontEnemy = () => ex.enemies.reduce((m, e) => (!m || e.x < m.x ? e : m), null);
  ex.units.forEach(u => {
    if (u.kb > 0) { u.x -= 4; u.kb--; return; }
    u.cd = Math.max(0, u.cd - 1);
    const f = frontEnemy();
    const dE = f ? f.x - u.x : Infinity, dT = EX_TOWER_X - 50 - u.x;
    if (Math.min(dE, dT) <= u.range) {
      if (u.cd === 0) {
        u.cd = u.rate; u.atkT = 8;
        const crit = random() < 0.08;
        if (dE <= u.range) {
          let dmg = Math.round(u.atk * elemMult(u.el, f.el) * (crit ? 1.8 : 1));
          if (f.shield && BEATS[u.el] !== f.el) dmg = Math.round(dmg * 0.4);
          if (u.ranged) ex.shots.push({ x: u.x + 10, y: EX_GROUND - 34 + u.yOff, tx: f.x, t: 14, col: ELEMENTS[u.el].col });
          exHit(f, Math.max(1, dmg), true);
        } else {
          const dmg = Math.round(u.atk * (crit ? 1.8 : 1));
          ex.tower.hp = Math.max(0, ex.tower.hp - dmg); ex.tower.shake = 6;
          ex.fx.push({ x: EX_TOWER_X + random(-20, 20), y: 300, t: 30, text: '-' + dmg, col: [255, 240, 140] });
          if (u.ranged) ex.shots.push({ x: u.x + 10, y: EX_GROUND - 34 + u.yOff, tx: EX_TOWER_X - 30, t: 14, col: ELEMENTS[u.el].col });
        }
        beep(crit ? 1500 : 1000 + random(200), 0.03);
      }
    } else u.x += u.speed;
  });
  // 敵人
  const frontUnit = () => ex.units.reduce((m, u) => (!m || u.x > m.x ? u : m), null);
  ex.enemies.forEach(e => {
    if (e.kb > 0) { e.x = Math.min(EX_TOWER_X - 30, e.x + 4); e.kb--; return; }
    e.cd = Math.max(0, e.cd - 1);
    const f = frontUnit();
    const dU = f ? e.x - f.x : Infinity, dB = e.x - (EX_BASE_X + 40);
    if (Math.min(dU, dB) <= e.range) {
      if (e.cd === 0) {
        e.cd = e.rate; e.atkT = 8;
        if (dU <= e.range) { exHit(f, Math.max(1, Math.round(e.atk * elemMult(e.el, f.el))), false); if (e.ranged) ex.shots.push({ x: e.x - 10, y: EX_GROUND - 30 + e.yOff, tx: f.x, t: 14, col: [60, 40, 90] }); }
        else { ex.base.hp = Math.max(0, ex.base.hp - e.atk); ex.fx.push({ x: EX_BASE_X, y: 330, t: 30, text: '-' + e.atk, col: [255, 110, 110] }); }
        beep(300, 0.03);
      }
    } else e.x -= e.speed;
  });
  exCleanup();
  ex.shots.forEach(s => s.t--); ex.shots = ex.shots.filter(s => s.t > 0);
  ex.fx.forEach(f => f.t--); ex.fx = ex.fx.filter(f => f.t > 0);
  if (ex.tower.hp <= 0) exEnd(true);
  else if (ex.base.hp <= 0) exEnd(false);
}
function exEnd(win) {
  if (ex.over) return;
  const sec = Math.round(ex.t / 60);
  const coinGain = win ? 12 + ex.n * 4 : 3 + Math.floor(ex.n / 2) + Math.floor(ex.killed / 4);
  const vigorGain = Math.round((3 + (win ? ex.n * 1.2 : Math.min(6, sec / 20))) * 10) / 10;
  ex.over = { win, coins: coinGain, vigor: vigorGain, sec };
  coins += coinGain;
  if (win && ex.n > progress.expedition) progress.expedition = ex.n;
  if (win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else beep(160, 0.4, 'sawtooth');
}
function exExit() {
  const o = ex.over; scene = 'room';
  addCare('vigor', o.vigor); showBubble(persLine(pers, 'play'), 150);
  say(o.win ? `攻下${ex.S.name}的塔！金幣 +${o.coins}` : `撤退了…金幣 +${o.coins}`, 160);
  Object.values(exGfxCache).forEach(g => g.remove()); exGfxCache = {};
  ex = null; saveState();
}

// ---------------- 畫面 ----------------
function drawExpedition() {
  exUpdate();
  const S = ex.S, sky = color(...S.sky), gnd = color(...S.gnd);
  noStroke();
  for (let y = 0; y < EX_GROUND; y += 10) { fill(lerpColor(sky, color(255, 255, 255), y / EX_GROUND * 0.4)); rect(0, y, W, 10); }
  // 遠山
  fill(lerpColor(sky, gnd, 0.45));
  for (let x = 0; x < W; x += 8) { const h = 60 + 40 * Math.sin(x * 0.006 + ex.n) + 20 * Math.sin(x * 0.017); rect(x, EX_GROUND - h, 8, h); }
  fill(gnd); rect(0, EX_GROUND, W, 100);
  fill(lerpColor(gnd, color(0), 0.15)); for (let x = 0; x < W; x += 32) rect(x + (x / 32 % 2) * 8, EX_GROUND + 6, 16, 6);
  // 我方瞳之屋
  const bx = EX_BASE_X;
  fill(C.ink); rect(bx - 54, EX_GROUND - 150, 108, 150, 8);
  fill(C.cream); rect(bx - 48, EX_GROUND - 144, 96, 140, 6);
  fill(C.pink); triangle(bx - 64, EX_GROUND - 146, bx + 64, EX_GROUND - 146, bx, EX_GROUND - 210);
  fill(255); ellipse(bx, EX_GROUND - 96, 64, 38); fill(lerpColor(color(...ELEMENTS[ex.team[0] ? ex.team[0].element : 'light'].col), color(0), 0.2)); ellipse(bx, EX_GROUND - 96, 30, 30); fill(20); ellipse(bx, EX_GROUND - 96, 13, 13); fill(255); ellipse(bx + 5, EX_GROUND - 101, 6, 6);
  fill(C.ink); rect(bx - 16, EX_GROUND - 50, 32, 50, 4);
  // 敵人的塔
  const tx = EX_TOWER_X + (ex.tower.shake > 0 ? random(-3, 3) : 0); if (ex.tower.shake > 0) ex.tower.shake--;
  fill(30, 24, 46); rect(tx - 56, EX_GROUND - 250, 112, 250, 6);
  fill(60, 50, 86); rect(tx - 48, EX_GROUND - 242, 96, 234, 4);
  for (let k = 0; k < 5; k++) { fill(30, 24, 46); rect(tx - 56 + k * 24, EX_GROUND - 270, 16, 24); }
  fill(250, 80, 120, 150 + 100 * Math.sin(frameCount * 0.1)); ellipse(tx, EX_GROUND - 180, 34, 22); fill(20); ellipse(tx, EX_GROUND - 180, 12, 12);
  fill(20, 16, 30); rect(tx - 20, EX_GROUND - 60, 40, 60, 20, 20, 0, 0);
  // 血條
  const bar = (x, y, w, v, max, col, label) => { fill(C.ink); rect(x, y, w, 18, 5); fill(col); rect(x + 3, y + 3, (w - 6) * Math.max(0, v / max), 12, 3); T(label, x + w / 2, y + 14, 12, C.white, CENTER, true); };
  bar(20, 20, 220, ex.base.hp, ex.base.maxHp, color(240, 110, 140), `瞳之屋 ${ex.base.hp}/${ex.base.maxHp}`);
  bar(W - 260, 20, 240, ex.tower.hp, ex.tower.maxHp, color(170, 110, 230), `敵塔 ${ex.tower.hp}/${ex.tower.maxHp}`);
  T(`遠征第 ${ex.n} 關・${S.name}`, W / 2, 34, 22, C.ink, CENTER, true);
  T(`${Math.floor(ex.t / 3600)}:${String(Math.floor(ex.t / 60) % 60).padStart(2, '0')}`, W / 2, 58, 16, C.ink, CENTER, true);
  // 單位（由後往前畫）
  noSmooth();
  ex.enemies.forEach(e => {
    const g = exEnemyGfx(e.el), s = 5 * e.big, y = EX_GROUND + e.yOff - 4;
    const lunge = e.atkT > 0 ? -6 : 0; if (e.atkT > 0) e.atkT--;
    image(g, e.x - 5 * s + lunge, y - 10 * s + Math.sin(frameCount * 0.2 + e.x) * 1.5, 10 * s, 10 * s);
    if (e.shield) { fill(180, 190, 220); rect(e.x - 5 * s - 6 + lunge, y - 7 * s, 8, 5 * s, 3); }
    if (e.type === 'archer') { stroke(90, 60, 40); strokeWeight(3); noFill(); arc(e.x - 5 * s, y - 5 * s, 16, 30, HALF_PI, PI + HALF_PI); noStroke(); }
    fill(C.ink); rect(e.x - 18, y - 10 * s - 10, 36, 6, 2); fill(230, 90, 100); rect(e.x - 17, y - 10 * s - 9, 34 * Math.max(0, e.hp / e.maxHp), 4, 2);
  });
  ex.units.slice().sort((a, b) => a.yOff - b.yOff).forEach(u => {
    const g = exSprite(u.card), s = u.scale, y = EX_GROUND + u.yOff - 2;
    const lunge = u.atkT > 0 ? 6 : 0; if (u.atkT > 0) u.atkT--;
    const hop = u.cd === 0 ? Math.abs(Math.sin(frameCount * 0.25 + u.bob)) * 4 : 0;
    image(g, u.x - g.cx * s + lunge, y - g.footY * s - hop, g.width * s, g.height * s);
    fill(C.ink); rect(u.x - 18, y - g.footY * s - 12, 36, 6, 2); fill(120, 230, 120); rect(u.x - 17, y - g.footY * s - 11, 34 * Math.max(0, u.hp / u.maxHp), 4, 2);
  });
  ex.shots.forEach(s => { const k = 1 - s.t / 14, x = lerp(s.x, s.tx, k); fill(...s.col); rect(x - 5, s.y - 3 - Math.sin(k * PI) * 20, 10, 6, 3); });
  if (ex.cannonFx > 0) { ex.cannonFx--; fill(255, 250, 200, ex.cannonFx * 6); rect(EX_BASE_X, EX_GROUND - 120, W, 90); fill(255, 255, 255, ex.cannonFx * 5); rect(EX_BASE_X, EX_GROUND - 90, W, 30); }
  ex.fx.forEach(f => { const a = constrain(f.t * 9, 0, 255); textSize(f.big ? 34 : 18); textStyle(BOLD); textAlign(CENTER); fill(20, 20, 40, a); text(f.text, f.x + 2, f.y - (30 - f.t) * 0.8 + 2); fill(...f.col, a); text(f.text, f.x, f.y - (30 - f.t) * 0.8); });
  // 下方控制列
  noStroke(); fill(26, 24, 46, 245); rect(0, 572, W, 148);
  const Wt = EX_WALLET[ex.wallet];
  T(`魔力 ${ex.mana} / ${Wt.cap}`, 30, 604, 20, color(140, 180, 255), LEFT, true);
  fill(C.ink); rect(30, 614, 200, 16, 5); fill(120, 170, 255); rect(32, 616, 196 * ex.mana / Wt.cap, 12, 4);
  const wl = ex.wallet >= EX_WALLET.length - 1;
  button(wl ? '魔力瓶 MAX' : `魔力瓶 Lv${ex.wallet + 1}→${ex.wallet + 2}（${EX_WALLET_COST[ex.wallet]}）`, 30, 642, 200, 52, () => exUpgradeWallet(), { size: 15, col: C.mint, disabled: wl || ex.mana < (EX_WALLET_COST[ex.wallet] || 0) || !!ex.over });
  const exN = Math.max(4, ex.team.length), exStep = 660 / exN;
  for (let i = 0; i < exN; i++) {
    const x = 270 + i * exStep, y = 586, w = exStep - 15, h = 120, card = ex.team[i];
    if (!card) { noFill(); stroke(255, 255, 255, 50); strokeWeight(2); rect(x, y, w, h, 10); noStroke(); T('空', x + w / 2, y + 66, 18, color(255, 255, 255, 80), CENTER, true); continue; }
    const cost = EX_COST[card.stageNo], ready = ex.cds[i] === 0, can = ready && ex.mana >= cost && !ex.over;
    const hv = mouseX > x && mouseX < x + w && mouseY > y && mouseY < y + h;
    fill(can ? (hv ? C.yellow : C.cream) : color(130, 130, 150)); rect(x, y + (hv && can ? 2 : 0), w, h, 10);
    const g = exSprite(card), gk = 2.08 * w / 150; image(g, x + 10 * w / 150, y + 8, g.width * gk, g.height * gk);
    const R = EX_ROLE[exRoleOf(card)];
    T(liveName(card), x + w - 8, y + 26, 13, C.ink, RIGHT, true);
    T(`${ELEMENTS[card.element].name}・${R.name}`, x + w - 8, y + 46, 13, color(...ELEMENTS[card.element].col), RIGHT, true);
    T(STAGE_NAME[card.stageNo], x + w - 8, y + 64, 12, C.navy, RIGHT, true);
    fill(C.ink); rect(x + 8, y + h - 30, w - 16, 22, 6);
    T(`魔力 ${cost}`, x + w / 2, y + h - 14, 15, ex.mana >= cost ? color(140, 190, 255) : color(200, 120, 120), CENTER, true);
    if (!ready) { fill(0, 0, 0, 120); const k = ex.cds[i] / EX_CD[card.stageNo]; rect(x, y, w, h * k, 10); }
    if (hv && can) cursor(HAND);
    btns.push({ x, y, w, h, onClick: () => exSend(i), disabled: !can });
  }
  const cr = ex.cannon >= EX_CANNON;
  button(cr ? '瞳光砲！' : `瞳光砲 ${Math.floor(ex.cannon / EX_CANNON * 100)}%`, 950, 590, 170, 60, () => exFireCannon(), { size: 19, col: C.pink, hoverCol: C.yellow, disabled: !cr || !!ex.over });
  button('撤退', 1140, 590, 110, 60, () => exEnd(false), { size: 18, disabled: !!ex.over });
  T('也可以按鍵盤 1～4 派出、空白鍵發射瞳光砲', 1100, 690, 13, C.light, CENTER);
  if (ex.over) {
    fill(20, 22, 40, 180); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 270, 170, 540, 360, C.cream);
    T(ex.over.win ? '攻下敵人的塔了！' : '瞳之屋被攻破了…', W / 2, 240, 34, C.ink, CENTER, true);
    T(`派出 ${ex.sent} 隻・打倒 ${ex.killed} 個敵人・${ex.over.sec} 秒`, W / 2, 290, 19, C.navy, CENTER, true);
    T(`金幣 +${ex.over.coins}　活力 +${ex.over.vigor}`, W / 2, 342, 26, color(180, 120, 20), CENTER, true);
    if (ex.over.win && ex.n === 10) T('遠征全部通關！', W / 2, 384, 20, C.pink, CENTER, true);
    button('回到房間', W / 2 - 120, 420, 240, 64, () => exExit(), { size: 24, col: C.yellow, hoverCol: C.white });
  }
}
function exKey(k) {
  if (!ex || ex.over) return;
  if (k >= '1' && k <= '5') exSend(+k - 1);
  if (k === ' ') exFireCannon();
}
