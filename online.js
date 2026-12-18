// =====================================================
//  線上功能（要用伺服器的網址開遊戲才會啟用）
//  ・net：登入狀態、呼叫伺服器 API、socket.io 即時連線
//  ・好友邀請視窗（在任何畫面都會跳出來）
//  ・線上乾瞪眼：各自在自己的電腦偵測眨眼，只把「我眨眼了」傳給伺服器判定
//  ・瞳靈對戰：用地下城的隊伍，回合制，伺服器算傷害
//  ・直接雙擊 index.html（file://）打開時是離線模式，其他功能照常
// =====================================================

const TOKEN_KEY = 'tongling_token';
const net = {
  available: /^https?:$/.test(location.protocol), started: false,
  token: null, user: null, socket: null, connected: false,
  friends: [], invites: [], note: '', busy: false
};
let borrowed = null;          // 從好友借來的瞳靈（下一場護城／地下城／遠征多帶 1 張）

function netInit() {
  if (net.started || !net.available) return;
  net.started = true;
  try { net.token = localStorage.getItem(TOKEN_KEY); } catch (e) { }
  const s = document.createElement('script');
  s.src = 'socket.io/socket.io.js';
  s.onload = () => { if (net.token) netMe(); };
  s.onerror = () => { net.available = false; };      // 找不到伺服器 → 離線模式
  document.head.appendChild(s);
}
async function api(path, method = 'GET', body) {
  const opt = { method, headers: { 'Content-Type': 'application/json' } };
  if (net.token) opt.headers.Authorization = 'Bearer ' + net.token;
  if (body !== undefined) opt.body = JSON.stringify(body);
  let res;
  try { res = await fetch('api/' + path, opt); } catch (e) { throw new Error('連不上伺服器'); }
  const j = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'login') netLogout(true);
  if (!res.ok) throw new Error(j.error || '伺服器出錯了');
  return j;
}
async function netMe() {
  try { const j = await api('me'); net.user = j.user; netConnect(); }
  catch (e) { }
}
function netSetLogin(j) {
  net.token = j.token; net.user = j.user;
  try { localStorage.setItem(TOKEN_KEY, j.token); } catch (e) { }
  netConnect();
}
function netLogout(silent) {
  if (net.socket) net.socket.disconnect();
  net.socket = null; net.connected = false; net.user = null; net.token = null; net.friends = []; net.invites = [];
  try { localStorage.removeItem(TOKEN_KEY); } catch (e) { }
  if (!silent) say('已登出');
}
function netConnect() {
  if (net.socket || typeof io === 'undefined') return;
  const s = net.socket = io({ auth: { token: net.token } });
  s.on('connect', () => { net.connected = true; });
  s.on('disconnect', () => { net.connected = false; });
  s.on('connect_error', e => { net.connected = false; if (String(e.message) === 'unauthorized') netLogout(true); });
  s.on('friends', list => { net.friends = list; });
  s.on('note', t => { say(t); beep(600); });
  s.on('invite', inv => { net.invites.push(Object.assign(inv, { t: millis() })); beep(988); setTimeout(() => beep(1318, 0.1, 'triangle'), 120); });
  s.on('invite:gone', ({ id }) => { net.invites = net.invites.filter(v => v.id !== id); });
  s.on('match:start', m => {
    net.invites = []; hideAccInput();
    if (m.kind === 'stare') openStareOnline(m);
    if (m.kind === 'pvp') openPvp(m);
  });
  s.on('match:end', r => { if (r.kind === 'stare') stareOnlineEnd(r); if (r.kind === 'pvp') pvpEnd(r); });
  s.on('stare:ready', r => { if (stare && stare.online) stare.online.ready = r; });
  s.on('stare:go', r => { if (stare && stare.online) { stare.phase = 'count'; stare.online.goAt = millis() + r.count; beep(660); } });
  s.on('stare:ear', v => { if (stare && stare.online) stare.online.oppEar = v; });
  s.on('pvp:wait', () => { if (pvp) pvp.msg = '等對方送出隊伍…'; });
  s.on('pvp:state', st => pvpState(st));
}
function netEmit(ev, data) { if (net.socket && net.connected) net.socket.emit(ev, data); else say('還沒連上伺服器'); }
function netInvite(f, kind) {
  if (kind === 'pvp' && !pvpTeamCards().length) { say('先到地下城排好隊伍才能對戰'); beep(200); return; }
  netEmit('invite', { to: f.id, kind });
}

