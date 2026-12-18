// =====================================================
//  瞳靈 Ghost of Iris：線上伺服器
//  ・同時負責「放遊戲網頁」和「帳號、好友、借用瞳靈、雲端存檔、線上乾瞪眼、瞳靈對戰」
//  ・本機測試：npm install → npm start → 打開 http://localhost:3000
//  ・Railway：設定 DATABASE_URL（PostgreSQL）和 SESSION_SECRET 兩個變數即可
// =====================================================

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');
const { makeStore } = require('./store');

const ROOT = path.join(__dirname, '..');           // 遊戲檔案所在的資料夾
const PORT = process.env.PORT || 3000;
const SECRET = process.env.SESSION_SECRET || crypto.createHash('sha256').update('tongling:' + (process.env.DATABASE_URL || 'local-dev')).digest('hex');

// ---------------- 小工具 ----------------
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode() { let s = ''; for (let i = 0; i < 8; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]; return s.slice(0, 4) + '-' + s.slice(4); }
function hashPass(pass, salt) { return crypto.scryptSync(String(pass), salt, 32).toString('hex'); }
function makeToken(id) {
  const body = Buffer.from(JSON.stringify({ id, t: Date.now() })).toString('base64url');
  return body + '.' + crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
}
function readToken(tok) {
  if (typeof tok !== 'string' || !tok.includes('.')) return null;
  const [body, sig] = tok.split('.');
  const good = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  try { return JSON.parse(Buffer.from(body, 'base64url').toString()).id; } catch (e) { return null; }
}
const publicUser = u => ({ id: u.id, nick: u.nick, code: u.code, lend: u.lend || null,
  stats: { pvpWin: u.pvp_win, pvpLose: u.pvp_lose, stareWin: u.stare_win, stareLose: u.stare_lose } });
// 借出的卡只收需要的欄位，避免有人塞奇怪的資料
function cleanCard(c) {
  if (!c || typeof c !== 'object' || !c.sp) return null;
  const s = JSON.stringify(c.sp); if (s.length > 20000) return null;
  const num = (v, max) => Math.max(0, Math.min(max, Number(v) || 0));
  return {
    id: String(c.id || '').slice(0, 40), stageNo: num(c.stageNo, 3) || 1, element: String(c.element || 'light').slice(0, 10),
    pers: String(c.pers || '').slice(0, 30), persType: c.persType ? String(c.persType).slice(0, 20) : null, sp: JSON.parse(s),
    care: { love: num(c.care && c.care.love, 9999), vigor: num(c.care && c.care.vigor, 9999), wisdom: num(c.care && c.care.wisdom, 9999) }
  };
}

