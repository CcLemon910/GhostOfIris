// =====================================================
//  地下城（百聞牌式回合制卡牌對戰）
//  ・隊伍裡的瞳靈（最多 4 隻）一開始就站在場上當「式神」，有自己的血量、攻擊、屬性、等級
//  ・牌組＝每隻瞳靈各自的技能牌（依養成方向不同：親密偏守護治癒、活力偏攻擊、智慧偏群攻）
//    技能牌要由那隻瞳靈施放：牠倒下時，牠的牌不能用；有些牌要瞳靈升到 Lv2、Lv3 才能用
//  ・魔力：每回合補滿，上限隨回合增加（2 → 最多 7）
//  ・每回合開始抽 1 張；按「抽卡」花魔力再抽（同一回合越抽越貴）
//  ・把瞳靈拖到敵人身上＝普通攻擊（1 魔力，每隻每回合一次）
//  ・把技能牌拖到目標上施放；兩張一樣的技能牌疊在一起 → 升星（效果變強，只在這一局）
//  ・每回合可以幫一隻瞳靈升級（第 3、6 回合有兩次）；倒下的瞳靈 3 回合後復活
//  ・BOSS 下一步會先預告；你自己有 30 點生命，瞳靈全倒時敵人會直接打你
//  ・第 6 回合之後 BOSS 會越來越生氣；跟好友的「瞳靈對戰」也是用地下城的隊伍（online.js）
// =====================================================

const DG_TEAM_MAX = 4, DG_HAND_MAX = 7, DG_PLAYER_HP = 30, DG_REVIVE = 3;

// 技能牌（mult：以施放者攻擊力為基準的倍率；lv：需要的瞳靈等級）
const DG_SKILLS = {
  strike: { name: '重擊', cost: 2, lv: 1, target: 'enemy', desc: '對一個敵人造成 160% 攻擊傷害', mult: 1.6 },
  pierce: { name: '貫穿', cost: 1, lv: 1, target: 'enemy', desc: '造成 100% 傷害，無視 BOSS 防禦', mult: 1.0 },
  sweep: { name: '橫掃', cost: 3, lv: 2, target: 'allEnemy', desc: '對全部敵人造成 90% 傷害', mult: 0.9 },
  guard: { name: '守護', cost: 1, lv: 1, target: 'ally', desc: '給一隻瞳靈護盾（施放者血量 30%）', mult: 0.3 },
  heal: { name: '治癒', cost: 2, lv: 1, target: 'ally', desc: '回復一隻瞳靈 35% 血量，也回復你 2 點生命', mult: 0.35 },
  rally: { name: '鼓舞', cost: 2, lv: 2, target: 'allAlly', desc: '全部瞳靈攻擊 +25%（這一局）', mult: 0.25 },
  focus: { name: '集中', cost: 0, lv: 1, target: 'none', desc: '魔力 +2（這回合）', mult: 2 },
  ult: { name: '奧義', cost: 4, lv: 3, target: 'enemy', desc: '對一個敵人造成 320% 傷害（屬性加成 ×2）', mult: 3.2 }
};
// 每種養成方向的技能組合（每隻瞳靈 7 張）
const DG_DECKS = {
  love: ['guard', 'guard', 'heal', 'heal', 'strike', 'rally', 'ult'],
  vigor: ['strike', 'strike', 'strike', 'pierce', 'focus', 'rally', 'ult'],
  wisdom: ['sweep', 'sweep', 'pierce', 'heal', 'focus', 'strike', 'ult']
};
const DG_STAR = [0, 1, 1.6, 2.4];

// BOSS 招式
const DG_ACTS = {
  strike: { name: '重擊', desc: '打攻擊力最高的瞳靈' },
  sweep: { name: '橫掃', desc: '打全部瞳靈' },
  summon: { name: '召喚', desc: '叫出一隻小怪' },
  guard: { name: '防禦', desc: '受到的傷害減半，持續到下次行動' },
  heal: { name: '回復', desc: '回復血量' },
  drain: { name: '吸取', desc: '直接攻擊你，並回復自己' },
  roar: { name: '咆哮', desc: '小怪攻擊力提升' }
};
const DG_BOSSES = [
  { name: '迷路的大史萊姆', el: 'wood', pat: ['strike', 'strike', 'heal'] },
  { name: '燭火小鬼', el: 'fire', pat: ['strike', 'summon', 'strike'] },
  { name: '深井水母', el: 'water', pat: ['sweep', 'strike', 'heal'] },
  { name: '雙頭影子', el: 'dark', pat: ['summon', 'strike', 'drain'] },
  { name: '光之守門人', el: 'light', pat: ['guard', 'strike', 'sweep'] },
  { name: '熔岩巨偶', el: 'fire', pat: ['strike', 'guard', 'sweep', 'summon'] },
  { name: '荊棘女巫', el: 'wood', pat: ['summon', 'roar', 'sweep', 'drain'] },
  { name: '冰湖之王', el: 'water', pat: ['guard', 'sweep', 'strike', 'heal'] },
  { name: '夜之眼', el: 'dark', pat: ['drain', 'summon', 'sweep', 'roar', 'strike'] },
  { name: '瞳之魔王', el: 'light', pat: ['summon', 'guard', 'sweep', 'drain', 'roar', 'strike'] }
];
const DG_BOSS_SPR = [
  "....oooooooo....", "...obbbbbbbbo...", "..obbbbbbbbbbo..", ".obbbbbbbbbbbbo.", ".obwwkbbbbwwkbo.", "obbwkkbbbbwkkbbo",
  "obbbbbbbbbbbbbbo", "obbbbmmmmmmbbbbo", "obbbmwmwwmwmbbbo", "obbbbmmmmmmbbbbo", ".obbbbbbbbbbbbo.", ".obbbbbbbbbbbbo.",
  "..obbobbbbobbo..", "..oo.oo..oo.oo.."];

