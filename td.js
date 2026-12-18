// =====================================================
//  護城（即時制塔防）
//  ・每一關的地圖不一樣，後面的關卡有岔路、兩個出生點；小偷會隨機選一條路走
//  ・越後面的關卡不只怪物變多：血更厚、走更快、寶石更少，還會出現有特殊能力的小偷
//  ・魔力每局從 0 開始；按「抽卡」從隊伍抽手牌，拖到草地放出，兩張一樣的疊起來升星
// =====================================================

const TD_TILE = 20, TD_COLS = 16, TD_ROWS = 7;
const HAND_MAX = 5, MANA_MAX = 20;
const TD_MON_SPR = ["..oooooo..", ".obbbbbbo.", "obbbbbbbbo", "obwkbbwkbo", "obbbbbbbbo", "obbbmmbbbo", "obbbbbbbbo", ".obbbbbbo.", "obo.oo.obo", "oo......oo"];
const TD_CHEST = ["..oooooooooo..", ".oyyyyyyyyyyo.", "oyyrrrrrrrryyo", "oooooooooooooo", "oyyyyyoyyyyyyo", "oyyyyowoyyyyyo", "oyyyyyoyyyyyyo", "oyyyyyyyyyyyyo", "oooooooooooooo"];

// 小偷種類（hp / speed 是倍率）
const MON_TYPES = {
  thief:   { name: '影子小偷', hp: 1,    speed: 0.42, steal: 1, desc: '' },
  runner:  { name: '飛毛腿',   hp: 0.55, speed: 0.85, steal: 1, desc: '跑很快' },
  tank:    { name: '大胖偷',   hp: 3.2,  speed: 0.26, steal: 1, desc: '血很厚', big: 2 },
  shield:  { name: '盾牌偷',   hp: 1.4,  speed: 0.36, steal: 1, desc: '不是剋制屬性的攻擊只吃 4 成傷害' },
  healer:  { name: '補血偷',   hp: 1.1,  speed: 0.38, steal: 1, desc: '會幫附近的小偷補血' },
  dasher:  { name: '瞬移偷',   hp: 0.9,  speed: 0.4,  steal: 1, desc: '每隔一陣子往前瞬移一段' },
  splitter:{ name: '分裂偷',   hp: 1.6,  speed: 0.34, steal: 1, desc: '被打倒會分裂成兩隻飛毛腿' },
  boss:    { name: '大盜王',   hp: 22,   speed: 0.2,  steal: 3, desc: '一次偷 3 顆寶石', big: 3 }
};

// 10 張地圖：每一條 route 是一條路（格子座標的轉折點），同一張地圖的路最後都通到寶箱
const TD_MAPS = [
  { name: '小草原', routes: [[[-1, 1], [3, 1], [3, 5], [7, 5], [7, 2], [11, 2], [11, 5], [14, 5]]] },
  { name: '鋸齒坡', routes: [[[-1, 3], [2, 3], [2, 1], [5, 1], [5, 5], [9, 5], [9, 1], [12, 1], [12, 4], [14, 4]]] },
  { name: '分岔林道', routes: [[[-1, 3], [3, 3], [3, 1], [10, 1], [10, 3], [14, 3]], [[-1, 3], [3, 3], [3, 5], [10, 5], [10, 3], [14, 3]]] },
  { name: '螺旋花園', routes: [[[-1, 6], [13, 6], [13, 1], [2, 1], [2, 4], [9, 4], [9, 3]]] },
  { name: '雙道河谷', routes: [[[-1, 1], [4, 1], [13, 1], [13, 5], [14, 5]], [[-1, 1], [4, 1], [4, 5], [13, 5], [14, 5]]] },
  { name: '兩個入口', routes: [[[-1, 1], [6, 1], [6, 3], [14, 3]], [[-1, 5], [6, 5], [6, 3], [14, 3]]] },
  { name: '三岔路口', routes: [[[-1, 3], [2, 3], [2, 1], [12, 1], [12, 3], [14, 3]], [[-1, 3], [14, 3]], [[-1, 3], [2, 3], [2, 5], [12, 5], [12, 3], [14, 3]]] },
  { name: '捷徑迷宮', routes: [[[-1, 5], [3, 5], [3, 2], [8, 2], [8, 5], [13, 5], [13, 2], [14, 2]], [[-1, 5], [3, 5], [3, 2], [14, 2]]] },
  { name: '三方夾擊', routes: [[[-1, 1], [7, 1], [7, 4], [14, 4]], [[-1, 6], [4, 6], [4, 4], [14, 4]], [[-1, 6], [11, 6], [11, 4], [14, 4]]] },
  { name: '大盜王的巢穴', routes: [[[-1, 3], [2, 3], [2, 1], [6, 1], [6, 5], [10, 5], [10, 1], [13, 1], [13, 3], [14, 3]], [[-1, 3], [2, 3], [2, 5], [6, 5], [10, 5], [10, 1], [13, 1], [13, 3], [14, 3]]] }
];
// 每一關新登場的小偷
const TD_NEW = { 2: 'runner', 3: 'tank', 4: 'shield', 5: 'healer', 6: 'dasher', 7: 'splitter', 10: 'boss' };