async function main() {
  let db;
  try { db = await makeStore(); }
  catch (e) {                                       // 資料庫連不上也先讓遊戲能開，log 會寫原因
    console.error('[store] 連不上資料庫，先改用記憶體：', e.message);
    db = require('./store').memStore();
  }
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // ---------- 帳號 ----------
  const auth = async (req, res, next) => {
    const id = readToken((req.headers.authorization || '').replace(/^Bearer /, ''));
    const u = id && await db.userById(id);
    if (!u) return res.status(401).json({ error: '請重新登入' });
    req.user = u; next();
  };
  const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ error: '伺服器出錯了' }); });

  app.post('/api/register', wrap(async (req, res) => {
    const nick = String(req.body.nick || '').trim(), pass = String(req.body.pass || '');
    if (nick.length < 1 || nick.length > 10) return res.status(400).json({ error: '暱稱要 1～10 個字' });
    if (pass.length < 4) return res.status(400).json({ error: '密碼至少 4 個字' });
    if (await db.userByNick(nick)) return res.status(400).json({ error: '這個暱稱已經有人用了' });
    const salt = crypto.randomBytes(12).toString('hex');
    let u = null;
    for (let k = 0; k < 5 && !u; k++) {
      try { u = await db.createUser(nick, hashPass(pass, salt), salt, newCode()); }
      catch (e) { if (e.code !== '23505') throw e; if (await db.userByNick(nick)) return res.status(400).json({ error: '這個暱稱已經有人用了' }); }
    }
    res.json({ token: makeToken(u.id), user: publicUser(u) });
  }));
  app.post('/api/login', wrap(async (req, res) => {
    const u = await db.userByNick(String(req.body.nick || '').trim());
    if (!u || hashPass(String(req.body.pass || ''), u.salt) !== u.pass) return res.status(400).json({ error: '暱稱或密碼不對' });
    res.json({ token: makeToken(u.id), user: publicUser(u) });
  }));
  app.get('/api/me', auth, (req, res) => res.json({ user: publicUser(req.user) }));

  // ---------- 借出的瞳靈 ----------
  app.put('/api/lend', auth, wrap(async (req, res) => {
    const card = req.body.card ? cleanCard(req.body.card) : null;
    if (req.body.card && !card) return res.status(400).json({ error: '卡片資料不對' });
    const u = await db.setLend(req.user.id, card);
    res.json({ user: publicUser(u) });
    notifyFriends(req.user.id);
  }));

  // ---------- 雲端存檔 ----------
  app.put('/api/save', auth, wrap(async (req, res) => {
    const data = req.body.data;
    if (typeof data !== 'string' || data.length > 7e6) return res.status(400).json({ error: '存檔太大或格式不對' });
    await db.setSave(req.user.id, data);
    res.json({ ok: true, at: Date.now() });
  }));
  app.get('/api/save', auth, wrap(async (req, res) => {
    const s = await db.getSave(req.user.id);
    res.json(s ? { data: s.data, at: s.at } : { data: null });
  }));

  // ---------- 好友 ----------
  async function friendList(id) {
    const rows = await db.friendsOf(id);
    return rows.map(r => ({
      id: r.id, nick: r.nick, code: r.code,
      status: r.status === 'accepted' ? 'friend' : (r.requester === id ? 'sent' : 'incoming'),
      online: r.status === 'accepted' && online.has(r.id),
      busy: r.status === 'accepted' && inMatch.has(r.id),
      lend: r.status === 'accepted' ? r.lend : null
    }));
  }
  app.get('/api/friends', auth, wrap(async (req, res) => res.json({ friends: await friendList(req.user.id) })));
  app.post('/api/friends/add', auth, wrap(async (req, res) => {
    const raw = String(req.body.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (raw.length !== 8) return res.status(400).json({ error: '代碼是 8 個英文或數字喔' });
    const other = await db.userByCode(raw.slice(0, 4) + '-' + raw.slice(4));
    if (!other) return res.status(404).json({ error: '找不到這個代碼' });
    if (other.id === req.user.id) return res.status(400).json({ error: '這是你自己的代碼' });
    const row = await db.friendRow(req.user.id, other.id);
    let msg;
    if (row && row.status === 'accepted') return res.status(400).json({ error: '已經是好友了' });
    if (row && row.requester === other.id) { await db.setFriend(req.user.id, other.id, other.id, 'accepted'); msg = `和 ${other.nick} 成為好友了！`; }
    else if (row) return res.status(400).json({ error: '已經送過邀請了，等對方確認' });
    else { await db.setFriend(req.user.id, other.id, req.user.id, 'pending'); msg = `已送出好友邀請給 ${other.nick}`; }
    res.json({ msg, friends: await friendList(req.user.id) });
    pushFriends(other.id);
  }));
  app.post('/api/friends/accept', auth, wrap(async (req, res) => {
    const oid = Number(req.body.id), row = await db.friendRow(req.user.id, oid);
    if (!row || row.status !== 'pending' || row.requester !== oid) return res.status(400).json({ error: '沒有這個邀請' });
    await db.setFriend(req.user.id, oid, oid, 'accepted');
    res.json({ friends: await friendList(req.user.id) });
    pushFriends(oid);
  }));
  app.post('/api/friends/remove', auth, wrap(async (req, res) => {
    const oid = Number(req.body.id);
    await db.removeFriend(req.user.id, oid);
    res.json({ friends: await friendList(req.user.id) });
    pushFriends(oid);
  }));
  app.get('/api/health', (req, res) => res.json({ ok: true }));

  // ---------- 放遊戲網頁（擋掉伺服器自己的檔案） ----------
  app.use((req, res, next) => {
    if (/^\/(server|node_modules|\.git)(\/|$)|^\/(package(-lock)?\.json|\.env.*|\.gitignore)$/i.test(decodeURIComponent(req.path))) return res.status(404).end();
    next();
  });
  app.use(express.static(ROOT, { index: 'index.html', extensions: ['html'] }));

  // =====================================================
  //  即時連線（socket.io）
  // =====================================================
  const server = http.createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 2e6 });
  const online = new Map();      // userId → Set(socket)
  const inMatch = new Map();     // userId → match
  const invites = new Map();     // inviteId → { from, to, kind, t }
  const emitTo = (uid, ev, data) => (online.get(uid) || []).forEach(s => s.emit(ev, data));
  async function pushFriends(uid) { if (online.has(uid)) emitTo(uid, 'friends', await friendList(uid)); }
  async function notifyFriends(uid) { (await db.friendsOf(uid)).forEach(f => pushFriends(f.id)); }

  io.use(async (socket, next) => {
    const id = readToken(socket.handshake.auth && socket.handshake.auth.token);
    const u = id && await db.userById(id).catch(() => null);
    if (!u) return next(new Error('unauthorized'));
    socket.uid = u.id; socket.nick = u.nick; next();
  });

  io.on('connection', socket => {
    const uid = socket.uid;
    if (!online.has(uid)) { online.set(uid, new Set()); notifyFriends(uid); }
    online.get(uid).add(socket);
    pushFriends(uid);

    // ---- 邀請 ----
    socket.on('invite', async ({ to, kind }) => {
      if (!['stare', 'pvp'].includes(kind)) return;
      const row = await db.friendRow(uid, Number(to));
      if (!row || row.status !== 'accepted') return socket.emit('note', '你們還不是好友');
      if (!online.has(Number(to))) return socket.emit('note', '對方不在線上');
      if (inMatch.has(Number(to))) return socket.emit('note', '對方正在對戰中');
      if (inMatch.has(uid)) return socket.emit('note', '你正在對戰中');
      const id = crypto.randomBytes(6).toString('hex');
      invites.set(id, { from: uid, to: Number(to), kind, t: Date.now(), fromSocket: socket.id });
      emitTo(Number(to), 'invite', { id, kind, nick: socket.nick });
      socket.emit('note', '已送出邀請，等對方回應…');
      setTimeout(() => { if (invites.delete(id)) { socket.emit('note', '對方沒有回應'); emitTo(Number(to), 'invite:gone', { id }); } }, 30000);
    });
    socket.on('invite:answer', async ({ id, ok, team }) => {
      const inv = invites.get(id);
      if (!inv || inv.to !== uid) return;
      invites.delete(id);
      const host = io.sockets.sockets.get(inv.fromSocket);
      if (!ok) { if (host) host.emit('note', `${socket.nick} 婉拒了邀請`); return; }
      if (!host) return socket.emit('note', '對方已經離線了');
      if (inMatch.has(inv.from) || inMatch.has(uid)) return socket.emit('note', '有人正在對戰中');
      startMatch(inv.kind, host, socket, team);
    });

    // ---- 對戰中的事件 ----
    socket.on('stare:ready', () => { const m = inMatch.get(uid); if (m && m.kind === 'stare') stareReady(m, socket); });
    socket.on('stare:ear', v => { const m = inMatch.get(uid); if (m && m.kind === 'stare') { const o = m.sockets[1 - m.idx(socket)]; o && o.volatile.emit('stare:ear', Number(v) || 0); } });
    socket.on('stare:blink', why => { const m = inMatch.get(uid); if (m && m.kind === 'stare') stareBlink(m, socket, why); });
    socket.on('pvp:team', team => { const m = inMatch.get(uid); if (m && m.kind === 'pvp') pvpTeam(m, socket, team); });
    socket.on('pvp:act', a => { const m = inMatch.get(uid); if (m && m.kind === 'pvp') pvpAct(m, m.idx(socket), a); });
    socket.on('match:leave', () => { const m = inMatch.get(uid); if (m) endMatch(m, m.idx(socket), '對方離開了'); });

    socket.on('disconnect', () => {
      const set = online.get(uid);
      if (set) { set.delete(socket); if (!set.size) { online.delete(uid); notifyFriends(uid); } }
      const m = inMatch.get(uid);
      if (m && m.sockets.includes(socket)) endMatch(m, m.idx(socket), '對方斷線了');
    });
  });

  // =====================================================
  //  對戰房間
  // =====================================================
  function startMatch(kind, a, b) {
    const m = { kind, sockets: [a, b], uids: [a.uid, b.uid], nicks: [a.nick, b.nick], over: false, idx: s => m.sockets.indexOf(s) };
    m.uids.forEach(u => inMatch.set(u, m));
    if (kind === 'stare') { m.ready = [false, false]; m.goAt = 0; }
    if (kind === 'pvp') { m.teams = [null, null]; }
    m.sockets.forEach((s, i) => s.emit('match:start', { kind, you: i, opp: m.nicks[1 - i] }));
    m.uids.forEach(u => notifyFriends(u));
  }
  async function endMatch(m, loser, why) {
    if (m.over) return;
    m.over = true; clearTimeout(m.timer);
    m.uids.forEach(u => { if (inMatch.get(u) === m) inMatch.delete(u); });
    const sec = m.goAt ? Math.max(0, Math.round((Date.now() - m.goAt) / 100) / 10) : 0;
    if (loser < 0) { /* 平手不記錄 */ }
    else if (m.kind === 'stare' && m.goAt) { await db.addStat(m.uids[loser], 'stare_lose'); await db.addStat(m.uids[1 - loser], 'stare_win'); }
    else if (m.kind === 'pvp' && m.started) { await db.addStat(m.uids[loser], 'pvp_lose'); await db.addStat(m.uids[1 - loser], 'pvp_win'); }
    m.sockets.forEach((s, i) => s.emit('match:end', { kind: m.kind, win: loser >= 0 && i !== loser, draw: loser < 0, why, sec }));
    m.uids.forEach(u => notifyFriends(u));
  }

  // ---------- 線上乾瞪眼：兩邊都按準備 → 3 秒倒數 → 先眨眼的人輸 ----------
  const STARE_COUNT = 3000;
  function stareReady(m, s) {
    const i = m.idx(s); if (m.goAt || i < 0) return;
    m.ready[i] = true;
    m.sockets.forEach((x, k) => x.emit('stare:ready', { me: m.ready[k], opp: m.ready[1 - k] }));
    if (m.ready[0] && m.ready[1]) {
      m.goAt = Date.now() + STARE_COUNT;
      m.sockets.forEach(x => x.emit('stare:go', { count: STARE_COUNT }));
      m.timer = setTimeout(() => endMatch(m, -1, '平手（撐滿 3 分鐘）'), STARE_COUNT + 180000);
    }
  }
  function stareBlink(m, s, why) {
    const i = m.idx(s);
    if (i < 0 || !m.goAt || Date.now() < m.goAt) return;      // 倒數中眨眼不算
    endMatch(m, i, why === 'lost' ? '眼睛離開鏡頭了' : '眨眼了');
  }

  // ---------- 瞳靈對戰（回合制） ----------
  //  每回合選自己的一隻瞳靈：攻擊對方一隻，或守護（這輪受到的傷害減半、回 10% 血，不能連續守護）
  //  第 8 回合之後傷害每回合 +15%
  //  每次行動累積 1 點瞳光，滿 3 點可以發射瞳光砲打全體
  const BEATS = { fire: 'wood', wood: 'water', water: 'fire', light: 'dark', dark: 'light' };
  const elemMult = (a, d) => (BEATS[a] === d ? 1.5 : (BEATS[d] === a && a !== 'light' && a !== 'dark' ? 0.7 : 1));
  const PVP_TURN = 25000;
  function pvpTeam(m, s, team) {
    const i = m.idx(s); if (i < 0 || m.teams[i] || !Array.isArray(team)) return;
    const units = team.slice(0, 4).map(c => {
      const card = cleanCard(c); if (!card) return null;
      const hp = Math.max(10, Math.min(5000, Math.round(Number(c.hp) || 0))), atk = Math.max(1, Math.min(800, Math.round(Number(c.atk) || 0)));
      return { name: String(c.name || card.sp.name || '瞳靈').slice(0, 12), sp: card.sp, stageNo: card.stageNo, element: card.element, hp, maxHp: hp, atk, guard: false };
    }).filter(Boolean);
    if (!units.length) return s.emit('note', '隊伍裡沒有卡片');
    m.teams[i] = units;
    if (m.teams[0] && m.teams[1]) {
      m.started = true; m.turn = Math.random() < 0.5 ? 0 : 1; m.energy = [0, 0]; m.round = 1;
      pvpTimer(m);
      pvpSend(m, { type: 'start', text: `${m.nicks[m.turn]} 先攻！` });
    } else s.emit('pvp:wait');
  }
  function pvpSend(m, ev) {
    m.sockets.forEach((s, i) => s.emit('pvp:state', { you: i, turn: m.turn, energy: m.energy, teams: m.teams, nicks: m.nicks, deadline: m.deadline, ev }));
  }
  function pvpTimer(m) {
    clearTimeout(m.timer);
    m.deadline = Date.now() + PVP_TURN;
    m.timer = setTimeout(() => {           // 時間到：自動用第一隻活著的打血最少的
      const me = m.teams[m.turn], op = m.teams[1 - m.turn];
      const from = me.findIndex(u => u.hp > 0), to = op.reduce((b, u, k) => (u.hp > 0 && (b < 0 || u.hp < op[b].hp) ? k : b), -1);
      pvpAct(m, m.turn, { kind: 'atk', from, to, auto: true });
    }, PVP_TURN);
  }
  function pvpAct(m, i, a) {
    if (m.over || !m.started || i !== m.turn || !a) return;
    const me = m.teams[i], op = m.teams[1 - i];
    const u = me[a.from];
    if (a.kind !== 'cannon' && (!u || u.hp <= 0)) return;
    if (a.kind === 'guard' && u.guardCd) return;    // 同一隻不能連續守護
    me.forEach(x => { x.guard = false; x.guardCd = false; });   // 自己上一輪的守護結束
    const hit = (src, t, mult) => {
      const rage = 1 + Math.max(0, m.round - 8) * 0.15;     // 打太久會越打越痛，避免一直拖
      let d = Math.round(src.atk * 2 * elemMult(src.element, t.element) * mult * rage * (0.9 + Math.random() * 0.2));
      if (t.guard) d = Math.round(d / 2);
      t.hp = Math.max(0, t.hp - d); return d;
    };
    let ev;
    if (a.kind === 'atk') {
      const t = op[a.to]; if (!t || t.hp <= 0) return;
      const d = hit(u, t, 1), em = elemMult(u.element, t.element);
      ev = { type: 'atk', side: i, from: a.from, to: a.to, dmg: d, text: `${u.name} 攻擊 ${t.name}，造成 ${d} 傷害${em > 1 ? '（效果絕佳！）' : em < 1 ? '（效果不好…）' : ''}${a.auto ? '（時間到自動攻擊）' : ''}` };
      m.energy[i] = Math.min(3, m.energy[i] + 1);
    } else if (a.kind === 'guard') {
      u.guard = true; u.guardCd = true; const h = Math.round(u.maxHp * 0.1); u.hp = Math.min(u.maxHp, u.hp + h);
      ev = { type: 'guard', side: i, from: a.from, heal: h, text: `${u.name} 守護中，回復 ${h} 血` };
      m.energy[i] = Math.min(3, m.energy[i] + 1);
    } else if (a.kind === 'cannon') {
      if (m.energy[i] < 3) return;
      m.energy[i] = 0;
      const alive = me.filter(x => x.hp > 0), avg = Math.round(alive.reduce((s, x) => s + x.atk, 0) / Math.max(1, alive.length));
      const dmgs = op.map(t => (t.hp > 0 ? hit({ atk: avg, element: 'none' }, t, 0.8) : 0));
      ev = { type: 'cannon', side: i, dmgs, text: `${m.nicks[i]} 發射瞳光砲！全體受到傷害` };
    } else return;
    if (!op.some(t => t.hp > 0)) { pvpSend(m, ev); m.deadline = 0; setTimeout(() => endMatch(m, 1 - i, '全部的瞳靈都倒下了'), 1200); clearTimeout(m.timer); return; }
    m.turn = 1 - i; if (m.turn === 0) m.round++;
    pvpTimer(m);
    pvpSend(m, ev);
  }

  server.listen(PORT, '0.0.0.0', () => console.log(`瞳靈伺服器啟動，監聽 port ${PORT}`));
}

main().catch(e => { console.error(e); process.exit(1); });