// ---------------- 借用瞳靈 ----------------
// 卡片的養成值：自己的卡看現在的養成值，借來的卡用借出時的紀錄
function cardCare(card) { return card.care || careOfEye(card.eye); }
function lendSnapshot(c) {
  return { id: c.id, stageNo: c.stageNo, element: c.element, pers: c.pers, persType: c.persType,
    sp: Object.assign(JSON.parse(JSON.stringify(c.sp)), { name: liveName(c) }), care: Object.assign({}, careOfEye(c.eye)) };
}
function borrowFrom(f) {
  if (!f.lend) return;
  borrowed = Object.assign({}, f.lend, { id: 'borrow_' + f.id, eye: 'friend', borrowed: true, owner: f.nick, at: 0 });
  say(`借到 ${f.nick} 的「${borrowed.sp.name}」，下一場出戰會多帶這張`); beep(880);
}
// 出戰時把借來的卡放進隊伍（只用一場）
function withBorrowed(team) {
  if (!borrowed) return team;
  const b = borrowed; borrowed = null;
  return team.concat([b]);
}

// ---------------- 邀請視窗 ----------------
const KIND_NAME = { stare: '乾瞪眼', pvp: '瞳靈對戰' };
function drawNetOverlay() {
  net.invites = net.invites.filter(v => millis() - v.t < 30000);
  const inv = net.invites[0];
  if (!inv) return;
  const x = W - 400, y = 20, w = 380, h = 150;
  pbox(x, y, w, h, C.cream);
  T(`${inv.nick} 邀請你`, x + 24, y + 44, 22, C.ink, LEFT, true);
  T(`一起玩「${KIND_NAME[inv.kind]}」`, x + 24, y + 74, 20, C.pink, LEFT, true);
  const left = Math.ceil((30000 - (millis() - inv.t)) / 1000);
  T(`${left} 秒`, x + w - 20, y + 44, 16, C.navy, RIGHT, true);
  button('接受', x + 24, y + 90, 150, 44, () => {
    if (inv.kind === 'pvp' && !pvpTeamCards().length) { say('先到地下城排好隊伍才能對戰'); beep(200); return; }
    netEmit('invite:answer', { id: inv.id, ok: true }); net.invites.shift();
  }, { size: 18, col: C.yellow, hoverCol: C.white });
  button('拒絕', x + 200, y + 90, 150, 44, () => { netEmit('invite:answer', { id: inv.id, ok: false }); net.invites.shift(); }, { size: 18 });
}