let td = null;
function routeTiles(route) {
  const tiles = [];
  for (let k = 0; k < route.length - 1; k++) {
    let [x, y] = route[k]; const [x2, y2] = route[k + 1];
    while (x !== x2 || y !== y2) { tiles.push([x, y]); x += Math.sign(x2 - x); y += Math.sign(y2 - y); }
  }
  tiles.push(route[route.length - 1]);
  return tiles;
}
function mapTiles(map) { const set = new Set(); map.routes.forEach(r => routeTiles(r).forEach(([x, y]) => set.add(x + ',' + y))); return set; }
const tdCenter = ([cx, cy]) => [cx * TD_TILE + TD_TILE / 2, cy * TD_TILE + TD_TILE / 2];

// 關卡設定
function tdLevel(n) {
  const elems = Object.keys(ELEMENTS);
  const pool = ['thief']; Object.entries(TD_NEW).forEach(([lv, t]) => { if (n >= +lv && t !== 'boss') pool.push(t); });
  const nw = Math.min(7, 2 + Math.ceil(n / 2));
  const waves = [];
  for (let w = 1; w <= nw; w++) {
    const list = [], cnt = 4 + w * 2 + Math.round(n * 0.9 * w / nw);       // 前面幾波比較少，讓玩家有時間抽卡
    const els = [elems[(n * 2 + w) % 5], elems[(n + w * 3) % 5]];          // 後面的波會混兩種屬性
    for (let i = 0; i < cnt; i++) {
      // 越後面的波，特殊小偷比例越高
      const special = random() < Math.min(0.65, 0.15 + n * 0.05 + w * 0.04);
      const type = special && pool.length > 1 ? random(pool.slice(1)) : 'thief';
      list.push({ type, el: n >= 4 && i % 2 ? els[1] : els[0] });
    }
    if (TD_NEW[n] && w === 1) list.splice(2, 0, { type: TD_NEW[n], el: els[0] }, { type: TD_NEW[n], el: els[1] });   // 新敵人先登場示範
    if (n === 10 && w === nw) list.push({ type: 'boss', el: 'dark' });
    if (n >= 5 && n < 10 && w === nw) list.push({ type: 'tank', el: els[1] }, { type: 'tank', el: els[0] });
    waves.push(list);
  }
  return {
    map: TD_MAPS[n - 1], waves,
    hpBase: 18 * Math.pow(1.27, n - 1),
    speedMul: 1 + (n - 1) * 0.03,
    spawnGap: Math.max(20, 48 - n * 2.6),
    waveGap: Math.max(4, 8 - n * 0.4) * 60,
    gems: n <= 3 ? 10 : n <= 6 ? 8 : 6
  };
}

