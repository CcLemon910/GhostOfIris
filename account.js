// =====================================================
//  帳號・好友・借用瞳靈
//  ・用伺服器網址打開遊戲 → 可以註冊／登入雲端帳號、加好友、借用好友的瞳靈、
//    雲端存檔、邀請好友玩線上乾瞪眼和瞳靈對戰（連線的部分在 online.js）
//  ・直接打開 index.html（離線）→ 只有本機帳號：暱稱和紀錄存在這台電腦
// =====================================================

const ACCOUNT_KEY = 'tongling_account';
let account = null, accInput = null, accPass = null, accBack = 'start', accMsg = '';
function loadAccount() {
  netInit();
  if (account) return;
  try { account = JSON.parse(localStorage.getItem(ACCOUNT_KEY) || 'null'); } catch (e) { }
  if (!account) {
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = ''; for (let i = 0; i < 8; i++) code += A[Math.floor(Math.random() * A.length)];
    account = { nick: '', code: code.slice(0, 4) + '-' + code.slice(4), lend: null, friends: [], stareBest: 0, stareWins: 0, created: Date.now() };
    saveAccount();
  }
}
function saveAccount() { try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account)); } catch (e) { } }
const loggedIn = () => !!(net.available && net.user);

function openAccount(back) {
  loadAccount(); loadSave(); accBack = back || scene; scene = 'account'; accMsg = '';
  if (loggedIn()) hideAccInput();
  else showAccInput('暱稱（最多 10 字）', net.available ? '' : account.nick, 10, net.available);
}
function openFriends(back) {
  loadAccount(); loadSave(); if (back) accBack = back; else if (scene !== 'friends' && scene !== 'account') accBack = scene;
  scene = 'friends'; accMsg = '';
  if (loggedIn()) { showAccInput('輸入朋友的代碼，例如 AB12-CD34', '', 9, false); api('friends').then(j => net.friends = j.friends).catch(() => { }); }
  else hideAccInput();
}
function makeInput(type) {
  const el = createInput('', type);
  el.style('position', 'fixed'); el.style('font-size', '22px'); el.style('text-align', 'center');
  el.style('border', '4px solid #22243F'); el.style('background', '#FFFFFF'); el.style('color', '#22243F');
  el.style('font-family', FONT); el.style('outline', 'none'); el.style('padding', '4px'); el.style('box-sizing', 'border-box');
  el.elt.addEventListener('keydown', e => { if (e.key === 'Enter') accSubmit(); e.stopPropagation(); });
  return el;
}
function showAccInput(ph, val, max, withPass) {
  if (!accInput) accInput = makeInput('text');
  accInput.attribute('placeholder', ph); accInput.attribute('maxlength', String(max));
  accInput.value(val || ''); accInput.show();
  if (withPass) { if (!accPass) { accPass = makeInput('password'); accPass.attribute('placeholder', '密碼（至少 4 個字）'); accPass.attribute('maxlength', '40'); } accPass.value(''); accPass.show(); }
  else if (accPass) accPass.hide();
}
function hideAccInput() { if (accInput) accInput.hide(); if (accPass) accPass.hide(); }
function placeEl(el, x, y, w, h) {
  if (!el) return;
  const r = document.querySelector('main canvas').getBoundingClientRect(), k = r.width / W;
  el.position(r.left + x * k, r.top + y * k); el.size(w * k, h * k);
  el.style('font-size', Math.round(20 * k) + 'px');
}
const placeAccInput = (x, y, w, h) => placeEl(accInput, x, y, w, h);