// =====================================================
//  線上乾瞪眼
// =====================================================
function openStareOnline(m) {
  loadAccount();
  stare = { phase: 'ready', mode: 1, t: 0, players: [stareP(), stareP()], loser: -1, reward: null,
    online: { opp: m.opp, ready: { me: false, opp: false }, oppEar: 1, goAt: 0, playAt: 0, sent: false } };
  if (!camOn) toggleCam();
  scene = 'stare';
}
function stareOnlineBlink(why) {
  const o = stare.online;
  if (stare.phase !== 'play' || o.sent) return;
  o.sent = true; netEmit('stare:blink', why);
}
function stareOnlineEnd(r) {
  if (!stare || !stare.online) return;
  stare.phase = 'result'; stare.sec = r.sec; stare.why = r.why;
  stare.online.result = r;
  const c = r.draw ? 4 : r.win ? 6 + Math.floor(r.sec / 5) : 2, l = r.win ? 2 : 1;
  stare.reward = { coins: c, love: l }; coins += c; addCare('love', l);
  if (!account.stareBest || r.sec > account.stareBest) account.stareBest = r.sec;
  saveAccount(); saveState();
  if (r.win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else if (!r.draw) beep(200, 0.3, 'sawtooth');
}
function drawStareOnline() {
  const o = stare.online, me = stare.players[0];
  if (stare.phase === 'count' && millis() >= o.goAt) { stare.phase = 'play'; o.playAt = millis(); beep(1046, 0.15); }
  if (stare.phase === 'play') {
    if (camOn && me.seen && millis() - me.seen > 1500) stareOnlineBlink('lost');
    if (frameCount % 6 === 0 && me.base) net.socket && net.socket.volatile.emit('stare:ear', me.ear / me.base);
  }
  bgStars(color(52, 40, 84));
  T('線上乾瞪眼', 60, 84, 44, C.cream, LEFT, true);
  T(`你 VS ${o.opp}　誰先眨眼誰就輸！`, 60, 120, 18, C.light);
  // 攝影機
  const vx = 860, vy = 40, vw = 380, vh = 285;
  pbox(vx, vy, vw, vh, C.ink);
  if (camOn && video && video.loadedmetadata) {
    push(); translate(vx + 4 + vw - 8, vy + 4); scale(-1, 1); smooth(); image(video, 0, 0, vw - 8, vh - 8); noSmooth(); pop();
    T(`偵測到 ${stare.faceN || 0} 張臉`, vx + 14, vy + 28, 15, C.yellow, LEFT, true);
  } else T(camStatus || '攝影機還沒開', vx + vw / 2, vy + vh / 2, 18, C.light, CENTER, true);
  // 兩邊眼睛開合
  const bar = (label, v, closed, y) => {
    T(label, vx, y + 14, 16, C.cream, LEFT, true);
    fill(C.ink); noStroke(); rect(vx + 90, y, 290, 18, 5);
    fill(closed ? color(250, 110, 120) : color(130, 220, 150)); rect(vx + 92, y + 2, 286 * constrain(v, 0, 1.2) / 1.2, 14, 4);
  };
  bar('你', me.base ? me.ear / me.base : 0, me.closed, vy + vh + 22);
  bar(o.opp.slice(0, 5), o.oppEar, o.oppEar < blinkRatio, vy + vh + 52);
  // 中間：兩隻瞳靈對看
  blitSpirit(sp, 230, 360, 8, { noShadow: true, closed: stare.phase === 'result' && o.result && !o.result.win && !o.result.draw });
  T('你', 230, 520, 30, C.pink, CENTER, true);
  T('VS', 430, 370, 50, C.cream, CENTER, true);
  pbox(540, 250, 200, 200, C.cream);
  const oc = o.oppEar < blinkRatio;
  fill(C.ink); noStroke();
  if (oc) rect(590, 345, 100, 10, 4); else { ellipse(640, 350, 100, 100 * constrain(o.oppEar, 0.2, 1)); fill(255); ellipse(625, 335, 22, 22); }
  T(o.opp, 640, 520, 30, color(120, 180, 255), CENTER, true);
  if (stare.phase === 'ready') {
    T(o.ready.me ? (o.ready.opp ? '開始！' : '等對方準備…') : (o.ready.opp ? '對方準備好了！' : '看著鏡頭，準備好就按下去'), 430, 600, 22, C.yellow, CENTER, true);
    if (!o.ready.me) button('準備好了', 330, 620, 200, 56, () => { if (!camOn) toggleCam(); netEmit('stare:ready'); }, { size: 22, col: C.yellow, hoverCol: C.white });
    button('離開', 60, 640, 160, 56, () => { netEmit('match:leave'); stare = null; scene = 'friends'; openFriends(accBack); }, { size: 20 });
  }
  if (stare.phase === 'count') {
    const n = Math.max(1, Math.ceil((o.goAt - millis()) / 1000));
    fill(20, 20, 40, 120); noStroke(); rect(0, 0, 840, H);
    T(String(n), 420, 360, 140, C.yellow, CENTER, true);
    T('睜大眼睛，準備…', 420, 440, 26, C.cream, CENTER, true);
  }
  if (stare.phase === 'play') T(`${((millis() - o.playAt) / 1000).toFixed(1)} 秒`, 430, 640, 48, C.yellow, CENTER, true);
  if (stare.phase === 'result' && o.result) {
    const r = o.result;
    fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 280, 170, 560, 370, C.cream);
    T(r.draw ? '平手！' : r.win ? '你贏了！' : `${o.opp} 贏了！`, W / 2, 240, 40, C.ink, CENTER, true);
    T(r.draw || r.why.startsWith('對方') ? r.why : `${r.win ? o.opp : '你'}${r.why}`, W / 2, 288, 20, C.navy, CENTER, true);
    T(`撐了 ${r.sec} 秒`, W / 2, 330, 24, C.navy, CENTER, true);
    T(`金幣 +${stare.reward.coins}　親密 +${stare.reward.love}`, W / 2, 378, 24, color(180, 120, 20), CENTER, true);
    button('再邀請一次', W / 2 - 250, 430, 230, 64, () => { const f = net.friends.find(x => x.nick === o.opp); stare = null; openFriends(accBack); if (f) netInvite(f, 'stare'); }, { size: 20, col: C.yellow, hoverCol: C.white });
    button('回好友', W / 2 + 20, 430, 230, 64, () => { stare = null; openFriends(accBack); }, { size: 22 });
  }
}