function startTD(level) {
  const team = withBorrowed(teams.td.map(cardById).filter(Boolean));
  const L = tdLevel(level);
  td = {
    level, L, t: 0, wave: 0, waveTimer: 60 * 8, spawnLeft: [], spawnTimer: 0,
    mana: 0, drawCost: 3, gems: L.gems, kills: 0, monsters: [], units: [], shots: [], fx: [],
    team, hand: [], drag: null, over: null, path: mapTiles(L.map), speed: 1,
    msg: TD_NEW[level] ? `新敵人：${MON_TYPES[TD_NEW[level]].name}（${MON_TYPES[TD_NEW[level]].desc}）` : '先抽卡、把瞳靈拖到草地上！'
  };
  td.hand.push({ card: random(team), star: 1 });
  scene = 'td';
}

function tdSpawn(m, route, seg, x, y, hpMul) {
  const M = MON_TYPES[m.type], hp = td.L.hpBase * M.hp * (hpMul || 1);
  if (x === undefined) [x, y] = tdCenter(route[0]);
  td.monsters.push({ ...m, route, x, y, seg: seg || 1, hp, maxHp: hp, wob: random(TWO_PI), cd: random(60, 150) });
}

function tdUpdate() {
  if (td.over) return;
  td.t++;
  if (td.t % 60 === 0) td.mana = Math.min(MANA_MAX, td.mana + 1);          // 每 2 秒 +2
  // 波次
  if (!td.spawnLeft.length && td.wave < td.L.waves.length && --td.waveTimer <= 0) {
    td.spawnLeft = td.L.waves[td.wave].slice(); td.wave++; td.spawnTimer = 0;
    td.msg = `第 ${td.wave} 波來了！`; beep(392, 0.1);
  }
  if (td.spawnLeft.length && --td.spawnTimer <= 0) {
    tdSpawn(td.spawnLeft.shift(), random(td.L.map.routes));               // 隨機選一條路
    td.spawnTimer = td.L.spawnGap;
    if (!td.spawnLeft.length) td.waveTimer = td.L.waveGap;
  }
  // 小偷移動與能力
  td.monsters.forEach(m => {
    const M = MON_TYPES[m.type];
    let step = M.speed * td.L.speedMul;
    if (m.type === 'dasher' && --m.cd <= 0) { step += 24; m.cd = 170; td.fx.push({ x: m.x, y: m.y, t: 16, type: 'dash' }); }
    if (m.type === 'healer' && --m.cd <= 0) {
      m.cd = 110;
      td.monsters.forEach(o => { if (o !== m && Math.hypot(o.x - m.x, o.y - m.y) < 34) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.12); });
      td.fx.push({ x: m.x, y: m.y, t: 24, type: 'heal' });
    }
    while (step > 0 && m.seg < m.route.length) {
      const [tx, ty] = tdCenter(m.route[m.seg]);
      const d = Math.hypot(tx - m.x, ty - m.y);
      if (d <= step) { m.x = tx; m.y = ty; m.seg++; step -= d; } else { m.x += (tx - m.x) / d * step; m.y += (ty - m.y) / d * step; step = 0; }
    }
    if (m.seg >= m.route.length) {
      m.dead = true; td.gems -= M.steal; beep(180, 0.15, 'sawtooth');
      td.fx.push({ x: m.x, y: m.y - 8, t: 40, type: 'gem' });
      if (td.gems <= 0) { td.gems = 0; tdEnd(false); }
    }
  });
  // 瞳靈攻擊：優先打最靠近寶箱的
  td.units.forEach(u => {
    if (u.cd > 0) { u.cd--; return; }
    const range = TD_TILE * (2.3 + 0.3 * (u.star - 1));
    let best = null;
    td.monsters.forEach(m => { if (!m.dead && Math.hypot(m.x - u.x, m.y - u.y) <= range && (!best || tdProgress(m) > tdProgress(best))) best = m; });
    if (best) {
      const st = cardStats(u.card, u.star);
      td.shots.push({ x: u.x, y: u.y - 6, target: best, dmg: st.atk, el: st.element, sp: 3 });
      u.cd = st.rate; u.anim = 8;
    }
  });
  td.shots.forEach(s => {
    const m = s.target;
    if (m.dead) { s.done = true; return; }
    const d = Math.hypot(m.x - s.x, m.y - s.y);
    if (d < s.sp + 2) {
      s.done = true;
      let mult = elemMult(s.el, m.el);
      if (m.type === 'shield' && mult <= 1) mult *= 0.4;                 // 盾牌偷：只怕剋制屬性
      m.hp -= s.dmg * mult;
      if (mult > 1) td.fx.push({ x: m.x, y: m.y - 12, t: 24, type: 'crit' });
      if (m.hp <= 0 && !m.dead) tdKill(m);
    } else { s.x += (m.x - s.x) / d * s.sp; s.y += (m.y - s.y) / d * s.sp; }
  });
  td.shots = td.shots.filter(s => !s.done);
  td.monsters = td.monsters.filter(m => !m.dead);
  td.fx.forEach(f => f.t--); td.fx = td.fx.filter(f => f.t > 0);
  if (td.wave >= td.L.waves.length && !td.spawnLeft.length && !td.monsters.length && !td.over) tdEnd(true);
}
function tdProgress(m) { return m.seg * 1000 - (m.seg < m.route.length ? Math.hypot(...tdCenter(m.route[m.seg]).map((v, i) => v - [m.x, m.y][i])) : 0); }
function tdKill(m) {
  m.dead = true; td.kills++; td.fx.push({ x: m.x, y: m.y, t: 22, type: 'poof' });
  if (m.type === 'splitter') for (let k = 0; k < 2; k++) tdSpawn({ type: 'runner', el: m.el }, m.route, m.seg, m.x + (k ? 4 : -4), m.y, 0.5);
  if (m.type === 'boss') { td.msg = '打倒大盜王了！'; beep(1046, 0.2, 'triangle'); }
}