async function accSubmit(action) {
  const v = (accInput.value() || '').trim();
  if (scene === 'account' && !net.available) { account.nick = v; saveAccount(); say(v ? `暱稱改成「${v}」` : '已清除暱稱'); beep(880); return; }
  if (scene === 'account' && !loggedIn()) {
    if (net.busy) return;
    net.busy = true; accMsg = '連線中…';
    try {
      const j = await api(action === 'register' ? 'register' : 'login', 'POST', { nick: v, pass: accPass.value() });
      netSetLogin(j); account.nick = j.user.nick; saveAccount(); hideAccInput();
      accMsg = ''; say(action === 'register' ? `註冊成功，歡迎 ${j.user.nick}！` : `歡迎回來，${j.user.nick}！`); beep(880);
    } catch (e) { accMsg = e.message; beep(200); }
    net.busy = false;
    return;
  }
  if (scene === 'friends' && loggedIn()) {
    try { const j = await api('friends/add', 'POST', { code: v }); net.friends = j.friends; accInput.value(''); say(j.msg); beep(880); }
    catch (e) { say(e.message); beep(200); }
  }
}
async function setLend(c) {
  if (!loggedIn()) { account.lend = c.id; saveAccount(); say(`借出：${cardName(c)}`); beep(880); return; }
  try { const j = await api('lend', 'PUT', { card: lendSnapshot(c) }); net.user = j.user; account.lend = c.id; saveAccount(); say(`借出：${cardName(c)}，好友現在可以借用了`); beep(880); }
  catch (e) { say(e.message); beep(200); }
}
async function cloudUpload() {
  saveState();
  try { await api('save', 'PUT', { data: localStorage.getItem(SAVE_KEY) || '' }); say('已上傳存檔到雲端'); beep(880); }
  catch (e) { say(e.message); beep(200); }
}
async function cloudDownload() {
  try {
    const j = await api('save');
    if (!j.data) { say('雲端還沒有存檔'); beep(200); return; }
    if (!confirm(`要用雲端存檔（${new Date(j.at).toLocaleString()}）取代這台電腦的進度嗎？`)) return;
    localStorage.setItem(SAVE_KEY, j.data); location.reload();
  } catch (e) { say(e.message); beep(200); }
}
function leaveAccount() { hideAccInput(); scene = accBack; if (accBack === 'room') saveState(); }
function accountKey(k, kc) { if (kc === ESCAPE) { leaveAccount(); return true; } return false; }