// =====================================================
//  瞳靈對戰（PVP）
// =====================================================
let pvp = null;
function pvpTeamCards() { return teams.dungeon.map(cardById).filter(c => c && !c.borrowed).slice(0, 4); }
function openPvp(m) {
  pvp = { opp: m.opp, you: m.you, st: null, sel: -1, msg: '送出隊伍…', fx: [], over: null, log: [] };
  const team = pvpTeamCards().map(c => { const s = cardStats(c, 1); return Object.assign(lendSnapshot(c), { name: liveName(c), hp: s.hp, atk: s.atk }); });
  netEmit('pvp:team', team);
  scene = 'pvp';
}
function pvpState(st) {
  if (!pvp) return;
  const first = !pvp.st;
  pvp.st = st;
  const ev = st.ev;
  if (ev) {
    pvp.msg = ev.text; pvp.log.unshift(ev.text); pvp.log.length = Math.min(pvp.log.length, 4);
    const enemySide = s => (s === st.you ? 'op' : 'me');
    if (ev.type === 'atk') { pvp.fx.push({ side: enemySide(ev.side), i: ev.to, text: '-' + ev.dmg, col: [255, 110, 110], t: 50 }); beep(300, 0.08, 'sawtooth'); }
    if (ev.type === 'guard') { pvp.fx.push({ side: ev.side === st.you ? 'me' : 'op', i: ev.from, text: '+' + ev.heal, col: [140, 240, 160], t: 50 }); beep(880, 0.06, 'triangle'); }
    if (ev.type === 'cannon') { ev.dmgs.forEach((d, i) => d && pvp.fx.push({ side: enemySide(ev.side), i, text: '-' + d, col: [255, 230, 120], t: 60 })); beep(1200, 0.2, 'triangle'); }
  }
  if (!first && st.turn === st.you && !pvp.over) beep(1046, 0.06);
  if (pvp.sel >= 0 && !(st.teams[st.you][pvp.sel] && st.teams[st.you][pvp.sel].hp > 0)) pvp.sel = -1;
  if (pvp.sel < 0) pvp.sel = st.teams[st.you].findIndex(u => u.hp > 0);
}
function pvpEnd(r) {
  if (!pvp) return;
  const c = r.win ? 15 : 5, v = r.win ? 3 : 1;
  pvp.over = Object.assign({ coins: c, vigor: v }, r);
  coins += c; saveState();
  if (r.win) { beep(784); setTimeout(() => beep(1046), 130); setTimeout(() => beep(1318, 0.25, 'triangle'), 260); } else beep(160, 0.4, 'sawtooth');
}
function pvpExit() {
  if (pvp && pvp.over) addCare('vigor', pvp.over.vigor);
  else netEmit('match:leave');
  pvp = null; openFriends(accBack);
}
const PVP_X = n => (i => 640 + (i - (n - 1) / 2) * 250);
function pvpUnitRect(side, i) {
  const n = pvp.st.teams[side === 'me' ? pvp.st.you : 1 - pvp.st.you].length;
  return { x: PVP_X(n)(i) - 105, y: side === 'me' ? 388 : 96, w: 210, h: 196 };
}
function drawPvpUnit(u, r, opts) {
  const dead = u.hp <= 0;
  pbox(r.x, r.y + (opts.sel ? -6 : 0), r.w, r.h, dead ? color(120, 120, 135) : opts.sel ? C.yellow : opts.target ? color(255, 210, 210) : C.cream);
  const oy = opts.sel ? -6 : 0;
  if (!dead) blitSpirit(u.sp, r.x + r.w / 2, r.y + 78 + oy, 3.2, { noShadow: true });
  else T('倒下了', r.x + r.w / 2, r.y + 86 + oy, 22, C.ink, CENTER, true);
  const E = ELEMENTS[u.element] || ELEMENTS.light;
  T(u.name, r.x + 14, r.y + 146 + oy, 16, C.ink, LEFT, true);
  T(`${E.name}・⚔${u.atk}`, r.x + r.w - 14, r.y + 146 + oy, 14, color(...E.col), RIGHT, true);
  fill(C.ink); noStroke(); rect(r.x + 14, r.y + 158 + oy, r.w - 28, 18, 5);
  fill(u.hp / u.maxHp > 0.3 ? color(120, 210, 140) : color(240, 110, 110)); rect(r.x + 16, r.y + 160 + oy, (r.w - 32) * u.hp / u.maxHp, 14, 4);
  T(`${u.hp}/${u.maxHp}`, r.x + r.w / 2, r.y + 172 + oy, 12, C.white, CENTER, true);
  if (u.guard && !dead) { fill(C.mint); rect(r.x + r.w - 72, r.y + 12 + oy, 60, 24, 6); T('守護中', r.x + r.w - 42, r.y + 30 + oy, 14, C.ink, CENTER, true); }
}
function drawPvp() {
  bgStars(color(30, 34, 74));
  if (!pvp.st) {
    T(`瞳靈對戰：你 VS ${pvp.opp}`, W / 2, 300, 36, C.cream, CENTER, true);
    T(pvp.msg, W / 2, 350, 20, C.light, CENTER, true);
    button('離開', 60, 640, 160, 56, () => pvpExit(), { size: 20 });
    return;
  }
  const st = pvp.st, mine = st.teams[st.you], theirs = st.teams[1 - st.you], myTurn = st.turn === st.you && !pvp.over;
  // 上方：對手
  T(pvp.opp, 40, 52, 30, color(120, 180, 255), LEFT, true);
  T(`瞳光 ${'◆'.repeat(st.energy[1 - st.you])}${'◇'.repeat(3 - st.energy[1 - st.you])}`, 40, 80, 18, C.yellow, LEFT, true);
  theirs.forEach((u, i) => {
    const r = pvpUnitRect('op', i), can = myTurn && u.hp > 0 && pvp.sel >= 0;
    const hv = can && mouseX > r.x && mouseX < r.x + r.w && mouseY > r.y && mouseY < r.y + r.h;
    drawPvpUnit(u, r, { target: hv });
    if (can) { if (hv) cursor(HAND); btns.push({ x: r.x, y: r.y, w: r.w, h: r.h, onClick: () => { netEmit('pvp:act', { kind: 'atk', from: pvp.sel, to: i }); } }); }
  });
  // 中間：回合
  const left = Math.max(0, Math.ceil((st.deadline - Date.now()) / 1000));
  T(myTurn ? `你的回合（${left} 秒）` : pvp.over ? '' : `${pvp.opp} 的回合…`, W / 2, 330, 26, myTurn ? C.yellow : C.light, CENTER, true);
  T(pvp.msg, W / 2, 362, 17, C.cream, CENTER, true);
  // 下方：自己
  mine.forEach((u, i) => {
    const r = pvpUnitRect('me', i);
    drawPvpUnit(u, r, { sel: myTurn && i === pvp.sel });
    if (myTurn && u.hp > 0) btns.push({ x: r.x, y: r.y - 6, w: r.w, h: r.h + 6, onClick: () => { pvp.sel = i; beep(700, 0.04); } });
  });
  // 飄字
  pvp.fx = pvp.fx.filter(f => f.t-- > 0);
  pvp.fx.forEach(f => {
    const n = (f.side === 'me' ? mine : theirs).length, x = PVP_X(n)(f.i), y = (f.side === 'me' ? 420 : 128) - (50 - f.t) * 0.8;
    textSize(30); textStyle(BOLD); textAlign(CENTER); fill(20, 20, 40, f.t * 5); text(f.text, x + 2, y + 2); fill(...f.col, f.t * 5); text(f.text, x, y);
  });
  // 控制列
  T(`我的瞳光 ${'◆'.repeat(st.energy[st.you])}${'◇'.repeat(3 - st.energy[st.you])}`, 40, 630, 20, C.yellow, LEFT, true);
  T(myTurn ? '點自己的瞳靈選擇，再點對手的瞳靈攻擊' : '', 40, 660, 15, C.light, LEFT);
  button('守護＋回血', 560, 630, 180, 60, () => netEmit('pvp:act', { kind: 'guard', from: pvp.sel }), { size: 19, col: C.mint, disabled: !myTurn || pvp.sel < 0 });
  button('瞳光砲（全體）', 760, 630, 200, 60, () => netEmit('pvp:act', { kind: 'cannon' }), { size: 18, col: C.pink, hoverCol: C.yellow, disabled: !myTurn || st.energy[st.you] < 3 });
  button('投降', 1100, 630, 140, 60, () => netEmit('match:leave'), { size: 19, disabled: !!pvp.over });
  if (pvp.over) {
    const o = pvp.over;
    fill(20, 22, 40, 170); noStroke(); rect(0, 0, W, H);
    pbox(W / 2 - 280, 190, 560, 330, C.cream);
    T(o.win ? '你贏了！' : '你輸了…', W / 2, 262, 44, C.ink, CENTER, true);
    T(o.win ? (o.why === '全部的瞳靈都倒下了' ? `${pvp.opp} 的瞳靈全部倒下了` : o.why) : (o.why === '全部的瞳靈都倒下了' ? '你的瞳靈全部倒下了' : '你離開了對戰'), W / 2, 310, 20, C.navy, CENTER, true);
    T(`金幣 +${o.coins}　活力 +${o.vigor}`, W / 2, 370, 24, color(180, 120, 20), CENTER, true);
    button('回好友', W / 2 - 120, 420, 240, 64, () => pvpExit(), { size: 22, col: C.yellow, hoverCol: C.white });
  }
}
