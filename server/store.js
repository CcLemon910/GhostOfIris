// =====================================================
//  資料儲存：有 DATABASE_URL（Railway 的 PostgreSQL）就用資料庫，
//  沒有的話（自己電腦測試）就存在記憶體裡，重開伺服器會清空。
// =====================================================

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  nick TEXT UNIQUE NOT NULL,
  code TEXT UNIQUE NOT NULL,
  pass TEXT NOT NULL,
  salt TEXT NOT NULL,
  lend JSONB,
  pvp_win INTEGER NOT NULL DEFAULT 0,
  pvp_lose INTEGER NOT NULL DEFAULT 0,
  stare_win INTEGER NOT NULL DEFAULT 0,
  stare_lose INTEGER NOT NULL DEFAULT 0,
  created TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS saves (
  uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  data TEXT NOT NULL,
  at BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS friends (
  a INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  b INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester INTEGER NOT NULL,
  status TEXT NOT NULL,
  PRIMARY KEY (a, b)
);
`;

const STAT_COLS = { pvp_win: 1, pvp_lose: 1, stare_win: 1, stare_lose: 1 };
const pair = (x, y) => (x < y ? [x, y] : [y, x]);

// ---------- PostgreSQL ----------
function pgStore(pool) {
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0] || null;
  return {
    async init() { await pool.query(SCHEMA); },
    createUser: (nick, pass, salt, code) => one('INSERT INTO users (nick, pass, salt, code) VALUES ($1, $2, $3, $4) RETURNING *', [nick, pass, salt, code]),
    userByNick: nick => one('SELECT * FROM users WHERE lower(nick) = lower($1)', [nick]),
    userById: id => one('SELECT * FROM users WHERE id = $1', [id]),
    userByCode: code => one('SELECT * FROM users WHERE code = $1', [code]),
    setLend: (id, card) => one('UPDATE users SET lend = $2 WHERE id = $1 RETURNING *', [id, card ? JSON.stringify(card) : null]),
    async addStat(id, col) { if (STAT_COLS[col]) await pool.query(`UPDATE users SET ${col} = ${col} + 1 WHERE id = $1`, [id]); },
    async setSave(id, data) { await pool.query('INSERT INTO saves (uid, data, at) VALUES ($1, $2, $3) ON CONFLICT (uid) DO UPDATE SET data = $2, at = $3', [id, data, Date.now()]); },
    async getSave(id) { const r = await one('SELECT data, at FROM saves WHERE uid = $1', [id]); return r && { data: r.data, at: Number(r.at) }; },
    async friendRow(x, y) { const [a, b] = pair(x, y); return one('SELECT * FROM friends WHERE a = $1 AND b = $2', [a, b]); },
    async setFriend(x, y, requester, status) {
      const [a, b] = pair(x, y);
      await pool.query('INSERT INTO friends (a, b, requester, status) VALUES ($1, $2, $3, $4) ON CONFLICT (a, b) DO UPDATE SET requester = $3, status = $4', [a, b, requester, status]);
    },
    async removeFriend(x, y) { const [a, b] = pair(x, y); await pool.query('DELETE FROM friends WHERE a = $1 AND b = $2', [a, b]); },
    async friendsOf(id) {
      const r = await pool.query(
        `SELECT f.requester, f.status, u.id, u.nick, u.code, u.lend FROM friends f
         JOIN users u ON u.id = CASE WHEN f.a = $1 THEN f.b ELSE f.a END
         WHERE f.a = $1 OR f.b = $1 ORDER BY u.nick`, [id]);
      return r.rows;
    }
  };
}

// ---------- 記憶體（本機測試用） ----------
function memStore() {
  const users = [], friends = new Map(), saves = new Map();
  let nextId = 1;
  const key = (x, y) => pair(x, y).join(':');
  return {
    async init() { },
    async createUser(nick, pass, salt, code) {
      if (users.some(u => u.nick.toLowerCase() === nick.toLowerCase() || u.code === code)) { const e = new Error('duplicate'); e.code = '23505'; throw e; }
      const u = { id: nextId++, nick, code, pass, salt, lend: null, pvp_win: 0, pvp_lose: 0, stare_win: 0, stare_lose: 0 };
      users.push(u); return u;
    },
    async userByNick(nick) { return users.find(u => u.nick.toLowerCase() === String(nick).toLowerCase()) || null; },
    async userById(id) { return users.find(u => u.id === id) || null; },
    async userByCode(code) { return users.find(u => u.code === code) || null; },
    async setLend(id, card) { const u = users.find(x => x.id === id); if (u) u.lend = card || null; return u; },
    async addStat(id, col) { const u = users.find(x => x.id === id); if (u && STAT_COLS[col]) u[col]++; },
    async setSave(id, data) { saves.set(id, { data, at: Date.now() }); },
    async getSave(id) { return saves.get(id) || null; },
    async friendRow(x, y) { return friends.get(key(x, y)) || null; },
    async setFriend(x, y, requester, status) { const [a, b] = pair(x, y); friends.set(key(x, y), { a, b, requester, status }); },
    async removeFriend(x, y) { friends.delete(key(x, y)); },
    async friendsOf(id) {
      const out = [];
      friends.forEach(f => {
        if (f.a !== id && f.b !== id) return;
        const u = users.find(x => x.id === (f.a === id ? f.b : f.a));
        if (u) out.push({ requester: f.requester, status: f.status, id: u.id, nick: u.nick, code: u.code, lend: u.lend });
      });
      return out.sort((p, q) => p.nick.localeCompare(q.nick));
    }
  };
}

async function makeStore() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    const ssl = /localhost|127\.0\.0\.1|\.railway\.internal/.test(process.env.DATABASE_URL) ? false : { rejectUnauthorized: false };
    const s = pgStore(new Pool({ connectionString: process.env.DATABASE_URL, ssl }));
    await s.init();
    console.log('[store] 使用 PostgreSQL');
    return s;
  }
  console.log('[store] 沒有 DATABASE_URL，資料存在記憶體（重開會清空）');
  return memStore();
}

module.exports = { makeStore, pgStore, memStore, SCHEMA };