function drawAccount() {
  bgStars(C.navy);
  T('帳號', 60, 84, 44, C.cream, LEFT, true);
  if (!net.available) T('離線模式：用伺服器的網址打開遊戲，才能登入和加好友', 60, 120, 18, C.light);
  else if (!loggedIn()) T('登入雲端帳號後，可以加好友、借瞳靈、線上對戰、雲端存檔', 60, 120, 18, C.light);
  else T(net.connected ? '● 已連線' : '○ 連線中…', 60, 120, 18, net.connected ? color(130, 220, 150) : C.light, LEFT, true);
  pbox(60, 150, 540, 470, C.cream);
  const owned = ['left', 'right'].filter(e => slots[e]).length;
  const statLines = (y) => {
    T(`瞳靈 ${owned} / 2 隻・相簿 ${album.length} 張・金幣 ${coins}`, 90, y, 17, C.navy, LEFT, true);
    T(`護城 ${progress.td}/10・地下城 ${progress.dungeon}/10・遠征 ${progress.expedition}/10`, 90, y + 28, 17, C.navy, LEFT, true);
    T(`乾瞪眼最佳 ${account.stareBest || 0} 秒・贏過瞳靈 ${account.stareWins || 0} 次`, 90, y + 56, 17, C.navy, LEFT, true);
  };
  if (!net.available) {
    T('暱稱', 90, 196, 22, C.ink, LEFT, true);
    placeAccInput(170, 166, 290, 50);
    button('儲存', 470, 168, 100, 46, () => accSubmit(), { size: 18, col: C.yellow, hoverCol: C.white });
    statLines(262);
  } else if (!loggedIn()) {
    T('暱稱', 90, 200, 22, C.ink, LEFT, true);
    placeAccInput(170, 168, 400, 50);
    T('密碼', 90, 266, 22, C.ink, LEFT, true);
    placeEl(accPass, 170, 234, 400, 50);
    button('登入', 170, 304, 190, 54, () => accSubmit('login'), { size: 21, col: C.yellow, hoverCol: C.white, disabled: net.busy });
    button('註冊新帳號', 380, 304, 190, 54, () => accSubmit('register'), { size: 19, disabled: net.busy });
    T(accMsg, 90, 392, 17, color(200, 70, 80), LEFT, true);
    textSize(15); textStyle(NORMAL); fill(C.navy); textAlign(LEFT, TOP); textWrap(CHAR);
    text('第一次玩就按「註冊新帳號」。暱稱就是朋友看到的名字，密碼請自己記好（沒有忘記密碼功能）。', 90, 410, 480, 60); textWrap(WORD);
    statLines(500);
  } else {
    T(net.user.nick, 90, 204, 34, C.ink, LEFT, true);
    button('登出', 470, 172, 100, 44, () => { netLogout(); showAccInput('暱稱（最多 10 字）', '', 10, true); }, { size: 17 });
    T('我的好友代碼', 90, 252, 18, C.ink, LEFT, true);
    T(net.user.code, 90, 296, 38, C.pink, LEFT, true);
    button('複製', 420, 262, 150, 46, () => { try { navigator.clipboard.writeText(net.user.code); } catch (e) { } say('已複製代碼'); beep(880); }, { size: 18 });
    statLines(346);
    const s = net.user.stats || {};
    T(`瞳靈對戰 ${s.pvpWin || 0} 勝 ${s.pvpLose || 0} 敗・線上乾瞪眼 ${s.stareWin || 0} 勝 ${s.stareLose || 0} 敗`, 90, 430, 17, C.navy, LEFT, true);
    T('雲端存檔（換電腦也能繼續養）', 90, 482, 18, C.ink, LEFT, true);
    button('上傳存檔', 90, 500, 230, 52, () => cloudUpload(), { size: 19, col: C.yellow, hoverCol: C.white });
    button('下載存檔', 340, 500, 230, 52, () => cloudDownload(), { size: 19 });
    T('下載會取代這台電腦目前的進度', 90, 592, 14, C.navy, LEFT);
  }
  // 借出的瞳靈
  T('借給朋友的瞳靈', 640, 176, 24, C.cream, LEFT, true);
  T(loggedIn() ? '選一張卡，好友出戰時可以借用（每人一張）' : '登入後選一張卡，好友出戰時可以借用', 640, 204, 16, C.light);
  const lent = cardById(account.lend);
  if (lent) drawCard(lent, 640, 220, 120, 160, { selected: true }); else { noFill(); stroke(255, 255, 255, 80); strokeWeight(2); rect(640, 220, 120, 160, 10); noStroke(); T('還沒選', 700, 306, 18, C.light, CENTER, true); }
  if (lent) { const s = cardStats(lent); T(`${cardName(lent)}`, 780, 250, 18, C.cream, LEFT, true); T(`♥${s.hp}　⚔${s.atk}　${ELEMENTS[s.element].name}屬性`, 780, 280, 16, C.light, LEFT); if (loggedIn()) T('養大之後再點一次卡片，可以更新數值', 780, 310, 14, C.light, LEFT); }
  if (!album.length) T('先去孵化瞳靈，相簿才會有卡片', 640, 420, 18, C.light);
  album.slice(0, 14).forEach((c, i) => {
    const x = 640 + (i % 7) * 86, y = 400 + Math.floor(i / 7) * 118;
    drawCard(c, x, y, 80, 108, { compact: true, showStage: false, selected: c.id === account.lend });
    btns.push({ x, y, w: 80, h: 108, onClick: () => setLend(c) });
  });
  button('← 返回', 60, 640, 180, 56, () => leaveAccount(), { size: 20 });
  button('好友', 260, 640, 160, 56, () => { hideAccInput(); openFriends(accBack); }, { size: 20 });
}