let dg = null, dgBossGfx = null;
function dgFloor(n) {
  const B = DG_BOSSES[n - 1];
  return { B, bossHp: Math.round(110 * Math.pow(1.5, n - 1)), bossAtk: Math.round(9 * Math.pow(1.36, n - 1)),
    minHp: Math.round(26 * Math.pow(1.48, n - 1)), minAtk: Math.round(5 * Math.pow(1.33, n - 1)),
    pAtk: Math.round(4 * Math.pow(1.15, n - 1)) };     // pAtk：直接打到「你」的傷害（另外算，才不會一下就被秒）
}
function dgRole(card) { const c = cardCare(card); return STAT_KEYS.reduce((a, b) => (c[b] > c[a] ? b : a), 'love'); }
function startDungeon(n) {
  const F = dgFloor(n);
  const team = withBorrowed(teams.dungeon.map(cardById).filter(Boolean).slice(0, DG_TEAM_MAX));
  const allies = team.map((card, i) => {
    const st = cardStats(card, 1);
    return { i, card, baseHp: st.hp, baseAtk: st.atk, hp: st.hp, maxHp: st.hp, atk: st.atk, el: st.element, lv: 1, buff: 0, shield: 0, dead: 0, attacked: false, shake: 0, role: dgRole(card) };
  });
  const deck = [];
  allies.forEach(a => DG_DECKS[a.role].forEach(k => deck.push({ key: k, owner: a.i, star: 1 })));
  dg = {
    n, F, allies, deck: shuffle(deck), discard: [], hand: [], turn: 0, mana: 0, maxMana: 0, drawCost: 1, lvUps: 0,
    boss: { hp: F.bossHp, maxHp: F.bossHp, guard: false, roar: 0, actIdx: 0, shake: 0, el: F.B.el },
    minions: [null, null], php: DG_PLAYER_HP, phase: 'player', queue: [], qt: 0, fx: [],
    msg: '', drag: null, over: null, hover: null
  };
  dg.intent = F.B.pat[0];
  for (let k = 0; k < 3; k++) dgDrawCard(true);
  dgNewTurn();
  dg.msg = '把瞳靈拖到敵人身上攻擊，或把技能牌拖到目標上施放';
  scene = 'dungeon';
}
function dgNewTurn() {
  dg.turn++;
  dg.maxMana = Math.min(7, dg.turn + 1); dg.mana = dg.maxMana; dg.drawCost = 1;
  dg.lvUps = (dg.turn === 3 || dg.turn === 6) ? 2 : 1;
  dg.allies.forEach(a => {
    a.attacked = false;
    if (a.dead > 0 && --a.dead === 0) { a.hp = Math.round(a.maxHp * 0.5); dg.fx.push({ x: dgAllyX(a.i), y: 360, t: 50, text: '復活！', col: [140, 240, 160] }); }
  });
  dgDrawCard(true);
  dg.phase = 'player';
}
function dgAlive(a) { return a && a.dead === 0 && a.hp > 0; }
function dgDrawCard(free) {
  if (dg.hand.length >= DG_HAND_MAX) { if (!free) { dg.msg = '手牌滿了'; beep(200); } return false; }
  if (!dg.deck.length) { dg.deck = shuffle(dg.discard); dg.discard = []; dg.msg = '牌庫洗回來了'; }
  if (!dg.deck.length) return false;
  dg.hand.push(dg.deck.pop());
  return true;
}
// 玩家按「抽卡」
function dgDraw() {
  if (dg.phase !== 'player' || dg.over) return;
  if (dg.mana < dg.drawCost) { dg.msg = `魔力不夠，抽卡要 ${dg.drawCost}`; beep(200); return; }
  if (dg.hand.length >= DG_HAND_MAX) { dg.msg = '手牌滿了'; beep(200); return; }
  dg.mana -= dg.drawCost; dg.drawCost++;
  dgDrawCard(false);
  beep(880, 0.05); beep(1320, 0.06, 'triangle');
}
function dgLevelUp(i) {
  const a = dg.allies[i];
  if (dg.phase !== 'player' || dg.over || dg.lvUps <= 0 || !dgAlive(a) || a.lv >= 3) return;
  dg.lvUps--; a.lv++;
  const k = a.lv === 2 ? 1.3 : 1.6;
  const oldMax = a.maxHp; a.maxHp = Math.round(a.baseHp * k); a.hp += a.maxHp - oldMax + Math.round(a.maxHp * 0.2); a.hp = Math.min(a.hp, a.maxHp);
  a.atk = Math.round(a.baseAtk * k * (1 + a.buff));
  dg.fx.push({ x: dgAllyX(i), y: 340, t: 50, text: `Lv${a.lv}！`, col: [255, 220, 90] });
  dg.msg = `${liveName(a.card)} 升到 Lv${a.lv}${a.lv === 2 ? '，可以用「橫掃」「鼓舞」了' : '，可以用「奧義」了'}`;
  beep(988); beep(1318, 0.12, 'triangle');
}
function dgCanPlay(c) {
  const S = DG_SKILLS[c.key], a = dg.allies[c.owner];
  if (!dgAlive(a)) return '施放的瞳靈倒下了';
  if (a.lv < S.lv) return `要 Lv${S.lv} 才能用`;
  if (dg.mana < S.cost) return '魔力不夠';
  return '';
}
function dgEnemies() { const l = []; if (dg.boss.hp > 0) l.push({ kind: 'boss', ref: dg.boss }); dg.minions.forEach((m, i) => { if (m) l.push({ kind: 'min', i, ref: m }); }); return l; }
function dgDamage(t, raw, srcEl, opts = {}) {
  let mult = elemMult(srcEl, t.ref.el); if (opts.ult && mult > 1) mult = 2.2;
  let dmg = Math.round(raw * mult);
  if (t.kind === 'boss' && dg.boss.guard && !opts.pierce) dmg = Math.round(dmg * 0.5);
  t.ref.hp = Math.max(0, t.ref.hp - dmg); t.ref.shake = 10;
  const p = dgEnemyPos(t);
  dg.fx.push({ x: p.x + random(-20, 20), y: p.y, t: 44, text: '-' + dmg + (mult > 1 ? ' 剋制！' : ''), col: mult > 1 ? [255, 200, 80] : [255, 245, 200] });
  if (t.kind === 'min' && t.ref.hp <= 0) { dg.minions[t.i] = null; beep(520, 0.06); }
  if (dg.boss.hp <= 0) dgEnd(true);
}
// 普通攻擊：瞳靈 a 打目標 t
function dgAttack(a, t) {
  if (!dgAlive(a)) return dg.msg = '這隻瞳靈倒下了';
  if (a.attacked) return dg.msg = '這隻瞳靈這回合已經攻擊過了';
  if (dg.mana < 1) return dg.msg = '普通攻擊要 1 魔力';
  dg.mana--; a.attacked = true; a.shake = 8;
  dgDamage(t, a.atk, a.el);
  beep(1100, 0.04);
}
function dgPlay(hi, target) {
  const c = dg.hand[hi], S = DG_SKILLS[c.key], a = dg.allies[c.owner], k = DG_STAR[c.star];
  const why = dgCanPlay(c); if (why) { dg.msg = why; beep(200); return false; }
  if (S.target === 'enemy' && (!target || target.kind === 'ally')) { dg.msg = '要拖到敵人身上'; return false; }
  if (S.target === 'ally' && (!target || target.kind !== 'ally' || !dgAlive(target.ref))) { dg.msg = '要拖到自己的瞳靈身上'; return false; }
  dg.mana -= S.cost; a.shake = 8;
  if (c.key === 'strike' || c.key === 'pierce' || c.key === 'ult') dgDamage(target, a.atk * S.mult * k, a.el, { pierce: c.key === 'pierce', ult: c.key === 'ult' });
  if (c.key === 'sweep') dgEnemies().forEach(t => { if (!dg.over) dgDamage(t, a.atk * S.mult * k, a.el); });
  if (c.key === 'guard') { const s = Math.round(a.maxHp * S.mult * k); target.ref.shield += s; dg.fx.push({ x: dgAllyX(target.ref.i), y: 360, t: 44, text: '護盾 +' + s, col: [170, 210, 255] }); }
  if (c.key === 'heal') { const h = Math.round(target.ref.maxHp * S.mult * k); target.ref.hp = Math.min(target.ref.maxHp, target.ref.hp + h); dg.php = Math.min(DG_PLAYER_HP, dg.php + 2 * c.star); dg.fx.push({ x: dgAllyX(target.ref.i), y: 360, t: 44, text: '+' + h, col: [130, 240, 150] }); }
  if (c.key === 'rally') dg.allies.forEach(b => { b.buff += S.mult * k; b.atk = Math.round(b.baseAtk * (b.lv === 1 ? 1 : b.lv === 2 ? 1.3 : 1.6) * (1 + b.buff)); dg.fx.push({ x: dgAllyX(b.i), y: 360, t: 44, text: '攻擊↑', col: [255, 200, 90] }); });
  if (c.key === 'focus') { dg.mana += Math.round(S.mult * k); dg.fx.push({ x: 140, y: 620, t: 44, text: '魔力 +' + Math.round(S.mult * k), col: [140, 190, 255] }); }
  dg.hand.splice(hi, 1); c.star = 1; dg.discard.push(c);
  dg.msg = `${liveName(a.card)} 使出「${S.name}」！`;
  beep(c.key === 'ult' ? 1500 : 990, 0.06); beep(1320, 0.08, 'triangle');
  return true;
}
function dgEndTurn() {
  if (dg.phase !== 'player' || dg.over) return;
  dg.phase = 'resolve'; dg.qt = 16;
  dg.queue = [{ type: 'mAtk', i: 0 }, { type: 'mAtk', i: 1 }, { type: 'boss' }, { type: 'newTurn' }];
}
// 敵人打瞳靈（先扣護盾）
function dgHurtAlly(a, dmg) {
  if (a.shield > 0) { const s = Math.min(a.shield, dmg); a.shield -= s; dmg -= s; }
  a.hp -= dmg; a.shake = 12;
  dg.fx.push({ x: dgAllyX(a.i), y: 380, t: 44, text: '-' + dmg, col: [255, 100, 100] });
  if (a.hp <= 0) { a.hp = 0; a.dead = DG_REVIVE; a.shield = 0; dg.fx.push({ x: dgAllyX(a.i), y: 410, t: 60, text: `倒下（${DG_REVIVE} 回合後復活）`, col: [200, 200, 220] }); }
}
function dgHurtPlayer(d) {
  dg.php = Math.max(0, dg.php - d);
  dg.fx.push({ x: 140, y: 600, t: 44, text: '-' + d, col: [255, 90, 90] });
  if (dg.php <= 0) dgEnd(false);
}
// 第 6 回合之後 BOSS 會越來越火大（每回合攻擊 +15%），拖太久會輸
function dgRage() { return 1 + Math.max(0, dg.turn - 5) * 0.15; }
function dgStep(s) {
  const F = dg.F, live = dg.allies.filter(dgAlive);
  if (s.type === 'mAtk') {
    const m = dg.minions[s.i]; if (!m) return 0;
    m.shake = 8;
    const atk = Math.round(m.atk * (1 + dg.boss.roar * 0.5));
    if (live.length) { const a = random(live); dgHurtAlly(a, Math.round(atk * elemMult(m.el, a.el))); }
    else dgHurtPlayer(Math.ceil(F.pAtk * 0.6 * (1 + dg.boss.roar * 0.3)));
    beep(300, 0.05);
    return 26;
  }
  if (s.type === 'boss') {
    const B = dg.boss, act = dg.intent, rage = dgRage(), atk = Math.round(F.bossAtk * rage), pa = Math.round(F.pAtk * rage);
    B.shake = 14; B.guard = false; dg.msg = `${F.B.name} 使出「${DG_ACTS[act].name}」！`;
    if (act === 'strike') {
      if (live.length) { const a = live.reduce((x, y) => (y.atk > x.atk ? y : x)); dgHurtAlly(a, Math.round(atk * 1.8 * elemMult(F.B.el, a.el))); }
      else dgHurtPlayer(Math.round(pa * 1.2));
    }
    if (act === 'sweep') {
      if (live.length) live.forEach(a => dgHurtAlly(a, Math.round(atk * 0.75 * elemMult(F.B.el, a.el))));
      else dgHurtPlayer(Math.round(pa * 0.8));
    }
    if (act === 'summon') {
      const free = [0, 1].filter(i => !dg.minions[i]);
      if (free.length) { const i = random(free); dg.minions[i] = { hp: F.minHp, maxHp: F.minHp, atk: F.minAtk, el: dg.n >= 5 ? random(Object.keys(ELEMENTS)) : F.B.el, shake: 10 }; }
      else dgHurtPlayer(Math.round(pa * 0.6));
    }
    if (act === 'guard') { B.guard = true; dg.fx.push({ x: 640, y: 120, t: 44, text: '防禦！傷害減半', col: [180, 210, 255] }); }
    if (act === 'heal') { const h = Math.round(B.maxHp * 0.12); B.hp = Math.min(B.maxHp, B.hp + h); dg.fx.push({ x: 640, y: 120, t: 44, text: '+' + h, col: [120, 240, 140] }); }
    if (act === 'drain') { dgHurtPlayer(pa); const h = Math.round(B.maxHp * 0.06); B.hp = Math.min(B.maxHp, B.hp + h); }
    if (act === 'roar') { B.roar++; dg.fx.push({ x: 640, y: 120, t: 44, text: '小怪攻擊力提升！', col: [255, 160, 80] }); }
    beep(160, 0.2, 'sawtooth', 0.06);
    B.actIdx = (B.actIdx + 1) % F.B.pat.length;
    dg.intent = F.B.pat[B.actIdx];
    return 50;
  }
  if (s.type === 'newTurn') { dgNewTurn(); return 0; }
  return 0;
}
function dgUpdate() {
  if (dg.over) return;
  if (dg.phase === 'resolve' && --dg.qt <= 0) {
    let wait = 0;
    while (dg.queue.length && wait === 0 && !dg.over) wait = dgStep(dg.queue.shift());
    dg.qt = wait || 1;
  }
  dg.fx.forEach(f => f.t--); dg.fx = dg.fx.filter(f => f.t > 0);
}
function dgEnd(win) {
  if (dg.over) return;
  const coinGain = win ? 10 + dg.n * 4 : 3 + dg.n;
  const vigorGain = Math.round((3 + (win ? dg.n * 1.2 : dg.turn * 0.3)) * 10) / 10;
  dg.over = { win, coins: coinGain, vigor: vigorGain };
  coins += coinGain;
  if (win && dg.n > progress.dungeon) progress.dungeon = dg.n;
  if (win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else beep(160, 0.4, 'sawtooth');
}
function dgExit() {
  const o = dg.over; scene = 'room';
  addCare('vigor', o.vigor); showBubble(persLine(pers, 'play'), 150);
  say(o.win ? `打倒第 ${dg.n} 層 BOSS！金幣 +${o.coins}` : `下次再挑戰！金幣 +${o.coins}`, 160);
  dg = null; saveState();
}

// ---------------- 位置 ----------------
const dgAllyX = i => 640 + (i - (dg.allies.length - 1) / 2) * 230;
const DG_ALLY_Y = 300, DG_ALLY = { w: 180, h: 200 };
function dgAllyRect(i) { return { x: dgAllyX(i) - DG_ALLY.w / 2, y: DG_ALLY_Y, w: DG_ALLY.w, h: DG_ALLY.h }; }
const DG_MIN_X = [330, 950];
function dgEnemyPos(t) { return t.kind === 'boss' ? { x: 640, y: 120 } : { x: DG_MIN_X[t.i], y: 140 }; }
function dgEnemyRect(t) { return t.kind === 'boss' ? { x: 540, y: 30, w: 200, h: 180 } : { x: DG_MIN_X[t.i] - 70, y: 60, w: 140, h: 150 }; }
const DG_CARD = { w: 104, h: 138, y: 574 };
function dgHandRect(i) { const n = dg.hand.length, step = Math.min(114, 640 / Math.max(1, n)); return { x: 300 + i * step, y: DG_CARD.y, w: DG_CARD.w, h: DG_CARD.h }; }
// 滑鼠放開位置的目標
function dgTargetAt(x, y) {
  for (const t of dgEnemies()) if (inR(dgEnemyRect(t), x, y)) return t;
  for (const a of dg.allies) if (inR(dgAllyRect(a.i), x, y)) return { kind: 'ally', ref: a };
  return null;
}

// ---------------- 畫面 ----------------
function dgSkillCard(c, x, y, w, h, opts = {}) {
  const S = DG_SKILLS[c.key], a = dg.allies[c.owner], why = dgCanPlay(c), ec = color(...ELEMENTS[a.el].col);
  noStroke(); fill(0, 0, 0, 70); rect(x + 4, y + 5, w, h, 10);
  fill(opts.sel ? C.yellow : C.ink); rect(x, y, w, h, 10);
  fill(why && !opts.drag ? color(170, 170, 185) : lerpColor(C.cream, ec, 0.2)); rect(x + 4, y + 4, w - 8, h - 8, 8);
  // 費用
  fill(70, 110, 220); ellipse(x + 18, y + 18, 26, 26); T(String(S.cost), x + 18, y + 24, 16, C.white, CENTER, true);
  if (S.lv > 1) { fill(a.lv >= S.lv ? color(240, 180, 30) : color(120, 120, 130)); rect(x + w - 40, y + 8, 32, 18, 5); T('Lv' + S.lv, x + w - 24, y + 22, 12, C.white, CENTER, true); }
  T(S.name, x + w / 2, y + 54, 20, C.ink, CENTER, true);
  if (c.star > 1) T('★'.repeat(c.star), x + w / 2, y + 72, 14, color(220, 150, 20), CENTER, true);
  const g = exSprite(a.card); image(g, x + w / 2 - g.width * 0.9, y + 76, g.width * 1.8, g.height * 1.8);
  T(liveName(a.card), x + w / 2, y + h - 12, 11, C.navy, CENTER, true);
}
function drawDungeon() {
  dgUpdate();
  const F = dg.F, B = dg.boss;
  background(40, 36, 62); noStroke();
  for (let y = 0; y < 560; y += 40) for (let x = 0; x < W + 80; x += 80) { fill((x / 80 + y / 40) % 2 ? color(52, 46, 78) : color(47, 42, 72)); rect(x + ((y / 40) % 2) * 40 - 40, y, 78, 38); }
  for (let k = 0; k < 2; k++) { const fx = k ? 1180 : 100; fill(245, 160, 60, 120 + 60 * sin(frameCount * 0.2 + k)); ellipse(fx, 90, 26, 40); fill(255, 230, 140); ellipse(fx, 96, 10, 16); }
  const tgt = dg.drag ? dgTargetAt(mouseX, mouseY) : null;
  // BOSS
  if (!dgBossGfx || dgBossGfx.el !== F.B.el) {
    if (dgBossGfx) dgBossGfx.remove();
    dgBossGfx = createGraphics(16, 14); dgBossGfx.pixelDensity(1); dgBossGfx.noSmooth(); dgBossGfx.clear(); dgBossGfx.el = F.B.el;
    drawIcon(dgBossGfx, DG_BOSS_SPR, { o: color(26, 22, 40), b: lerpColor(color(60, 50, 80), color(...ELEMENTS[F.B.el].col), 0.6), w: color(255), k: color(20), m: color(240, 70, 110) }, 0, 0, 1);
  }
  const bx = 640 + (B.shake > 0 ? random(-4, 4) : 0); if (B.shake > 0) B.shake--;
  if (tgt && tgt.kind === 'boss') { fill(255, 230, 120, 60); rect(540, 30, 200, 180, 16); }
  noSmooth(); image(dgBossGfx, bx - 72, 40, 144, 126);
  if (B.guard) { noFill(); stroke(160, 200, 255, 180); strokeWeight(5); ellipse(bx, 104, 190, 150); noStroke(); }
  T(`第 ${dg.n} 層・${F.B.name}`, 640, 196, 20, C.cream, CENTER, true);
  fill(color(...ELEMENTS[F.B.el].col)); rect(470, 206, 34, 20, 6); T(ELEMENTS[F.B.el].name, 487, 221, 14, C.white, CENTER, true);
  fill(C.ink); rect(510, 206, 300, 20, 6); fill(230, 80, 90); rect(513, 209, 294 * B.hp / B.maxHp, 14, 4);
  T(`${B.hp} / ${B.maxHp}`, 660, 221, 13, C.white, CENTER, true);
  // 預告
  pbox(900, 230, 350, 54, color('#454A80'));
  T(`BOSS 下一步「${DG_ACTS[dg.intent].name}」`, 916, 254, 16, C.yellow, LEFT, true);
  T(DG_ACTS[dg.intent].desc, 916, 276, 13, C.cream, LEFT);
  if (B.roar) T(`小怪攻擊 +${B.roar * 50}%`, 1240, 254, 12, color(255, 160, 80), RIGHT, true);
  if (dgRage() > 1) T(`BOSS 生氣 ×${dgRage().toFixed(2)}`, 1240, 276, 12, color(255, 110, 110), RIGHT, true);
  // 小怪
  dg.minions.forEach((m, i) => {
    const x = DG_MIN_X[i];
    noFill(); stroke(255, 255, 255, 30); strokeWeight(2); rect(x - 70, 60, 140, 150, 12); noStroke();
    if (!m) return;
    if (tgt && tgt.kind === 'min' && tgt.i === i) { fill(255, 230, 120, 60); rect(x - 70, 60, 140, 150, 12); }
    const g = exEnemyGfx(m.el), sx = m.shake > 0 ? random(-3, 3) : 0; if (m.shake > 0) m.shake--;
    image(g, x - 40 + sx, 70, 80, 80);
    T(`${ELEMENTS[m.el].name}・⚔${Math.round(m.atk * (1 + B.roar * 0.5))}`, x, 172, 13, C.cream, CENTER, true);
    fill(C.ink); rect(x - 60, 182, 120, 14, 4); fill(120, 230, 120); rect(x - 58, 184, 116 * Math.max(0, m.hp / m.maxHp), 10, 3);
  });
  // 我方瞳靈
  dg.allies.forEach(a => {
    const r = dgAllyRect(a.i), alive = dgAlive(a);
    const isT = tgt && tgt.kind === 'ally' && tgt.ref === a;
    noStroke(); fill(255, 255, 255, isT ? 70 : 24); rect(r.x, r.y, r.w, r.h, 14);
    if (dg.drag && dg.drag.kind === 'ally' && dg.drag.a === a) return;
    const sx = a.shake > 0 ? random(-3, 3) : 0; if (a.shake > 0) a.shake--;
    const g = exSprite(a.card), s = 2.8;
    if (!alive) tint(120, 120, 140, 160);
    image(g, r.x + r.w / 2 - g.cx * s + sx, r.y + 112 - g.footY * s, g.width * s, g.height * s);
    noTint();
    fill(color(...ELEMENTS[a.el].col)); rect(r.x + 8, r.y + 8, 28, 20, 5); T(ELEMENTS[a.el].name, r.x + 22, r.y + 23, 13, C.white, CENTER, true);
    T('Lv' + a.lv, r.x + r.w - 10, r.y + 24, 15, a.lv > 1 ? C.yellow : C.cream, RIGHT, true);
    T(liveName(a.card), r.x + r.w / 2, r.y + 132, 14, C.cream, CENTER, true);
    fill(C.ink); rect(r.x + 10, r.y + 140, r.w - 20, 14, 4); fill(120, 230, 120); rect(r.x + 12, r.y + 142, (r.w - 24) * a.hp / a.maxHp, 10, 3);
    if (a.shield > 0) { fill(170, 210, 255); rect(r.x + 12, r.y + 142, Math.min(r.w - 24, (r.w - 24) * a.shield / a.maxHp), 4, 2); }
    T(`♥${a.hp}${a.shield ? '+' + a.shield : ''}　⚔${a.atk}`, r.x + r.w / 2, r.y + 172, 13, C.cream, CENTER, true);
    if (!alive) { T(`${a.dead} 回合後復活`, r.x + r.w / 2, r.y + 70, 16, C.white, CENTER, true); return; }
    if (a.attacked) T('已攻擊', r.x + r.w / 2, r.y + 44, 13, C.light, CENTER, true);
    if (dg.lvUps > 0 && a.lv < 3 && dg.phase === 'player' && !dg.over) button('升級', r.x + r.w / 2 - 36, r.y + 178, 72, 28, () => dgLevelUp(a.i), { size: 14, col: C.yellow, hoverCol: C.white });
  });
  // 數字特效
  dg.fx.forEach(f => { const a = constrain(f.t * 8, 0, 255); textSize(20); textStyle(BOLD); textAlign(CENTER); fill(20, 20, 40, a); text(f.text, f.x + 2, f.y - (44 - f.t) * 0.8 + 2); fill(...f.col, a); text(f.text, f.x, f.y - (44 - f.t) * 0.8); });
  // 下方
  noStroke(); fill(26, 24, 46, 240); rect(0, 560, W, 160);
  T('你的生命', 24, 590, 15, C.light, LEFT, true);
  fill(C.ink); rect(24, 598, 240, 20, 6); fill(240, 110, 140); rect(27, 601, 234 * dg.php / DG_PLAYER_HP, 14, 4);
  T(`${dg.php} / ${DG_PLAYER_HP}`, 144, 613, 13, C.white, CENTER, true);
  T(`魔力 ${dg.mana} / ${dg.maxMana}`, 24, 642, 16, color(140, 180, 255), LEFT, true);
  for (let k = 0; k < Math.max(dg.mana, dg.maxMana); k++) { fill(k < dg.mana ? color(120, 170, 255) : color(70, 74, 110)); rect(150 + k * 16, 632, 13, 12, 3); }
  const mine = dg.phase === 'player' && !dg.over;
  button(`抽卡（${dg.drawCost}）`, 24, 660, 120, 44, () => dgDraw(), { size: 16, col: C.yellow, hoverCol: C.white, disabled: !mine || dg.mana < dg.drawCost || dg.hand.length >= DG_HAND_MAX });
  button('結束回合', 152, 660, 116, 44, () => dgEndTurn(), { size: 16, col: C.pink, hoverCol: C.yellow, disabled: !mine });
  dg.hover = null;
  dg.hand.forEach((c, i) => {
    if (dg.drag && dg.drag.kind === 'card' && dg.drag.i === i) return;
    const r = dgHandRect(i), hv = !dg.drag && inR(r, mouseX, mouseY);
    const mt = dg.drag && dg.drag.kind === 'card' && inR(r, mouseX, mouseY) && dgSameCard(c, dg.drag.c);
    if (hv) dg.hover = c;
    dgSkillCard(c, r.x, r.y - (hv || mt ? 14 : 0), r.w, r.h, { sel: mt });
  });
  T(`第 ${dg.turn} 回合`, 1170, 590, 18, C.cream, CENTER, true);
  T(`牌庫 ${dg.deck.length}・升級機會 ${dg.lvUps}`, 1170, 612, 13, C.light, CENTER, true);
  button('放棄', 1120, 660, 100, 44, () => dgEnd(false), { size: 15, disabled: !!dg.over });
  // 說明列
  const info = dg.hover ? `${DG_SKILLS[dg.hover.key].name}：${DG_SKILLS[dg.hover.key].desc}${dg.hover.star > 1 ? `（★${dg.hover.star} 效果 ×${DG_STAR[dg.hover.star]}）` : ''}${dgCanPlay(dg.hover) ? '　※' + dgCanPlay(dg.hover) : ''}` : dg.msg;
  noStroke(); fill(26, 24, 46, 200); rect(24, 520, 860, 32, 8);
  T(info, 40, 542, 15, C.cream, LEFT, true);
  // 拖曳中
  if (dg.drag) {
    if (dg.drag.kind === 'card') dgSkillCard(dg.drag.c, mouseX - DG_CARD.w / 2, mouseY - DG_CARD.h / 2, DG_CARD.w, DG_CARD.h, { drag: true });
    else { const a = dg.drag.a, g = exSprite(a.card); stroke(255, 230, 120); strokeWeight(4); line(dgAllyX(a.i), DG_ALLY_Y + 60, mouseX, mouseY); noStroke(); image(g, mouseX - g.cx * 2.4, mouseY - g.footY * 2.4 + 20, g.width * 2.4, g.height * 2.4); }
  }
  if (dg.over) {
    fill(20, 22, 40, 180); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 270, 170, 540, 360, C.cream);
    T(dg.over.win ? `打倒 ${F.B.name}！` : '被打倒了…', W / 2, 240, 34, C.ink, CENTER, true);
    T(`撐了 ${dg.turn} 回合`, W / 2, 288, 20, C.navy, CENTER, true);
    T(`金幣 +${dg.over.coins}　活力 +${dg.over.vigor}`, W / 2, 338, 26, color(180, 120, 20), CENTER, true);
    if (dg.over.win && dg.n === 10) T('地下城全部通關！去好友頁找人「瞳靈對戰」吧', W / 2, 380, 18, C.pink, CENTER, true);
    button('回到房間', W / 2 - 120, 420, 240, 64, () => dgExit(), { size: 24, col: C.yellow, hoverCol: C.white });
  }
}
function dgSameCard(a, b) { return a !== b && a.key === b.key && a.owner === b.owner && a.star === b.star && a.star < 3; }
function dgPress() {
  if (!dg || dg.over || dg.phase !== 'player') return;
  for (let i = dg.hand.length - 1; i >= 0; i--) if (inR(dgHandRect(i), mouseX, mouseY)) { dg.drag = { kind: 'card', i, c: dg.hand[i] }; beep(600, 0.03); return; }
  for (const a of dg.allies) if (inR(dgAllyRect(a.i), mouseX, mouseY) && mouseY < DG_ALLY_Y + 175) {
    if (!dgAlive(a)) { dg.msg = '這隻瞳靈倒下了'; return; }
    if (a.attacked) { dg.msg = '這隻瞳靈這回合已經攻擊過了'; return; }
    dg.drag = { kind: 'ally', a }; beep(600, 0.03); return;
  }
}
function dgRelease() {
  if (!dg || !dg.drag) return;
  const d = dg.drag; dg.drag = null;
  if (d.kind === 'ally') {
    const t = dgTargetAt(mouseX, mouseY);
    if (t && t.kind !== 'ally') dgAttack(d.a, t);
    return;
  }
  // 疊到另一張一樣的手牌上 → 升星
  for (let j = 0; j < dg.hand.length; j++) {
    if (j === d.i || !inR(dgHandRect(j), mouseX, mouseY)) continue;
    if (dgSameCard(dg.hand[j], d.c)) { const keep = dg.hand[j]; keep.star++; dg.hand.splice(d.i, 1); dg.discard.push({ key: d.c.key, owner: d.c.owner, star: 1 }); dg.msg = `合成成功！「${DG_SKILLS[d.c.key].name}」升到 ★${keep.star}`; beep(988); beep(1318, 0.12, 'triangle'); }
    else { dg.msg = '要同一隻瞳靈、同一種、同星等的牌才能合成'; beep(200); }
    return;
  }
  if (mouseY > 560) return;      // 放回手牌區＝取消
  const S = DG_SKILLS[d.c.key];
  const t = (S.target === 'enemy' || S.target === 'ally') ? dgTargetAt(mouseX, mouseY) : null;
  dgPlay(d.i, t);
}