function tdDraw() {
  if (td.mana < td.drawCost) { td.msg = `魔力不夠，抽卡要 ${td.drawCost}`; beep(200); return; }
  if (td.hand.length >= HAND_MAX) { td.msg = '手牌滿了，先放出去或合成'; beep(200); return; }
  td.mana -= td.drawCost; td.drawCost = Math.min(8, td.drawCost + 1);
  td.hand.push({ card: random(td.team), star: 1 });
  beep(880, 0.05); beep(1320, 0.06, 'triangle');
}

function tdEnd(win) {
  td.over = { win };
  const coinGain = Math.round(td.kills * 0.2 + td.gems + (win ? 8 + td.level * 3 : 0));
  const vigorGain = Math.round((3 + td.wave * 1.2 + (win ? td.level : 0)) * 10) / 10;
  td.over.coins = coinGain; td.over.vigor = vigorGain;
  coins += coinGain;
  if (win && td.level > progress.td) progress.td = td.level;
  if (win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else beep(160, 0.4, 'sawtooth');
}

// ---------------- 畫面 ----------------
const HAND_Y = 590, HAND_W = 104, HAND_H = 124;
function handRect(i) { return { x: 250 + i * (HAND_W + 12), y: HAND_Y, w: HAND_W, h: HAND_H }; }
function inR(r, x, y) { return x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h; }

function drawTD() {
  for (let k = 0; k < td.speed; k++) tdUpdate();
  const g = layer;
  g.clear(); g.noStroke();
  for (let y = 0; y < 9; y++) for (let x = 0; x < TD_COLS; x++) {
    const path = td.path.has(x + ',' + y);
    g.fill(path ? color(196, 160, 112) : ((x + y) % 2 ? color(120, 178, 110) : color(128, 186, 116)));
    g.rect(x * TD_TILE, y * TD_TILE, TD_TILE, TD_TILE);
    if (!path && hashInt(x * 7 + y * 13) % 5 === 0) { g.fill(100, 160, 92); g.rect(x * TD_TILE + 6, y * TD_TILE + 8, 2, 3); g.rect(x * TD_TILE + 9, y * TD_TILE + 7, 2, 4); }
  }
  // 出生點箭頭
  td.L.map.routes.forEach(r => { const [, sy] = tdCenter(r[0]); g.fill(214, 58, 70, 150 + 100 * Math.sin(frameCount * 0.1)); g.triangle(1, sy - 5, 1, sy + 5, 7, sy); });
  const end = td.L.map.routes[0][td.L.map.routes[0].length - 1];
  const [cx, cy] = tdCenter(end);
  drawIcon(g, TD_CHEST, { o: color(90, 50, 30), y: color(245, 197, 66), r: color(214, 58, 70), w: color(255, 250, 220) }, cx - 7, cy - 9, 1);
  for (let i = 0; i < td.gems; i++) { g.fill(hsbCol(190 + i * 15, 60, 100)); g.rect(cx - 9 + (i % 5) * 4, cy - 14 - Math.floor(i / 5) * 3, 3, 3); }
  // 拖曳中的預覽格
  const lx = mouseX / PX, ly = mouseY / PX, gx = Math.floor(lx / TD_TILE), gy = Math.floor(ly / TD_TILE);
  if (td.drag && gy < TD_ROWS) {
    const ok = tdCanPlace(gx, gy) || td.units.some(u => u.gx === gx && u.gy === gy && tdSame(u, td.drag.h));
    g.noFill(); g.stroke(ok ? color(255, 255, 255, 200) : color(255, 80, 80, 180)); g.strokeWeight(1);
    g.rect(gx * TD_TILE + 0.5, gy * TD_TILE + 0.5, TD_TILE - 1, TD_TILE - 1);
    g.stroke(255, 255, 255, 80); g.circle(gx * TD_TILE + 10, gy * TD_TILE + 10, TD_TILE * 2 * (2.3 + 0.3 * (td.drag.h.star - 1))); g.noStroke();
  }
  // 瞳靈
  td.units.forEach(u => {
    g.fill(...ELEMENTS[u.card.element].col, 120); g.ellipse(u.x, u.y + 8, 16, 5);
    const jump = u.anim > 0 ? 2 : 0; if (u.anim > 0) u.anim--;
    const look = Object.assign({}, u.card.sp, { rare: false }), [tw, th] = spriteDims(look);
    drawSpirit(g, look, Math.round(u.x - tw / 2), Math.round(u.y + 8 - th - jump), 1, { noShadow: true });
    for (let i = 0; i < u.star; i++) { g.fill(245, 197, 66); g.rect(u.x - 5 + i * 4, u.y + 10, 3, 2); }
  });
  // 小偷
  td.monsters.forEach(m => {
    const c = color(...ELEMENTS[m.el].col), big = MON_TYPES[m.type].big || 1;
    const bob = Math.round(sin(frameCount * 0.3 + m.wob));
    const pal = { o: color(30, 26, 44), b: lerpColor(color(70, 60, 90), c, 0.55), w: color(255), k: color(20), m: color(250, 80, 120) };
    if (big === 1) drawIcon(g, TD_MON_SPR, pal, Math.round(m.x - 5), Math.round(m.y - 7 + bob), 1);
    else { g.push(); g.translate(Math.round(m.x - 5 * big), Math.round(m.y - 7 * big - 1 + bob)); g.scale(big); drawIcon(g, TD_MON_SPR, pal, 0, 0, 1); g.pop(); }
    // 特殊小偷的記號
    if (m.type === 'shield') { g.fill(200, 210, 230); g.rect(m.x + 3, m.y - 4 + bob, 4, 5); g.fill(120, 130, 160); g.rect(m.x + 4, m.y - 3 + bob, 2, 3); }
    if (m.type === 'healer') { g.fill(120, 240, 140); g.rect(m.x - 1, m.y - 12 + bob, 2, 5); g.rect(m.x - 3, m.y - 10 + bob, 6, 1); }
    if (m.type === 'dasher') { g.fill(255, 255, 255, 120); g.rect(m.x - 9, m.y - 2, 3, 1); g.rect(m.x - 10, m.y + 1, 4, 1); }
    if (m.type === 'splitter') { g.fill(255, 220, 120); g.rect(m.x - 1, m.y - 9 + bob, 2, 2); g.rect(m.x + 2, m.y - 9 + bob, 2, 2); }
    if (m.type === 'boss') { g.fill(245, 197, 66); g.rect(m.x - 7, m.y - 25 + bob, 14, 3); g.rect(m.x - 7, m.y - 28 + bob, 2, 3); g.rect(m.x - 1, m.y - 29 + bob, 2, 4); g.rect(m.x + 5, m.y - 28 + bob, 2, 3); }
    const hy = m.y - 10 - (big - 1) * 8;
    g.fill(40); g.rect(m.x - 6 * big, hy, 12 * big, 2);
    g.fill(120, 230, 120); g.rect(m.x - 6 * big, hy, 12 * big * Math.max(0, m.hp / m.maxHp), 2);
  });
  td.shots.forEach(s => { g.fill(...ELEMENTS[s.el].col); g.rect(Math.round(s.x) - 1, Math.round(s.y) - 1, 3, 3); });
  td.fx.forEach(f => {
    if (f.type === 'poof') { g.fill(240, 240, 255, f.t * 10); for (let i = 0; i < 4; i++) { const a = i * HALF_PI + f.t * 0.1, r = (22 - f.t) * 0.6; g.rect(f.x + Math.cos(a) * r, f.y + Math.sin(a) * r, 2, 2); } }
    if (f.type === 'gem') { g.fill(255, 80, 100, f.t * 6); g.rect(f.x - 2, f.y - (40 - f.t) * 0.4, 4, 4); }
    if (f.type === 'heal') { g.noFill(); g.stroke(120, 240, 140, f.t * 8); g.circle(f.x, f.y, 68 * (1 - f.t / 24) + 6); g.noStroke(); }
    if (f.type === 'dash') { g.fill(255, 255, 255, f.t * 12); g.rect(f.x - 3, f.y - 3, 6, 6); }
    if (f.type === 'crit') { g.fill(255, 230, 80, f.t * 10); g.rect(f.x - 1, f.y - (24 - f.t) * 0.3, 2, 2); }
  });
  noSmooth(); image(layer, 0, 0, W, H);

  // ---- 上方資訊 ----
  pbox(20, 14, 640, 58, C.cream);
  T(`第 ${td.level} 關・${td.L.map.name}`, 40, 52, 20, C.ink, LEFT, true);
  T(`波次 ${Math.max(1, td.wave)}/${td.L.waves.length}`, 250, 52, 18, C.navy, LEFT, true);
  T(`寶石 ${td.gems}`, 370, 52, 18, color(214, 58, 70), LEFT, true);
  T(`打倒 ${td.kills}`, 480, 52, 18, C.navy, LEFT, true);
  T(td.msg, W - 24, 50, 17, C.cream, RIGHT, true);
  if (td.wave < td.L.waves.length && !td.spawnLeft.length) T(`下一波 ${Math.ceil(td.waveTimer / 60)} 秒`, W - 24, 76, 15, C.yellow, RIGHT, true);
  // ---- 下方：魔力、抽卡、手牌 ----
  noStroke(); fill(34, 36, 63, 235); rect(0, 572, W, 148);
  T('魔力', 30, 604, 18, C.light, LEFT, true);
  fill(C.ink); rect(30, 614, 190, 24, 6); fill(120, 170, 255); rect(33, 617, 184 * td.mana / MANA_MAX, 18, 4);
  T(`${td.mana} / ${MANA_MAX}`, 125, 633, 15, C.white, CENTER, true);
  button(`抽卡（${td.drawCost} 魔力）`, 30, 648, 190, 56, () => tdDraw(), { size: 18, col: C.yellow, hoverCol: C.white, disabled: td.mana < td.drawCost || td.hand.length >= HAND_MAX || !!td.over });
  td.hand.forEach((h, i) => {
    if (td.drag && td.drag.i === i) return;
    const r = handRect(i);
    const target = td.drag && inR(r, mouseX, mouseY) && tdSame(h, td.drag.h) && h.star < 3;
    drawCard(h.card, r.x, r.y - (target ? 8 : 0), r.w, r.h, { star: h.star, selected: target, compact: true, showStage: false });
  });
  for (let i = td.hand.length; i < HAND_MAX; i++) { const r = handRect(i); noFill(); stroke(255, 255, 255, 50); strokeWeight(2); rect(r.x, r.y, r.w, r.h, 10); noStroke(); }
  T('拖到草地放出・兩張一樣的疊在一起升星', 1100, 604, 14, C.light, CENTER, true);
  button(td.speed === 1 ? '速度 ×1' : '速度 ×2', 1000, 622, 120, 48, () => { td.speed = td.speed === 1 ? 2 : 1; }, { size: 17 });
  button('放棄', 1135, 622, 110, 48, () => { if (!td.over) tdEnd(false); }, { size: 17 });
  // 拖曳中的卡
  if (td.drag) drawCard(td.drag.h.card, mouseX - HAND_W / 2, mouseY - HAND_H / 2, HAND_W, HAND_H, { star: td.drag.h.star, compact: true, showStage: false });

  if (td.over) {
    fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 260, 180, 520, 330, C.cream);
    T(td.over.win ? `第 ${td.level} 關守住了！` : '寶石被偷光了…', W / 2, 250, 36, C.ink, CENTER, true);
    T(`打倒 ${td.kills} 隻小偷・剩下寶石 ${td.gems}`, W / 2, 300, 20, C.navy, CENTER, true);
    T(`金幣 +${td.over.coins}　活力 +${td.over.vigor}`, W / 2, 350, 26, color(180, 120, 20), CENTER, true);
    button('回到房間', W / 2 - 120, 410, 240, 64, () => tdExit(), { size: 24, col: C.yellow, hoverCol: C.white });
  }
}
function tdSame(a, b) { return a.card.id === b.card.id && a.star === b.star; }
function tdCanPlace(gx, gy) {
  if (gx < 0 || gx >= TD_COLS || gy < 0 || gy >= TD_ROWS) return false;
  if (td.path.has(gx + ',' + gy)) return false;
  if (gy === 0 && gx <= 8) return false;
  return !td.units.some(u => u.gx === gx && u.gy === gy);
}
function tdPress() {
  if (!td || td.over) return;
  for (let i = td.hand.length - 1; i >= 0; i--) if (inR(handRect(i), mouseX, mouseY)) { td.drag = { i, h: td.hand[i] }; beep(600, 0.03); return; }
}
function tdRelease() {
  if (!td || !td.drag) return;
  const { i, h } = td.drag; td.drag = null;
  // 疊到另一張一樣的手牌
  for (let j = 0; j < td.hand.length; j++) {
    if (j === i || !inR(handRect(j), mouseX, mouseY)) continue;
    if (tdSame(td.hand[j], h) && h.star < 3) {
      td.hand[j].star++; td.hand.splice(i, 1); td.msg = '合成成功！升星了'; beep(988); beep(1318, 0.12, 'triangle');
    } else { td.msg = '要兩張一樣、同星等的卡才能合成'; beep(200); }
    return;
  }
  const lx = mouseX / PX, ly = mouseY / PX, gx = Math.floor(lx / TD_TILE), gy = Math.floor(ly / TD_TILE);
  if (mouseY > 572 || gy >= TD_ROWS) return;
  // 疊到場上一樣的瞳靈
  const u = td.units.find(u => u.gx === gx && u.gy === gy);
  if (u) {
    if (tdSame(u, h) && u.star < 3) { u.star++; u.anim = 12; td.hand.splice(i, 1); td.msg = `${u.card.sp.name} 升到 ${u.star} 星！`; beep(988); beep(1318, 0.12, 'triangle'); }
    else { td.msg = '只能疊在一樣、同星等的瞳靈上'; beep(200); }
    return;
  }
  if (!tdCanPlace(gx, gy)) { td.msg = '這裡不能放（小路上不行）'; beep(200); return; }
  const [x, y] = tdCenter([gx, gy]);
  td.units.push({ card: h.card, star: h.star, gx, gy, x, y, cd: 0, anim: 10 });
  td.hand.splice(i, 1);
  beep(660, 0.05); beep(990, 0.08, 'triangle');
}
function tdExit() {
  const o = td.over;
  scene = 'room';
  addCare('vigor', o.vigor);
  showBubble(persLine(pers, 'play'), 150);
  say(o.win ? `守住寶物！金幣 +${o.coins}` : `下次再加油！金幣 +${o.coins}`, 160);
  td = null; saveState();
}