function drawFriends() {
  bgStars(C.navy);
  T('好友', 60, 84, 44, C.cream, LEFT, true);
  if (!loggedIn()) {
    pbox(60, 150, 700, 200, C.cream);
    T(net.available ? '先登入雲端帳號才能加好友' : '離線模式：用伺服器的網址打開遊戲才能加好友', 90, 210, 22, C.ink, LEFT, true);
    textSize(16); textStyle(NORMAL); fill(C.navy); textAlign(LEFT, TOP); textWrap(CHAR);
    text('加好友之後可以：借用好友的瞳靈出戰、一起玩線上乾瞪眼、用地下城的隊伍跟好友的瞳靈對戰。', 90, 236, 640, 60); textWrap(WORD);
    if (net.available) button('去登入', 90, 286, 180, 50, () => openAccount(accBack), { size: 20, col: C.yellow, hoverCol: C.white });
    button('← 返回', 60, 640, 180, 56, () => leaveAccount(), { size: 20 });
    return;
  }
  T(`我的代碼：${net.user.code}　把代碼給朋友，或輸入朋友的代碼`, 60, 120, 18, C.light);
  pbox(60, 150, 700, 90, C.cream);
  placeAccInput(84, 170, 460, 50);
  button('加好友', 560, 170, 170, 50, () => accSubmit(), { size: 20, col: C.yellow, hoverCol: C.white });
  T('好友列表', 60, 290, 24, C.cream, LEFT, true);
  const list = net.friends.slice().sort((a, b) => (a.status === 'incoming' ? -1 : 0) - (b.status === 'incoming' ? -1 : 0) || (b.online - a.online));
  if (!list.length) T('還沒有好友，把代碼給朋友吧', 60, 330, 18, C.light);
  list.slice(0, 6).forEach((f, i) => {
    const y = 306 + i * 54;
    noStroke(); fill(255, 255, 255, 30); rect(60, y, 1160, 46, 8);
    fill(f.status !== 'friend' ? color(200, 200, 200, 120) : f.online ? color(130, 220, 150) : color(140, 140, 160)); ellipse(82, y + 23, 14, 14);
    T(f.nick, 100, y + 30, 20, C.cream, LEFT, true);
    T(f.code, 250, y + 30, 15, C.light, LEFT, true);
    const b = (label, x, w, fn, o = {}) => button(label, x, y + 5, w, 36, fn, Object.assign({ size: 15 }, o));
    if (f.status === 'incoming') {
      T('想加你好友', 380, y + 29, 16, C.yellow, LEFT, true);
      b('接受', 540, 100, () => api('friends/accept', 'POST', { id: f.id }).then(j => { net.friends = j.friends; say(`和 ${f.nick} 成為好友了！`); beep(880); }).catch(e => say(e.message)), { col: C.yellow, hoverCol: C.white });
      b('拒絕', 650, 100, () => api('friends/remove', 'POST', { id: f.id }).then(j => { net.friends = j.friends; }).catch(e => say(e.message)));
    } else if (f.status === 'sent') {
      T('等待對方確認', 380, y + 29, 16, C.light, LEFT);
      b('取消', 540, 100, () => api('friends/remove', 'POST', { id: f.id }).then(j => { net.friends = j.friends; }).catch(e => say(e.message)));
    } else {
      T(f.busy ? '對戰中' : f.online ? '在線上' : '離線', 380, y + 29, 15, f.online ? color(130, 220, 150) : C.light, LEFT, true);
      const isB = borrowed && borrowed.id === 'borrow_' + f.id;
      b(f.lend ? (isB ? '已借用' : `借「${f.lend.sp.name}」`) : '沒有借出', 460, 200, () => borrowFrom(f), { disabled: !f.lend || isB, col: C.mint });
      b('乾瞪眼', 670, 110, () => netInvite(f, 'stare'), { disabled: !f.online || f.busy });
      b('瞳靈對戰', 790, 120, () => netInvite(f, 'pvp'), { disabled: !f.online || f.busy, col: C.pink, hoverCol: C.yellow });
      b('移除', 1120, 90, () => { if (confirm(`確定要移除好友 ${f.nick}？`)) api('friends/remove', 'POST', { id: f.id }).then(j => { net.friends = j.friends; }).catch(e => say(e.message)); });
    }
  });
  pbox(800, 150, 420, 120, C.cream);
  T('借來的瞳靈', 830, 190, 20, C.ink, LEFT, true);
  if (borrowed) { T(`${borrowed.sp.name}（${borrowed.owner}）`, 830, 222, 18, C.pink, LEFT, true); T('下一場護城／地下城／遠征多帶這張', 830, 250, 15, C.navy, LEFT); blitSpirit(borrowed.sp, 1170, 214, 2.4, { noShadow: true }); }
  else T('按好友旁邊的「借」，下一場出戰多帶 1 張', 830, 224, 15, C.navy, LEFT);
  if (!net.connected) T('○ 連線中…', 60, 270, 15, C.light, LEFT, true);
  button('← 返回', 60, 640, 180, 56, () => leaveAccount(), { size: 20 });
  button('帳號', 260, 640, 160, 56, () => { openAccount(accBack); }, { size: 20 });
}