// ---------------- 小遊戲選單 ----------------
const GAMES = [
  { key: 'stars', name: '接星星', desc: '15 秒內接住掉下來的星星', reward: '金幣・活力' },
  { key: 'td', name: '護城', desc: '抽瞳靈卡守住寶箱，不讓影子小偷偷走寶石（1～10 關）', reward: '金幣・較多活力' },
  { key: 'dungeon', name: '地下城', desc: '回合制卡牌對戰，挑戰每層的 BOSS', reward: '金幣・活力（10 層 BOSS）' },
  { key: 'expedition', name: '遠征', desc: '按按鈕派出瞳靈往前推進，攻下敵人的塔', reward: '金幣・活力（1～10 關）' },
  { key: 'stare', name: '乾瞪眼', desc: '用攝影機比賽誰先眨眼，先眨眼的人輸（可以兩個人一起玩）', reward: '金幣・親密' }
];
function drawGameMenu() {
  bgStars(C.navy);
  T('小遊戲・副本', 60, 90, 44, C.cream, LEFT, true);
  T(`每次遊玩花 3 體力（目前 ${stamina}）・玩完會增加活力　戰鬥中眨眼不會補體力`, 60, 128, 19, C.light);
  GAMES.forEach((gm, i) => {
    const w = 380, h = 220, x = 40 + (i % 3) * 400, y = 150 + Math.floor(i / 3) * 240;
    const free = gm.key === 'stare';
    pbox(x, y, w, h, C.cream);
    T(gm.name, x + 24, y + 52, 30, C.ink, LEFT, true);
    if (gm.key in progress) T(`進度 ${progress[gm.key]} / 10`, x + w - 20, y + 48, 15, C.navy, RIGHT, true);
    textSize(16); textStyle(NORMAL); fill(C.navy); textAlign(LEFT, TOP); textWrap(CHAR); text(gm.desc, x + 24, y + 68, 210, 80); textWrap(WORD);
    T(gm.reward, x + 24, y + 196, 14, color(180, 120, 20), LEFT, true);
    if (gm.key === 'stars' || free) blitSpirit(sp, x + 310, y + 110, 2.6, { noShadow: true, closed: free && frameCount % 120 < 6 });
    else if (teams[gm.key] && teams[gm.key].length) teams[gm.key].slice(0, 4).forEach((id, k) => { const c = cardById(id); if (c) blitSpirit(c.sp, x + 280 + (k % 2) * 56, y + 84 + Math.floor(k / 2) * 52, 1.3, { noShadow: true }); });
    button(free ? '開始（免體力）' : '開始', x + w - 160, y + 152, 140, 50, () => playGame(gm.key), { size: free ? 16 : 21, col: C.yellow, hoverCol: C.white, disabled: !free && stamina < 3 });
  });
  button('帳號・好友', 700, 640, 180, 56, () => openAccount('gamemenu'), { size: 20 });
  button('相簿', 900, 640, 150, 56, () => { albumBack = 'gamemenu'; scene = 'album'; }, { size: 20 });
  button('← 回房間', 60, 640, 180, 56, () => { scene = 'room'; }, { size: 20 });
}
function playGame(key) {
  if (key === 'stare') { openStare(); return; }
  if (stamina < 3) { say('體力不夠，先眨眨眼幫牠充電'); return; }
  if (key === 'stars') { stamina -= 3; stats.plays++; game = { t: 0, dur: 60 * 15, stars: [], caught: 0 }; scene = 'game'; beep(523); beep(784, 0.12); }
  if (key === 'dungeon') openTeam('dungeon', () => openLevels('dungeon', lv => { stamina -= 3; stats.plays++; startDungeon(lv); beep(523); }));
  if (key === 'expedition') openTeam('expedition', () => openLevels('expedition', lv => { stamina -= 3; stats.plays++; startExpedition(lv); beep(523); }));
  if (key === 'td') openTeam('td', () => openLevels('td', lv => { stamina -= 3; stats.plays++; startTD(lv); beep(523); }));
}
