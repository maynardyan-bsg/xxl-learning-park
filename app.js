/* =========================================================
   小小学习乐园 · app.js
   原创儿童互动学习应用 · 本地存储，无需登录服务器
   ========================================================= */

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/* ================= 朗读 ================= */
let voices = [];
function loadVoices(){ if ('speechSynthesis' in window) voices = speechSynthesis.getVoices() || []; }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
function speak(text, lang){
  if (!('speechSynthesis' in window) || !text) return;
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang || 'zh-CN';
    u.rate = 0.82;
    const key = (lang || 'zh-CN').slice(0,2).toLowerCase();
    const v = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(key));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  } catch(e){}
}

/* ================= 音效（Web Audio 合成，无需音频文件） ================= */
let audioCtx = null;
let muted = false;
try { muted = localStorage.getItem('xxl4-muted') === '1'; } catch(e){}
function ac(){
  if (!audioCtx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
function tone(freq, dur, type, vol, when){
  const ctx = ac(); if (!ctx) return;
  const t = ctx.currentTime + (when || 0);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol || 0.12, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
function sfx(name){
  if (muted) return;
  try {
    if (name === 'click') tone(620, 0.06, 'triangle', 0.05);
    else if (name === 'correct'){ tone(523,0.10,'sine',0.12); tone(659,0.10,'sine',0.12,0.09); tone(784,0.16,'sine',0.12,0.18); }
    else if (name === 'wrong'){ tone(220,0.12,'sawtooth',0.06); tone(170,0.16,'sawtooth',0.05,0.10); }
    else if (name === 'star'){ tone(880,0.08,'triangle',0.08); tone(1320,0.12,'triangle',0.07,0.06); }
    else if (name === 'unlock'){ tone(523,0.12,'triangle',0.12); tone(659,0.12,'triangle',0.12,0.12); tone(784,0.12,'triangle',0.12,0.24); tone(1047,0.30,'triangle',0.12,0.36); }
    else if (name === 'checkin'){ tone(740,0.10,'sine',0.10); tone(988,0.16,'sine',0.10,0.10); }
  } catch(e){}
}
function toggleMute(){
  muted = !muted;
  try { localStorage.setItem('xxl4-muted', muted ? '1' : '0'); } catch(e){}
  $('#muteBtn').innerHTML = appIconSvg(muted ? 'mute' : 'sound');
  if (!muted) sfx('click');
}

/* ================= 账号系统 ================= */
const PROFILES = [
  { id:'shuyao', name:'舒窈', avatar:'🦊', img:'avatar-shuyao.svg' },
  { id:'shuyi',  name:'舒祎', avatar:'🐼', img:'avatar-shuyi.svg' }
];
let P = null;            // 当前账号
let stars = {};          // {gameId: 星星数}
let stats = {};          // {gameId: {a:尝试, c:正确}}
let startDate = null;    // 该账号开始学习的时间
let badges = {};         // {badgeId: 时间戳}
let checkins = [];       // ['2026-12-09', ...]
let spent = 0;           // 已兑换消耗的星星（不减少累计总数）
let starLog = {};        // {'2026-12-10': 当天获得的星星数}
let daily = null;        // {date, tasks:[{id,prog,done}], subs:[]}
let redeems = [];        // 兑换记录
let levelSeen = 1;       // 已庆祝过的等级
let EXTRA = {};          // 当前孩子的内容乐园进度与学习计划
let dressupPreview = {};
let hanziLevel = 1;
let reviewEntries = [];
const STUDY_REMINDER_MS = 15 * 60 * 1000;
const STUDY_BREAK_MS = 5 * 60 * 1000;
const STUDY_IDLE_TIMEOUT_MS = 2 * 60 * 1000;
const STUDY_DAILY_LIMIT_MS = 10 * 60 * 1000;
let studyClockState = null;
let studyClockInterval = null;
let studyClockEventsInstalled = false;
let dailyLimitGateAnswer = null;

function lsKey(suffix){ return 'xxl4-' + P.id + '-' + suffix; }
function loadProfile(pid){
  if (P && studyClockState) persistStudyClock();
  P = PROFILES.find(p => p.id === pid) || PROFILES[0];
  dressupPreview = {};
  dressupSelectedId = null;
  dressupCategory = 'head';
  try { stars = JSON.parse(localStorage.getItem(lsKey('stars')) || '{}') || {}; } catch(e){ stars = {}; }
  try { stats = JSON.parse(localStorage.getItem(lsKey('stats')) || '{}') || {}; } catch(e){ stats = {}; }
  try { badges = JSON.parse(localStorage.getItem(lsKey('badges')) || '{}') || {}; } catch(e){ badges = {}; }
  try { checkins = JSON.parse(localStorage.getItem(lsKey('checkins')) || '[]') || []; } catch(e){ checkins = []; }
  try { spent = Number(localStorage.getItem(lsKey('spent')) || 0) || 0; } catch(e){ spent = 0; }
  try { starLog = JSON.parse(localStorage.getItem(lsKey('starlog')) || '{}') || {}; } catch(e){ starLog = {}; }
  try { daily = JSON.parse(localStorage.getItem(lsKey('daily')) || 'null'); } catch(e){ daily = null; }
  try { redeems = JSON.parse(localStorage.getItem(lsKey('redeems')) || '[]') || []; } catch(e){ redeems = []; }
  try { levelSeen = Number(localStorage.getItem(lsKey('level')) || 1) || 1; } catch(e){ levelSeen = 1; }
  try { EXTRA = JSON.parse(localStorage.getItem(lsKey('extra')) || '{}') || {}; } catch(e){ EXTRA = {}; }
  hanziLevel = EXTRA.hanziLevel === 2 && CHAR_BANK_BY_LEVEL[2].length ? 2 : 1;
  loadReviews();
  let sd = null;
  try { sd = localStorage.getItem(lsKey('start')); } catch(e){}
  if (!sd){
    sd = String(Date.now());
    try { localStorage.setItem(lsKey('start'), sd); } catch(e){}
  }
  startDate = Number(sd);
  try { localStorage.setItem('xxl4-active', P.id); } catch(e){}
  startStudyTimer();
}
function saveStars(){ try { localStorage.setItem(lsKey('stars'), JSON.stringify(stars)); } catch(e){} }
function saveStats(){ try { localStorage.setItem(lsKey('stats'), JSON.stringify(stats)); } catch(e){} }
function saveBadges(){ try { localStorage.setItem(lsKey('badges'), JSON.stringify(badges)); } catch(e){} }
function saveCheckins(){ try { localStorage.setItem(lsKey('checkins'), JSON.stringify(checkins)); } catch(e){} }
function saveSpent(){ try { localStorage.setItem(lsKey('spent'), String(spent)); } catch(e){} }
function saveStarLog(){ try { localStorage.setItem(lsKey('starlog'), JSON.stringify(starLog)); } catch(e){} }
function saveDaily(){ try { localStorage.setItem(lsKey('daily'), JSON.stringify(daily)); } catch(e){} }
function saveRedeems(){ try { localStorage.setItem(lsKey('redeems'), JSON.stringify(redeems)); } catch(e){} }
function saveLevel(){ try { localStorage.setItem(lsKey('level'), String(levelSeen)); } catch(e){} }
function saveExtra(){ try { localStorage.setItem(lsKey('extra'), JSON.stringify(EXTRA)); } catch(e){} }
const PROFILE_RECORD_DB_NAME = 'xxl-learning-park';
const PROFILE_RECORD_STORE_NAME = 'profile-records';
function openProfileRecordDatabase(){
  if (!window.indexedDB) return Promise.reject(new Error('当前浏览器不支持 IndexedDB'));
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = window.indexedDB.open(PROFILE_RECORD_DB_NAME, 1);
    } catch (error) {
      reject(error);
      return;
    }
    let settled = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROFILE_RECORD_STORE_NAME)){
        db.createObjectStore(PROFILE_RECORD_STORE_NAME, {keyPath:'profileId'});
      }
    };
    request.onsuccess = () => {
      if (settled){ request.result.close(); return; }
      settled = true;
      resolve(request.result);
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error || new Error('无法打开本机数据库'));
    };
    request.onblocked = () => {
      if (settled) return;
      settled = true;
      reject(new Error('本机数据库正被其他窗口占用，请关闭其他窗口后重试'));
    };
  });
}
function currentProfileRecordSnapshot(){
  return JSON.parse(JSON.stringify({
    profileId:P.id,
    profileName:P.name,
    savedAt:new Date().toISOString(),
    startDate,
    stars,
    stats,
    badges,
    checkins,
    spent,
    starLog,
    daily,
    redeems,
    levelSeen,
    extra:EXTRA,
    reviews:reviewEntries
  }));
}
async function saveCurrentRecordToDatabase(){
  const button = $('#saveRecordBtn');
  const status = $('#saveRecordStatus');
  if (!P){
    const message = '请先选择学习账号，再保存学习记录。';
    if (status) status.textContent = message;
    toast(message);
    return false;
  }
  if (button) button.disabled = true;
  if (status) status.textContent = '正在保存到本机数据库……';
  let db;
  try {
    const record = currentProfileRecordSnapshot();
    db = await openProfileRecordDatabase();
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(PROFILE_RECORD_STORE_NAME, 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('数据库写入失败'));
      transaction.onabort = () => reject(transaction.error || new Error('数据库写入已中断'));
      transaction.objectStore(PROFILE_RECORD_STORE_NAME).put(record);
    });
    const message = '已将'+record.profileName+'的当前记录保存到本机数据库';
    if (status) status.textContent = message+'（'+new Date().toLocaleString('zh-CN')+'）';
    toast('✅ '+message);
    return true;
  } catch (error) {
    console.error('保存学习记录到本机数据库失败', error);
    const message = '保存失败，请检查浏览器本地数据库权限后重试。';
    if (status) status.textContent = message;
    toast(message);
    return false;
  } finally {
    if (db) db.close();
    if (button) button.disabled = false;
  }
}
async function deleteProfileRecordFromDatabase(profileId){
  const db = await openProfileRecordDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(PROFILE_RECORD_STORE_NAME, 'readwrite');
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error || new Error('数据库删除失败'));
      transaction.onabort = () => reject(transaction.error || new Error('数据库删除已中断'));
      transaction.objectStore(PROFILE_RECORD_STORE_NAME).delete(profileId);
    });
  } finally {
    db.close();
  }
}
function extraArr(k){ if (!Array.isArray(EXTRA[k])) EXTRA[k] = []; return EXTRA[k]; }
function recordStudyDay(){
  const days = extraArr('studyDays');
  const today = todayStr();
  if (days.includes(today)) return;
  days.push(today);
  if (days.length > 84) days.splice(0, days.length - 84);
  if (studyClockState) persistStudyClock();
  else saveExtra();
}
function persistStudyClock(){
  if (!P || !studyClockState) return;
  EXTRA.studyClock = {
    date:studyClockState.date,
    dailyActiveMs:Math.max(0, Math.floor(studyClockState.dailyActiveMs)),
    dailyLimitUnlocked:studyClockState.dailyLimitUnlocked === true
  };
  saveExtra();
  studyClockState.lastSavedAt = Date.now();
}
function renderStudyClock(){
  if (!studyClockState) return;
  const sessionMinutes = Math.floor(studyClockState.sessionMs / 60000);
  const dailyMinutes = Math.floor(studyClockState.dailyActiveMs / 60000);
  const sessionNode = $('#studySessionMinutes');
  const dailyNode = $('#studyTodayMinutes');
  const dailyLimitNode = $('#studyTodayLimitSuffix');
  const planNode = $('#planTimeProgress');
  if (sessionNode) sessionNode.textContent = sessionMinutes;
  if (dailyNode) dailyNode.textContent = dailyMinutes;
  if (dailyLimitNode) dailyLimitNode.textContent = studyClockState.dailyLimitUnlocked
    ? ' 分钟 · 家长已解锁' : '/'+Math.floor(STUDY_DAILY_LIMIT_MS/60000)+' 分钟';
  if (planNode) planNode.textContent = '本次学习 '+sessionMinutes+' 分钟 · 今日累计 '+dailyMinutes
    +'/'+Math.floor(STUDY_DAILY_LIMIT_MS/60000)+' 分钟'
    +(studyClockState.dailyLimitUnlocked ? '（家长已解锁）' : '');
}
function hideStudyBreakOverlay(){
  const overlay = $('#studyBreakOverlay');
  if (overlay) overlay.hidden = true;
}
function hideDailyLimitOverlay(){
  const overlay = $('#dailyLimitOverlay');
  if (overlay) overlay.hidden = true;
}
function showDailyLimitOverlay(){
  if (!studyClockState || studyClockState.dailyLimitUnlocked) return;
  const overlay = $('#dailyLimitOverlay');
  if (!overlay) return;
  if (dailyLimitGateAnswer === null){
    const a = 3 + Math.floor(Math.random()*6), b = 2 + Math.floor(Math.random()*7);
    dailyLimitGateAnswer = a + b;
    $('#dailyLimitQuestion').textContent = '家长确认：'+a+' + '+b+' = ?';
    $('#dailyLimitInput').value = '';
    $('#dailyLimitStatus').textContent = '';
  }
  overlay.hidden = false;
}
function unlockDailyUsageLimit(){
  if (!studyClockState || dailyLimitGateAnswer === null) return false;
  if (Number($('#dailyLimitInput').value) !== dailyLimitGateAnswer){
    $('#dailyLimitStatus').textContent = '答案不对，请家长再试一次。';
    sfx('wrong');
    return false;
  }
  studyClockState.dailyLimitUnlocked = true;
  studyClockState.lastActivityAt = Date.now();
  dailyLimitGateAnswer = null;
  hideDailyLimitOverlay();
  persistStudyClock();
  renderStudyClock();
  sfx('unlock');
  toast('家长已解锁，今天可以继续学习。');
  return true;
}
function showStudyBreakReminder(){
  if (!studyClockState) return;
  studyClockState.reminderVisible = true;
  const overlay = $('#studyBreakOverlay');
  if (!overlay) return;
  $('#studyBreakTitle').textContent = '学习 15 分钟啦，休息一下吧！';
  $('#studyBreakMessage').textContent = '看看远处、喝口水，建议休息 5 分钟。';
  $('#studyBreakCountdown').hidden = true;
  $('#studyBreakStart').hidden = false;
  $('#studyBreakLater').hidden = false;
  $('#studyBreakContinue').hidden = true;
  overlay.hidden = false;
}
function renderStudyBreakCountdown(now){
  const remaining = Math.max(0, Math.ceil((studyClockState.restingUntil - now) / 1000));
  const minutes = Math.floor(remaining / 60);
  const seconds = String(remaining % 60).padStart(2,'0');
  $('#studyBreakCountdown').textContent = minutes+':'+seconds;
}
function startStudyBreak(){
  if (!studyClockState) return;
  studyClockState.restingUntil = Date.now() + STUDY_BREAK_MS;
  studyClockState.reminderVisible = false;
  $('#studyBreakTitle').textContent = '休息时间 🌿';
  $('#studyBreakMessage').textContent = '站起来活动一下，暂时离开屏幕。';
  $('#studyBreakCountdown').hidden = false;
  $('#studyBreakStart').hidden = true;
  $('#studyBreakLater').hidden = true;
  $('#studyBreakContinue').hidden = false;
  renderStudyBreakCountdown(Date.now());
}
function finishStudyBreak(){
  if (!studyClockState) return;
  studyClockState.restingUntil = 0;
  studyClockState.sessionMs = 0;
  studyClockState.reminderVisible = false;
  studyClockState.lastActivityAt = Date.now();
  hideStudyBreakOverlay();
  persistStudyClock();
  renderStudyClock();
  toast('休息结束，准备好再继续学习吧！');
}
function snoozeStudyBreak(){
  if (!studyClockState) return;
  studyClockState.sessionMs = Math.max(0, STUDY_REMINDER_MS - 5 * 60 * 1000);
  studyClockState.reminderVisible = false;
  studyClockState.lastActivityAt = Date.now();
  hideStudyBreakOverlay();
}
function continueStudyNow(){
  finishStudyBreak();
}
function advanceStudyClock(now){
  if (!studyClockState) return;
  const today = todayStr();
  if (studyClockState.date !== today){
    studyClockState.date = today;
    studyClockState.dailyActiveMs = 0;
    studyClockState.sessionMs = 0;
    studyClockState.dailyLimitUnlocked = false;
    studyClockState.reminderVisible = false;
    studyClockState.restingUntil = 0;
    dailyLimitGateAnswer = null;
    hideStudyBreakOverlay();
    hideDailyLimitOverlay();
  }
  const elapsed = Math.max(0, Math.min(now - studyClockState.lastTickAt, 2000));
  studyClockState.lastTickAt = now;
  if (studyClockState.restingUntil){
    if (now >= studyClockState.restingUntil) finishStudyBreak();
    else renderStudyBreakCountdown(now);
    renderStudyClock();
    return;
  }
  if (!studyClockState.dailyLimitUnlocked && studyClockState.dailyActiveMs >= STUDY_DAILY_LIMIT_MS){
    studyClockState.dailyActiveMs = STUDY_DAILY_LIMIT_MS;
    showDailyLimitOverlay();
    persistStudyClock();
    renderStudyClock();
    return;
  }
  const visible = document.visibilityState !== 'hidden';
  const recentlyActive = now - studyClockState.lastActivityAt <= STUDY_IDLE_TIMEOUT_MS;
  if (visible && recentlyActive && !studyClockState.reminderVisible){
    const activeElapsed = studyClockState.dailyLimitUnlocked
      ? elapsed : Math.min(elapsed, STUDY_DAILY_LIMIT_MS - studyClockState.dailyActiveMs);
    studyClockState.sessionMs += activeElapsed;
    studyClockState.dailyActiveMs += activeElapsed;
    if (!studyClockState.dailyLimitUnlocked && studyClockState.dailyActiveMs >= STUDY_DAILY_LIMIT_MS){
      studyClockState.dailyActiveMs = STUDY_DAILY_LIMIT_MS;
      persistStudyClock();
      showDailyLimitOverlay();
      renderStudyClock();
      return;
    }
    if (studyClockState.sessionMs >= STUDY_REMINDER_MS) showStudyBreakReminder();
  }
  if (now - studyClockState.lastSavedAt >= 30000) persistStudyClock();
  renderStudyClock();
}
function tickStudyClock(){ advanceStudyClock(Date.now()); }
function startStudyTimer(){
  if (studyClockInterval) clearInterval(studyClockInterval);
  const today = todayStr();
  const saved = EXTRA.studyClock && typeof EXTRA.studyClock === 'object' ? EXTRA.studyClock : {};
  const dailyLimitUnlocked = saved.date === today && saved.dailyLimitUnlocked === true;
  const savedDailyActiveMs = saved.date === today && Number.isFinite(saved.dailyActiveMs)
    ? Math.max(0, saved.dailyActiveMs) : 0;
  const dailyActiveMs = dailyLimitUnlocked ? savedDailyActiveMs
    : Math.min(savedDailyActiveMs, STUDY_DAILY_LIMIT_MS);
  dailyLimitGateAnswer = null;
  const now = Date.now();
  studyClockState = {
    date:today, dailyActiveMs, sessionMs:0, lastActivityAt:now, lastTickAt:now,
    lastSavedAt:now, restingUntil:0, reminderVisible:false, dailyLimitUnlocked
  };
  hideStudyBreakOverlay();
  hideDailyLimitOverlay();
  if (dailyActiveMs >= STUDY_DAILY_LIMIT_MS && !dailyLimitUnlocked) showDailyLimitOverlay();
  if (!studyClockEventsInstalled){
    const noteActivity = () => {
      if (!studyClockState || studyClockState.restingUntil) return;
      studyClockState.lastActivityAt = Date.now();
      if (studyClockState.sessionMs >= STUDY_REMINDER_MS && !studyClockState.reminderVisible){
        showStudyBreakReminder();
      }
    };
    ['pointerdown','keydown','touchstart','wheel'].forEach(eventName =>
      document.addEventListener(eventName, noteActivity, {passive:true}));
    document.addEventListener('visibilitychange', () => {
      if (!studyClockState) return;
      studyClockState.lastTickAt = Date.now();
      if (document.visibilityState === 'hidden') persistStudyClock();
      else studyClockState.lastActivityAt = Date.now();
    });
    window.addEventListener('beforeunload', persistStudyClock);
    $('#studyBreakStart').onclick = startStudyBreak;
    $('#studyBreakLater').onclick = snoozeStudyBreak;
    $('#studyBreakContinue').onclick = continueStudyNow;
    $('#dailyLimitConfirm').onclick = unlockDailyUsageLimit;
    $('#dailyLimitInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') unlockDailyUsageLimit();
    });
    studyClockEventsInstalled = true;
  }
  renderStudyClock();
  studyClockInterval = setInterval(tickStudyClock, 1000);
}
function knownCharacterCount(){
  const known = new Set(extraArr('knownChars'));
  return CHAR_BANK.filter(entry => known.has(entry.c)).length;
}
function setHanziLevel(level){
  if (level !== 1 && level !== 2) throw new Error('Unsupported hanzi level: ' + level);
  if (!CHAR_BANK_BY_LEVEL[level].length){
    throw new Error('No hanzi characters configured for level ' + level);
  }
  hanziLevel = level;
  EXTRA.hanziLevel = level;
  saveExtra();
  renderQuestion();
}
function markCharacterKnown(character){
  const known = extraArr('knownChars');
  if (!known.includes(character)){
    known.push(character);
    saveExtra();
  }
}
function profileTotalStars(p){
  if (P && P.id === p.id) return totalStars();
  try {
    const s = JSON.parse(localStorage.getItem('xxl4-' + p.id + '-stars') || '{}') || {};
    return Object.values(s).reduce((a,b)=>a+b, 0);
  } catch(e){ return 0; }
}
function gameStars(gid){ return stars[gid] || 0; }
function totalStars(){ return Object.values(stars).reduce((a,b)=>a+b, 0); }
function subjectStars(sid){ return GAMES[sid].reduce((a,g)=>a+gameStars(g.id), 0); }
function updateHUD(){
  $('#starCount').textContent = totalStars();
  $('#gameStarCount').textContent = gameStars(CUR.game);
  const chip = $('#profileChip');
  if (chip && P) chip.innerHTML = '<img class="chip-avatar" src="'+P.img+'" alt="">'+P.name;
}
function burst(n){
  const c = $('#confetti');
  for (let i = 0; i < (n||12); i++){
    const s = document.createElement('span');
    s.className = 'confetti-star';
    s.textContent = Math.random() < .5 ? '⭐' : '🎉';
    s.style.left = (8 + Math.random()*84) + 'vw';
    s.style.animationDelay = (Math.random()*0.3) + 's';
    c.appendChild(s);
    setTimeout(() => s.remove(), 1400);
  }
}
function logStar(n){
  const t = todayStr();
  starLog[t] = (starLog[t] || 0) + (n || 1);
  saveStarLog();
}
function addStar(gid, srcEl){
  stars[gid] = (stars[gid] || 0) + 1;
  saveStars(); updateHUD();
  sfx('star');
  flyStar(srcEl);
  burst(12);
  logStar(1);
  markCheckin();
  dailyEvent('star');
  checkBadges();
  checkLevelUp();
}
function loseStar(gid){
  if (availableStars() <= 0) return false;
  const source = [gid, ...Object.keys(stars).filter(key => key !== gid)]
    .find(key => Number(stars[key]) > 0);
  if (!source) return false;
  stars[source] = Number(stars[source]) - 1;
  if (!stars[source]) delete stars[source];
  saveStars();
  updateHUD();
  const counters = [$('#starCount'), source === gid && CUR.game === gid ? $('#gameStarCount') : null].filter(Boolean);
  counters.forEach(counter => {
    counter.classList.remove('star-lost');
    void counter.offsetWidth;
    counter.classList.add('star-lost');
    setTimeout(() => counter.classList.remove('star-lost'), 600);
  });
  return true;
}
/* 任务奖励加星：计入累计和周榜，但不重复触发每日任务 */
function grantReward(n, srcEl, label){
  stars['reward'] = (stars['reward'] || 0) + n;
  saveStars(); updateHUD();
  sfx('star');
  if (srcEl) flyStar(srcEl);
  logStar(n);
  toast('🎁 ' + (label || '任务完成') + ' +' + n + '⭐');
  checkBadges();
  checkLevelUp();
}
function flyStar(srcEl){
  const target = $('#starCount');
  if (!target || !srcEl || !srcEl.getBoundingClientRect) return;
  try {
    const from = srcEl.getBoundingClientRect();
    const to = target.getBoundingClientRect();
    const star = document.createElement('div');
    star.className = 'star-fly';
    star.textContent = '⭐';
    star.style.left = (from.left + from.width/2 - 14) + 'px';
    star.style.top = (from.top + from.height/2 - 14) + 'px';
    document.body.appendChild(star);
    star.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + (to.left - from.left - from.width/2 + 14) + 'px,' + (to.top - from.top - from.height/2 + 14) + 'px) scale(.4)', opacity: .9 }
    ], { duration: 650, easing: 'cubic-bezier(.3,.7,.4,1)' }).onfinish = () => {
      star.remove();
      target.classList.remove('star-bump'); void target.offsetWidth; target.classList.add('star-bump');
    };
  } catch(e){}
}

/* ================= 打卡日历 ================= */
function todayStr(d){
  const t = d || new Date();
  return t.getFullYear() + '-' + String(t.getMonth()+1).padStart(2,'0') + '-' + String(t.getDate()).padStart(2,'0');
}
function markCheckin(){
  const t = todayStr();
  if (checkins.includes(t)) return;
  checkins.push(t);
  saveCheckins();
  sfx('checkin');
  toast('今日打卡成功！连续 ' + currentStreak() + ' 天');
}
function currentStreak(){
  const set = new Set(checkins);
  if (!set.size) return 0;
  let streak = 0;
  let d = new Date();
  if (!set.has(todayStr(d))) d.setDate(d.getDate() - 1); // 今天还没打卡，从昨天往前数
  while (set.has(todayStr(d))){ streak++; d.setDate(d.getDate() - 1); }
  return streak;
}
let calOffset = 0;
function renderCalendar(){
  const now = new Date();
  const view = new Date(now.getFullYear(), now.getMonth() + calOffset, 1);
  const y = view.getFullYear(), m = view.getMonth();
  $('#calTitle').textContent = y + ' 年 ' + (m+1) + ' 月';
  const first = new Date(y, m, 1).getDay();
  const offset = (first + 6) % 7; // 周一开始
  const days = new Date(y, m+1, 0).getDate();
  const today = todayStr();
  let html = ['一','二','三','四','五','六','日'].map(d => '<div class="cal-dow">'+d+'</div>').join('');
  for (let i=0;i<offset;i++) html += '<div class="cal-day blank"></div>';
  for (let d=1; d<=days; d++){
    const ds = y + '-' + String(m+1).padStart(2,'0') + '-' + String(d).padStart(2,'0');
    const stamped = checkins.includes(ds);
    html += '<div class="cal-day'+(ds===today?' today':'')+'" title="'+(stamped?'已打卡':'')+'">'
      + (stamped ? '<span class="stamp">'+appIconSvg('star')+'</span>' : d) + '</div>';
  }
  $('#calGrid').innerHTML = html;
  $('#calStreak').innerHTML = appIconSvg('calendar')+'连续打卡 <b>' + currentStreak() + '</b> 天 · 累计 <b>' + checkins.length + '</b> 天';
}
function calShift(n){ calOffset += n; renderCalendar(); }

/* ================= 成就勋章 ================= */
const BADGES = [
  {id:'first',   icon:'🌟', name:'第一颗星',   desc:'获得第一颗星星', test:()=>totalStars()>=1},
  {id:'s10',     icon:'✨', name:'小试牛刀',   desc:'累计 10 颗星',  test:()=>totalStars()>=10},
  {id:'s30',     icon:'💫', name:'星光闪闪',   desc:'累计 30 颗星',  test:()=>totalStars()>=30},
  {id:'s100',    icon:'🌌', name:'星海遨游',   desc:'累计 100 颗星', test:()=>totalStars()>=100},
  {id:'py',      icon:'🔤', name:'汉字认读小达人', desc:'汉字认读获得 10 颗星', test:()=>gameStars('py')>=10},
  {id:'char',    icon:'🔤', name:'识字小能手', desc:'认出 30 个不同汉字', test:()=>knownCharacterCount()>=30},
  {id:'sent',    icon:'📖', name:'句子小通通', desc:'读句子获得 10 颗星',   test:()=>gameStars('sent')>=10},
  {id:'add20',   icon:'🚀', name:'计算小火箭', desc:'20以内加法获得 10 颗星', test:()=>gameStars('add20')>=10},
  {id:'sub20',   icon:'⚔️', name:'减法小勇士', desc:'20以内减法获得 10 颗星', test:()=>gameStars('sub20')>=10},
  {id:'clock',   icon:'🕐', name:'时间小主人', desc:'认识钟表获得 10 颗星', test:()=>gameStars('clock')>=10},
  {id:'letter',  icon:'🔠', name:'字母之星',   desc:'字母屋获得 10 颗星',   test:()=>gameStars('letter')>=10},
  {id:'listen',  icon:'👂', name:'听力小达人', desc:'听音选图获得 10 颗星', test:()=>gameStars('listen')>=10},
  {id:'speak',   icon:'🗣️', name:'口语勇敢星', desc:'和 Foxy 对话获得 10 颗星', test:()=>gameStars('speak')>=10},
  {id:'science', icon:'🔬', name:'科学小侦探', desc:'科学关卡累计 15 颗星', test:()=>subjectStars('science')>=15},
  {id:'streak3', icon:'🔥', name:'坚持三天',   desc:'连续打卡 3 天', test:()=>currentStreak()>=3},
  {id:'streak7', icon:'🏆', name:'七日之星',   desc:'连续打卡 7 天', test:()=>currentStreak()>=7}
];
const badgeQueue = [];
let badgeShowing = false;
function checkBadges(){
  BADGES.forEach(b => {
    if (badges[b.id]) return;
    let ok = false;
    try { ok = b.test(); } catch(e){}
    if (ok){
      badges[b.id] = Date.now();
      saveBadges();
      badgeQueue.push(b);
    }
  });
  pumpBadges();
}
function pumpBadges(){
  if (badgeShowing || !badgeQueue.length) return;
  badgeShowing = true;
  const b = badgeQueue.shift();
  $('#badgeMedal').textContent = b.icon;
  $('#badgeName').textContent = b.name;
  $('#badgeDesc').textContent = b.desc;
  $('#badgeOverlay').classList.add('show');
  sfx('unlock');
  const c = $('#confetti');
  for (let i=0;i<20;i++){
    const s = document.createElement('span');
    s.className = 'confetti-star';
    s.textContent = ['⭐','🎉','🎊'][Math.floor(Math.random()*3)];
    s.style.left = (5 + Math.random()*90) + 'vw';
    s.style.animationDelay = (Math.random()*0.4) + 's';
    c.appendChild(s);
    setTimeout(() => s.remove(), 1500);
  }
}
function closeBadge(){
  $('#badgeOverlay').classList.remove('show');
  badgeShowing = false;
  setTimeout(pumpBadges, 250);
}
function renderBadges(){
  const earned = BADGES.filter(b => badges[b.id]).length;
  $('#badgeSummary').innerHTML = '🏅 已获得 <b>' + earned + '</b> / ' + BADGES.length + ' 枚勋章';
  $('#badgeGrid').innerHTML = BADGES.map(b => {
    const got = !!badges[b.id];
    return '<div class="badge-card '+(got?'earned':'locked')+'">'
      + '<span class="b-icon">'+(got?b.icon:'🔒')+'</span>'
      + '<span class="b-name">'+(got?b.name:'？？？')+'</span></div>';
  }).join('');
}
/* ================= 等级体系 ================= */
const LEVELS = [
  {lv:1,  need:0,   title:'见习生'},
  {lv:2,  need:20,  title:'小萌新'},
  {lv:3,  need:50,  title:'小学者'},
  {lv:4,  need:90,  title:'学习之星'},
  {lv:5,  need:140, title:'小达人'},
  {lv:6,  need:200, title:'智慧星'},
  {lv:7,  need:280, title:'小学霸'},
  {lv:8,  need:380, title:'乐园之星'},
  {lv:9,  need:500, title:'超级学霸'},
  {lv:10, need:650, title:'乐园传奇'}
];
function levelInfo(total){
  let cur = LEVELS[0], next = null;
  for (let i=0;i<LEVELS.length;i++){
    if (total >= LEVELS[i].need){ cur = LEVELS[i]; next = LEVELS[i+1] || null; }
  }
  const seen = LEVELS[levelSeen - 1];
  if (seen && seen.lv > cur.lv){ cur = seen; next = LEVELS[seen.lv] || null; }
  return { cur, next };
}
function checkLevelUp(){
  const lv = levelInfo(totalStars()).cur.lv;
  if (lv > levelSeen){
    levelSeen = lv; saveLevel();
    $('#levelNum').textContent = 'Lv.' + lv;
    $('#levelTitle').textContent = LEVELS[lv-1].title;
    $('#levelOverlay').classList.add('show');
    sfx('unlock');
    burst(26);
  }
}
function closeLevel(){
  $('#levelOverlay').classList.remove('show');
}
/* 等级勋章（自动加入勋章墙） */
(function(){
  const icons = ['🥉','🥈','🥇','🎖️','🏅','🎗️','🌟','💎','👑'];
  LEVELS.slice(1).forEach((l, i) => {
    BADGES.push({
      id: 'lv' + l.lv, icon: icons[i], name: 'Lv.' + l.lv + ' ' + l.title,
      desc: '累计 ' + l.need + ' 颗星升级',
      test: () => levelInfo(totalStars()).cur.lv >= l.lv
    });
  });
})();
function renderLevelCard(){
  const info = levelInfo(totalStars());
  const progressStars = Math.max(totalStars(), info.cur.need);
  const pct = info.next
    ? Math.min(100, Math.round((progressStars - info.cur.need) / (info.next.need - info.cur.need) * 100))
    : 100;
  const weekly = scoreSince(P.id, weekStartStr(0), '9999-12-31');
  $('#levelCard').innerHTML =
    '<img class="lv-avatar" src="'+P.img+'" alt="">'
    + '<div class="lv-info">'
    + '<div class="lv-title">Lv.'+info.cur.lv+' <b>'+info.cur.title+'</b></div>'
    + '<div class="lv-bar"><i style="width:'+pct+'%"></i></div>'
    + '<div class="lv-sub">' + (info.next
      ? '距离 Lv.'+info.next.lv+' '+info.next.title+' 还差 '+(info.next.need - progressStars)+' 颗星'
        : '已是最高等级！') + '</div></div>'
    + '<div class="lv-week">本周<b>'+weekly+' 颗星</b></div>';
}

/* ================= 每日任务 ================= */
const TASK_POOL = [
  {id:'any5',   name:'答对 5 道题',        target:5,  type:'any'},
  {id:'math5',  name:'答对 5 道数学题',    target:5,  type:'subject', sid:'math'},
  {id:'cn5',    name:'答对 5 道语文题',    target:5,  type:'subject', sid:'chinese'},
  {id:'en3',    name:'答对 3 道英语题',    target:3,  type:'subject', sid:'english'},
  {id:'sci3',   name:'答对 3 道科学题',    target:3,  type:'subject', sid:'science'},
  {id:'star10', name:'收集 10 颗星星',     target:10, type:'stars'},
  {id:'speak3', name:'和 Foxy 答对 3 句',  target:3,  type:'speak'},
  {id:'two',    name:'学习 2 个不同学科',  target:2,  type:'subjects'}
];
function ensureDaily(){
  const t = todayStr();
  if (daily && daily.date === t){
    if (!Number.isFinite(daily.answers)) daily.answers = 0;
    return;
  }
  const day = Math.max(0, Math.floor((Date.now() - startDate) / 86400000));
  const picks = [];
  const cands = [day % TASK_POOL.length, (day*3 + 1) % TASK_POOL.length, (day*5 + 2) % TASK_POOL.length];
  cands.forEach(i => { if (!picks.includes(i)) picks.push(i); });
  let k = 0;
  while (picks.length < 3){ if (!picks.includes(k)) picks.push(k); k++; }
  daily = { date: t, tasks: picks.slice(0,3).map(i => ({ id: TASK_POOL[i].id, prog: 0, done: false })), subs: [], answers:0 };
  saveDaily();
}
function dailyEvent(kind, sid){
  if (!P) return;
  ensureDaily();
  if (kind === 'answer'){
    daily.answers++;
    recordStudyDay();
  }
  daily.tasks.forEach(t => {
    if (t.done) return;
    const def = TASK_POOL.find(x => x.id === t.id);
    if (!def) return;
    let inc = 0;
    if (def.type === 'any' && kind === 'answer') inc = 1;
    else if (def.type === 'subject' && kind === 'answer' && sid === def.sid) inc = 1;
    else if (def.type === 'speak' && kind === 'speak') inc = 1;
    else if (def.type === 'stars' && kind === 'star') inc = 1;
    else if (def.type === 'subjects' && kind === 'answer' && sid){
      if (!daily.subs.includes(sid)){ daily.subs.push(sid); inc = 1; }
    }
    if (inc){
      t.prog += inc;
      if (t.prog >= def.target){
        t.done = true;
        grantReward(2, null, '任务完成「' + def.name + '」');
      }
    }
  });
  saveDaily();
  renderTasks();
}
function appIconSvg(name){
  const paths = {
    home:'<path d="M6 22 24 7l18 15v18H28V28H20v12H6z"/>',
    learn:'<path d="M6 11q9-4 18 2v26q-9-6-18-2zM42 11q-9-4-18 2v26q9-6 18-2z"/><path d="M11 18q5-2 9 1M37 18q-5-2-9 1"/>',
    review:'<path d="M13 8h23a4 4 0 0 1 4 4v27H16a6 6 0 0 1-6-6V12a4 4 0 0 1 3-4z"/><path d="M18 18h15M18 25h15M18 32h9"/>',
    my:'<circle cx="24" cy="15" r="8"/><path d="M9 41c1-8 7-13 15-13s14 5 15 13z"/>',
    chinese:'<path d="M6 11q9-4 18 2v26q-9-6-18-2zM42 11q-9-4-18 2v26q9-6 18-2z"/><path d="M12 19h8M12 25h8M28 19h8M28 25h8"/>',
    math:'<rect x="10" y="6" width="28" height="36" rx="5"/><path d="M16 13h16v7H16zM17 27h2M24 27h2M31 27h1M17 34h2M24 34h2M31 34h1"/>',
    english:'<path d="M7 9h34v24H23l-9 8v-8H7z"/><path d="M16 25l5-12 5 12M18 21h7M29 19h7M29 24h7"/>',
    science:'<path d="M18 7h12M21 7v12L11 37a3 3 0 0 0 3 4h20a3 3 0 0 0 3-4L27 19V7"/><path d="M16 31h16M19 26h10"/>',
    check:'<circle cx="24" cy="24" r="18"/><path d="m15 24 6 6 13-14"/>',
    star:'<path d="m24 5 5.7 11.6 12.8 1.9-9.2 9 2.2 12.7L24 34.2l-11.5 6 2.2-12.7-9.2-9 12.8-1.9z"/>',
    calendar:'<rect x="7" y="10" width="34" height="31" rx="4"/><path d="M15 6v8M33 6v8M7 19h34M15 26h4M25 26h4M15 33h4M25 33h4"/>',
    parent:'<circle cx="19" cy="16" r="7"/><path d="M6 40c1-7 6-11 13-11s12 4 13 11M32 13a6 6 0 0 1 0 12M35 30c4 1 6 4 7 9"/>',
    plan:'<rect x="7" y="9" width="34" height="32" rx="4"/><path d="M15 6v8M33 6v8M7 18h34M15 28l5 5 11-11"/>',
    report:'<path d="M8 40V24h8v16M20 40V14h8v26M32 40V7h8v33M5 41h38"/>',
    badge:'<circle cx="24" cy="18" r="12"/><path d="m18 29-3 14 9-5 9 5-3-14M24 11l2.2 4.5 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.5 5-.7z"/>',
    wardrobe:'<path d="M8 15h32L24 7 8 15zM12 16v25M36 16v25M8 41h32M18 16v25M30 16v25"/>',
    hub:'<path d="M8 12h26v29H8zM14 7h26v29M14 18h14M14 25h14M14 32h9"/>',
    speak:'<path d="M7 10h34v24H23l-10 8v-8H7z"/><path d="M17 20v5M24 16v13M31 19v7"/>',
    clock:'<circle cx="24" cy="24" r="18"/><path d="M24 13v12l8 5"/>',
    shapes:'<path d="M8 10h13v13H8zM27 8h13v13H27zM25 27h15v13H25zM8 28h11v12H8z"/>',
    opposites:'<path d="M8 17h30l-7-7M40 31H10l7 7"/>',
    sound:'<path d="M8 19h8l10-8v26l-10-8H8z"/><path d="M31 18q8 6 0 12M35 13q13 11 0 22"/>',
    mic:'<rect x="17" y="6" width="14" height="24" rx="7"/><path d="M10 23a14 14 0 0 0 28 0M24 37v6M17 43h14"/>',
    mute:'<path d="M8 19h8l10-8v26l-10-8H8z"/><path d="m32 18 10 12m0-12L32 30"/>',
    compare:'<path d="M7 15h34M7 33h34M18 9 8 15l10 6M30 27l10 6-10 6"/>',
    pattern:'<circle cx="12" cy="33" r="4"/><circle cx="24" cy="24" r="4"/><circle cx="36" cy="15" r="4"/><path d="m15 30 6-4m6-4 6-4"/>',
    number:'<path d="M14 9 9 39M30 9l-5 30M7 20h31M5 31h31"/>',
    word:'<path d="M10 7h21l7 7v27H10zM31 7v8h7M16 22h16M16 29h16M16 36h10"/>',
    weather:'<circle cx="18" cy="17" r="7"/><path d="M18 5v3M18 26v3M6 17h3M27 17h3M9 8l2 2M25 24l2 2M34 38H17a7 7 0 1 1 2-14 10 10 0 0 1 19 3 6 6 0 0 1-4 11z"/>',
    sort:'<path d="M8 13h20M8 24h14M8 35h8M32 31l6-7 6 7M38 24v16"/>',
    default:'<circle cx="24" cy="24" r="16"/><path d="M16 24h16M24 16v16"/>'
  };
  return '<svg class="ui-icon" viewBox="0 0 48 48" aria-hidden="true" focusable="false">'
    +'<g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">'
    +(paths[name] || paths.default)+'</g></svg>';
}
function taskIconName(task){
  if (task.type === 'subject') return task.sid;
  if (task.type === 'stars') return 'star';
  if (task.type === 'speak') return 'speak';
  if (task.type === 'subjects') return 'learn';
  return 'check';
}
function gameIconName(gameId, subject){
  const icons = {
    'hanzi-shapes':'shapes', py:'chinese', sent:'word', antonym:'opposites', zhengti:'sound',
    'life-tools':'math', word:'word', add10:'math', add20:'math', sub20:'math', compare:'compare',
    pattern:'pattern', clock:'clock', letter:'english', listen:'sound', case:'english', number:'number',
    speak:'speak', senses:'science', sort:'sort', weather:'weather', homes:'home'
  };
  return icons[gameId] || subject;
}
function renderTasks(){
  if (!$('#taskList')) return;
  ensureDaily();
  $('#taskList').innerHTML = daily.tasks.map(t => {
    const def = TASK_POOL.find(x => x.id === t.id);
    const pct = Math.min(100, Math.round(t.prog / def.target * 100));
    return '<div class="task-card'+(t.done ? ' done' : '')+'">'
      + '<span class="t-icon">'+appIconSvg(taskIconName(def))+'</span>'
      + '<span class="t-main"><span class="t-name">'+def.name+'</span>'
      + '<span class="t-bar"><i style="width:'+pct+'%"></i></span>'
      + '<span class="t-prog">'+Math.min(t.prog, def.target)+'/'+def.target+' · 奖励 +2 颗星</span></span>'
      + '<span class="t-check">'+appIconSvg(t.done ? 'check' : 'default')+'</span></div>';
  }).join('');
}

/* ================= 家庭总排行榜 ================= */
function weekStartStr(weeksAgo){
  const d = new Date();
  const day = (d.getDay() + 6) % 7; // 周一为一周开始
  d.setDate(d.getDate() - day - (weeksAgo || 0) * 7);
  return todayStr(d);
}
function scoreSince(pid, fromStr, toStr){
  let log = {};
  if (P && pid === P.id) log = starLog;
  else { try { log = JSON.parse(localStorage.getItem('xxl4-' + pid + '-starlog') || '{}') || {}; } catch(e){} }
  return Object.keys(log).reduce((a, k) => (k >= fromStr && k < toStr) ? a + log[k] : a, 0);
}
function renderBoard(){
  const rows = PROFILES.map(p => ({p, score:profileTotalStars(p)}))
    .sort((a, b) => b.score - a.score);
  $('#boardList').innerHTML = rows.map((r, i) =>
    '<div class="board-row'+(r.p.id === P.id ? ' me' : '')+'">'
    + '<span class="rank rank-'+Math.min(i+1,3)+'">'+(i+1)+'</span>'
    + '<img class="b-avatar" src="'+r.p.img+'" alt="">'
    + '<span class="b-name">'+r.p.name+'</span>'
    + '<span class="b-score">'+r.score+' 颗星</span></div>'
  ).join('');
}

/* ================= 积分商城 ================= */
const SHOP = [
  {id:'tv20',    name:'看 20 分钟动画片', desc:'当天有效，需要家长陪同观看。', cost:20},
  {id:'park',    name:'去一次游乐园',     desc:'周末由爸爸妈妈安排时间。', cost:80},
  {id:'snack10', name:'挑选小零食',       desc:'在店里自由挑选 10 元以内的小零食。', cost:50},
  {id:'snack20', name:'零食小加餐',       desc:'在店里自由挑选 20 元以内的零食。', cost:100},
  {id:'pdd',     name:'选一份小礼物',     desc:'15 元以内，自己挑一份喜欢的小礼物。', cost:60}
];
const REWARD_THEMES = {
  tv20:{bg:'#dff0f5', accent:'#6fa5d0'},
  park:{bg:'#fff0d6', accent:'#e8a35c'},
  snack10:{bg:'#fde6ef', accent:'#d97aa8'},
  snack20:{bg:'#ffeadb', accent:'#e08a55'},
  pdd:{bg:'#e6f2e8', accent:'#70ad82'}
};
function renderRewardTicket(id){
  const t = REWARD_THEMES[id] || REWARD_THEMES.pdd;
  let art = '';
  if (id === 'tv20'){
    art = '<rect x="19" y="28" width="42" height="28" rx="6" fill="#fff" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M30 28 36 20M50 28 44 20" fill="none" stroke="#5b4650" stroke-width="3" stroke-linecap="round"/>'
      + '<path d="M36 36 46 42 36 48Z" fill="'+t.accent+'" stroke="#5b4650" stroke-width="2.5" stroke-linejoin="round"/>';
  } else if (id === 'park'){
    art = '<circle cx="40" cy="36" r="13" fill="#fff" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M40 23V49M27 36H53M31 27 49 45M49 27 31 45" fill="none" stroke="'+t.accent+'" stroke-width="2.5"/>'
      + '<circle cx="40" cy="21" r="4" fill="'+t.accent+'" stroke="#5b4650" stroke-width="2.5"/>'
      + '<circle cx="55" cy="36" r="4" fill="'+t.accent+'" stroke="#5b4650" stroke-width="2.5"/>'
      + '<circle cx="25" cy="36" r="4" fill="'+t.accent+'" stroke="#5b4650" stroke-width="2.5"/>'
      + '<path d="M40 49V60M28 62H52" fill="none" stroke="#5b4650" stroke-width="3" stroke-linecap="round"/>';
  } else if (id === 'snack10'){
    art = '<circle cx="40" cy="42" r="11" fill="#fff" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M29 42 19 33V51ZM51 42 61 33V51Z" fill="'+t.accent+'" stroke="#5b4650" stroke-width="3" stroke-linejoin="round"/>'
      + '<path d="M36 38Q40 36 44 40" fill="none" stroke="'+t.accent+'" stroke-width="2.5" stroke-linecap="round"/>';
  } else if (id === 'snack20'){
    art = '<circle cx="37" cy="34" r="12" fill="#fff" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M31 32Q36 26 42 31Q38 36 33 34" fill="none" stroke="'+t.accent+'" stroke-width="2.5" stroke-linecap="round"/>'
      + '<path d="M43 43 52 60" fill="none" stroke="#5b4650" stroke-width="4" stroke-linecap="round"/>';
  } else {
    art = '<rect x="22" y="37" width="36" height="23" rx="4" fill="#fff" stroke="#5b4650" stroke-width="3"/>'
      + '<rect x="18" y="29" width="44" height="10" rx="4" fill="'+t.accent+'" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M40 29V60M40 29Q30 21 28 27Q28 31 40 29ZM40 29Q50 21 52 27Q52 31 40 29Z" fill="none" stroke="#5b4650" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>';
  }
  return '<svg class="reward-ticket-art" viewBox="0 0 104 84" aria-hidden="true">'
    + '<path d="M14 8H90Q98 8 98 16V30A10 10 0 0 0 98 54V68Q98 76 90 76H14Q6 76 6 68V54A10 10 0 0 0 6 30V16Q6 8 14 8Z" fill="'+t.bg+'" stroke="#5b4650" stroke-width="3" stroke-linejoin="round"/>'
    + '<path d="M72 16V68" fill="none" stroke="#5b4650" stroke-width="2.5" stroke-dasharray="4 5" stroke-linecap="round"/>'
    + art
    + '<circle cx="85" cy="42" r="4.5" fill="'+t.accent+'" stroke="#5b4650" stroke-width="2.5"/>'
    + '</svg>';
}
const DRESSUP_THEMES = {
  explorer:{name:'自然探险家'},
  scientist:{name:'小小科学家'},
  starry:{name:'星空梦想家'}
};
const DRESSUP_CATEGORIES = [
  {id:'head', name:'头饰'},
  {id:'outfit', name:'服装'},
  {id:'face', name:'脸饰'},
  {id:'hand', name:'手持'},
  {id:'shoesbag', name:'鞋包'}
];
const DRESSUP_ITEMS = [
  {id:'hairclip', slot:'hair', name:'星星发卡', desc:'一颗软软的星星别在发间', cost:50, category:'head', theme:'starry'},
  {id:'necklace', slot:'neck', name:'月光项链', desc:'弯弯的月牙挂在胸前', cost:80, category:'face', theme:'starry'},
  {id:'earrings', slot:'ears', name:'月牙耳坠', desc:'轻轻摇晃的小月牙', cost:60, category:'face', theme:'starry'},
  {id:'glasses', slot:'face', name:'实验护目镜', desc:'圆圆镜片的科学护目镜', cost:70, category:'face', theme:'scientist'},
  {id:'shoes', slot:'shoes', name:'科技鞋', desc:'厚底带蓝色光条的科技鞋', cost:100, category:'shoesbag', theme:'scientist'},
  {id:'bag', slot:'bag', name:'探险小背包', desc:'方方正正的绿色小背包', cost:90, category:'shoesbag', theme:'explorer'},
  {id:'wand', slot:'hand', name:'探险望远镜', desc:'长长的单筒望远镜，看看远方', cost:120, category:'hand', theme:'explorer'},
  {id:'cape', slot:'back', name:'白色实验外套', desc:'像小小科学家一样的白大褂', cost:180, category:'outfit', theme:'scientist'},
  {id:'crown', slot:'head', name:'探险渔夫帽', desc:'宽宽帽檐的卡其色渔夫帽', cost:150, category:'head', theme:'explorer'},
  {id:'dress', slot:'dress', name:'探险背心套装', desc:'绿色背心搭配卡其短裤的整套探险服', cost:200, category:'outfit', theme:'explorer'}
];
const DRESSUP_THUMB_CROPS = {
  hairclip:'102 22 118 118',
  crown:'36 0 168 168',
  glasses:'64 72 112 112',
  earrings:'36 74 168 168',
  necklace:'66 152 108 108',
  dress:'48 166 144 144',
  cape:'32 153 176 176',
  wand:'153 140 112 112',
  bag:'0 188 116 116',
  shoes:'64 250 112 112'
};
let dressupSelectedId = null;
let dressupCategory = 'head';
function getDressupState(){
  if (!EXTRA.dressup || typeof EXTRA.dressup !== 'object' || Array.isArray(EXTRA.dressup)){
    EXTRA.dressup = {owned:[], equipped:{}};
  }
  if (!Array.isArray(EXTRA.dressup.owned)) EXTRA.dressup.owned = [];
  if (!EXTRA.dressup.equipped || typeof EXTRA.dressup.equipped !== 'object'
    || Array.isArray(EXTRA.dressup.equipped)) EXTRA.dressup.equipped = {};
  return EXTRA.dressup;
}
function renderCharacterBody(outfit){
  const outline = '#5b4650';
  const eq = outfit && outfit.equipped ? outfit.equipped : {};
  const cape = eq.back === 'cape'
    ? '<g class="virtual-layer back">'
      + '<path d="M72 192 Q120 178 168 192 L196 288 Q120 306 44 288 Z" fill="#f4f9fc" stroke="#4a627a" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M82 208 Q66 224 54 236" fill="none" stroke="#4a627a" stroke-width="28" stroke-linecap="round"/>'
      + '<path d="M82 208 Q66 224 54 236" fill="none" stroke="#f4f9fc" stroke-width="20" stroke-linecap="round"/>'
      + '<path d="M158 208 Q174 224 186 236" fill="none" stroke="#4a627a" stroke-width="28" stroke-linecap="round"/>'
      + '<path d="M158 208 Q174 224 186 236" fill="none" stroke="#f4f9fc" stroke-width="20" stroke-linecap="round"/>'
      + '<circle cx="48" cy="240" r="9" fill="#ffdfc0" stroke="#5b4650" stroke-width="4"/>'
      + '<circle cx="192" cy="240" r="9" fill="#ffdfc0" stroke="#5b4650" stroke-width="4"/>'
      + '<path d="M100 190 L120 216 L109 228 L92 198 Z" fill="#e3eff6" stroke="#4a627a" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M140 190 L120 216 L131 228 L148 198 Z" fill="#e3eff6" stroke="#4a627a" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M120 216 L120 296" stroke="#4a627a" stroke-width="3" stroke-linecap="round"/>'
      + '<circle cx="120" cy="238" r="3.5" fill="#6fc3d9" stroke="#4a627a" stroke-width="2"/>'
      + '<circle cx="120" cy="258" r="3.5" fill="#6fc3d9" stroke="#4a627a" stroke-width="2"/>'
      + '<circle cx="120" cy="278" r="3.5" fill="#6fc3d9" stroke="#4a627a" stroke-width="2"/>'
      + '<rect x="62" y="254" width="30" height="22" rx="5" fill="#e3eff6" stroke="#4a627a" stroke-width="3"/>'
      + '<rect x="148" y="254" width="30" height="22" rx="5" fill="#e3eff6" stroke="#4a627a" stroke-width="3"/>'
      + '<circle cx="90" cy="230" r="10" fill="#eaf3f7" stroke="#4a627a" stroke-width="3"/>'
      + '<path d="M90 222 Q96 226 94 235 L86 235 Q84 226 90 222 Z" fill="#f2a65a" stroke="#4a627a" stroke-width="2" stroke-linejoin="round"/>'
      + '<circle cx="90" cy="228" r="2" fill="#eaf3f7"/>'
      + '</g>'
    : '';
  const dress = eq.dress === 'dress'
    ? '<g class="virtual-layer dress">'
      + '<path d="M82 196 Q120 184 158 196 L174 262 Q120 282 66 262 Z" fill="#f4e6c8" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M84 197 Q102 190 114 196 L119 252 Q96 260 72 250 Z" fill="#6fae7b" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M156 197 Q138 190 126 196 L121 252 Q144 260 168 250 Z" fill="#6fae7b" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<rect x="80" y="224" width="20" height="16" rx="4" fill="#8bc49a" stroke="#5b4650" stroke-width="3"/>'
      + '<rect x="140" y="224" width="20" height="16" rx="4" fill="#8bc49a" stroke="#5b4650" stroke-width="3"/>'
      + '<path d="M74 250 Q120 264 166 250" fill="none" stroke="#8a6547" stroke-width="8" stroke-linecap="round"/>'
      + '<rect x="112" y="253" width="16" height="10" rx="3" fill="#ffe28a" stroke="#5b4650" stroke-width="2.5"/>'
      + '<path d="M72 260 Q120 274 168 260 L168 282 Q150 288 130 284 L120 270 L110 284 Q90 288 72 282 Z" fill="#c9a76a" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M94 208 Q100 204 104 210 Q98 214 94 208 Z" fill="#ffe28a" stroke="#5b4650" stroke-width="2"/>'
      + '</g>'
    : '<path class="virtual-base-dress" d="M82 196 Q120 184 158 196 L188 258 Q120 280 52 258 Z" fill="#a9cdf6" stroke="#5c80ae" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M62 252 Q120 270 178 252" fill="none" stroke="#e7f3ff" stroke-width="6" stroke-linecap="round"/>';
  const hairclip = eq.hair === 'hairclip'
    ? '<g class="virtual-layer hairclip">'
      + '<path d="M164 56 L168.7 67.5 L181.1 68.4 L171.6 76.5 L174.6 88.6 L164 82 L153.4 88.6 L156.4 76.5 L146.9 68.4 L159.3 67.5 Z" fill="#ffe28a" stroke="#6d5a9c" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<circle cx="160" cy="67" r="2.5" fill="#fff"/>'
      + '</g>' : '';
  const crown = eq.head === 'crown'
    ? '<g class="virtual-layer crown">'
      + '<path d="M74 76 Q72 30 120 26 Q168 30 166 76 Z" fill="#e6c98f" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M76 64 Q120 74 164 64 L166 78 Q120 88 74 78 Z" fill="#6fae7b" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M40 86 Q120 64 200 86 Q210 98 192 104 Q120 118 48 104 Q30 98 40 86 Z" fill="#d9b77a" stroke="#5b4650" stroke-width="4" stroke-linejoin="round"/>'
      + '<circle cx="120" cy="69" r="5" fill="#ffe28a" stroke="#5b4650" stroke-width="2.5"/>'
      + '</g>' : '';
  const shoes = eq.shoes === 'shoes'
    ? '<g class="virtual-layer shoes">'
      + '<rect x="79" y="288" width="43" height="26" rx="12" fill="#e8f1f7" stroke="#4a627a" stroke-width="4"/>'
      + '<rect x="118" y="288" width="43" height="26" rx="12" fill="#e8f1f7" stroke="#4a627a" stroke-width="4"/>'
      + '<path d="M86 307 H116 M124 307 H154" fill="none" stroke="#6fc3d9" stroke-width="6" stroke-linecap="round"/>'
      + '<path d="M91 297 H106 M133 297 H148" fill="none" stroke="#4a627a" stroke-width="3" stroke-linecap="round"/>'
      + '</g>' : '';
  const necklace = eq.neck === 'necklace'
    ? '<g class="virtual-layer necklace">'
      + '<path d="M102 190 Q120 206 138 190" fill="none" stroke="#6d5a9c" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M121 200 C110 203 110 219 121 222 C116 216 116 206 121 200 Z" fill="#ffe28a" stroke="#6d5a9c" stroke-width="3" stroke-linejoin="round"/>'
      + '<circle cx="127" cy="207" r="3" fill="#fff3bd" stroke="#6d5a9c" stroke-width="2"/>'
      + '</g>' : '';
  const earrings = eq.ears === 'earrings'
    ? '<g class="virtual-layer earrings">'
      + '<path d="M56 146 L58 150 M184 146 L186 150" fill="none" stroke="#6d5a9c" stroke-width="3" stroke-linecap="round"/>'
      + '<path d="M58 150 C44 153 44 167 58 170 C53 164 53 156 58 150 Z" fill="#ffe28a" stroke="#6d5a9c" stroke-width="3" stroke-linejoin="round"/>'
      + '<path d="M186 150 C172 153 172 167 186 170 C181 164 181 156 186 150 Z" fill="#ffe28a" stroke="#6d5a9c" stroke-width="3" stroke-linejoin="round"/>'
      + '</g>' : '';
  const glasses = eq.face === 'glasses'
    ? '<g class="virtual-layer glasses">'
      + '<path d="M80 124 L64 120 M160 124 L176 120" fill="none" stroke="#4a7f96" stroke-width="5" stroke-linecap="round"/>'
      + '<circle cx="96" cy="128" r="17" fill="#eaf7fb" fill-opacity=".85" stroke="#4a7f96" stroke-width="5"/>'
      + '<circle cx="144" cy="128" r="17" fill="#eaf7fb" fill-opacity=".85" stroke="#4a7f96" stroke-width="5"/>'
      + '<path d="M113 126 Q120 120 127 126" fill="none" stroke="#4a7f96" stroke-width="5" stroke-linecap="round"/>'
      + '<path d="M87 121 Q92 116 98 116 M135 121 Q140 116 146 116" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
      + '</g>' : '';
  const bag = eq.bag === 'bag'
    ? '<g class="virtual-layer bag">'
      + '<path d="M60 248 Q70 222 84 202" fill="none" stroke="#5b4650" stroke-width="10" stroke-linecap="round"/>'
      + '<path d="M60 248 Q70 222 84 202" fill="none" stroke="#8a6547" stroke-width="4" stroke-linecap="round"/>'
      + '<rect x="16" y="244" width="50" height="48" rx="11" fill="#6fae7b" stroke="#5b4650" stroke-width="4"/>'
      + '<path d="M16 258 Q41 246 66 258 L66 268 Q41 258 16 268 Z" fill="#8bc49a" stroke="#5b4650" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<rect x="26" y="270" width="30" height="16" rx="5" fill="#e6c98f" stroke="#5b4650" stroke-width="3"/>'
      + '<circle cx="41" cy="263" r="3.5" fill="#ffe28a" stroke="#5b4650" stroke-width="2.5"/>'
      + '</g>' : '';
  const wand = eq.hand === 'wand'
    ? '<g class="virtual-layer wand">'
      + '<path d="M190 242 L224 154" fill="none" stroke="#5b4650" stroke-width="20" stroke-linecap="round"/>'
      + '<path d="M190 242 L224 154" fill="none" stroke="#d9b77a" stroke-width="12" stroke-linecap="round"/>'
      + '<path d="M190.1 223.2 L206.9 216.8" fill="none" stroke="#5b4650" stroke-width="21" stroke-linecap="round"/>'
      + '<path d="M190.1 223.2 L206.9 216.8" fill="none" stroke="#6fae7b" stroke-width="13" stroke-linecap="round"/>'
      + '<path d="M203.7 188 L220.5 181.6" fill="none" stroke="#5b4650" stroke-width="21" stroke-linecap="round"/>'
      + '<path d="M203.7 188 L220.5 181.6" fill="none" stroke="#6fae7b" stroke-width="13" stroke-linecap="round"/>'
      + '<circle cx="224" cy="154" r="11" fill="#eaf7fb" stroke="#5b4650" stroke-width="4"/>'
      + '<circle cx="190" cy="242" r="7" fill="#8a6547" stroke="#5b4650" stroke-width="4"/>'
      + '</g>' : '';
  return '<ellipse cx="120" cy="316" rx="62" ry="10" fill="#f0e0c4"/>'
    + '<path d="M82 208 Q64 224 48 240" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M82 208 Q64 224 48 240" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M158 208 Q176 224 192 240" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M158 208 Q176 224 192 240" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M104 252 L104 284" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M104 252 L104 284" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M136 252 L136 284" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M136 252 L136 284" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<rect x="108" y="176" width="24" height="22" rx="10" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + dress
    + '<ellipse cx="102" cy="301" rx="21" ry="11" fill="#f7b267" stroke="'+outline+'" stroke-width="4"/>'
    + '<ellipse cx="138" cy="301" rx="21" ry="11" fill="#f7b267" stroke="'+outline+'" stroke-width="4"/>'
    + cape
    + '<path d="M48 118 Q44 54 120 42 Q196 54 192 118 Q192 154 174 174 L66 174 Q48 154 48 118 Z" fill="#6b4e5c" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
    + '<circle cx="56" cy="126" r="20" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<circle cx="184" cy="126" r="20" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<circle cx="120" cy="120" r="64" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<path d="M62 112 Q58 62 120 50 Q182 62 178 112 Q166 96 152 100 Q144 82 128 96 Q116 80 100 98 Q82 94 62 112 Z" fill="#6b4e5c" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
    + '<circle cx="96" cy="128" r="8" fill="#3d3038"/><circle cx="144" cy="128" r="8" fill="#3d3038"/>'
    + '<circle cx="98.5" cy="125" r="2.8" fill="#fff"/><circle cx="146.5" cy="125" r="2.8" fill="#fff"/>'
    + '<circle cx="80" cy="148" r="9" fill="#ffb3b0" opacity=".7"/><circle cx="160" cy="148" r="9" fill="#ffb3b0" opacity=".7"/>'
    + '<path d="M112 152 Q120 160 128 152" fill="none" stroke="#a35c50" stroke-width="4" stroke-linecap="round"/>'
    + bag+necklace+earrings+glasses+hairclip+crown+wand+shoes;
}
function renderDressupItemIcon(item){
  const crop = DRESSUP_THUMB_CROPS[item.id] || '0 0 240 340';
  const previewOutfit = {equipped:{[item.slot]:item.id}};
  return '<svg class="dressup-item-art" viewBox="'+crop+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
    + renderCharacterBody(previewOutfit) + '</svg>';
}
function renderVirtualCharacter(outfit){
  const equipped = DRESSUP_ITEMS.filter(item => outfit.equipped[item.slot] === item.id);
  const label = equipped.length
    ? '虚拟角色，已穿戴：'+equipped.map(item => item.name).join('、')
    : '虚拟角色，基础造型';
  return '<div class="virtual-character-frame"><div class="virtual-character-motion"><svg class="virtual-character" viewBox="0 0 240 340" role="img" aria-label="'
    + escapeText(label)+'" xmlns="http://www.w3.org/2000/svg">'
    + renderCharacterBody(outfit) + '</svg></div></div>';
}
function availableStars(){ return Math.max(0, totalStars() - spent); }
function renderShop(){
  $('#shopBalance').innerHTML =
    '<div class="num">'+appIconSvg('star')+' '+availableStars()+'</div>'
    + '<div class="lbl">可兑换星星</div>'
    + '<div class="sub">累计获得 '+totalStars()+' 颗星 · 已兑换 '+spent+' 颗星（兑换不会降低等级）</div>';
  const outfit = getDressupState();
  const previewedItems = DRESSUP_ITEMS.filter(item => dressupPreview[item.slot] === item.id);
  const displayedOutfit = {
    ...outfit,
    equipped:{...outfit.equipped,...dressupPreview}
  };
  const equipped = DRESSUP_ITEMS.filter(item => outfit.equipped[item.slot] === item.id);
  $('#dressupOwner').textContent = P.name+'的更衣舞台';
  $('#dressupCharacter').innerHTML = renderVirtualCharacter(displayedOutfit);
  const equippedNames = equipped
    .filter(item => !dressupPreview[item.slot])
    .map(item => item.name);
  const previewNames = previewedItems
    .filter(item => outfit.equipped[item.slot] !== item.id)
    .map(item => item.name);
  const summary = [];
  if (equippedNames.length) summary.push('已穿戴：'+equippedNames.join('、'));
  if (previewNames.length) summary.push('试穿中：'+previewNames.join('、'));
  $('#dressupEquipped').textContent = summary.length
    ? summary.join(' · ')
    : '点下面的卡片就能马上试穿，试穿不扣星星。';
  $('#dressupPreviewReset').hidden = !previewNames.length;

  if (!DRESSUP_CATEGORIES.some(c => c.id === dressupCategory)) dressupCategory = DRESSUP_CATEGORIES[0].id;
  if (dressupSelectedId && !DRESSUP_ITEMS.some(i => i.id === dressupSelectedId)) dressupSelectedId = null;
  $('#dressupTabs').innerHTML = DRESSUP_CATEGORIES.map(c => {
    const count = DRESSUP_ITEMS.filter(i => i.category === c.id).length;
    const active = c.id === dressupCategory;
    return '<button type="button" role="tab" aria-selected="'+active+'" class="dressup-tab'+(active ? ' active' : '')
      + '" onclick="setDressupCategory(\''+c.id+'\')">'+c.name+'<span>'+count+'</span></button>';
  }).join('');
  const visibleItems = DRESSUP_ITEMS.filter(i => i.category === dressupCategory);
  $('#dressupGrid').innerHTML = visibleItems.map(item => {
    const owned = outfit.owned.includes(item.id);
    const isEquipped = outfit.equipped[item.slot] === item.id;
    const isPreviewed = dressupPreview[item.slot] === item.id && !isEquipped;
    const isShown = displayedOutfit.equipped[item.slot] === item.id;
    const isSelected = dressupSelectedId === item.id;
    const theme = DRESSUP_THEMES[item.theme] || {name:''};
    let badge = '';
    if (isPreviewed) badge = '<span class="dressup-badge previewing">'+dressupBadgeIcon('previewing')+'试穿中</span>';
    else if (isShown) badge = '<span class="dressup-badge equipped">'+dressupBadgeIcon('equipped')+'已穿戴</span>';
    else if (owned) badge = '<span class="dressup-badge owned">'+dressupBadgeIcon('owned')+'已拥有</span>';
    return '<button type="button" class="dressup-card'+(isShown ? ' equipped' : '')
      + (isPreviewed ? ' previewing' : '')+(isSelected ? ' selected' : '')
      + '" onclick="toggleDressupPreview(\''+item.id+'\')">'
      + '<span class="dressup-thumb">'+badge+renderDressupItemIcon(item)+'</span>'
      + '<span class="dressup-card-body">'
      + '<b>'+escapeText(item.name)+'</b>'
      + '<span class="dressup-theme theme-'+item.theme+'">'+escapeText(theme.name)+'</span>'
      + '<small>'+escapeText(item.desc)+'</small>'
      + '<span class="dressup-cost">'+appIconSvg('star')+item.cost+' 颗星'+(owned ? ' · 已拥有' : '')+'</span>'
      + '</span></button>';
  }).join('');
  renderDressupActionBar(outfit);

  $('#shopGrid').innerHTML = SHOP.map(it => {
    const shortfall = Math.max(0, it.cost - availableStars());
    return '<button type="button" class="shop-card'+(shortfall ? ' is-short' : '')+'" onclick="tryRedeem(\''+it.id+'\')">'
      + '<span class="reward-ticket">'+renderRewardTicket(it.id)+'</span>'
      + '<span class="s-name">'+escapeText(it.name)+'</span>'
      + '<span class="s-cost">'+it.cost+'⭐</span>'
      + (shortfall ? '<span class="s-short">还差 '+shortfall+'⭐</span>' : '')
      + '</button>';
  }).join('');
  $('#redeemList').innerHTML = redeems.length
    ? redeems.map(r => '<div class="redeem-item"><span>'+escapeText(r.name)+'</span>'
        + '<span class="r-cost">'+r.cost+'⭐ · '+r.date+'</span></div>').join('')
    : '<div class="redeem-item"><span>还没有兑换记录，攒星星换奖励吧！</span></div>';
}
function dressupBadgeIcon(state){
  if (state === 'previewing'){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12Q12 3.5 21.5 12 12 20.5 2.5 12Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/></svg>';
  }
  if (state === 'owned'){
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8 12.2 11 15l5-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor"/><path d="M7.5 12.3 10.7 15.3 16.5 9" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}
function renderDressupActionBar(outfit){
  const bar = $('#dressupActionBar');
  if (!bar) return;
  const selected = DRESSUP_ITEMS.find(i => i.id === dressupSelectedId) || null;
  if (!selected){
    bar.innerHTML = '<div class="dressup-action-info"><strong>先挑一件试试看</strong><small>点卡片就能立刻试穿，不扣星星</small></div>'
      + '<button type="button" class="dressup-primary" disabled>选择装扮</button>';
    return;
  }
  const owned = outfit.owned.includes(selected.id);
  const isEquipped = outfit.equipped[selected.slot] === selected.id;
  const isPreviewed = dressupPreview[selected.slot] === selected.id && !isEquipped;
  const shortfall = Math.max(0, selected.cost - availableStars());
  let hint = '', label = '', disabled = '';
  if (isEquipped){
    hint = '已经穿在身上啦'; label = '卸下';
  } else if (owned){
    hint = isPreviewed ? '已拥有 · 正在试穿' : '已拥有 · 点“穿上”马上换好'; label = '穿上';
  } else if (shortfall > 0){
    hint = '试穿中 · 还差 '+shortfall+' 颗星'; label = '还差 '+shortfall+'⭐'; disabled = ' disabled';
  } else {
    hint = '试穿中 · 不扣星星'; label = '兑换并穿上 · '+selected.cost+'⭐';
  }
  bar.innerHTML = '<div class="dressup-action-info"><strong>'+escapeText(selected.name)+'</strong><small>'+escapeText(hint)+'</small></div>'
    + '<button type="button" class="dressup-primary'+(isEquipped ? ' ghost' : '')+'"'+disabled
    + ' onclick="redeemDressup(\''+selected.id+'\')">'+label+'</button>';
}
function setDressupCategory(id){
  if (!DRESSUP_CATEGORIES.some(c => c.id === id)) return;
  dressupCategory = id;
  if (dressupSelectedId){
    const selected = DRESSUP_ITEMS.find(i => i.id === dressupSelectedId);
    if (!selected || selected.category !== id) dressupSelectedId = null;
  }
  renderShop();
}
function toggleDressupPreview(id){
  const item = DRESSUP_ITEMS.find(entry => entry.id === id);
  if (!item) throw new Error('Unknown dress-up item: '+id);
  const equipped = EXTRA && EXTRA.dressup && EXTRA.dressup.equipped ? EXTRA.dressup.equipped : {};
  const isEquipped = equipped[item.slot] === item.id;
  if (isEquipped){
    dressupSelectedId = item.id;
    if (dressupPreview[item.slot]) delete dressupPreview[item.slot];
  } else if (dressupPreview[item.slot] === item.id){
    delete dressupPreview[item.slot];
    dressupSelectedId = null;
  } else {
    dressupPreview[item.slot] = item.id;
    dressupSelectedId = item.id;
  }
  renderShop();
}
function clearDressupPreview(){
  dressupPreview = {};
  dressupSelectedId = null;
  renderShop();
}
function redeemDressup(id){
  const item = DRESSUP_ITEMS.find(entry => entry.id === id);
  if (!item) throw new Error('Unknown dress-up item: '+id);
  const outfit = getDressupState();
  if (outfit.owned.includes(item.id)){
    delete dressupPreview[item.slot];
    if (outfit.equipped[item.slot] === item.id){
      delete outfit.equipped[item.slot];
      toast(item.name+'已卸下。');
    } else {
      outfit.equipped[item.slot] = item.id;
      toast(item.name+'已穿上。');
    }
    dressupSelectedId = item.id;
    saveExtra();
    renderShop();
    return true;
  }
  if (availableStars() < item.cost){
    toast('星星还不够哦，还差 '+(item.cost-availableStars())+' 颗星，继续加油！');
    sfx('wrong');
    return false;
  }
  spent += item.cost;
  saveSpent();
  delete dressupPreview[item.slot];
  outfit.owned.push(item.id);
  outfit.equipped[item.slot] = item.id;
  dressupSelectedId = item.id;
  saveExtra();
  redeems.unshift({name:item.name,cost:item.cost,date:todayStr(),type:'dressup'});
  saveRedeems();
  sfx('unlock');
  burst(12);
  toast('✨ '+item.name+' 已兑换并装扮到角色上！');
  renderShop();
  return true;
}
let pendingItem = null, gateAnswer = 0;
function tryRedeem(id){
  const it = SHOP.find(x => x.id === id);
  if (!it) return;
  if (availableStars() < it.cost){
    toast('还差 '+(it.cost-availableStars())+' 颗星，继续加油！');
    sfx('wrong');
    return;
  }
  pendingItem = it;
  const a = 3 + Math.floor(Math.random()*6), b = 2 + Math.floor(Math.random()*7);
  gateAnswer = a + b;
  $('#gateQ').textContent = '家长确认：' + a + ' + ' + b + ' = ?';
  $('#gateInput').value = '';
  $('#shopItem').innerHTML = '<span class="reward-ticket big">'+renderRewardTicket(it.id)+'</span><h2>'+escapeText(it.name)+'</h2>'
    + '<p class="shop-detail-desc">'+escapeText(it.desc)+'</p>'
    + '<div class="s-cost">'+it.cost+' ⭐</div>'
    + '<div class="s-bal">当前可用 '+availableStars()+' ⭐，兑换后剩 '+(availableStars()-it.cost)+' ⭐</div>';
  $('#shopOverlay').classList.add('show');
  setTimeout(() => { try { $('#gateInput').focus(); } catch(e){} }, 100);
}
function confirmRedeem(){
  if (Number($('#gateInput').value) !== gateAnswer){
    toast('答案不对，请家长来算一算～');
    sfx('wrong');
    return;
  }
  const it = pendingItem;
  spent += it.cost; saveSpent();
  redeems.unshift({ name: it.name, cost: it.cost, date: todayStr() });
  saveRedeems();
  $('#shopOverlay').classList.remove('show');
  sfx('unlock');
  burst(24);
  toast('✅ 兑换成功！请爸爸妈妈兑现：' + it.name);
  renderShop();
}
function closeShop(){ $('#shopOverlay').classList.remove('show'); }

/* ================= 内容乐园 ================= */
function openHub(){ renderHub(); showScreen('hub'); }
function renderHub(){
  $('#hubGrid').innerHTML = [
    {icon:'english', name:'自然拼读', sub:'字母音 → CVC → 小绘本', prog:'已学 '+extraArr('phonoLetters').length+'/26 个字母音', fn:"openPhonics()"},
    {icon:'chinese', name:'拼音与识字', sub:'汉字认读 · 形近字 · 四声调', prog:'已认识 '+knownCharacterCount()+'/'+CHAR_BANK.length+' 个字', fn:"openSubject('chinese','my')"},
    {icon:'math', name:'数学小课堂', sub:'凑十法 · 破十法动画', prog:'动画讲解 + 小练习', fn:"openLessonHome()"},
    {icon:'shapes', name:'数学操作工具', sub:'计数 · 数轴 · 钟表 · 图形', prog:'动手探索，不计答题', fn:"openMathTools()"},
    {icon:'learn', name:'绘本跟读', sub:'听一听 · 我来读', prog:'已读完 '+extraArr('books').length+' 本', fn:"openBooks()"},
    {icon:'science', name:'科学实验', sub:'在家能做的小实验', prog:'已完成 '+extraArr('labs').length+'/6 个', fn:"openLab()"},
    {icon:'chinese', name:'汉字主题课', sub:'分组认字 · 读音 · 组词', prog:'已学 '+extraArr('hanziLessonChars').length+' 个字', fn:"openHanziClass()"},
    {icon:'sound', name:'拼音系统课', sub:'声母 · 韵母 · 声调 · 拼读', prog:'已完成 '+extraArr('pinyinLessons').length+'/'+window.PINYIN_COURSE.length+' 课', fn:"openPinyinCourse()"}
  ].map(c => '<button class="hub-card" onclick="'+c.fn+'">'
    + '<span class="h-icon">'+appIconSvg(c.icon)+'</span>'
    + '<span class="h-name">'+c.name+'</span>'
    + '<span class="h-sub">'+c.sub+'</span>'
    + '<span class="h-prog">'+c.prog+'</span></button>').join('');
}

let mathToolReturn = null;
function openMathTools(tab, from){
  mathToolReturn = from || null;
  MathTools.open(tab);
  $('#mathToolsBack').textContent = from ? '← 返回题目' : '← 内容乐园';
  showScreen('math-tools');
}
function closeMathTools(){
  const destination = mathToolReturn;
  mathToolReturn = null;
  if (destination === 'game' || destination === 'lesson') showScreen(destination);
  else openHub();
}

/* ---------- 汉字主题课 ---------- */
function activeHanziCharacters(characters){
  const active = new Set(CHAR_BANK.map(entry => entry.c));
  return characters.filter(character => active.has(character));
}
function openHanziClass(){
  hanziClassState = null;
  renderHanziClassHome();
  showScreen('hanzi-class');
}
function renderHanziClassHome(){
  $('#hanziClassHome').style.display = 'block';
  $('#hanziClassLesson').style.display = 'none';
  const learned = new Set(extraArr('hanziLessonChars'));
  const seen = EXTRA.hanziSeenDates || {};
  const revisited = EXTRA.hanziRevisited || {};
  const revisit = Object.keys(seen).filter(character => seen[character] < todayStr() && !revisited[character]).slice(0,5);
  $('#hanziClassHome').innerHTML = (revisit.length ? '<div class="card hanzi-revisit"><h2>🌱 今天再见面</h2><p>看看昨天或更早学过的字，在句子里找一找。</p>'
    + revisit.map(character => hanziSceneHtml(character)).join('')
    + '<button class="les-btn primary" id="hanziRevisitDone">看完这些字</button></div>' : '')
    + '<button class="hub-card hanzi-mini-entry" onclick="openGame(\'chinese\',\'hanzi-shapes\')"><span class="h-name">🧩 偏旁和形近字小游戏</span><span class="h-sub">观察字的组成，选一选</span></button>'
    + '<div class="hanzi-topic-grid">'
    + window.HANZI_LEARNING_GROUPS.map(group => {
      const characters = activeHanziCharacters(group.characters);
      const progress = characters.filter(character => learned.has(character)).length;
      return '<button class="hanzi-topic-card" onclick="startHanziGroup(\''+group.id+'\')">'
        + '<span class="topic-title">'+escapeText(group.title)+'</span>'
        + '<span class="topic-description">'+escapeText(group.description)+'</span>'
        + '<span class="topic-progress">已学 '+progress+'/'+characters.length+' 个字</span></button>';
    }).join('')
    + '</div>';
  const done = $('#hanziRevisitDone');
  if (done) done.onclick = () => {
    EXTRA.hanziRevisited = {...(EXTRA.hanziRevisited || {})};
    revisit.forEach(character => { EXTRA.hanziRevisited[character] = todayStr(); });
    saveExtra();
    renderHanziClassHome();
  };
}
function hanziSceneHtml(character){
  const scene = window.HANZI_SCENES[character];
  const word = window.HANZI_WORDS && window.HANZI_WORDS[character] && window.HANZI_WORDS[character][0];
  const sentence = scene ? scene[1] : '一起读读这个词：'+(word || character)+'。';
  return '<div class="hanzi-scene"><span aria-hidden="true">'+(scene ? scene[0] : '📖')+'</span><span>'
    + Array.from(sentence).map(glyph => glyph === character ? '<strong>'+escapeText(glyph)+'</strong>' : escapeText(glyph)).join('')
    + '</span></div>';
}
function rememberHanziCard(character){
  if (!EXTRA.hanziSeenDates || typeof EXTRA.hanziSeenDates !== 'object') EXTRA.hanziSeenDates = {};
  if (!EXTRA.hanziSeenDates[character]){
    EXTRA.hanziSeenDates[character] = todayStr();
    saveExtra();
  }
}
function startHanziGroup(groupId){
  const group = window.HANZI_LEARNING_GROUPS.find(item => item.id === groupId);
  if (!group) throw new Error('Unknown hanzi lesson group: ' + groupId);
  const characters = activeHanziCharacters(group.characters);
  const offsets = EXTRA.hanziGroupOffsets || {};
  const start = Number.isInteger(offsets[groupId]) && offsets[groupId] < characters.length ? offsets[groupId] : 0;
  hanziClassState = {groupId, index:start, start, end:Math.min(start + 5, characters.length)};
  renderHanziLesson();
}
function returnToHanziGroups(){
  hanziClassState = null;
  renderHanziClassHome();
}
function renderHanziLesson(){
  const group = window.HANZI_LEARNING_GROUPS.find(item => item.id === hanziClassState.groupId);
  if (!group) throw new Error('Unknown active hanzi lesson group');
  const characters = activeHanziCharacters(group.characters);
  const lesson = $('#hanziClassLesson');
  $('#hanziClassHome').style.display = 'none';
  lesson.style.display = 'block';
  if (hanziClassState.index >= hanziClassState.end){
    const learned = characters.filter(character => extraArr('hanziLessonChars').includes(character)).length;
    EXTRA.hanziGroupOffsets = {...(EXTRA.hanziGroupOffsets || {}), [group.id]:hanziClassState.end < characters.length ? hanziClassState.end : 0};
    saveExtra();
    lesson.innerHTML = '<div class="card hanzi-class-complete">'
      + '<div class="hanzi-class-complete-icon">🎉</div><h2>这一小组看完啦！</h2>'
      + '<p>你标记认识了 '+learned+'/'+characters.length+' 个字，可以再复习一遍，或者选一个新主题。</p>'
      + '<button class="les-btn primary" onclick="returnToHanziGroups()">选择新主题</button></div>';
    return;
  }
  const character = characters[hanziClassState.index];
  const entry = CHAR_BANK.find(item => item.c === character);
  const examples = window.HANZI_WORDS && Array.isArray(window.HANZI_WORDS[character])
    ? window.HANZI_WORDS[character].slice(0,3) : [];
  const clue = window.HANZI_CHARACTER_CLUES[character] || group.description;
  const similar = SIMILAR_CHARACTERS[character] || [];
  const learned = extraArr('hanziLessonChars').includes(character);
  lesson.innerHTML = '<div class="card hanzi-class-card">'
    + '<div class="hanzi-class-progress">'+escapeText(group.title)+' · 第 '+(hanziClassState.index+1)+'/'+characters.length+' 个</div>'
    + '<div class="hanzi-class-character">'+escapeText(character)+'</div>'
    + '<div class="hanzi-class-pinyin">'+escapeText(entry && entry.py ? entry.py : '跟着词语读一读')+'</div>'
    + '<p class="hanzi-class-clue">'+escapeText(clue)+'</p>'
    + hanziSceneHtml(character)
    + '<div class="hanzi-class-words">'+examples.map(word => '<span>'
      + Array.from(word).map(glyph => glyph === character
        ? '<strong>'+escapeText(glyph)+'</strong>' : escapeText(glyph)).join('')
      + '</span>').join('')+'</div>'
    + (similar.length ? '<p class="hanzi-class-similar">形近字：'+escapeText(similar.join('、'))+'</p>' : '')
    + '<div class="hanzi-class-actions">'
    + '<button class="les-btn" id="hanziLessonPrevious" '+(hanziClassState.index===hanziClassState.start?'disabled':'')+'>上一个</button>'
    + '<button class="les-btn" id="hanziLessonSpeak">🔊 听读音</button>'
    + '<button class="les-btn" id="hanziLessonNext">下一个</button>'
    + '<button class="les-btn primary" id="hanziLessonKnown">'+(learned?'已认识 ✓':'我认识了')+'</button>'
    + '</div><button class="hanzi-class-back" onclick="returnToHanziGroups()">返回主题列表</button></div>';
  $('#hanziLessonPrevious').onclick = () => {
    hanziClassState.index = Math.max(hanziClassState.start, hanziClassState.index - 1);
    renderHanziLesson();
  };
  $('#hanziLessonSpeak').onclick = () => speak(character, 'zh-CN');
  $('#hanziLessonNext').onclick = () => {
    rememberHanziCard(character);
    hanziClassState.index++;
    renderHanziLesson();
  };
  $('#hanziLessonKnown').onclick = () => {
    rememberHanziCard(character);
    const lessonChars = extraArr('hanziLessonChars');
    let changed = false;
    if (!lessonChars.includes(character)){ lessonChars.push(character); changed = true; }
    const knownChars = extraArr('knownChars');
    if (!knownChars.includes(character)){ knownChars.push(character); changed = true; }
    if (changed) saveExtra();
    hanziClassState.index++;
    renderHanziLesson();
  };
}

/* ---------- 拼音系统课 ---------- */
function openPinyinCourse(){
  pinyinCourseState = null;
  renderPinyinCourseHome();
  showScreen('pinyin-course');
}
function renderPinyinCourseHome(){
  $('#pinyinCourseHome').style.display = 'block';
  $('#pinyinCourseLesson').style.display = 'none';
  const completed = extraArr('pinyinLessons');
  const units = window.PINYIN_COURSE;
  $('#pinyinCourseHome').innerHTML = '<div class="pinyin-course-summary">'
    + '从声母、韵母和声调开始，循序练习整体认读与拼读。已完成 '+completed.filter(id=>units.some(unit=>unit.id===id)).length+'/'+units.length+' 课。'
    + '</div><div class="pinyin-unit-grid">'
    + units.map((unit,index) => {
      const done = completed.includes(unit.id);
      const locked = index > 0 && !completed.includes(units[index-1].id);
      return '<button class="pinyin-unit-card'+(locked?' locked':'')+'" '+(locked?'disabled':'')
        +' onclick="startPinyinUnit(\''+unit.id+'\')">'
        + '<span class="pinyin-unit-number">'+(done?'✓':'第 '+(index+1)+' 课')+'</span>'
        + '<b>'+escapeText(unit.title)+'</b><small>'+escapeText(unit.subtitle)+'</small>'
        + '<span class="pinyin-unit-progress">'+(done?'已完成':'共 '+unit.cards.length+' 项')+'</span></button>';
    }).join('')
    + '</div>';
}
function startPinyinUnit(unitId){
  const units = window.PINYIN_COURSE;
  const index = units.findIndex(unit => unit.id === unitId);
  if (index < 0) throw new Error('Unknown pinyin lesson: ' + unitId);
  const completed = extraArr('pinyinLessons');
  if (index > 0 && !completed.includes(units[index-1].id)){
    toast('先完成前一课，再继续往下学哦。');
    return;
  }
  pinyinCourseState = {unitId, index:0, stage:'cards', quizIndex:0};
  renderPinyinCourseUnit();
}
function returnToPinyinCourseHome(){
  pinyinCourseState = null;
  renderPinyinCourseHome();
}
function finishPinyinUnit(){
  const unit = window.PINYIN_COURSE.find(item => item.id === pinyinCourseState.unitId);
  if (!unit) throw new Error('Unknown active pinyin lesson');
  const completed = extraArr('pinyinLessons');
  if (!completed.includes(unit.id)){
    completed.push(unit.id);
    saveExtra();
    grantReward(2, null, '完成拼音课《'+unit.title+'》');
  }
  returnToPinyinCourseHome();
}
function renderPinyinCourseUnit(){
  const unit = window.PINYIN_COURSE.find(item => item.id === pinyinCourseState.unitId);
  if (!unit) throw new Error('Unknown active pinyin lesson');
  if (pinyinCourseState.stage === 'quiz'){
    renderPinyinUnitQuiz(unit);
    return;
  }
  const card = unit.cards[pinyinCourseState.index];
  $('#pinyinCourseHome').style.display = 'none';
  const lesson = $('#pinyinCourseLesson');
  lesson.style.display = 'block';
  const isLast = pinyinCourseState.index === unit.cards.length - 1;
  lesson.innerHTML = '<div class="card pinyin-lesson-card">'
    + '<button class="pinyin-course-back" onclick="returnToPinyinCourseHome()">← 课程列表</button>'
    + '<div class="pinyin-lesson-progress">'+escapeText(unit.title)+' · '+(pinyinCourseState.index+1)+'/'+unit.cards.length+'</div>'
    + '<p class="pinyin-lesson-summary">'+escapeText(unit.subtitle)+'</p>'
    + '<div class="pinyin-lesson-symbol">'+escapeText(card.symbol)+'</div>'
    + '<div class="pinyin-lesson-sound">'+escapeText(card.sound)+'</div>'
    + (card.example ? '<div class="pinyin-lesson-example">例字：'+escapeText(card.example)+'</div>' : '')
    + '<p class="pinyin-lesson-note">'+escapeText(card.note)+'</p>'
    + '<div class="pinyin-lesson-actions">'
    + '<button class="les-btn" id="pinyinLessonPrevious" '+(pinyinCourseState.index===0?'disabled':'')+'>上一个</button>'
    + '<button class="les-btn" id="pinyinLessonListen">🔊 听一听</button>'
    + (isLast
      ? '<button class="les-btn primary" id="pinyinLessonPractice">开始小练习</button>'
      : '<button class="les-btn primary" id="pinyinLessonNext">下一个</button>')
    + '</div></div>';
  $('#pinyinLessonPrevious').onclick = () => {
    pinyinCourseState.index = Math.max(0, pinyinCourseState.index - 1);
    renderPinyinCourseUnit();
  };
  $('#pinyinLessonListen').onclick = () => speak(card.sound, 'zh-CN');
  const next = $('#pinyinLessonNext');
  if (next) next.onclick = () => {
    pinyinCourseState.index++;
    renderPinyinCourseUnit();
  };
  const practice = $('#pinyinLessonPractice');
  if (practice) practice.onclick = () => {
    pinyinCourseState.stage = 'quiz';
    pinyinCourseState.quizIndex = 0;
    renderPinyinCourseUnit();
  };
}
function renderPinyinUnitQuiz(unit){
  const question = unit.quiz[pinyinCourseState.quizIndex];
  if (!question) throw new Error('Missing pinyin quiz question for ' + unit.id);
  const lesson = $('#pinyinCourseLesson');
  lesson.style.display = 'block';
  $('#pinyinCourseHome').style.display = 'none';
  lesson.innerHTML = '<div class="card pinyin-lesson-card">'
    + '<button class="pinyin-course-back" onclick="returnToPinyinCourseHome()">← 课程列表</button>'
    + '<div class="pinyin-lesson-progress">'+escapeText(unit.title)+' · 小练习 '+(pinyinCourseState.quizIndex+1)+'/'+unit.quiz.length+'</div>'
    + '<h2 class="pinyin-quiz-question">'+escapeText(question.prompt)+'</h2>'
    + '<div class="pinyin-quiz-options">'+question.options.map((option,index) =>
        '<button class="pinyin-quiz-option" data-answer-index="'+index+'">'+escapeText(option)+'</button>').join('')
      +'</div><p class="pinyin-quiz-hint" id="pinyinQuizHint" aria-live="polite"></p>'
    + '<button class="les-btn" id="pinyinQuizBack">回看本课</button></div>';
  lesson.querySelectorAll('[data-answer-index]').forEach(button => {
    button.onclick = () => answerPinyinQuiz(Number(button.dataset.answerIndex));
  });
  $('#pinyinQuizBack').onclick = () => {
    pinyinCourseState.stage = 'cards';
    renderPinyinCourseUnit();
  };
}
function answerPinyinQuiz(answerIndex){
  const unit = window.PINYIN_COURSE.find(item => item.id === pinyinCourseState.unitId);
  if (!unit) throw new Error('Unknown active pinyin lesson');
  const question = unit.quiz[pinyinCourseState.quizIndex];
  if (!question || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= question.options.length){
    throw new Error('Invalid pinyin quiz answer');
  }
  if (question.options[answerIndex] !== question.answer){
    sfx('wrong');
    const lesson = $('#pinyinCourseLesson');
    const selected = lesson.querySelectorAll('[data-answer-index]')[answerIndex];
    if (selected){
      selected.classList.add('wrong');
      selected.disabled = true;
    }
    const card = lesson.querySelector('.pinyin-lesson-card');
    if (card){
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
    }
    const starLost = loseStar('pinyin');
    $('#pinyinQuizHint').textContent = question.hint
      + (starLost ? ' 答错了，扣除 1 颗星星。' : '');
    return;
  }
  sfx('correct');
  dailyEvent('answer','chinese');
  pinyinCourseState.quizIndex++;
  if (pinyinCourseState.quizIndex >= unit.quiz.length) finishPinyinUnit();
  else renderPinyinCourseUnit();
}

/* ---------- 自然拼读 ---------- */
const PH_LETTERS = [
  {L:'A', w:'apple', e:'🍎'}, {L:'B', w:'ball', e:'⚽'}, {L:'C', w:'cat', e:'🐱'},
  {L:'D', w:'dog', e:'🐶'}, {L:'E', w:'egg', e:'🥚'}, {L:'F', w:'fish', e:'🐟'},
  {L:'G', w:'grapes', e:'🍇'}, {L:'H', w:'hat', e:'🎩'}, {L:'I', w:'ice cream', e:'🍦'},
  {L:'J', w:'juice', e:'🧃'}, {L:'K', w:'kite', e:'🪁'}, {L:'L', w:'lion', e:'🦁'},
  {L:'M', w:'moon', e:'🌙'}, {L:'N', w:'nose', e:'👃'}, {L:'O', w:'orange', e:'🍊'},
  {L:'P', w:'panda', e:'🐼'}, {L:'Q', w:'queen', e:'👑'}, {L:'R', w:'rabbit', e:'🐰'},
  {L:'S', w:'sun', e:'☀️'}, {L:'T', w:'tree', e:'🌳'}, {L:'U', w:'umbrella', e:'☂️'},
  {L:'V', w:'violin', e:'🎻'}, {L:'W', w:'watermelon', e:'🍉'}, {L:'X', w:'fox', e:'🦊'},
  {L:'Y', w:'yo-yo', e:'🪀'}, {L:'Z', w:'zebra', e:'🦓'}
];
const CVC_WORDS = [
  {w:'cat', e:'🐱'}, {w:'dog', e:'🐶'}, {w:'pig', e:'🐷'}, {w:'sun', e:'☀️'},
  {w:'hat', e:'🎩'}, {w:'cup', e:'🍵'}, {w:'pen', e:'🖊️'}, {w:'bed', e:'🛏️'},
  {w:'bus', e:'🚌'}, {w:'map', e:'🗺️'}, {w:'box', e:'📦'}, {w:'fox', e:'🦊'},
  {w:'hen', e:'🐔'}, {w:'egg', e:'🥚'}, {w:'red', e:'🔴'}, {w:'ten', e:'🔟'},
  {w:'bug', e:'🐛'}, {w:'mug', e:'☕'}, {w:'run', e:'🏃'}, {w:'hop', e:'🐇'}
];
const PH_BOOKS = [
  {title:'Cat and Dog', cover:'🐱🐶', lang:'en-US', pages:[
    {e:'🐱🎩', t:'Cat has a hat.'},
    {e:'🐶⚽', t:'Dog has a ball.'},
    {e:'🐱🟩', t:'Cat sits on the mat.'},
    {e:'🐶☀️', t:'Dog runs in the sun.'},
    {e:'🐱🐶', t:'Cat and dog have fun!'}
  ]},
  {title:'Pig and Hen', cover:'🐷🐔', lang:'en-US', pages:[
    {e:'🐷', t:'Pig is big.'},
    {e:'🐔🥚', t:'Hen has ten eggs.'},
    {e:'🐷🟤', t:'Pig digs in the mud.'},
    {e:'🐔', t:'Hen sits on the eggs.'},
    {e:'🐣🐣🐣', t:'Ten chicks pop out!'}
  ]}
];
const PH = { tab:'letters', cvc:null, book:null, page:0 };
function openPhonics(){ PH.tab = 'letters'; PH.cvc = null; renderPh(); showScreen('phonics'); }
function setPhTab(t){ PH.tab = t; PH.cvc = null; renderPh(); }
function renderPh(){
  $$('.ph-tab').forEach(b => b.classList.toggle('active', b.dataset.ph === PH.tab));
  const box = $('#phBody');
  if (PH.tab === 'letters'){
    const done = extraArr('phonoLetters');
    box.innerHTML = '<div class="ph-note">点一点，听字母音。学过的会变绿哦！（'+done.length+'/26）</div>'
      + '<div class="ph-letter-grid">'
      + PH_LETTERS.map(l => {
        const isDone = done.includes(l.L);
        return '<button class="ph-letter'+(isDone?' done':'')+'" onclick="tapPhLetter(\''+l.L+'\')">'
          + '<span class="pl">'+l.L+'</span><span class="pe">'+l.e+'</span><span class="pw">'+l.w+'</span></button>';
      }).join('') + '</div>';
  } else if (PH.tab === 'cvc'){
    if (!PH.cvc) PH.cvc = CVC_WORDS[Math.floor(Math.random()*CVC_WORDS.length)];
    const c = PH.cvc;
    box.innerHTML = '<div class="ph-note">先点每个字母听声音，再点「拼一拼」！</div>'
      + '<div class="cvc-emoji">'+c.e+'</div>'
      + c.w.split('').map(ch => '<button class="tile" onclick="speak(\''+ch+'\',\'en-US\')">'+ch+'</button>').join('')
      + '<div class="cvc-word" id="cvcWord"></div>'
      + '<div class="les-btns">'
      + '<button class="les-btn primary" onclick="blendCVC()">🔊 拼一拼</button>'
      + '<button class="les-btn" onclick="PH.cvc=null;renderPh()">换一个 ➡</button></div>';
  } else {
    const doneBooks = extraArr('books');
    box.innerHTML = '<div class="ph-note">简单的英语小绘本，点开一句一句读。</div>'
      + '<div class="book-shelf">'
      + PH_BOOKS.map((b,i) => '<button class="book-cover" onclick="openPhBook('+i+')">'
          + '<span class="bk-emoji">'+b.cover+'</span><span class="bk-name">'+b.title+'</span>'
          + '<span class="bk-pages">'+b.pages.length+' 页 · '+(doneBooks.includes('ph'+i)?'✅ 已读':'未读')+'</span></button>').join('')
      + '</div>';
  }
}
function tapPhLetter(L){
  const l = PH_LETTERS.find(x => x.L === L);
  speak(L + '. ' + l.w, 'en-US');
  const arr = extraArr('phonoLetters');
  if (!arr.includes(L)){
    arr.push(L); saveExtra();
    if (arr.length === 26) grantReward(5, null, '学完全部 26 个字母音');
  }
  renderPh();
}
function blendCVC(){
  const c = PH.cvc;
  $('#cvcWord').textContent = c.w;
  speak(c.w.split('').join(', ') + '. ' + c.w, 'en-US');
  const arr = extraArr('cvc');
  if (!arr.includes(c.w)){
    arr.push(c.w); saveExtra();
    grantReward(1, null, '拼出新单词 ' + c.w);
  }
}
function openPhBook(i){
  PH.book = PH_BOOKS[i];
  PH.page = 0;
  PH.bookKey = 'ph' + i;
  renderPhBook();
}
function renderPhBook(){
  const b = PH.book, p = b.pages[PH.page];
  $('#phBody').innerHTML =
    '<div class="book-page">'
    + '<div class="b-idx">'+b.title+' · 第 '+(PH.page+1)+'/'+b.pages.length+' 页</div>'
    + '<div class="b-emoji">'+p.e+'</div>'
    + '<div class="b-text">'+p.t+'</div>'
    + '<div class="book-ctl"><button class="les-btn" onclick="speak(\''+p.t+'\',\'en-US\')">🔊 听一听</button>'
    + (PH.page < b.pages.length-1
        ? '<button class="les-btn primary" onclick="phNextPage()">下一页 ➡</button>'
        : '<button class="les-btn primary" onclick="phFinishBook()">读完啦 🎉</button>')
    + '</div></div>';
  speak(p.t, 'en-US');
}
function phNextPage(){ PH.page++; renderPhBook(); }
function phFinishBook(){
  const arr = extraArr('books');
  if (!arr.includes(PH.bookKey)){
    arr.push(PH.bookKey); saveExtra();
    grantReward(3, null, '读完绘本《'+PH.book.title+'》');
  }
  PH.book = null;
  PH.tab = 'books';
  renderPh();
}

/* ---------- 数学小课堂：凑十法 / 破十法 ---------- */
const LES = { type:null, step:0, steps:[], quiz:null };
function openLessonHome(){
  $('#lessonHome').style.display = 'block';
  $('#lessonPlay').style.display = 'none';
  showScreen('lesson');
}
function startLesson(type){
  LES.type = type; LES.step = 0; LES.quiz = null;
  buildLesson();
  $('#lessonHome').style.display = 'none';
  $('#lessonPlay').style.display = 'block';
  renderLesson();
  showScreen('lesson');
}
function rowOf(n, emoji, moved){
  let s = '';
  for (let i=0;i<n;i++) s += '<span'+(i < (moved||0) ? ' class="moved"' : '')+'>'+emoji+'</span>';
  return '<div class="les-group">'+s+'</div>';
}
function generateLessonQuiz(type){
  if (type === 'ten'){
    const a = [9,8,7][Math.floor(Math.random()*3)];
    const b = Math.min(9, 10 - a + 1 + Math.floor(Math.random()*(a-1)));
    return {a:a, b:b, ans:a+b};
  }
  const a = 11 + Math.floor(Math.random()*8);
  const b = Math.random() < .5 ? 9 : 8;
  return {a:a, b:b, ans:a-b};
}
function buildLesson(){
  const quiz = generateLessonQuiz(LES.type);
  if (LES.type === 'ten'){
    const a = quiz.a, b = quiz.b;
    const mv = 10 - a, rem = b - mv, sum = a + b;
    LES.steps = [
      { text:'看：'+a+' 个苹果，再加 '+b+' 个橘子', speech:'我们先看大数'+a+'，再加上'+b+'。',
        vis: rowOf(a,'🍎') + '<div class="les-op">+</div>' + rowOf(b,'🍊') },
      { text:'从 '+b+' 里拿 '+mv+' 个，给 '+a+' 凑成 10', speech:'从'+b+'里面拿出'+mv+'个，给'+a+'凑成十。',
        vis: rowOf(a,'🍎') + rowOf(mv,'🍑') + '<div class="les-op">凑成 10 啦！</div>' + rowOf(rem,'🍊') },
      { text:'10 加剩下的 '+rem+'，就是 '+sum, speech:'十加剩下的'+rem+'，等于'+sum+'。',
        vis: '<div class="les-eq">10 + '+rem+' = '+sum+'</div>' },
      { text:'所以 '+a+' + '+b+' = '+sum+'，你学会了吗？', speech: a+'加'+b+'等于'+sum+'，你学会了吗？',
        vis:'<div class="les-eq">'+a+' + '+b+' = '+sum+'</div>' }
    ];
  } else {
    const a = quiz.a, b = quiz.b;
    const ones = a - 10, left = 10 - b, ans = a - b;
    LES.steps = [
      { text:'有 '+a+' 个苹果，要拿走 '+b+' 个', speech:'有'+a+'个苹果，要拿走'+b+'个。',
        vis: rowOf(a,'🍎') + '<div class="les-op">− '+b+'</div>' },
      { text:'把 '+a+' 拆成 10 和 '+ones, speech:'先把'+a+'拆成十和'+ones+'。',
        vis: rowOf(10,'🍎') + '<div class="les-op">和</div>' + rowOf(ones,'🍊') },
      { text:'先用 10 减 '+b+'，剩 '+left, speech:'先算十减'+b+'，剩'+left+'。',
        vis:'<div class="les-eq">10 − '+b+' = '+left+'</div>' },
      { text:left+' 加剩下的 '+ones+'，等于 '+ans, speech:left+'加剩下的'+ones+'，等于'+ans+'。',
        vis:'<div class="les-eq">'+left+' + '+ones+' = '+ans+'</div>' },
      { text:'所以 '+a+' − '+b+' = '+ans+'，破十法真好用！', speech:a+'减'+b+'等于'+ans+'，破十法真好用！',
        vis:'<div class="les-eq">'+a+' − '+b+' = '+ans+'</div>' }
    ];
  }
  LES.quiz = quiz;
}
function renderLesson(){
  const s = LES.steps[LES.step];
  const isLast = LES.step === LES.steps.length - 1;
  $('#lessonTitle').textContent = (LES.type === 'ten' ? '🧮 凑十法' : '🧮 破十法');
  $('#lessonVisual').innerHTML = s.vis;
  $('#lessonText').textContent = s.text;
  let btns = '';
  if (LES.step > 0) btns += '<button class="les-btn" onclick="lesStep(-1)">⬅ 上一步</button>';
  if (!isLast) btns += '<button class="les-btn primary" onclick="lesStep(1)">下一步 ➡</button>';
  else btns += '<button class="les-btn primary" onclick="showLesQuiz()">你来试一试 ✏️</button>';
  btns += '<button class="les-btn" onclick="startLesson(LES.type)">再讲一题 🔄</button>';
  $('#lessonBtns').innerHTML = btns;
  speak(s.speech, 'zh-CN');
}
function lesStep(n){ LES.step += n; renderLesson(); }
function showLesQuiz(){
  const q = LES.quiz;
  const set = new Set([q.ans]);
  while (set.size < 4) set.add(Math.max(1, q.ans + (Math.random()<.5?1:-1)*(1+Math.floor(Math.random()*3))));
  const opts = shuffle([...set]);
  LES.reviewQuestion = lessonReviewQuestion(LES.type, q, opts);
  $('#lessonTitle').textContent = '✏️ 你来试一试';
  $('#lessonVisual').innerHTML = '<div class="les-eq">'+q.a+' '+(LES.type==='ten'?'+':'−')+' '+q.b+' = ?</div>';
  $('#lessonText').textContent = '用刚才学的方法算一算吧！';
  $('#lessonBtns').innerHTML = opts.map(v =>
    '<button class="les-btn primary" onclick="answerLesQuiz('+v+')">'+v+'</button>').join('')
    + '<button class="les-btn" onclick="openMathTools(\'count\',\'lesson\')">🍎 摆苹果试试</button>'
    + '<button class="les-btn" onclick="openMathTools(\'line\',\'lesson\')">📏 用数轴看看</button>';
  speak('用刚才学的方法算一算', 'zh-CN');
}
function answerLesQuiz(v){
  const ok = v === LES.quiz.ans;
  track('lesson', ok);
  if (ok){
    $('#lessonBtns').querySelectorAll('button').forEach(button => { button.disabled = true; });
    showFeedback(true);
    grantReward(2, null, '小课堂练习全对');
    setTimeout(() => startLesson(LES.type), 1400);
  } else {
    recordWrong('math', 'lesson-' + LES.type, LES.reviewQuestion, String(v));
    const selected = Array.from($('#lessonBtns').querySelectorAll('button'))
      .find(button => Number(button.textContent) === v);
    if (selected){
      selected.disabled = true;
      selected.classList.add('wrong');
    }
    showFeedback(false, loseStar('lesson') ? '答错了，扣除 1 颗星星' : undefined);
  }
}

/* ---------- 绘本跟读 ---------- */
const CN_BOOKS = [
  {title:'太阳公公', cover:'☀️', theme:'自然观察', parentTip:'和孩子一起找找，太阳照到了谁；也可以说说阳光照在身上是什么感觉。', picturePage:2, picturePrompt:'看看图，小花在做什么？', questions:[
    {prompt:'太阳公公给谁带来了温暖？', options:['小鸟','小鱼','小猫'], answer:0, hint:'回头看看小鸟那一页。'}
  ], sequence:[0,1,3], pages:[
    {e:'🌅', t:'太阳公公起床了。'},
    {e:'⛰️', t:'他慢慢地爬上了山顶。'},
    {e:'🌸', t:'他给小花照亮。'},
    {e:'🐦', t:'他给小鸟温暖。'},
    {e:'🌞', t:'大家说：谢谢你，太阳公公！'}
  ]},
  {title:'小鸭子学游泳', cover:'🦆', theme:'勇敢尝试', parentTip:'和孩子聊聊：遇到新事情有点害怕时，可以请谁陪伴？', picturePage:2, picturePrompt:'看看图，小鸭子正在做什么？', questions:[
    {prompt:'谁鼓励小鸭子下水试试？', options:['妈妈','小猫','小鸟'], answer:0, hint:'想想小鸭子下水前，谁和她说了话。'}
  ], sequence:[0,2,4], pages:[
    {e:'🏞️', t:'小鸭子来到河边。'},
    {e:'🦆💬', t:'妈妈说：别怕，下水试试。'},
    {e:'💦', t:'小鸭子扑通跳进水里。'},
    {e:'🏊', t:'她越游越快。'},
    {e:'🦆🎉', t:'她开心地说：我会游泳啦！'}
  ]},
  {title:'大象的鼻子', cover:'🐘', theme:'动物朋友', parentTip:'和孩子说说大象的鼻子能做什么，再想想其他动物的特别本领。', picturePage:2, picturePrompt:'看看图，大象可能要做什么？', questions:[
    {prompt:'大象用鼻子摘了什么？', options:['苹果','帽子','积木'], answer:0, hint:'看看大象摘果子的那一页。'}
  ], sequence:[1,2,3], pages:[
    {e:'🐘', t:'大象的鼻子长长的。'},
    {e:'🚿', t:'他用鼻子喝水。'},
    {e:'🍎', t:'他用鼻子摘果子。'},
    {e:'🛁', t:'他还给朋友洗洗澡。'},
    {e:'🐘❤️', t:'大家都喜欢大象的鼻子。'}
  ]},
  {title:'下雨了', cover:'🌧️', theme:'自然观察', parentTip:'和孩子一起观察雨前、雨中和雨后的变化，听听孩子自己的发现。', picturePage:2, picturePrompt:'看看图，小蚂蚁躲在哪里？', questions:[
    {prompt:'下雨时，小蚂蚁躲在哪里？', options:['蘑菇下','树洞里','屋子里'], answer:0, hint:'想想那把像伞的蘑菇。'},
    {prompt:'雨停后，天空出现了什么？', options:['彩虹','雪花','星星'], answer:0, hint:'看看故事的最后一页。'}
  ], sequence:[0,1,4], pages:[
    {e:'☁️', t:'天空飘来了乌云。'},
    {e:'🌧️', t:'哗啦啦，下雨了。'},
    {e:'🍄', t:'小蚂蚁躲在蘑菇伞下。'},
    {e:'🐸', t:'小青蛙在雨里唱歌。'},
    {e:'🌈', t:'雨停了，彩虹出来了！'}
  ]},
  {title:'小兔的红围巾', cover:'🧣', theme:'温暖相伴', parentTip:'问问孩子，小兔和小熊是怎么互相照顾的，也欢迎孩子分享自己的想法。', picturePage:3, picturePrompt:'看看图，小兔和小熊在做什么？', questions:[
    {prompt:'小熊给小兔带来了什么？', options:['落下的围巾','一把伞','一本书'], answer:0, hint:'想想小兔出门时忘记了什么。'}
  ], sequence:[0,2,4], pages:[
    {e:'🐰🧣', t:'小兔有一条红围巾。'},
    {e:'🐰🚪', t:'她出门玩，忘记带围巾。'},
    {e:'🧸🧣', t:'小熊捡起围巾，追了上来。'},
    {e:'🐰🧸', t:'小兔说谢谢，请小熊一起玩。'},
    {e:'🐰🧣🧸', t:'两个朋友暖暖和和地回家了。'}
  ]},
  {title:'种子醒来了', cover:'🌱', theme:'自然观察', parentTip:'如果方便，可以和孩子用杯子种一颗豆子，慢慢观察变化。', picturePage:2, picturePrompt:'看看图，种子发生了什么变化？', questions:[
    {prompt:'小朋友给种子浇了什么？', options:['水','牛奶','果汁'], answer:0, hint:'想想植物平时需要什么。'}
  ], sequence:[0,1,2], pages:[
    {e:'🫘🪴', t:'一颗小种子住进泥土里。'},
    {e:'🫗💧', t:'小朋友给它浇了水。'},
    {e:'🌱', t:'过了几天，小芽钻出了土。'},
    {e:'☀️🌱', t:'阳光照着它，小芽慢慢长高。'},
    {e:'🌿😊', t:'小朋友每天来看它，开心极了。'}
  ]},
  {title:'小猫找球', cover:'🧶', theme:'动手动脑', parentTip:'邀请孩子边看边说小猫在哪里找过球，也可以一起玩藏东西的游戏。', picturePage:3, picturePrompt:'看看图，小猫在哪里发现了球？', questions:[
    {prompt:'小猫最后在哪里找到了球？', options:['椅子下面','桌子上面','门外'], answer:0, hint:'回头看看椅子那一页。'}
  ], sequence:[0,2,3], pages:[
    {e:'🐱🧶', t:'小猫的毛线球滚走了。'},
    {e:'🐱📦', t:'小猫看看箱子里，没有球。'},
    {e:'🐱🛏️', t:'她又看看床边，还是没有。'},
    {e:'🪑🧶', t:'咦，球躲在椅子下面！'},
    {e:'🐱🧶🎉', t:'小猫找到球，又开心地玩起来。'}
  ]},
  {title:'一起搭座桥', cover:'🌉', theme:'温暖相伴', parentTip:'和孩子聊聊两个朋友怎样一起解决问题，鼓励孩子用自己的话表达。', picturePage:2, picturePrompt:'看看图，两个朋友怎样搭桥？', questions:[
    {prompt:'小兔和小熊用什么搭了桥？', options:['积木','树叶','围巾'], answer:0, hint:'看看他们一起搬来的东西。'}
  ], sequence:[0,2,4], pages:[
    {e:'🐰🧸', t:'小兔和小熊想让玩具车过小河。'},
    {e:'🚗〰️', t:'小河挡住了车的路。'},
    {e:'🐰🧸🧱', t:'他们一起搬来积木搭了一座桥。'},
    {e:'🚗🌉', t:'小车慢慢开上桥。'},
    {e:'🚗🎉', t:'小车过河啦，两个朋友笑了。'}
  ]}
];
const RB = { book:null, key:'', page:0, rec:null, blobUrl:null, recording:false, recordingPending:false, recordingToken:0, activity:null };
function openBooks(){
  stopRec(true);
  RB.activity = null;
  const done = extraArr('books');
  const themes = [...new Set(CN_BOOKS.map(book => book.theme))];
  $('#bookShelf').innerHTML = themes.map(theme => '<section class="book-theme"><h2>'+escapeText(theme)+'</h2><div class="book-shelf">'
    + CN_BOOKS.map((b,i) => b.theme === theme ? '<button class="book-cover" onclick="openCnBook('+i+')">'
        + '<span class="bk-emoji">'+b.cover+'</span><span class="bk-name">'+b.title+'</span>'
        + '<span class="bk-pages">'+b.pages.length+' 页 · 跟读</span>'
        + (done.includes('cn'+i) ? '<span class="bk-done">✅ 已读完</span>' : '')
        + '</button>' : '').join('')
    + '</div></section>').join('')
    + '<p class="ph-note">每页可以听一听或录音跟读；读完可以和家长一起聊聊，互动可跳过。</p>';
  $('#bookShelf').style.display = 'block';
  $('#bookReader').style.display = 'none';
  showScreen('books');
}
function openCnBook(i){
  if (!Number.isInteger(i) || !CN_BOOKS[i]) throw new Error('Unknown picture book: ' + i);
  stopRec(true);
  RB.book = CN_BOOKS[i]; RB.key = 'cn'+i; RB.page = 0; RB.activity = null;
  $('#bookShelf').style.display = 'none';
  $('#bookReader').style.display = 'block';
  renderBookPage();
}
function renderBookPage(readAloud = true){
  const b = RB.book, p = b.pages[RB.page];
  $('#bookReader').innerHTML =
    '<div class="book-page">'
    + '<button class="hanzi-class-back" onclick="openBooks()">← 返回书架</button>'
    + '<div class="b-idx">'+escapeText(b.title)+' · 第 '+(RB.page+1)+'/'+b.pages.length+' 页</div>'
    + '<div class="b-emoji">'+escapeText(p.e)+'</div>'
    + '<div class="b-text">'+escapeText(p.t)+'</div>'
    + '<p class="book-parent-tip"><b>🌱 亲子共读：</b>'+escapeText(b.parentTip)+'</p>'
    + '<div class="book-ctl">'
    + '<button class="les-btn" id="bookListen" '+(RB.recording || RB.recordingPending ? 'disabled' : '')+'>🔊 听一听</button>'
    + '<button class="les-btn'+(RB.recording?' primary':'')+'" id="recBtn" onclick="toggleRec()" '+(RB.recordingPending?'disabled':'')+'>'
    + (RB.recordingPending ? '正在打开麦克风…' : (RB.recording ? '<span class="rec-dot"></span>停止' : '🎤 我来读')) + '</button>'
    + (RB.blobUrl ? '<button class="les-btn" onclick="document.getElementById(\'myAudio\').play()">▶️ 听我的</button>' : '')
    + '</div>'
    + (RB.blobUrl ? '<audio id="myAudio" src="'+RB.blobUrl+'" style="width:100%;margin-top:10px;"></audio>' : '')
    + '<button class="book-activity-entry" onclick="openBookActivity()">💬 和家长一起聊聊（可跳过）</button>'
    + '<div class="book-nav">'
    + (RB.page > 0 ? '<button class="les-btn" onclick="bookPage(-1)">⬅ 上一页</button>' : '<span></span>')
    + (RB.page < b.pages.length-1
        ? '<button class="les-btn primary" onclick="bookPage(1)">下一页 ➡</button>'
        : '<button class="les-btn primary" onclick="finishCnBook()">读完啦 🎉</button>')
    + '</div></div>';
  $('#bookListen').onclick = () => speak(p.t, 'zh-CN');
  if (readAloud) speak(p.t, 'zh-CN');
}
function openBookActivity(){
  stopRec(true);
  RB.activity = {answers:[], order:[], orderMessage:''};
  renderBookActivity();
}
function renderBookActivity(){
  const book = RB.book, activity = RB.activity;
  const picture = book.pages[book.picturePage];
  const options = [book.sequence[1], book.sequence[2], book.sequence[0]];
  const remaining = options.filter(index => !activity.order.includes(index));
  $('#bookReader').innerHTML = '<div class="book-page book-activity">'
    + '<button class="hanzi-class-back" onclick="returnToBookPage()">← 返回故事</button>'
    + '<h2>💬 和家长一起聊聊</h2>'
    + '<p class="book-activity-note">可以一起说，不必记录答案；不想玩时随时返回故事。</p>'
    + '<p class="book-parent-tip"><b>🌱 亲子共读：</b>'+escapeText(book.parentTip)+'</p>'
    + '<section class="book-activity-section"><h3>🖼️ 看图说一句</h3><div class="book-picture">'+escapeText(picture.e)+'</div>'
    + '<p>'+escapeText(book.picturePrompt)+'</p><p class="book-activity-note">说给家长听，说出自己的想法就好。</p></section>'
    + book.questions.map((question,index) => '<section class="book-activity-section"><h3>🤔 想一想 '+(index+1)+'</h3><p>'+escapeText(question.prompt)+'</p>'
      + '<div class="book-choice-list">'+question.options.map((option,optionIndex) => '<button class="les-btn" data-book-question="'+index+'" data-book-option="'+optionIndex+'">'+escapeText(option)+'</button>').join('')+'</div>'
      + '<p class="book-activity-feedback" aria-live="polite">'+escapeText(activity.answers[index] || '')+'</p></section>').join('')
    + '<section class="book-activity-section"><h3>🔢 故事顺序排一排</h3><p>先后点选三张故事卡片，排出故事发生的顺序。</p>'
    + '<div class="book-order-selected" aria-live="polite">'+(activity.order.length ? activity.order.map((index,i) =>
      '<span>'+(i+1)+'. '+escapeText(book.pages[index].e)+' '+escapeText(book.pages[index].t)+'</span>').join('') : '还没有选择卡片')+'</div>'
    + '<div class="book-order-options">'+remaining.map(index => '<button class="book-order-card" data-book-page="'+index+'">'
      + '<span>'+escapeText(book.pages[index].e)+'</span>'+escapeText(book.pages[index].t)+'</button>').join('')+'</div>'
    + '<p class="book-activity-feedback" aria-live="polite">'+escapeText(activity.orderMessage)+'</p>'
    + '<button class="les-btn" id="bookOrderReset">重新排列</button></section>'
    + '<button class="les-btn primary" onclick="returnToBookPage()">返回故事</button></div>';
  $('#bookReader').querySelectorAll('[data-book-question]').forEach(button => {
    button.onclick = () => {
      const index = Number(button.dataset.bookQuestion);
      const question = book.questions[index];
      activity.answers[index] = Number(button.dataset.bookOption) === question.answer ? '答对啦！一起说说你是怎么发现的。' : '再想一想：'+question.hint;
      button.closest('.book-activity-section').querySelector('.book-activity-feedback').textContent = activity.answers[index];
    };
  });
  $('#bookReader').querySelectorAll('[data-book-page]').forEach(button => {
    button.onclick = () => {
      activity.order.push(Number(button.dataset.bookPage));
      if (activity.order.length === book.sequence.length){
        activity.orderMessage = activity.order.every((index,i) => index === book.sequence[i])
          ? '排对啦！一起讲一讲这个故事吧。' : '顺序还不太一样，可以回看故事，再重新排列。';
      }
      renderBookActivity();
    };
  });
  $('#bookOrderReset').onclick = () => { activity.order = []; activity.orderMessage = ''; renderBookActivity(); };
}
function returnToBookPage(){
  RB.activity = null;
  renderBookPage();
}
function bookPage(n){
  stopRec(true);
  RB.page += n;
  renderBookPage();
}
function finishCnBook(){
  const arr = extraArr('books');
  if (!arr.includes(RB.key)){
    arr.push(RB.key); saveExtra();
    grantReward(3, null, '读完绘本《'+RB.book.title+'》');
  }
  openBooks();
}
async function toggleRec(){
  if (RB.recordingPending) return;
  if (RB.recording){ stopRec(false); return; }
  const token = ++RB.recordingToken;
  RB.recordingPending = true;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  renderBookPage(false);
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio:true });
    if (token !== RB.recordingToken){ stream.getTracks().forEach(t => t.stop()); return; }
    const chunks = [];
    const recorder = new MediaRecorder(stream);
    RB.rec = recorder;
    recorder.ondataavailable = e => chunks.push(e.data);
    recorder.onerror = event => {
      stream.getTracks().forEach(t => t.stop());
      if (token !== RB.recordingToken) return;
      RB.recordingToken++;
      RB.rec = null;
      RB.recording = false;
      console.error('绘本录音失败', event.error);
      renderBookPage(false);
      toast('录音失败，请检查麦克风后重试');
    };
    recorder.onstop = () => {
      stream.getTracks().forEach(t => t.stop());
      if (token !== RB.recordingToken) return;
      if (RB.blobUrl) URL.revokeObjectURL(RB.blobUrl);
      RB.blobUrl = URL.createObjectURL(new Blob(chunks, {type:recorder.mimeType}));
      RB.rec = null;
      RB.recording = false;
      renderBookPage(false);
    };
    recorder.start();
    RB.recordingPending = false;
    RB.recording = true;
    renderBookPage(false);
    toast('🎤 正在录音，读完这一页再点停止');
  } catch(e){
    if (stream) stream.getTracks().forEach(t => t.stop());
    if (token !== RB.recordingToken) return;
    RB.rec = null;
    RB.recordingPending = false;
    renderBookPage(false);
    console.error('绘本录音失败', e);
    toast('无法使用麦克风，请检查权限');
  }
}
function stopRec(silent){
  if (silent) RB.recordingToken++;
  if (RB.rec && RB.rec.state === 'recording'){
    RB.rec.stop();
  }
  RB.recording = false;
  RB.recordingPending = false;
  if (silent && RB.blobUrl){ URL.revokeObjectURL(RB.blobUrl); RB.blobUrl = null; }
  if (silent) RB.rec = null;
}

/* ---------- 科学实验 ---------- */
const LABS = [
  {id:'rainbow', icon:'🍬', name:'彩虹糖彩虹', mats:['彩虹糖一包','白盘子','温水'], steps:[
    '把彩虹糖在盘子边缘摆成一个圆圈','沿着盘子中间慢慢倒入温水','安静等一等，不要碰盘子','糖衣的颜色会向中间流动，变成彩虹！'],
   principle:'糖衣上的色素遇到水会溶解，水面向中间流动，就形成了彩虹。'},
  {id:'float', icon:'⚓', name:'沉与浮', mats:['一盆水','积木','钥匙','橡皮','水果'], steps:[
    '先把每样东西猜一猜：会沉还是浮？','把它们轻轻放进水里','看一看谁沉谁浮','把结果画在自己的小本子上'],
   principle:'比较重、比较实的东西容易沉；比较轻、里面有空气的东西容易浮。'},
  {id:'bean', icon:'🌱', name:'种豆宝宝', mats:['绿豆几颗','纸巾','透明杯子','水'], steps:[
    '把纸巾打湿，铺进杯子底','把绿豆放在湿纸巾上','每天喷一点水，保持湿润','几天后，豆豆就发芽啦'],
   principle:'种子有了水、空气和合适的温度，就会发芽长大。'},
  {id:'ice', icon:'❄️', name:'冰块化化', mats:['两块冰','两个盘子'], steps:[
    '一块冰放在桌上','另一块冰握在手心里','比一比，哪一块化得快？','想一想：为什么手心里的化得快？'],
   principle:'温度越高，冰化得越快。手心的温度比桌子高，所以冰化得快。'},
  {id:'shadow', icon:'💡', name:'影子变变变', mats:['手电筒','小玩偶','白墙'], steps:[
    '把房间灯关暗一点','用手电筒照亮玩偶','慢慢移动手电筒，看影子的变化','手电筒离得近影子大，离得远影子小'],
   principle:'光被玩偶挡住就形成了影子；手电筒远近变化，影子大小也会变。'},
  {id:'volcano', icon:'🌋', name:'小苏打火山', mats:['小苏打','白醋','小杯子','托盘','红色素'], steps:[
    '在杯子里放两勺小苏打','加几滴红色素，搅一搅','把杯子放在托盘上','慢慢倒入白醋','泡泡涌出来，像火山喷发！'],
   principle:'小苏打和白醋混合，会产生很多二氧化碳气泡，就像火山喷发。', safe:'请在家长陪同下进行，别让泡泡进眼睛。'}
];
let LAB = { lab:null, step:0, mats:{} };
function openLab(){
  const done = extraArr('labs');
  $('#labGrid').innerHTML = '<div class="lab-grid">'
    + LABS.map(l => '<button class="lab-card" onclick="openLabDetail(\''+l.id+'\')">'
        + '<span class="l-icon">'+l.icon+'</span><span class="l-name">'+l.name+'</span>'
        + (done.includes(l.id) ? '<span class="l-done">✅ 做过啦</span>' : '')
        + '</button>').join('')
    + '</div><p class="ph-note">每个实验都有材料清单和步骤，做完点「我做完了」奖励 ⭐。</p>';
  $('#labGrid').style.display = 'block';
  $('#labDetail').style.display = 'none';
  showScreen('lab');
}
function openLabDetail(id){
  LAB.lab = LABS.find(l => l.id === id);
  LAB.step = 1;
  LAB.mats = {};
  $('#labGrid').style.display = 'none';
  $('#labDetail').style.display = 'block';
  renderLabDetail();
}
function renderLabDetail(){
  const l = LAB.lab;
  const done = extraArr('labs').includes(l.id);
  let html = '<div class="card" style="text-align:left;padding:18px;">'
    + '<div style="font-size:20px;font-weight:800;margin-bottom:10px;">'+l.icon+' '+l.name+'</div>'
    + '<div style="font-size:13px;font-weight:700;color:#7a6a50;margin-bottom:8px;">🧺 材料清单（点一点打勾）</div>'
    + l.mats.map((m,i) => '<div class="mat-item'+(LAB.mats[i]?' done':'')+'" onclick="toggleMat('+i+')">'
        + '<span class="cb">'+(LAB.mats[i]?'✅':'⬜')+'</span>'+m+'</div>').join('')
    + '<div style="font-size:13px;font-weight:700;color:#7a6a50;margin:14px 0 8px;">📝 实验步骤</div>';
  for (let i=0;i<LAB.step;i++){
    html += '<div class="lab-step"><span class="sn">'+(i+1)+'</span>'+l.steps[i]+'</div>';
  }
  html += '<div class="les-btns">';
  if (LAB.step < l.steps.length) html += '<button class="les-btn primary" onclick="LAB.step++;renderLabDetail()">下一步 ➡</button>';
  else html += '<button class="les-btn primary" onclick="finishLab()">' + (done ? '再做一次 ✅' : '我做完了 🎉') + '</button>';
  html += '<button class="les-btn" onclick="openLab()">⬅ 返回</button></div>';
  if (LAB.step >= l.steps.length){
    html += '<div class="principle">💡 '+l.principle+'</div>';
    if (l.safe) html += '<div class="safety">⚠️ '+l.safe+'</div>';
  }
  html += '</div>';
  $('#labDetail').innerHTML = html;
}
function toggleMat(i){ LAB.mats[i] = !LAB.mats[i]; renderLabDetail(); }
function finishLab(){
  const arr = extraArr('labs');
  if (!arr.includes(LAB.lab.id)){
    arr.push(LAB.lab.id); saveExtra();
    grantReward(3, null, '完成实验《'+LAB.lab.name+'》');
  }
  openLab();
}

function currentDifficultyLevel(gid){
  const score = stats[gid] || {};
  if ([1,2,3].includes(score.difficulty)) return score.difficulty;
  const attempts = Number.isFinite(score.a) ? Math.max(0, score.a) : 0;
  const correct = Number.isFinite(score.c) ? Math.max(0, Math.min(attempts, score.c)) : 0;
  const accuracy = attempts ? correct / attempts : 0;
  if (attempts >= 5 && accuracy >= .9) return 3;
  if (attempts >= 3 && accuracy >= .75) return 2;
  return 1;
}
function applyQuestionDifficulty(question, gid){
  const level = currentDifficultyLevel(gid);
  if (!question || question.parentJudgment || !Array.isArray(question.options)){
    return question;
  }
  const correct = question.options.filter(option => option.ok === true);
  const wrong = question.options.filter(option => option.ok !== true);
  if (correct.length !== 1 || !wrong.length) return {...question, difficultyLevel:level};
  if (gid === 'compare') return {...question, difficultyLevel:level};
  if (!question.keypad && question.options.length <= 2) return question;

  if (question.keypad){
    const answer = Number(correct[0].label);
    if (!Number.isFinite(answer) || wrong.some(option => !Number.isFinite(Number(option.label)))){
      return {...question, difficultyLevel:level};
    }
    const optionCount = level === 1 ? 3 : (level === 2 ? 5 : question.options.length);
    const distractors = wrong.sort((a,b) => Math.abs(Number(a.label)-answer) - Math.abs(Number(b.label)-answer));
    return {
      ...question,
      difficultyLevel:level,
      options:[correct[0], ...distractors.slice(0, optionCount - 1)]
        .sort((a,b) => Number(a.label) - Number(b.label))
    };
  }

  const optionCount = level === 1 ? 2 : (level === 2 ? 3 : question.options.length);
  return {
    ...question,
    difficultyLevel:level,
    options:shuffle([correct[0], ...shuffle(wrong).slice(0, optionCount - 1)])
  };
}
function difficultyChangeMessage(result){
  if (!result.adjustment) return '';
  const labels = ['基础','进阶','挑战'];
  return result.adjustment === 'up'
    ? '连续答对 3 题，难度提升到'+labels[result.level-1]
    : '先回到'+labels[result.level-1]+'难度巩固一下';
}
function track(gid, ok, adjustDifficulty){
  const s = stats[gid] || {a:0,c:0};
  const levelBefore = currentDifficultyLevel(gid);
  s.a = (Number.isFinite(s.a) ? Math.max(0, s.a) : 0) + 1;
  s.c = (Number.isFinite(s.c) ? Math.max(0, s.c) : 0) + (ok ? 1 : 0);
  s.difficulty = levelBefore;
  s.correctStreak = Number.isFinite(s.correctStreak) ? Math.max(0, s.correctStreak) : 0;
  s.wrongStreak = Number.isFinite(s.wrongStreak) ? Math.max(0, s.wrongStreak) : 0;
  let adjustment = '';
  if (adjustDifficulty !== false){
    if (ok){
      s.correctStreak++;
      s.wrongStreak = 0;
      if (s.correctStreak >= 3){
        if (s.difficulty < 3){
          s.difficulty++;
          adjustment = 'up';
        }
        s.correctStreak = 0;
      }
    } else {
      s.wrongStreak++;
      s.correctStreak = 0;
      if (s.wrongStreak >= 2){
        if (s.difficulty > 1){
          s.difficulty--;
          adjustment = 'down';
        }
        s.wrongStreak = 0;
      }
    }
  }
  stats[gid] = s; saveStats();
  return {level:s.difficulty, adjustment};
}
function resetAll(){
  if (!confirm('确定清空「' + P.name + '」的所有星星、练习和错题复习记录吗？')) return;
  const profileId = P.id;
  stars = {}; stats = {}; badges = {}; checkins = [];
  spent = 0; starLog = {}; daily = null; redeems = []; levelSeen = 1; EXTRA = {};
  dressupPreview = {};
  dressupSelectedId = null;
  reviewEntries = []; reviewsAvailable = true;
  saveStars(); saveStats(); saveBadges(); saveCheckins();
  saveSpent(); saveStarLog(); saveDaily(); saveRedeems(); saveLevel(); saveExtra();
  startStudyTimer();
  const reviewsSaved = saveReviews();
  if (window.indexedDB){
    deleteProfileRecordFromDatabase(profileId).catch(error => {
      console.error('清除本机数据库中的学习记录失败', error);
      toast('应用记录已清空，但本机数据库中的快照未能清除');
    });
  }
  updateHUD();
  const active = document.querySelector('.screen.active');
  if (active){
    const id = active.id;
    if (id === 'scr-home') renderHome();
    if (id === 'scr-learn') renderLearnHome();
    if (id === 'scr-my') renderMyHome();
    if (id === 'scr-parent-center') renderParentCenter();
    if (id === 'scr-subject') renderSubject(CUR.subject);
    if (id === 'scr-report') renderReport();
    if (id === 'scr-review') renderReviews();
  }
  const recordSaveStatus = $('#saveRecordStatus');
  if (recordSaveStatus) recordSaveStatus.textContent = '';
  if (reviewsSaved) toast('已清空');
}
let toastTimer = null;
function toast(msg){
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

/* ================= 页面切换 ================= */
const CUR = { subject:'chinese', game:'py' };
let nextTimer = null;
const GAME_ROUND_QUESTION_COUNT = 10;
let gameRoundAnswered = 0;
let questionFeedbackTimer = null;
let reviewSession = null;
let hanziClassState = null;
let pinyinCourseState = null;
let subjectReturnTab = 'home';

function showScreen(name){
  if (name !== 'shop'){
    if (Object.keys(dressupPreview).length) dressupPreview = {};
    dressupSelectedId = null;
  }
  if (name !== 'books' && $('#scr-books').classList.contains('active')) stopRec(true);
  if (name !== 'game' && nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  if (name !== 'game' && !(name === 'math-tools' && mathToolReturn === 'game')) reviewSession = null;
  $$('.screen').forEach(s => s.classList.remove('active'));
  $('#scr-' + name).classList.add('active');
  const nav = $('#bottomNav');
  if (nav){
    const activeTab = ['home','learn','review','my'].includes(name) ? name : '';
    nav.hidden = !activeTab;
    nav.querySelectorAll('[data-main-tab]').forEach(button => {
      if (button.dataset.mainTab === activeTab){
        button.classList.add('active');
        button.setAttribute('aria-current','page');
      } else {
        button.classList.remove('active');
        button.removeAttribute('aria-current');
      }
    });
  }
  window.scrollTo(0,0);
}

/* ================= 工具 ================= */
function pick(arr, n, exclude){
  const pool = arr.filter(x => !exclude || !exclude.includes(x));
  const res = [];
  while (res.length < n && pool.length){
    const i = Math.floor(Math.random()*pool.length);
    res.push(pool.splice(i,1)[0]);
  }
  return res;
}
function shuffle(a){
  const r = a.slice();
  for (let i = r.length-1; i > 0; i--){
    const j = Math.floor(Math.random()*(i+1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/* ================= 题库 ================= */
const SENT_BANK = [
  {s:'小鸟在___飞。', o:['天上','水里','地下'], a:0},
  {s:'鱼儿在___游。', o:['水里','树上','天上'], a:0},
  {s:'小狗用___看东西。', o:['眼睛','耳朵','鼻子'], a:0},
  {s:'下雨天要带___。', o:['雨伞','泳圈','墨镜'], a:0},
  {s:'我们用___听声音。', o:['耳朵','眼睛','鼻子'], a:0},
  {s:'冬天很___，要穿棉袄。', o:['冷','热','暖和'], a:0},
  {s:'红苹果的颜色是___。', o:['红色','蓝色','黑色'], a:0},
  {s:'妈妈在___做饭。', o:['厨房','卧室','厕所'], a:0},
  {s:'天空晴朗，阳光___。', o:['明媚','湿透','结冰'], a:0},
  {s:'小明用___写字。', o:['铅笔','杯子','枕头'], a:0},
  {s:'小朋友用___刷牙。', o:['牙刷','毛巾','袜子'], a:0},
  {s:'晴朗的夜晚，天上可以看到___。', o:['星星','彩虹','太阳'], a:0},
  {s:'口渴了，我喝一杯___。', o:['水','沙子','石头'], a:0},
  {s:'小猫用___抓住毛线球。', o:['爪子','翅膀','鱼鳍'], a:0},
  {s:'我用___擦干净湿手。', o:['毛巾','积木','树叶'], a:0},
  {s:'看书的时候，我轻轻翻开___。', o:['书页','鞋子','锅盖'], a:0},
  {s:'过马路时，要看___。', o:['红绿灯','电视','冰箱'], a:0},
  {s:'天黑了，房间里可以打开___。', o:['灯','水龙头','窗帘'], a:0},
  {s:'小朋友坐在___上吃饭。', o:['椅子','铅笔','书包'], a:0},
  {s:'小鸟用___在天空飞。', o:['翅膀','鱼鳍','车轮'], a:0},
  {s:'洗完手，要关好___。', o:['水龙头','抽屉','书本'], a:0},
  {s:'小树的叶子长在___上。', o:['树枝','石头','水杯'], a:0},
  {s:'妈妈把米饭放进___里。', o:['碗','帽子','手套'], a:0},
  {s:'我们用___闻花香。', o:['鼻子','耳朵','眼睛'], a:0},
  {s:'要下雨了，出门可以穿___。', o:['雨衣','睡衣','围裙'], a:0},
  {s:'冬天手冷，可以戴___。', o:['手套','凉鞋','泳镜'], a:0},
  {s:'我用___给花浇水。', o:['水壶','枕头','书包'], a:0},
  {s:'小鱼用___在水里游。', o:['鱼鳍','车轮','翅膀'], a:0},
  {s:'要画一条直线，可以用___。', o:['尺子','毛巾','杯子'], a:0},
  {s:'我们用___走路。', o:['脚','耳朵','头发'], a:0},
  {s:'晚上睡觉前，我和家人说___。', o:['晚安','早上好','谢谢款待'], a:0},
  {s:'东西掉在地上，我把它___。', o:['捡起来','扔出去','藏起来'], a:0},
  {s:'小朋友在纸上画了一个___。', o:['圆圈','声音','香味'], a:0},
  {s:'衣服脏了，需要把它___。', o:['洗干净','吃掉','种起来'], a:0},
  {s:'听故事时，我们安静地用___听。', o:['耳朵','鼻子','手指'], a:0},
  {s:'小船在___上漂。', o:['水面','天上','树枝'], a:0},
  {s:'下雪时，雪花从___飘落。', o:['天空','地底','水杯'], a:0},
  {s:'看完书，我把书放回___。', o:['书架','饭碗','鞋子'], a:0},
  {s:'小朋友用___剪纸。', o:['剪刀','勺子','帽子'], a:0},
  {s:'小树生长需要水和___。', o:['阳光','玩具','袜子'], a:0},
  {s:'饭前要先___。', o:['洗手','睡觉','穿雨衣'], a:0},
  {s:'妈妈给我讲了一个___。', o:['故事','桌子','苹果'], a:0}
];
const MEASURE_BANK = [
  {e:'🐮', n:'牛', m:'头'}, {e:'🐟', n:'鱼', m:'条'}, {e:'🐦', n:'鸟', m:'只'},
  {e:'🌸', n:'花', m:'朵'}, {e:'📖', n:'书', m:'本'}, {e:'🚗', n:'车', m:'辆'},
  {e:'🥛', n:'牛奶', m:'杯'}, {e:'👕', n:'衣服', m:'件'}, {e:'🐴', n:'马', m:'匹'},
  {e:'🌳', n:'树', m:'棵'}, {e:'☂️', n:'雨伞', m:'把'}, {e:'🏠', n:'房子', m:'座'},
  {e:'🐘', n:'大象', m:'头'}, {e:'🐈', n:'小猫', m:'只'}, {e:'🐍', n:'小蛇', m:'条'},
  {e:'🌻', n:'向日葵', m:'朵'}, {e:'📗', n:'故事书', m:'本'}, {e:'🚌', n:'公交车', m:'辆'},
  {e:'🌲', n:'松树', m:'棵'}, {e:'✂️', n:'剪刀', m:'把'}, {e:'👗', n:'裙子', m:'件'},
  {e:'⛰️', n:'山', m:'座'}, {e:'🧊', n:'冰块', m:'块'}, {e:'✉️', n:'信', m:'封'},
  {e:'🪑', n:'椅子', m:'把'}, {e:'🛏️', n:'床', m:'张'}, {e:'🧦', n:'袜子', m:'双'}
];
const ANTONYM_BANK = [
  {a:'大', b:'小'}, {a:'多', b:'少'}, {a:'上', b:'下'}, {a:'长', b:'短'},
  {a:'高', b:'矮'}, {a:'来', b:'去'}, {a:'开', b:'关'}, {a:'黑', b:'白'},
  {a:'快', b:'慢'}, {a:'前', b:'后'}, {a:'左', b:'右'}, {a:'哭', b:'笑'},
  {a:'冷', b:'热'}, {a:'早', b:'晚'}, {a:'远', b:'近'}, {a:'胖', b:'瘦'},
  {a:'轻', b:'重'}, {a:'里', b:'外'}, {a:'新', b:'旧'}, {a:'有', b:'无'},
  {a:'进', b:'出'}, {a:'粗', b:'细'}, {a:'高兴', b:'难过'}, {a:'明亮', b:'黑暗'}
];
const PATTERN_BANK = [
  {seq:[2,4,6], a:8}, {seq:[1,3,5], a:7}, {seq:[5,10,15], a:20},
  {seq:[1,2,3], a:4}, {seq:[3,6,9], a:12}, {seq:[4,8,12], a:16},
  {seq:[6,7,8], a:9}, {seq:[2,3,4], a:5}, {seq:[4,5,6], a:7},
  {seq:[7,8,9], a:10}, {seq:[8,9,10], a:11}, {seq:[9,10,11], a:12},
  {seq:[3,5,7], a:9}, {seq:[4,6,8], a:10}, {seq:[6,8,10], a:12},
  {seq:[8,10,12], a:14}, {seq:[10,12,14], a:16}, {seq:[2,5,8], a:11},
  {seq:[4,7,10], a:13}, {seq:[1,4,7], a:10}, {seq:[2,6,10], a:14},
  {seq:[5,9,13], a:17}, {seq:[15,14,13], a:12}, {seq:[12,11,10], a:9},
  {seq:[10,8,6], a:4}, {seq:[18,16,14], a:12},
  {seq:[10,11,12], a:13}, {seq:[11,12,13], a:14},
  {seq:[12,13,14], a:15}, {seq:[13,14,15], a:16}, {seq:[14,15,16], a:17},
  {seq:[5,7,9], a:11}, {seq:[7,9,11], a:13}, {seq:[9,11,13], a:15},
  {seq:[11,13,15], a:17}, {seq:[12,14,16], a:18},
  {seq:[5,8,11], a:14}, {seq:[7,10,13], a:16},
  {seq:[8,11,14], a:17}, {seq:[9,12,15], a:18},
  {seq:[3,7,11], a:15}, {seq:[6,10,14], a:18}, {seq:[7,11,15], a:19},
  {seq:[20,19,18], a:17}, {seq:[14,13,12], a:11},
  {seq:[11,10,9], a:8}, {seq:[8,7,6], a:5}, {seq:[16,15,14], a:13},
  {seq:[20,18,16], a:14}, {seq:[16,14,12], a:10},
  {seq:[14,12,10], a:8}, {seq:[12,10,8], a:6}
];
const CLOCK_EMOJI = {1:'🕐',2:'🕑',3:'🕒',4:'🕓',5:'🕔',6:'🕕',7:'🕖',8:'🕗',9:'🕘',10:'🕙',11:'🕚',12:'🕛'};
const HALF_CLOCK_EMOJI = {1:'🕜',2:'🕝',3:'🕞',4:'🕟',5:'🕠',6:'🕡',7:'🕢',8:'🕣',9:'🕤',10:'🕥',11:'🕦',12:'🕧'};
const CLOCK_QUESTION_BANK = [
  ...Object.entries(CLOCK_EMOJI).map(([hour, emoji]) => ({
    hour:Number(hour), minute:0, emoji, answer:hour+' 点'
  })),
  ...Object.entries(HALF_CLOCK_EMOJI).map(([hour, emoji]) => ({
    hour:Number(hour), minute:30, emoji, answer:hour+' 点半'
  }))
];
const LIFE_MATH_TASKS = [
  {prompt:'6 个苹果平均分给 2 个小朋友，每人几个？', display:'🍎🍎🍎 🍎🍎🍎', answer:'3 个', options:['2 个','3 个','4 个'], hint:'一人一个轮流分，直到分完。'},
  {prompt:'4 个橘子平均分给 2 个小朋友，每人几个？', display:'🍊🍊 🍊🍊', answer:'2 个', options:['1 个','2 个','3 个'], hint:'一人一个轮流分，看看每人得到几个。'},
  {prompt:'8 个苹果平均分给 2 个小朋友，每人几个？', display:'🍎🍎🍎🍎 🍎🍎🍎🍎', answer:'4 个', options:['3 个','4 个','5 个'], hint:'一人一个轮流分，直到分完。'},
  {prompt:'10 个橘子平均分给 2 个小朋友，每人几个？', display:'🍊🍊🍊🍊🍊 🍊🍊🍊🍊🍊', answer:'5 个', options:['4 个','5 个','6 个'], hint:'一人一个轮流分，直到分完。'},
  {prompt:'小猫有 5 条鱼，小狗有 3 条鱼，谁的多？', display:'🐱 🐟🐟🐟🐟🐟<br>🐶 🐟🐟🐟', answer:'小猫', options:['小猫','小狗','一样多'], hint:'分别数一数，再比较 5 和 3。'},
  {prompt:'小兔有 2 根胡萝卜，小熊有 4 根，谁的多？', display:'🐰 🥕🥕<br>🐻 🥕🥕🥕🥕', answer:'小熊', options:['小兔','小熊','一样多'], hint:'分别数一数，再比较 2 和 4。'},
  {prompt:'小兔有 3 根胡萝卜，小熊有 3 根，谁的多？', display:'🐰 🥕🥕🥕<br>🐻 🥕🥕🥕', answer:'一样多', options:['小兔','小熊','一样多'], hint:'分别数一数，两个都是 3。'},
  {prompt:'小猫有 2 条鱼，小狗有 4 条鱼，谁的多？', display:'🐱 🐟🐟<br>🐶 🐟🐟🐟🐟', answer:'小狗', options:['小猫','小狗','一样多'], hint:'分别数一数，再比较 2 和 4。'},
  {prompt:'钟面上是几点半？', display:'🕞', answer:'3 点半', options:['3 点半','6 点半','3 点整'], hint:'长针指向 6，短针在 3 和 4 之间。'},
  {prompt:'钟面上是几点半？', display:'🕡', answer:'6 点半', options:['6 点半','3 点半','6 点整'], hint:'长针指向 6，短针在 6 和 7 之间。'},
  {prompt:'钟面上是几点半？', display:'🕜', answer:'1 点半', options:['1 点半','2 点半','1 点整'], hint:'长针指向 6，短针在 1 和 2 之间。'},
  {prompt:'钟面上是几点半？', display:'🕟', answer:'4 点半', options:['4 点半','5 点半','4 点整'], hint:'长针指向 6，短针在 4 和 5 之间。'},
  {prompt:'钟面上是几点半？', display:'🕝', answer:'2 点半', options:['2 点半','5 点半','2 点整'], hint:'长针指向 6，短针在 2 和 3 之间。'},
  {prompt:'钟面上是几点半？', display:'🕠', answer:'5 点半', options:['5 点半','6 点半','5 点整'], hint:'长针指向 6，短针在 5 和 6 之间。'},
  {prompt:'钟面上是几点半？', display:'🕢', answer:'7 点半', options:['7 点半','8 点半','7 点整'], hint:'长针指向 6，短针在 7 和 8 之间。'},
  {prompt:'钟面上是几点半？', display:'🕣', answer:'8 点半', options:['8 点半','9 点半','8 点整'], hint:'长针指向 6，短针在 8 和 9 之间。'},
  {prompt:'钟面上是几点半？', display:'🕤', answer:'9 点半', options:['9 点半','10 点半','9 点整'], hint:'长针指向 6，短针在 9 和 10 之间。'},
  {prompt:'钟面上是几点半？', display:'🕥', answer:'10 点半', options:['10 点半','11 点半','10 点整'], hint:'长针指向 6，短针在 10 和 11 之间。'},
  {prompt:'钟面上是几点半？', display:'🕦', answer:'11 点半', options:['11 点半','12 点半','11 点整'], hint:'长针指向 6，短针在 11 和 12 之间。'},
  {prompt:'钟面上是几点半？', display:'🕧', answer:'12 点半', options:['12 点半','1 点半','12 点整'], hint:'长针指向 6，短针在 12 和 1 之间。'},
  {prompt:'篮子里有 3 个苹果，又放进 2 个，现在一共多少个？', display:'🍎🍎🍎 + 🍎🍎', answer:'5 个', options:['4 个','5 个','6 个'], hint:'把原来的 3 个和新放进的 2 个合起来数。'},
  {prompt:'桌上有 8 块饼干，吃掉 3 块，还剩多少块？', display:'🍪🍪🍪🍪🍪🍪🍪🍪 − 🍪🍪🍪', answer:'5 块', options:['4 块','5 块','6 块'], hint:'从 8 块里拿走 3 块，再数一数。'},
  {prompt:'花瓶里有 4 朵花，再插进 3 朵，现在一共多少朵？', display:'🌸🌸🌸🌸 + 🌸🌸🌸', answer:'7 朵', options:['6 朵','7 朵','8 朵'], hint:'把原来的 4 朵和新插入的 3 朵合起来。'},
  {prompt:'有 9 个气球，飞走 2 个，还剩多少个？', display:'🎈🎈🎈🎈🎈🎈🎈🎈🎈 − 🎈🎈', answer:'7 个', options:['6 个','7 个','8 个'], hint:'从 9 个气球里去掉飞走的 2 个。'},
  {prompt:'小明有 6 个贝壳，又捡到 3 个，现在一共多少个？', display:'🐚🐚🐚🐚🐚🐚 + 🐚🐚🐚', answer:'9 个', options:['8 个','9 个','10 个'], hint:'把原来的 6 个和新捡到的 3 个合起来。'},
  {prompt:'盘子里有 10 颗草莓，吃掉 4 颗，还剩多少颗？', display:'🍓🍓🍓🍓🍓🍓🍓🍓🍓🍓 − 🍓🍓🍓🍓', answer:'6 颗', options:['5 颗','6 颗','7 颗'], hint:'从 10 颗草莓里去掉吃掉的 4 颗。'},
  {prompt:'6 个苹果平均分给 3 个小朋友，每人几个？', display:'🍎🍎🍎🍎🍎🍎', answer:'2 个', options:['1 个','2 个','3 个'], hint:'每个小朋友先分 1 个，再轮流分一次。'},
  {prompt:'9 颗葡萄平均分给 3 个小朋友，每人几颗？', display:'🍇🍇🍇🍇🍇🍇🍇🍇🍇', answer:'3 颗', options:['2 颗','3 颗','4 颗'], hint:'一人一颗轮流分，直到分完。'},
  {prompt:'8 块饼干平均分给 4 个小朋友，每人几块？', display:'🍪🍪🍪🍪🍪🍪🍪🍪', answer:'2 块', options:['1 块','2 块','3 块'], hint:'每个小朋友先分 1 块，再轮流分一次。'},
  {prompt:'10 个橘子平均分给 5 个小朋友，每人几个？', display:'🍊🍊🍊🍊🍊🍊🍊🍊🍊🍊', answer:'2 个', options:['1 个','2 个','3 个'], hint:'一人一个轮流分，看看每人分到几个。'}
];
const LETTER_BANK = [
  {L:'A', w:'apple', e:'🍎'}, {L:'B', w:'banana', e:'🍌'}, {L:'C', w:'cat', e:'🐱'},
  {L:'D', w:'dog', e:'🐶'}, {L:'E', w:'elephant', e:'🐘'}, {L:'F', w:'fish', e:'🐟'},
  {L:'G', w:'grapes', e:'🍇'}, {L:'H', w:'hat', e:'🎩'}, {L:'I', w:'ice cream', e:'🍦'},
  {L:'K', w:'kite', e:'🪁'}, {L:'L', w:'lion', e:'🦁'}, {L:'M', w:'moon', e:'🌙'},
  {L:'N', w:'nose', e:'👃'}, {L:'O', w:'orange', e:'🍊'}, {L:'P', w:'panda', e:'🐼'},
  {L:'Q', w:'queen', e:'👑'}, {L:'R', w:'rabbit', e:'🐰'}, {L:'S', w:'sun', e:'☀️'},
  {L:'T', w:'tree', e:'🌳'}, {L:'J', w:'juice', e:'🧃'}, {L:'U', w:'umbrella', e:'☂️'},
  {L:'V', w:'violin', e:'🎻'}, {L:'W', w:'watermelon', e:'🍉'}, {L:'X', w:'xylophone', e:'🎵'},
  {L:'Y', w:'yo-yo', e:'🪀'}, {L:'Z', w:'zebra', e:'🦓'}
];
const CASE_PAIRS = ['Aa','Bb','Cc','Dd','Ee','Ff','Gg','Hh','Ii','Jj','Kk','Ll','Mm','Nn','Oo','Pp','Qq','Rr','Ss','Tt','Uu','Vv','Ww','Xx','Yy','Zz'];
const NUMWORD_BANK = [
  {w:'one', n:1}, {w:'two', n:2}, {w:'three', n:3}, {w:'four', n:4}, {w:'five', n:5},
  {w:'six', n:6}, {w:'seven', n:7}, {w:'eight', n:8}, {w:'nine', n:9}, {w:'ten', n:10}
];
const LISTEN_BANK = [
  {w:'apple', e:'🍎'}, {w:'cat', e:'🐱'}, {w:'dog', e:'🐶'}, {w:'fish', e:'🐟'},
  {w:'bird', e:'🐦'}, {w:'car', e:'🚗'}, {w:'ball', e:'⚽'}, {w:'book', e:'📖'},
  {w:'sun', e:'☀️'}, {w:'moon', e:'🌙'}, {w:'star', e:'⭐'}, {w:'duck', e:'🦆'},
  {w:'frog', e:'🐸'}, {w:'milk', e:'🥛'}, {w:'egg', e:'🥚'}, {w:'banana', e:'🍌'},
  {w:'rabbit', e:'🐰'}, {w:'panda', e:'🐼'}, {w:'tree', e:'🌳'}, {w:'flower', e:'🌸'},
  {w:'rain', e:'🌧️'}, {w:'hat', e:'🎩'}, {w:'boat', e:'⛵'}, {w:'cake', e:'🎂'},
  {w:'grapes', e:'🍇'}, {w:'orange', e:'🍊'}, {w:'turtle', e:'🐢'}, {w:'bee', e:'🐝'}
];
const SORT_BANK = [
  {e:'🐱', n:'小猫', live:true}, {e:'🐶', n:'小狗', live:true}, {e:'🐟', n:'小鱼', live:true},
  {e:'🌳', n:'大树', live:true}, {e:'🌸', n:'花朵', live:true}, {e:'🐦', n:'小鸟', live:true},
  {e:'🦋', n:'蝴蝶', live:true}, {e:'🐢', n:'乌龟', live:true},
  {e:'🚗', n:'汽车', live:false}, {e:'⚽', n:'皮球', live:false}, {e:'📖', n:'图书', live:false},
  {e:'🪑', n:'椅子', live:false}, {e:'🥄', n:'勺子', live:false}, {e:'🪨', n:'石头', live:false},
  {e:'🤖', n:'机器人', live:false}, {e:'✏️', n:'铅笔', live:false},
  {e:'🐰', n:'小兔', live:true}, {e:'🐝', n:'蜜蜂', live:true}, {e:'🐸', n:'青蛙', live:true},
  {e:'🌱', n:'小草', live:true}, {e:'🍄', n:'蘑菇', live:true}, {e:'🐘', n:'大象', live:true},
  {e:'🚌', n:'公交车', live:false}, {e:'🧸', n:'玩具熊', live:false}, {e:'🧱', n:'积木', live:false},
  {e:'🪁', n:'风筝', live:false}, {e:'🥣', n:'碗', live:false}, {e:'🎈', n:'气球', live:false}
];
const WEATHER_BANK = [
  {w:'☀️', n:'晴天', outfit:'🩳 👕 🧢', say:'好热呀，穿短袖戴帽子'},
  {w:'🌧️', n:'雨天', outfit:'🧥 ☂️ 👢', say:'下雨了，穿雨靴带雨伞'},
  {w:'❄️', n:'雪天', outfit:'🧥 🧣 🧤', say:'好冷呀，穿上棉袄围围巾'},
  {w:'💨', n:'大风', outfit:'🧥 👖 🎩', say:'起风了，穿上外套戴帽子'},
  {w:'☀️', q:'太阳很晒，出门保护眼睛可以戴什么？', answer:'遮阳帽', options:['遮阳帽','雨靴','围巾']},
  {w:'🌧️', q:'下雨了，出门防雨可以带什么？', answer:'雨伞', options:['雨伞','太阳镜','扇子']},
  {w:'❄️', q:'下雪很冷，双手保暖可以戴什么？', answer:'手套', options:['手套','凉鞋','泳镜']},
  {w:'💨', q:'风很大，脖子冷可以戴什么？', answer:'围巾', options:['围巾','拖鞋','泳圈']},
  {w:'🌧️', q:'地上有雨水，穿什么走路不容易湿脚？', answer:'雨靴', options:['雨靴','凉鞋','棉拖鞋']},
  {w:'☀️', q:'天气很热，穿哪件衣服更凉快？', answer:'短袖', options:['短袖','棉袄','毛衣']}
];
const SENSES_BANK = [
  {q:'闻一闻花香，用什么？', a:'鼻子', e:'👃'},
  {q:'看一看图画，用什么？', a:'眼睛', e:'👁️'},
  {q:'听一听儿歌，用什么？', a:'耳朵', e:'👂'},
  {q:'尝一尝糖果，用什么？', a:'舌头', e:'👅'},
  {q:'摸一摸柔软的毛巾，用什么？', a:'小手', e:'✋'},
  {q:'听门铃声，用什么？', a:'耳朵', e:'👂'}, {q:'看彩虹，用什么？', a:'眼睛', e:'👁️'},
  {q:'闻橘子的香味，用什么？', a:'鼻子', e:'👃'}, {q:'尝苹果的味道，用什么？', a:'舌头', e:'👅'},
  {q:'摸摸积木的表面，用什么？', a:'小手', e:'✋'}, {q:'听小鸟唱歌，用什么？', a:'耳朵', e:'👂'},
  {q:'看书上的画，用什么？', a:'眼睛', e:'👁️'}, {q:'闻饭菜的香味，用什么？', a:'鼻子', e:'👃'},
  {q:'尝一尝温水的味道，用什么？', a:'舌头', e:'👅'}, {q:'摸摸软软的玩具熊，用什么？', a:'小手', e:'✋'}
];
const HOME_BANK = [
  {e:'🐟', n:'小鱼', h:'水里', he:'🌊'},
  {e:'🐦', n:'小鸟', h:'树上', he:'🌳'},
  {e:'🐒', n:'猴子', h:'树上', he:'🌳'},
  {e:'🐝', n:'蜜蜂', h:'蜂巢', he:'🍯'},
  {e:'🐶', n:'小狗', h:'狗窝', he:'🏠'},
  {e:'🐰', n:'小兔', h:'兔窝', he:'🛖'}, {e:'🐔', n:'小鸡', h:'鸡窝', he:'🐓'},
  {e:'🐷', n:'小猪', h:'猪圈', he:'🐖'}, {e:'🐴', n:'小马', h:'马厩', he:'🐎'},
  {e:'🐜', n:'蚂蚁', h:'蚁巢', he:'🐜'}, {e:'🐌', n:'蜗牛', h:'自己的壳里', he:'🐚'}
];
/* 拼音专项题库 */
const TONE_BANK = [
  {w:'妈', e:'👩', t:1, py:'mā'}, {w:'麻', e:'🧵', t:2, py:'má'},
  {w:'马', e:'🐴', t:3, py:'mǎ'}, {w:'骂', e:'😠', t:4, py:'mà'},
  {w:'汤', e:'🍲', t:1, py:'tāng'}, {w:'糖', e:'🍬', t:2, py:'táng'},
  {w:'躺', e:'🛌', t:3, py:'tǎng'}, {w:'烫', e:'🔥', t:4, py:'tàng'},
  {w:'衣', e:'👕', t:1, py:'yī'}, {w:'姨', e:'👩‍🦰', t:2, py:'yí'},
  {w:'椅', e:'🪑', t:3, py:'yǐ'}, {w:'易', e:'😊', t:4, py:'yì'},
  {w:'书', e:'📖', t:1, py:'shū'}, {w:'熟', e:'🍎', t:2, py:'shú'},
  {w:'鼠', e:'🐭', t:3, py:'shǔ'}, {w:'树', e:'🌳', t:4, py:'shù'},
  {w:'花', e:'🌸', t:1, py:'huā'}, {w:'滑', e:'🛝', t:2, py:'huá'}, {w:'画', e:'🎨', t:4, py:'huà'},
  {w:'天', e:'🌤️', t:1, py:'tiān'}, {w:'田', e:'🌾', t:2, py:'tián'},
  {w:'米', e:'🍚', t:3, py:'mǐ'}, {w:'木', e:'🪵', t:4, py:'mù'},
  {w:'风', e:'💨', t:1, py:'fēng'}, {w:'鱼', e:'🐟', t:2, py:'yú'},
  {w:'雨', e:'🌧️', t:3, py:'yǔ'}, {w:'兔', e:'🐰', t:4, py:'tù'},
  {w:'星', e:'⭐', t:1, py:'xīng'}, {w:'牛', e:'🐄', t:2, py:'niú'},
  {w:'鸟', e:'🐦', t:3, py:'niǎo'}, {w:'月', e:'🌙', t:4, py:'yuè'}
];
const ZT_BANK = [
  {py:'zhi', w:'知', e:'💡', word:'知道'}, {py:'chi', w:'吃', e:'🍜', word:'吃饭'},
  {py:'shi', w:'十', e:'🔟', word:'十'}, {py:'ri', w:'日', e:'☀️', word:'日子'},
  {py:'zi', w:'字', e:'✍️', word:'写字'}, {py:'ci', w:'刺', e:'🌵', word:'刺'},
  {py:'si', w:'四', e:'4️⃣', word:'四'}, {py:'yi', w:'一', e:'1️⃣', word:'一'},
  {py:'wu', w:'五', e:'5️⃣', word:'五'}, {py:'yu', w:'鱼', e:'🐟', word:'鱼'},
  {py:'ye', w:'叶', e:'🍃', word:'叶子'}, {py:'yue', w:'月', e:'🌙', word:'月亮'},
  {py:'yuan', w:'圆', e:'⭕', word:'圆形'}, {py:'yin', w:'音', e:'🎵', word:'音乐'},
  {py:'yun', w:'云', e:'☁️', word:'白云'}, {py:'ying', w:'鹰', e:'🦅', word:'老鹰'}
];
/* AI 口语场景 */
const SPEAK_SCENES = [
  {id:'greet', name:'打招呼', icon:'👋', sub:'Hello! How are you?', qs:[
    {bot:'Hello! I am Foxy. How are you today?', hints:['I am fine!','I am happy!','I am good!'], keys:['fine','good','happy','great'], ok:'That is wonderful!'},
    {bot:'Nice to meet you! What is your name?', hints:['My name is Mimi.','I am Mimi.'], keys:['my name','i am'], ok:'What a lovely name!'},
    {bot:'Do you like ice cream?', hints:['Yes, I do!','No, I do not.'], keys:['yes','no'], ok:'Yum! Me too!'},
    {bot:'OK! See you later! Bye bye!', hints:['Goodbye!','Bye bye!','See you!'], keys:['bye','goodbye','see you'], ok:'Bye bye! You did great!'}
  ]},
  {id:'color', name:'认颜色', icon:'🎨', sub:'red yellow blue', qs:[
    {bot:'Look! What color is the apple?', show:'🍎', hints:['It is red.','Red!'], keys:['red'], ok:'Yes! The apple is red!'},
    {bot:'What color is the banana?', show:'🍌', hints:['It is yellow.','Yellow!'], keys:['yellow'], ok:'Right! A yellow banana!'},
    {bot:'What color is the sky?', show:'🌤️', hints:['It is blue.','Blue!'], keys:['blue'], ok:'Yes! The sky is blue!'},
    {bot:'What color is the grass?', show:'🌱', hints:['It is green.','Green!'], keys:['green'], ok:'Great! Green grass!'}
  ]},
  {id:'animals', name:'小动物', icon:'🐾', sub:'cat dog fish', qs:[
    {bot:'What is this? It says meow meow.', show:'🐱', hints:['It is a cat.','A cat!'], keys:['cat'], ok:'Yes! A cute cat!'},
    {bot:'What is this? It says woof woof.', show:'🐶', hints:['It is a dog.','A dog!'], keys:['dog'], ok:'Yes! A big dog!'},
    {bot:'What is this? It can swim in water.', show:'🐟', hints:['It is a fish.','A fish!'], keys:['fish'], ok:'Right! A little fish!'},
    {bot:'What is this? It has long ears.', show:'🐰', hints:['It is a rabbit.','A rabbit!'], keys:['rabbit','bunny'], ok:'Yes! A hopping rabbit!'}
  ]},
  {id:'numbers', name:'数一数', icon:'🔢', sub:'one two three', qs:[
    {bot:'How many apples? Count them!', show:'🍎🍎🍎', hints:['Three!','It is three.'], keys:['three','3'], ok:'Yes! Three apples!'},
    {bot:'How many stars?', show:'⭐⭐', hints:['Two!','It is two.'], keys:['two','2'], ok:'Right! Two stars!'},
    {bot:'How many ducks?', show:'🦆🦆🦆🦆', hints:['Four!','It is four.'], keys:['four','4'], ok:'Yes! Four ducks!'},
    {bot:'How many balloons?', show:'🎈🎈🎈🎈🎈', hints:['Five!','It is five.'], keys:['five','5'], ok:'Great! Five balloons!'}
  ]}
];

/* ================= 游戏定义 ================= */
const SIMILAR_CHAR_PAIRS = [
  ['捡','脸'], ['未','末'], ['土','士'], ['人','入'], ['日','目'], ['大','太'],
  ['己','已'], ['田','由'], ['木','本'], ['天','夫'], ['鸟','乌'], ['干','千'],
  ['王','玉'], ['白','自'], ['晴','睛'], ['清','情'], ['喝','渴'], ['候','侯']
];
const SIMILAR_CHARACTERS = {};
SIMILAR_CHAR_PAIRS.forEach(([first, second]) => {
  if (!SIMILAR_CHARACTERS[first]) SIMILAR_CHARACTERS[first] = [];
  if (!SIMILAR_CHARACTERS[second]) SIMILAR_CHARACTERS[second] = [];
  SIMILAR_CHARACTERS[first].push(second);
  SIMILAR_CHARACTERS[second].push(first);
});
const GAMES = {
  chinese: [
    {id:'hanzi-shapes', name:'偏旁和形近字', icon:'🧩', sub:'看结构 · 找不同', gen(){
      const item = window.HANZI_MINI_GAMES[Math.floor(Math.random() * window.HANZI_MINI_GAMES.length)];
      return {prompt:item.prompt, display:'',
        hintSteps:[item.hint], explanation:item.hint,
        options:shuffle(item.options.map(label => ({label, ok:label === item.answer})))};
    }},
    {id:'py', name:'汉字认读', icon:'🔤', sub:'家长判断是否认识', gen(){
      const pool = CHAR_BANK_BY_LEVEL[hanziLevel];
      if (!pool.length) throw new Error('No hanzi characters configured for level ' + hanziLevel);
      const t = pool[Math.floor(Math.random()*pool.length)];
      const similar = SIMILAR_CHARACTERS[t.c] || [];
      return { prompt:'请家长判断孩子是否认识这个字', parentJudgment:true,
        display:'<div class="hanzi-prompt">'+t.c+'</div>'
          + (similar.length ? '<div class="similar-hanzi">形近字：'+similar.join('、')+'</div>' : ''),
        knownChar:t.c,
        options:[] };
    }},
    {id:'sent', name:'读句子', icon:'📖', sub:'选词填空', gen(){
      const t = SENT_BANK[Math.floor(Math.random()*SENT_BANK.length)];
      const sent = t.s.replace('___','<span style="color:#d0483e;border-bottom:4px dotted #d0483e;padding:0 8px;">？</span>');
      return { prompt:'读一读，选词填空', speech:'读一读这句话，选一个词填进去',
        display:'<div style="font-size:27px;font-weight:700;line-height:1.8;">'+sent+'</div>',
        hintSteps:['先完整读一遍句子。','找找句子里的动作或描述，想想哪个词最合适。'],
        explanation:'读通整句话，再确认这个词放进去是否合适。',
        options:shuffle(t.o.map((w,i)=>({label:w, ok:i===t.a}))), optSpeech:x=>x.label };
    }},
    {id:'antonym', name:'反义词', icon:'🔄', sub:'大↔小 多↔少', gen(){
      const t = ANTONYM_BANK[Math.floor(Math.random()*ANTONYM_BANK.length)];
      const dir = Math.random() < .5;
      const ask = dir ? t.a : t.b, ans = dir ? t.b : t.a;
      const wrong = pick(ANTONYM_BANK.flatMap(p=>[p.a,p.b]), 2, [ask, ans]);
      return { prompt:'“'+ask+'”的反义词是？', speech:ask+'的反义词是哪个？',
        display:'<div style="font-size:54px;font-weight:800;">'+ask+'</div>',
        hintSteps:['先说说“'+ask+'”表示什么意思。','想一个意思相反的词。'],
        explanation:'“'+ask+'”和“'+ans+'”的意思相反。',
        options:shuffle([{label:ans, ok:true}, ...wrong.map(w=>({label:w, ok:false}))]), optSpeech:x=>x.label };
    }},
    {id:'zhengti', name:'整体认读', icon:'🧩', sub:'zhi chi shi yi wu yu', gen(){
      const t = ZT_BANK[Math.floor(Math.random()*ZT_BANK.length)];
      const wrong = pick(ZT_BANK, 2, [t]).map(x => x.py);
      return { prompt:'听一听，选出拼音', autoSpeech:t.word, autoSpeechLang:'zh-CN',
        display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:26px;font-weight:700;">'+t.word+'</div>',
        hintSteps:['先完整听这个音节，不要拆开。','比较每个拼音的开头和结尾。'],
        explanation:'“'+t.word+'”的整体认读音节是“'+t.py+'”。',
        options:shuffle([{label:t.py, ok:true}, ...wrong.map(p=>({label:p, ok:false}))]),
        optSpeech:x=>x.label };
    }}
  ],
  math: [
    {id:'life-tools', name:'生活数学小任务', icon:'🍎', sub:'分水果 · 比多少 · 加减 · 认识半点', gen(){
      const task = LIFE_MATH_TASKS[Math.floor(Math.random() * LIFE_MATH_TASKS.length)];
      return {prompt:task.prompt, display:'<div class="math-life-display">'+task.display+'</div>',
        hintSteps:[task.hint], explanation:task.hint,
        options:shuffle(task.options.map(label => ({label, ok:label === task.answer})))};
    }},
    {id:'word', name:'生活应用题', icon:'🛒', sub:'读题解决 20 以内问题', gen(){
      const add = Math.random() < .5;
      const difficulty = currentDifficultyLevel('word');
      let a, b;
      if (add){
        const minA = difficulty === 1 ? 2 : (difficulty === 2 ? 3 : 6);
        const maxA = difficulty === 1 ? 6 : (difficulty === 2 ? 10 : 14);
        a = minA + Math.floor(Math.random() * (maxA - minA + 1));
        const maxB = Math.min(difficulty === 1 ? 4 : (difficulty === 2 ? 8 : 10), 20 - a);
        b = 1 + Math.floor(Math.random() * maxB);
      } else {
        a = difficulty === 1 ? 12 + Math.floor(Math.random()*8)
          : (difficulty === 2 ? 11 + Math.floor(Math.random()*9) : 11 + Math.floor(Math.random()*10));
        const units = a % 10;
        const minB = difficulty === 1 ? 1 : (difficulty === 2 ? units + 1 : 1);
        const maxB = difficulty === 1 ? Math.max(1, units) : Math.min(difficulty === 2 ? minB + 4 : 12, a - 1);
        b = minB + Math.floor(Math.random() * (maxB - minB + 1));
      }
      const answer = add ? a+b : a-b;
      const item = [
        {name:'苹果', emoji:'🍎'}, {name:'气球', emoji:'🎈'},
        {name:'贴纸', emoji:'⭐'}, {name:'积木', emoji:'🧱'}
      ][Math.floor(Math.random()*4)];
      const story = add
        ? '小明有 '+a+' 个'+item.name+'，又得到 '+b+' 个，现在一共有多少个？'
        : '盒子里有 '+a+' 个'+item.name+'，拿走 '+b+' 个，还剩多少个？';
      const values = new Set([answer]);
      while (values.size < 4){
        const offset = 1 + Math.floor(Math.random()*3);
        values.add(Math.max(0, Math.min(20, answer + (Math.random()<.5 ? -offset : offset))));
      }
      const firstGroup = Array.from({length:a}, (_, index) =>
        '<span class="story-fruit'+(!add && index >= answer ? ' take-away' : '')+'" style="--item-index:'+index+'">'+item.emoji+'</span>'
      ).join('');
      const changedGroup = Array.from({length:b}, (_, index) =>
        '<span class="story-fruit '+(add ? 'arriving' : 'taken')+'" style="--item-index:'+index+'">'+item.emoji+'</span>'
      ).join('');
      const operation = add ? '+' : '−';
      const changeLabel = add ? '又得到 '+b+' 个' : '拿走 '+b+' 个';
      const storyDisplay = '<div class="story-scene '+(add ? 'addition' : 'subtraction')+'">'
        + '<div class="story-equation">'+a+' '+operation+' '+b+' = ?</div>'
        + '<div class="story-groups">'
        + '<div class="story-group"><div class="story-group-title">原来有 '+a+' 个'+item.name+'</div><div class="story-fruits">'+firstGroup+'</div></div>'
        + '<div class="story-operation">'+operation+'</div>'
        + '<div class="story-group"><div class="story-group-title">'+changeLabel+'</div><div class="story-fruits">'+changedGroup+'</div></div>'
        + '</div><div class="story-question">'+(add ? '现在一共有多少个？' : '还剩多少个？')+'</div></div>';
      return { prompt:'读一读，想一想，再列式计算', speech:story,
        display:storyDisplay,
        hintSteps:add
          ? ['先找出原来有多少个，又得到多少个。','把两个数量合起来，用加法计算。']
          : ['先找出原来有多少个，又拿走多少个。','从原来的数量里减去拿走的数量。'],
        explanation:a+' '+operation+' '+b+' = '+answer+'。',
        options:shuffle([...values].map(v=>({label:String(v), ok:v===answer}))) };
    }},
    {id:'add10', name:'10以内加法', icon:'➕', sub:'看图计算', gen(){
      const difficulty = currentDifficultyLevel('add10');
      const maxA = [3,6,9][difficulty-1];
      const maxB = [4,7,9][difficulty-1];
      const a = 1 + Math.floor(Math.random()*maxA);
      const b = 1 + Math.floor(Math.random()*Math.min(maxB, 10-a));
      const e1 = ['🍎','🐥','⭐','🎈','🍋'][Math.floor(Math.random()*5)];
      const e2 = ['🔵','🍪','🌟','🧸','🌸'][Math.floor(Math.random()*5)];
      const opts = []; for (let v=0; v<=10; v++) opts.push({label:String(v), ok:v===a+b});
      return { prompt:a+' + '+b+' = ?', speech:a+'加'+b+'等于几？',
        display:'<div class="emoji-row">'+e1.repeat(a)+'</div><div style="font-size:26px;font-weight:800;margin:4px 0;">+</div><div class="emoji-row">'+e2.repeat(b)+'</div>',
        options:opts, keypad:true };
    }},
    {id:'add20', name:'20以内加法', icon:'➕➕', sub:'凑十法衔接', gen(){
      const difficulty = currentDifficultyLevel('add20');
      const minA = difficulty === 1 ? 3 : (difficulty === 2 ? 6 : 8);
      const maxA = difficulty === 1 ? 7 : (difficulty === 2 ? 9 : 14);
      const target = difficulty === 1 ? 12 : (difficulty === 2 ? 18 : 20);
      const a = minA + Math.floor(Math.random()*(maxA-minA+1));
      const maxB = Math.min(difficulty === 1 ? 4 : (difficulty === 2 ? 9 : 11), target-a);
      const minB = difficulty === 1 ? 1 : 2;
      const b = minB + Math.floor(Math.random()*(maxB-minB+1));
      const e1 = ['🍎','🐥','⭐','🎈','🍋','🍓'][Math.floor(Math.random()*6)];
      const e2 = ['🔵','🍪','🌟','🧸','🌸','🦋'][Math.floor(Math.random()*6)];
      const opts = []; for (let v=0; v<=20; v++) opts.push({label:String(v), ok:v===a+b});
      return { prompt:a+' + '+b+' = ?', speech:a+'加'+b+'等于几？',
        display:'<div class="emoji-row" style="font-size:30px;">'+e1.repeat(a)+'</div><div style="font-size:26px;font-weight:800;margin:4px 0;">+</div><div class="emoji-row" style="font-size:30px;">'+e2.repeat(b)+'</div>',
        options:opts, keypad:true };
    }},
    {id:'sub20', name:'20以内减法', icon:'➖', sub:'退位减法衔接', gen(){
      const difficulty = currentDifficultyLevel('sub20');
      const a = difficulty === 1 ? 12 + Math.floor(Math.random()*8)
        : (difficulty === 2 ? 11 + Math.floor(Math.random()*9) : 11 + Math.floor(Math.random()*10));
      const units = a % 10;
      const minB = difficulty === 1 ? 1 : (difficulty === 2 ? units + 1 : 1);
      const maxB = difficulty === 1 ? Math.max(1, units)
        : (difficulty === 2 ? Math.min(minB + 4, a - 1) : Math.min(12, a - 1));
      const b = minB + Math.floor(Math.random()*(maxB-minB+1));
      const e = ['🍎','🐥','⭐','🎈','🍋'][Math.floor(Math.random()*5)];
      const opts = []; for (let v=0; v<=20; v++) opts.push({label:String(v), ok:v===a-b});
      return { prompt:a+' − '+b+' = ?', speech:a+'减'+b+'等于几？',
        display:'<div class="emoji-row" style="font-size:30px;">'+e.repeat(a)+'</div><div style="font-size:14px;color:#a09070;margin-top:8px;">拿走 '+b+' 个，还剩几个？</div>',
        options:opts, keypad:true };
    }},
    {id:'compare', name:'比大小', icon:'⚖️', sub:'＞ ＜ ＝', gen(){
      let a = 1 + Math.floor(Math.random()*20), b;
      if (Math.random() < .25){ b = a; }
      else { do { b = 1 + Math.floor(Math.random()*20); } while (b === a); }
      const sign = a > b ? '>' : (a < b ? '<' : '=');
      return { prompt:'在中间填上合适的符号', speech:a+'和'+b+'之间填什么符号？',
        display:'<div class="comparison-equation"><span class="comparison-value">'+a+'</span>'
          + '<span class="comparison-slot" aria-label="待填符号">?</span>'
          + '<span class="comparison-value">'+b+'</span></div>',
        hintSteps:['先比较两个数的十位。','十位相同再比个位；两个数一样时用“=”。'],
        explanation:a+' '+sign+' '+b+'。',
        options:shuffle(['>','<','='].map(label => ({label, ok:label===sign}))),
        optSpeech:x=>x.label==='>' ? '大于' : (x.label==='<' ? '小于' : '等于') };
    }},
    {id:'pattern', name:'找规律', icon:'🧩', sub:'数字排队', gen(){
      const t = PATTERN_BANK[Math.floor(Math.random()*PATTERN_BANK.length)];
      const set = new Set([t.a]);
      while (set.size < 3) set.add(Math.max(1, t.a + (Math.random()<.5?1:-1)*(1+Math.floor(Math.random()*2))));
      return { prompt:'找规律，下一个是几？', speech:'找一找规律，下一个数字是几？',
        display:'<div style="font-size:36px;font-weight:800;letter-spacing:6px;">'+t.seq.join('　')+'　<span style="color:#d0483e;">？</span></div>',
        hintSteps:['看看相邻两个数相差多少。','按照同样的变化规律往后推一步。'],
        explanation:'这组数按相同的步数变化，下一个数是'+t.a+'。',
        options:shuffle([...set].map(v=>({label:String(v), ok:v===t.a}))) };
    }},
    {id:'clock', name:'认识钟表', icon:'🕐', sub:'整点 · 半点', gen(){
      const time = CLOCK_QUESTION_BANK[Math.floor(Math.random()*CLOCK_QUESTION_BANK.length)];
      const set = new Set([time.answer]);
      while (set.size < 3){
        const choice = CLOCK_QUESTION_BANK[Math.floor(Math.random()*CLOCK_QUESTION_BANK.length)];
        set.add(choice.answer);
      }
      return { prompt:'钟表上是几点？', speech:'看一看，钟表上是几点？',
        display:'<div class="big-emoji">'+time.emoji+'</div>',
        options:shuffle([...set].map(label=>({label, ok:label===time.answer}))) };
    }}
  ],
  english: [
    {id:'letter', name:'字母屋', icon:'🔠', sub:'字母开头单词', gen(){
      const t = LETTER_BANK[Math.floor(Math.random()*LETTER_BANK.length)];
      const wrong = pick(LETTER_BANK, 3, [t]);
      return { prompt:'哪个单词以 '+t.L+' 开头？', speech:'Which word starts with '+t.L+'?', speechLang:'en-US',
        display:'<div style="font-size:72px;font-weight:800;color:#2ea44f;">'+t.L+t.L.toLowerCase()+'</div>',
        options:shuffle([{label:t.w, emoji:t.e, ok:true}, ...wrong.map(x=>({label:x.w, emoji:x.e, ok:false}))]),
        optSpeech:x=>x.label+', '+x.label.charAt(0), optSpeechLang:'en-US' };
    }},
    {id:'listen', name:'听音选图', icon:'👂', sub:'听单词选图片', gen(){
      const t = LISTEN_BANK[Math.floor(Math.random()*LISTEN_BANK.length)];
      const wrong = pick(LISTEN_BANK, 3, [t]);
      return { prompt:'听一听，是什么？', autoSpeech:t.w, autoSpeechLang:'en-US',
        display:'<div class="speak-btn" style="width:72px;height:72px;font-size:34px;margin:0 auto 12px;" onclick="speak(\''+t.w+'\',\'en-US\')">🔊</div>',
        options:shuffle([{label:'', emoji:t.e, ok:true, name:t.w}, ...wrong.map(x=>({label:'', emoji:x.e, ok:false, name:x.w}))]),
        showWordAfter:true, optSpeech:x=>x.name, optSpeechLang:'en-US' };
    }},
    {id:'case', name:'大小写配对', icon:'🔤', sub:'A↔a 找朋友', gen(){
      const pair = CASE_PAIRS[Math.floor(Math.random()*CASE_PAIRS.length)];
      const upper = pair[0], lower = pair[1];
      const askUpper = Math.random() < .5;
      const ask = askUpper ? lower : upper, ans = askUpper ? upper : lower;
      const wrong = pick(CASE_PAIRS.filter(p => p !== pair), 2).map(p => askUpper ? p[0] : p[1]);
      return { prompt: askUpper ? '小写 '+lower+' 的大写是？' : '大写 '+upper+' 的小写是？',
        speech: askUpper ? '大写的 '+upper+' 怎么写？' : '小写的 '+lower+' 怎么写？', speechLang:'en-US',
        display:'<div style="font-size:72px;font-weight:800;color:#2ea44f;">'+ask+'</div>',
        options:shuffle([{label:ans, ok:true}, ...wrong.map(w=>({label:w, ok:false}))]),
        optSpeech:x=>x.label, optSpeechLang:'en-US' };
    }},
    {id:'number', name:'数字英文', icon:'🔢', sub:'one two three', gen(){
      const t = NUMWORD_BANK[Math.floor(Math.random()*NUMWORD_BANK.length)];
      if (Math.random() < .5){
        const wrong = pick(NUMWORD_BANK, 2, [t]).map(x => x.n);
        return { prompt:'“'+t.w+'” 是数字几？', autoSpeech:t.w, autoSpeechLang:'en-US',
          display:'<div style="font-size:38px;font-weight:800;color:#2ea44f;">'+t.w+'</div>',
          options:shuffle([{label:String(t.n), ok:true}, ...wrong.map(n=>({label:String(n), ok:false}))]) };
      } else {
        const wrong = pick(NUMWORD_BANK, 2, [t]).map(x => x.w);
        return { prompt:t.n+' 用英语怎么说？', speech:t.n+'用英语怎么说？',
          display:'<div style="font-size:58px;font-weight:800;color:#2e7dd1;">'+t.n+'</div>',
          options:shuffle([{label:t.w, ok:true}, ...wrong.map(w=>({label:w, ok:false}))]),
          optSpeech:x=>x.label, optSpeechLang:'en-US' };
      }
    }},
    {id:'speak', name:'AI 口语伙伴', icon:'🗣️', sub:'和 Foxy 对话', speak:true}
  ],
  science: [
    {id:'sort', name:'分一分', icon:'🌱', sub:'生物与非生物', gen(){
      const t = SORT_BANK[Math.floor(Math.random()*SORT_BANK.length)];
      return { prompt:'它是生物还是非生物？', speech:t.n+'，它是生物还是非生物？',
        display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:23px;font-weight:700;">'+t.n+'</div>',
        options:[{label:'生物（活的）', emoji:'🌱', ok:t.live, name:'生物'},{label:'非生物', emoji:'🪨', ok:!t.live, name:'非生物'}],
        optSpeech:x=>x.name };
    }},
    {id:'weather', name:'天气穿衣', icon:'🌦️', sub:'看天穿衣服', gen(){
      const t = WEATHER_BANK[Math.floor(Math.random()*WEATHER_BANK.length)];
      if (t.q){
        return {prompt:t.q, speech:t.q, display:'<div class="big-emoji">'+t.w+'</div>',
          options:shuffle(t.options.map(label => ({label, ok:label === t.answer})))};
      }
      const wrong = pick(WEATHER_BANK.filter(x=>x.outfit && x!==t), 2).map(x=>x.outfit);
      return { prompt:'今天是'+t.n+'，该穿什么？', speech:'今天是'+t.n+'，'+t.say+'，该穿什么？',
        display:'<div class="big-emoji">'+t.w+'</div>',
        options:shuffle([{label:t.outfit, ok:true, name:'这套正合适'}, ...wrong.map(p=>({label:p, ok:false, name:'再想想哦'}))]),
        optSpeech:x=>x.name };
    }},
    {id:'senses', name:'五感小侦探', icon:'👃', sub:'眼耳鼻舌手', gen(){
      const t = SENSES_BANK[Math.floor(Math.random()*SENSES_BANK.length)];
      const wrong = pick(SENSES_BANK.filter((x,i,bank) => x.a !== t.a && bank.findIndex(y => y.a === x.a) === i), 2).map(x => ({label:x.a, ok:false, emoji:x.e}));
      return { prompt:t.q, speech:t.q,
        display:'<div style="font-size:24px;font-weight:700;color:#8a4fd1;">🤔 想一想，用哪个感官？</div>',
        options:shuffle([{label:t.a, ok:true, emoji:t.e}, ...wrong]), optSpeech:x=>x.label };
    }},
    {id:'home', name:'动物的家', icon:'🏠', sub:'住在哪里', gen(){
      const t = HOME_BANK[Math.floor(Math.random()*HOME_BANK.length)];
      const wrong = pick(HOME_BANK.filter((x,i,bank) => x.h !== t.h && bank.findIndex(y => y.h === x.h) === i), 2).map(x => ({label:x.h, ok:false, emoji:x.he}));
      return { prompt:t.n+'住在哪里？', speech:t.n+'住在哪里？',
        display:'<div class="big-emoji">'+t.e+'</div>',
        options:shuffle([{label:t.h, ok:true, emoji:t.he}, ...wrong]), optSpeech:x=>x.label };
    }}
  ]
};

const SUBJECT_META = [
  {id:'chinese', name:'语文', icon:'📖', cls:'c-chinese', desc:'拼音 · 识字 · 句子'},
  {id:'math', name:'数学', icon:'🔢', cls:'c-math', desc:'20以内 · 规律 · 钟表'},
  {id:'english', name:'英语', icon:'🔤', cls:'c-english', desc:'字母 · 听力 · 口语'},
  {id:'science', name:'科学', icon:'🔬', cls:'c-science', desc:'五感 · 生物 · 天气'}
];

/* ================= 个性化推荐与学习计划 ================= */
function getGameLearningStates(){
  const pendingByGame = new Map();
  reviewEntries.forEach(entry => {
    if (entry.mastered) return;
    const key = entry.subject + ':' + entry.game;
    pendingByGame.set(key, (pendingByGame.get(key) || 0) + 1);
  });
  const states = [];
  SUBJECT_META.forEach(subject => {
    (GAMES[subject.id] || []).forEach(game => {
      if (typeof game.gen !== 'function') return;
      const score = stats[game.id] || {};
      const attempts = Number.isFinite(score.a) ? Math.max(0, Math.floor(score.a)) : 0;
      const correct = Number.isFinite(score.c) ? Math.max(0, Math.min(attempts, Math.floor(score.c))) : 0;
      const accuracy = attempts ? correct / attempts : null;
      const pending = pendingByGame.get(subject.id + ':' + game.id) || 0;
      let priority = 10;
      if (pending) priority = 120 + Math.min(pending, 10);
      else if (attempts >= 3 && accuracy < .7) priority = 100 + (.7 - accuracy) * 50;
      else if (!attempts) priority = 60;
      else if (attempts < 3) priority = 50 - attempts;
      else if (accuracy < .85) priority = 35 + (.85 - accuracy) * 30;
      states.push({subject, game, attempts, accuracy, pending, priority, order:states.length});
    });
  });
  if (!states.length) return states;
  const offset = Math.floor(Date.now() / 86400000) % states.length;
  return states.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aOrder = (a.order - offset + states.length) % states.length;
    const bOrder = (b.order - offset + states.length) % states.length;
    return aOrder - bOrder;
  });
}
function getLearningRecommendations(limit){
  const maxItems = Number.isInteger(limit) && limit > 0 ? limit : 2;
  const items = [];
  const pendingCount = reviewEntries.filter(entry => !entry.mastered).length;
  if (pendingCount){
    items.push({
      type:'review', icon:'📒', name:'错题与不认识的字',
      reason:'有 '+pendingCount+' 项待复习'
    });
  }
  getGameLearningStates().forEach(state => {
    if (items.length >= maxItems) return;
    if (pendingCount && state.pending) return;
    let reason = '继续练习，积累熟悉度';
    if (state.pending) reason = '这关有 '+state.pending+' 项待复习';
    else if (state.attempts >= 3 && state.accuracy < .7){
      reason = '最近正确率 '+Math.round(state.accuracy * 100)+'%，建议再练一练';
    } else if (!state.attempts) reason = '还没练过，先试一题';
    else if (state.accuracy >= .85) reason = '掌握得不错，继续保持';
    items.push({
      type:'game', sid:state.subject.id, gid:state.game.id, game:state.game,
      icon:state.game.icon, name:state.game.name,
      subject:state.subject.name, sub:state.game.sub, reason
    });
  });
  return items;
}
function getStudyPlanSettings(){
  const saved = EXTRA.studyPlan && typeof EXTRA.studyPlan === 'object' ? EXTRA.studyPlan : {};
  const daysPerWeek = [3,5,7].includes(Number(saved.daysPerWeek)) ? Number(saved.daysPerWeek) : 5;
  const minutesPerDay = [10,15].includes(Number(saved.minutesPerDay)) ? Number(saved.minutesPerDay) : 10;
  return {daysPerWeek, minutesPerDay};
}
function setStudyPlanPreference(key, value){
  const choices = {daysPerWeek:[3,5,7], minutesPerDay:[10,15]};
  const allowed = Object.prototype.hasOwnProperty.call(choices, key) ? choices[key] : null;
  const selected = Number(value);
  if (!allowed || !allowed.includes(selected)) throw new Error('Unsupported study plan preference: ' + key);
  EXTRA.studyPlan = {...getStudyPlanSettings(), [key]:selected};
  saveExtra();
  renderPlan();
}
function studyDaysThisWeek(){
  const today = new Date();
  const monday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const start = todayStr(monday);
  const end = todayStr();
  return extraArr('studyDays').filter(date => typeof date === 'string' && date >= start && date <= end).length;
}

/* ================= 错题与复习 ================= */
let reviewsAvailable = true;
let reviewFilter = 'pending';
let reviewBatch = null;
const REVIEW_INTERVAL_DAYS = [1,3,7];
const REVIEW_BATCH_SIZE = 5;

function reviewDateAfter(date, days){
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return todayStr(result);
}
function reviewDueDate(entry){
  if (typeof entry.nextReviewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(entry.nextReviewDate)) return entry.nextReviewDate;
  return '';
}
function dueReviewEntries(date){
  return reviewEntries.filter(entry => !entry.mastered && reviewDateAfterStatus(entry, date))
    .sort((a,b) => reviewDueDate(a).localeCompare(reviewDueDate(b)) || a.lastWrongAt.localeCompare(b.lastWrongAt));
}
function reviewDateAfterStatus(entry, date){
  const due = reviewDueDate(entry);
  return !due || due <= date;
}
function updateReviewSchedule(entry, correct, date){
  const streak = Number.isInteger(entry.reviewStreak) && entry.reviewStreak > 0 ? entry.reviewStreak : 0;
  const day = todayStr(date);
  if (correct && (entry.lastSuccessfulReviewDate === day || (reviewDueDate(entry) && reviewDueDate(entry) > day))) return;
  entry.reviewStreak = correct ? streak + 1 : 0;
  entry.lastReviewDate = day;
  entry.lastSuccessfulReviewDate = correct ? day : '';
  entry.nextReviewDate = correct ? reviewDateAfter(date, REVIEW_INTERVAL_DAYS[Math.min(entry.reviewStreak - 1, REVIEW_INTERVAL_DAYS.length - 1)]) : day;
}

function loadReviews(){
  reviewEntries = [];
  reviewsAvailable = true;
  try {
    const raw = localStorage.getItem(lsKey('reviews'));
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!Array.isArray(data) || !data.every(validReviewEntry)) throw new Error('错题记录格式无效');
    reviewEntries = data;
  } catch(e){
    reviewsAvailable = false;
    console.error('读取错题记录失败', e);
    setTimeout(() => toast('错题记录读取失败，请检查浏览器存储'), 0);
  }
}
function saveReviews(){
  if (!reviewsAvailable){
    toast('错题记录不可用，请检查浏览器存储');
    return false;
  }
  try {
    localStorage.setItem(lsKey('reviews'), JSON.stringify(reviewEntries));
    return true;
  } catch(e){
    console.error('保存错题记录失败', e);
    toast('错题保存失败，请检查浏览器存储空间');
    return false;
  }
}
function validReviewEntry(e){
  const q = e && e.question;
  return !!(e && typeof e.id === 'string' && typeof e.key === 'string'
    && typeof e.subject === 'string' && typeof e.game === 'string'
    && typeof e.wrongAnswer === 'string' && typeof e.lastWrongAt === 'string'
    && typeof e.wrongCount === 'number' && typeof e.mastered === 'boolean'
    && q && typeof q.prompt === 'string' && typeof q.display === 'string'
    && Array.isArray(q.options) && q.options.every(o => o && typeof o.label === 'string' && typeof o.ok === 'boolean')
    && (q.hintSteps === undefined || (Array.isArray(q.hintSteps) && q.hintSteps.every(step => typeof step === 'string')))
    && (q.explanation === undefined || typeof q.explanation === 'string'));
}
function snapshotQuestion(q){
  return {
    prompt:q.prompt, display:q.display, speech:q.speech || '', speechLang:q.speechLang || '',
    autoSpeech:q.autoSpeech || '', autoSpeechLang:q.autoSpeechLang || '',
    optSpeechLang:q.optSpeechLang || '', keypad:!!q.keypad, parentJudgment:!!q.parentJudgment,
    knownChar:q.knownChar || '', showWordAfter:!!q.showWordAfter,
    hintSteps:Array.isArray(q.hintSteps) ? q.hintSteps.slice(0,4) : [],
    explanation:q.explanation || '',
    options:q.options.map(o => ({
      label:String(o.label || ''), emoji:o.emoji || '', name:o.name || '', ok:!!o.ok,
      reviewSpeech:q.optSpeech ? q.optSpeech(o) : (o.reviewSpeech || '')
    }))
  };
}
function questionKey(sid, gid, q){
  const display = ['add10','add20','sub20'].includes(gid) ? '' : q.display;
  return JSON.stringify([sid, gid, q.prompt, q.speech || '', q.autoSpeech || '', display]);
}
function recordWrong(sid, gid, question, answer){
  if (!reviewsAvailable){
    toast('错题记录不可用，请检查浏览器存储');
    return;
  }
  const q = snapshotQuestion(question);
  const key = questionKey(sid, gid, q);
  let entry = reviewEntries.find(e => e.key === key);
  if (!entry){
    entry = {
      id: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
      key:key, subject:sid, game:gid, question:q, wrongCount:0, reviewCount:0,
      wrongAnswer:'', lastWrongAt:'', mastered:false
    };
    reviewEntries.push(entry);
  }
  entry.question = q;
  entry.wrongAnswer = answer;
  entry.lastWrongAt = new Date().toISOString();
  entry.wrongCount++;
  entry.mastered = false;
  updateReviewSchedule(entry, false, new Date());
  saveReviews();
}
function lessonReviewQuestion(type, quiz, options){
  const op = type === 'ten' ? '+' : '−';
  return {
    prompt:quiz.a + ' ' + op + ' ' + quiz.b + ' = ?',
    speech:'用刚才学的方法算一算',
    display:'<div class="les-eq">' + quiz.a + ' ' + op + ' ' + quiz.b + ' = ?</div>',
    options:options.map(v => ({label:String(v), ok:v === quiz.ans}))
  };
}
function reviewGame(sid, gid){
  if (sid === 'math' && (gid === 'lesson-ten' || gid === 'lesson-po')){
    const type = gid === 'lesson-ten' ? 'ten' : 'po';
    return {name:type === 'ten' ? '凑十法小课堂' : '破十法小课堂', icon:'🧮', gen(){
      const quiz = generateLessonQuiz(type);
      const values = new Set([quiz.ans]);
      while (values.size < 4) values.add(Math.max(1, quiz.ans + (Math.random()<.5?1:-1)*(1+Math.floor(Math.random()*3))));
      return lessonReviewQuestion(type, quiz, shuffle([...values]));
    }};
  }
  return Array.isArray(GAMES[sid]) && GAMES[sid].find(g => g.id === gid && g.gen);
}
function reviewSkillKey(gameId, question){
  if (gameId === 'word'){
    if (/story-scene addition/.test(question.display)) return 'addition';
    if (/story-scene subtraction/.test(question.display)) return 'subtraction';
    return null;
  }
  if (gameId === 'life-tools'){
    if (question.prompt.includes('平均分')) return 'sharing';
    if (question.prompt.includes('谁的多')) return 'comparison';
    if (question.prompt.includes('几点半')) return 'half-hour';
    if (question.prompt.includes('一共')) return 'addition';
    if (question.prompt.includes('还剩')) return 'subtraction';
    return null;
  }
  if (gameId === 'hanzi-shapes'){
    return question.prompt;
  }
  return gameId;
}
function escapeText(value){
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function safeQuestionDisplay(html){
  const source = document.createElement('template');
  source.innerHTML = html;
  const result = document.createElement('div');
  const allowedStyles = ['font-size','font-weight','line-height','color','border-bottom','padding','margin','display','justify-content','gap','letter-spacing','--item-index'];
  function copy(node, parent){
    if (node.nodeType === Node.TEXT_NODE){ parent.appendChild(document.createTextNode(node.textContent)); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || !['DIV','SPAN'].includes(node.tagName)) return;
    const el = document.createElement(node.tagName.toLowerCase());
    const cls = node.getAttribute('class') || '';
    if (/^[\w\s-]*$/.test(cls)) el.className = cls;
    allowedStyles.forEach(prop => {
      const value = node.style.getPropertyValue(prop);
      if (value && /^[\w\s#.,%()+-]+$/.test(value)) el.style.setProperty(prop, value);
    });
    node.childNodes.forEach(child => copy(child, el));
    parent.appendChild(el);
  }
  source.content.childNodes.forEach(node => copy(node, result));
  return result.innerHTML;
}
function questionPreview(q){
  const container = document.createElement('div');
  container.innerHTML = safeQuestionDisplay(q.display);
  const detail = (container.textContent || '').replace(/\s+/g, ' ').trim();
  return q.knownChar ? '汉字：' + q.knownChar : q.prompt + (detail ? ' · ' + detail : (q.autoSpeech ? ' · ' + q.autoSpeech : ''));
}
function openReview(){
  reviewBatch = null;
  reviewFilter = 'pending';
  renderReviews();
  showScreen('review');
}
function renderReviews(){
  document.querySelectorAll('[data-review-filter]').forEach(button => {
    button.classList.toggle('active', button.dataset.reviewFilter === reviewFilter);
  });
  const entries = reviewEntries.filter(e => reviewFilter === 'mastered' ? e.mastered
    : !e.mastered && (reviewFilter !== 'characters' || e.question.parentJudgment))
    .sort((a,b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
  const list = $('#reviewList');
  const today = $('#reviewToday');
  if (!reviewsAvailable){
    today.textContent = '';
    list.innerHTML = '<div class="card review-empty">无法读取错题记录，请检查浏览器存储。</div>';
    return;
  }
  const due = dueReviewEntries(todayStr()).filter(entry => reviewGame(entry.subject, entry.game));
  const confirmCount = reviewEntries.filter(entry => !entry.mastered && entry.reviewStreak >= 3).length;
  today.innerHTML = '<div class="card review-today"><b>今天可以复习 '+due.length+' 项</b>'
    + '<p>每次最多 '+REVIEW_BATCH_SIZE+' 项，答对后隔 1、3、7 天再见；连续 3 次答对后请家长确认是否掌握。</p>'
    + (due.length ? '<ul>'+due.slice(0, REVIEW_BATCH_SIZE).map(entry => '<li>'+escapeText(questionPreview(entry.question))+'</li>').join('')+'</ul>' : '')
    + (confirmCount ? '<p>'+confirmCount+' 项已连续答对 3 次，请家长在下方确认。</p>' : '')
    + (due.length ? '<button class="review-action primary" id="startReviewBatch">开始今天的复习（最多 '+REVIEW_BATCH_SIZE+' 项）</button>' : '')
    + '</div>';
  const start = $('#startReviewBatch');
  if (start) start.onclick = startReviewBatch;
  if (!entries.length){
    list.innerHTML = '<div class="card review-empty">' + (reviewFilter === 'mastered' ? '还没有标记已掌握的记录。' : '这里还没有需要复习的内容，加油！') + '</div>';
    return;
  }
  list.innerHTML = entries.map(e => {
    const subject = SUBJECT_META.find(s => s.id === e.subject);
    const game = reviewGame(e.subject, e.game);
    const date = new Date(e.lastWrongAt);
    const when = Number.isNaN(date.getTime()) ? e.lastWrongAt : date.toLocaleString('zh-CN');
    const subjectLabel = subject
      ? '<span class="review-subject-icon">'+appIconSvg(subject.id)+'</span>'+escapeText(subject.name)
      : escapeText(e.subject);
    return '<article class="review-card" data-review-id="' + escapeText(e.id) + '">'
      + '<h3>' + subjectLabel + ' · ' + escapeText(game ? game.name : e.game) + '</h3>'
      + '<div class="review-question">' + escapeText(questionPreview(e.question)) + '</div>'
      + '<div class="review-meta">上次回答：' + escapeText(e.wrongAnswer) + ' · 记录 ' + e.wrongCount + ' 次<br>最近一次：' + escapeText(when)
      + ' · 重做答对 ' + (Number.isFinite(e.reviewCount) ? e.reviewCount : 0) + ' 次</div>'
      + '<div class="review-meta">'+(e.reviewStreak >= 3 && !e.mastered ? '🌱 连续答对 '+e.reviewStreak+' 次，请家长确认是否掌握' : (reviewDueDate(e) && !e.mastered ? '下次复习：'+escapeText(reviewDueDate(e))+' · 连续答对 '+(e.reviewStreak || 0)+' 次' : ''))+'</div>'
      + '<div class="review-actions">'
      + (game ? '<button class="review-action primary" data-review-action="retry">再练一次</button><button class="review-action" data-review-action="similar">类似题</button>' : '')
      + '<button class="review-action" data-review-action="master">' + (e.mastered ? '移回待复习' : '标记已掌握') + '</button>'
      + '</div></article>';
  }).join('');
}
function setReviewFilter(filter){
  reviewFilter = filter;
  renderReviews();
}
function startReviewBatch(){
  const entries = dueReviewEntries(todayStr()).filter(entry => reviewGame(entry.subject, entry.game)).slice(0, REVIEW_BATCH_SIZE);
  if (!entries.length){ toast('今天暂时没有可练习的题目'); return; }
  reviewBatch = {ids:entries.map(entry => entry.id), index:0};
  startNextReviewBatchItem();
}
function startNextReviewBatchItem(){
  if (!reviewBatch || reviewBatch.index >= reviewBatch.ids.length){
    reviewBatch = null;
    renderReviews();
    showScreen('review');
    toast('今天这组复习完成啦！');
    return;
  }
  const entry = reviewEntries.find(item => item.id === reviewBatch.ids[reviewBatch.index]);
  if (!entry || entry.mastered){ reviewBatch.index++; startNextReviewBatchItem(); return; }
  const similar = !entry.question.parentJudgment && (reviewBatch.index + (entry.reviewStreak || 0)) % 2 === 1;
  reviewAction(entry.id, similar ? 'similar' : 'retry', true);
}
function reviewAction(id, action, batch){
  const entry = reviewEntries.find(e => e.id === id);
  if (!entry) { toast('找不到这条复习记录'); return; }
  if (action === 'master'){
    entry.mastered = !entry.mastered;
    if (saveReviews()) renderReviews();
    else entry.mastered = !entry.mastered;
    return;
  }
  const game = reviewGame(entry.subject, entry.game);
  if (!game){ toast('原关卡不可用，暂时无法复习'); return; }
  let question = entry.question;
  if (action === 'similar'){
    const skill = reviewSkillKey(entry.game, entry.question);
    for (let i=0; i<20; i++){
      const candidate = game.gen();
      if (skill && reviewSkillKey(entry.game, candidate) === skill
        && questionKey(entry.subject, entry.game, candidate) !== entry.key){ question = candidate; break; }
    }
    if (question === entry.question){
      if (!batch){ toast('暂时没有不同的类似题，请试试重做原题'); return; }
      action = 'retry';
    }
  }
  CUR.subject = entry.subject;
  CUR.game = entry.game;
  reviewSession = {entryId:entry.id, similar:action === 'similar', batch:!!batch, hadMistake:false};
  $('#gameTitle').textContent = game.name + (reviewSession.similar ? ' · 类似题' : ' · 再练一次');
  updateHUD();
  showScreen('game');
  renderQuestion(question);
}
function finishReview(correct){
  if (!reviewSession) return;
  const session = reviewSession;
  const entry = reviewEntries.find(e => e.id === session.entryId);
  if (entry){
    if (correct && !session.similar) entry.reviewCount = (entry.reviewCount || 0) + 1;
    updateReviewSchedule(entry, correct && !session.hadMistake, new Date());
    saveReviews();
  }
  nextTimer = setTimeout(() => {
    if (session.batch && reviewBatch){ reviewBatch.index++; startNextReviewBatchItem(); }
    else { renderReviews(); showScreen('review'); }
  }, 1400);
}
function recordReviewMistake(){
  if (!reviewSession || reviewSession.hadMistake) return;
  reviewSession.hadMistake = true;
  const entry = reviewEntries.find(item => item.id === reviewSession.entryId);
  if (entry){
    updateReviewSchedule(entry, false, new Date());
    saveReviews();
  }
}
document.querySelectorAll('[data-review-filter]').forEach(button => {
  button.onclick = () => setReviewFilter(button.dataset.reviewFilter);
});
$('#reviewList').addEventListener('click', e => {
  const button = e.target.closest('[data-review-action]');
  if (button) reviewAction(button.closest('[data-review-id]').dataset.reviewId, button.dataset.reviewAction);
});

/* ================= 关卡 ================= */
function isUnlocked(){
  return true;
}
function levelOf(gid){
  const s = gameStars(gid);
  return s >= 25 ? 5 : Math.floor(s / 5) + 1;
}
function levelDots(gid){
  const done = Math.min(5, Math.floor(gameStars(gid)/5));
  let html = '<div class="level-dots">';
  for (let i=0;i<5;i++) html += '<span class="'+(i<done?'on':'')+'"></span>';
  return html + '</div>';
}

/* ================= 账号选择页 ================= */
function renderProfiles(){
  const grid = $('#pickerGrid');
  grid.innerHTML = PROFILES.map(p =>
    '<button class="picker-card" onclick="selectProfile(\''+p.id+'\')">'
    + '<span class="p-avatar"><img src="'+p.img+'" alt=""></span>'
    + '<span class="p-name">'+p.name+'</span>'
    + '<span class="p-stars">'+appIconSvg('star')+' 已收集 '+profileTotalStars(p)+' 颗星</span>'
    + '<span class="p-go">开始学习 →</span></button>'
  ).join('');
}
function selectProfile(pid){
  loadProfile(pid);
  renderHome();
  showScreen('home');
}

/* ================= 首页 ================= */
function renderSubjectGrid(selector, returnTab){
  const grid = $(selector);
  if (!grid) return;
  grid.innerHTML = SUBJECT_META.map(subject => {
    const count = GAMES[subject.id].length;
    const description = returnTab === 'home'
      ? count+' 个关卡'
      : subject.desc+' · '+count+' 个关卡';
    return '<button type="button" class="subject-card '+subject.cls+'" onclick="openSubject(\''+subject.id+'\',\''+returnTab+'\')">'
      + '<span class="subject-card-icon">'+appIconSvg(subject.id)+'</span>'
      + '<span class="name">'+escapeText(subject.name)+'</span>'
      + '<span class="meta">'+escapeText(description)+'</span>'
      + '<span class="meta">星星 '+subjectStars(subject.id)+'</span></button>';
  }).join('');
}
function continueProgressText(item){
  if (item.type === 'review') return item.reason;
  const score = stats[item.gid] || {};
  const attempts = Number.isFinite(score.a) ? Math.max(0, Math.floor(score.a)) : 0;
  const correct = Number.isFinite(score.c) ? Math.max(0, Math.min(attempts, Math.floor(score.c))) : 0;
  return attempts
    ? '已练 '+attempts+' 题 · 正确率 '+Math.round(correct / attempts * 100)+'%'
    : '还没开始 · 从第一题开始';
}
function renderContinueLearningCard(){
  const container = $('#continueLearningCard');
  if (!container) return;
  const recommendation = getLearningRecommendations(1)[0];
  if (!recommendation){
    container.innerHTML = '<button type="button" class="continue-learning-card" onclick="openMainTab(\'learn\')">'
      + '<span class="continue-icon">'+appIconSvg('learn')+'</span>'
      + '<span class="continue-copy"><small>准备好了吗？</small><b>开始今天的学习</b><span>选择一门学科，完成今天的小目标。</span></span>'
      + '<span class="continue-action">开始学习 <b aria-hidden="true">→</b></span></button>';
    return;
  }
  const isReview = recommendation.type === 'review';
  const progress = continueProgressText(recommendation);
  container.innerHTML = '<button type="button" class="continue-learning-card">'
    + '<span class="continue-icon">'+appIconSvg(isReview ? 'review' : recommendation.sid)+'</span>'
    + '<span class="continue-copy"><small>'+(isReview ? '今天的复习' : recommendation.subject+' · 继续练习')+'</small>'
    + '<b>'+escapeText(recommendation.name)+'</b><span>'+escapeText(progress)+'</span></span>'
    + '<span class="continue-action">'+(isReview ? '开始复习' : '继续学习')+' <b aria-hidden="true">→</b></span></button>';
  container.querySelector('button').onclick = () => {
    if (isReview) openReview();
    else openGame(recommendation.sid, recommendation.gid);
  };
}
function renderLearnHome(){
  const hubIcon = $('#learnHubIcon');
  if (hubIcon) hubIcon.innerHTML = appIconSvg('hub');
  renderSubjectGrid('#learnSubjectGrid','learn');
}
function renderMyHome(){
  $('#myProfileCard').innerHTML = '<div class="my-profile-card">'
    + '<img src="'+escapeText(P.img)+'" alt="">'
    + '<div class="my-profile-info"><b>'+escapeText(P.name)+'</b><span>累计获得 '+totalStars()+' 颗星 · 可用 '+availableStars()+' 颗</span></div>'
    + '</div>';
  renderLevelCard();
  renderBoard();
  const tools = [
    {icon:'parent', title:'家长中心', description:'学习计划与数据报告', action:"openParentCenter()"},
    {icon:'calendar', title:'打卡日历', description:'回顾每天的学习记录', action:"calOffset=0;renderCalendar();showScreen('calendar')"},
    {icon:'badge', title:'我的勋章', description:'查看已获得的勋章', action:"renderBadges();showScreen('badges')"},
    {icon:'wardrobe', title:'装扮橱窗', description:'试穿和兑换角色装扮', action:"renderShop();showScreen('shop')"},
    {icon:'hub', title:'内容乐园', description:'拼音、绘本和科学活动', action:"openHub()"},
    {icon:'speak', title:'口语伙伴', description:'和 Foxy 练习对话', action:"openSpeak()"}
  ];
  $('#myToolsGrid').innerHTML = tools.map(tool =>
    '<button type="button" class="my-tool-card" onclick="'+tool.action+'">'
      + '<span class="my-tool-icon">'+appIconSvg(tool.icon)+'</span>'
      + '<span class="my-tool-copy"><b>'+escapeText(tool.title)+'</b><small>'+escapeText(tool.description)+'</small></span>'
      + '<span class="my-tool-arrow" aria-hidden="true">›</span></button>'
  ).join('');
}
function renderParentCenter(){
  const minutes = studyClockState ? Math.floor(studyClockState.dailyActiveMs / 60000) : 0;
  const unlocked = studyClockState && studyClockState.dailyLimitUnlocked;
  $('#parentDailyUsage').textContent = '今日已使用 '+minutes+(unlocked ? ' 分钟 · 家长已解锁' : '/10 分钟');
  $('#parentTimeIcon').innerHTML = appIconSvg('clock');
  const tools = [
    {icon:'plan', title:'学习计划', description:'每周目标与建议节奏', action:"renderPlan();showScreen('plan')"},
    {icon:'report', title:'学习报告', description:'答题总数、正确率与薄弱关卡', action:"renderReport();showScreen('report')"}
  ];
  $('#parentCenterGrid').innerHTML = tools.map(tool =>
    '<button type="button" class="parent-center-card" onclick="'+tool.action+'">'
      + '<span class="parent-center-icon">'+appIconSvg(tool.icon)+'</span>'
      + '<span><b>'+escapeText(tool.title)+'</b><small>'+escapeText(tool.description)+'</small></span>'
      + '<span class="my-tool-arrow" aria-hidden="true">›</span></button>'
  ).join('');
}
function openParentCenter(){
  renderParentCenter();
  showScreen('parent-center');
}
function openMainTab(tab){
  if (tab === 'home'){
    renderHome();
    showScreen('home');
  } else if (tab === 'learn'){
    renderLearnHome();
    showScreen('learn');
  } else if (tab === 'review'){
    openReview();
  } else if (tab === 'my'){
    renderMyHome();
    showScreen('my');
  } else {
    throw new Error('Unknown main navigation tab: '+tab);
  }
}
function leaveSubject(){
  openMainTab(subjectReturnTab);
}
function renderHome(){
  $('#helloName').textContent = P.name;
  $('#homeChips').innerHTML = '<span class="mini-chip">'+appIconSvg('clock')
    +'本次 <b id="studySessionMinutes">0</b> 分钟 · 今日 <b id="studyTodayMinutes">0</b><span id="studyTodayLimitSuffix">/10 分钟</span></span>';
  renderContinueLearningCard();
  renderTasks();
  renderSubjectGrid('#subjectGrid','home');
  renderStudyClock();
  updateHUD();
}
function openGame(sid, gid){
  const g = GAMES[sid].find(x => x.id === gid);
  if (g && g.speak){ openSpeak(); return; }
  startGame(sid, gid);
}
function openSubject(sid, returnTab){
  subjectReturnTab = ['learn','my'].includes(returnTab) ? returnTab : 'home';
  CUR.subject = sid;
  renderSubject(sid);
  showScreen('subject');
}
function renderSubject(sid){
  const m = SUBJECT_META.find(x => x.id === sid);
  $('#subjectTitle').textContent = m.name;
  $('#gameGrid').innerHTML = GAMES[sid].map((g, i) => {
    const unlocked = isUnlocked(sid, i);
    const inner = '<span class="g-icon">'+appIconSvg(gameIconName(g.id,sid))+'</span>'
      + '<span class="g-name">'+g.name+'</span>'
      + '<span class="g-sub">'+g.sub+'</span>'
      + levelDots(g.id)
      + '<span class="g-stars">'+appIconSvg('star')+' '+gameStars(g.id)+' · 第'+levelOf(g.id)+'关</span>';
    if (!unlocked){
      const prev = GAMES[sid][i-1];
      return '<button class="game-card locked" onclick="toast(\'先在《'+prev.name+'》收集 5 颗星星就能解锁啦\')">'
        + '<span class="lock-badge">🔒</span>' + inner + '</button>';
    }
    return '<button class="game-card" onclick="openGame(\''+sid+'\',\''+g.id+'\')">' + inner + '</button>';
  }).join('');
  updateHUD();
}
function startGame(sid, gid){
  reviewSession = null;
  reviewBatch = null;
  gameRoundAnswered = 0;
  CUR.subject = sid; CUR.game = gid;
  if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  const g = GAMES[sid].find(x => x.id === gid);
  $('#gameTitle').textContent = g.name;
  updateHUD();
  showScreen('game');
  renderQuestion();
}

/* ================= 出题引擎 ================= */
let currentQ = null;
const recentQuestions = new Map();
function nextFreshQuestion(game, subject, gameId){
  const profile = P ? P.id : '';
  const historyKey = JSON.stringify([profile, subject, gameId]);
  const recent = recentQuestions.get(historyKey) || [];
  let candidate, key, oldestCandidate, oldestKey, oldestIndex = Infinity;
  for (let attempt = 0; attempt < 40; attempt++){
    candidate = game.gen();
    key = questionKey(subject, gameId, candidate);
    const index = recent.lastIndexOf(key);
    if (index < 0){ oldestCandidate = candidate; oldestKey = key; break; }
    if (index < oldestIndex){ oldestCandidate = candidate; oldestKey = key; oldestIndex = index; }
  }
  recent.push(oldestKey);
  if (recent.length > 8) recent.shift();
  recentQuestions.set(historyKey, recent);
  return oldestCandidate;
}
function questionMathTools(subject, gameId){
  if (subject !== 'math') return [];
  if (['add10','add20','sub20','word','compare','lesson-ten','lesson-po'].includes(gameId)) return ['count','line'];
  return [];
}
function showCharacterWordExamples(character, onContinue){
  const isCurrentCharacter = CHAR_BANK.some(entry => entry.c === character);
  const examples = isCurrentCharacter && window.HANZI_WORDS && Array.isArray(window.HANZI_WORDS[character])
    ? window.HANZI_WORDS[character] : [];
  const panel = document.createElement('section');
  panel.className = 'character-word-examples';
  panel.setAttribute('aria-live', 'polite');

  const title = document.createElement('h2');
  title.className = 'character-word-title';
  title.textContent = '组词示例';
  panel.appendChild(title);

  const words = document.createElement('div');
  words.className = 'character-word-list';
  examples.forEach(word => {
    const example = document.createElement('span');
    example.className = 'character-word-example';
    const wordText = document.createElement('span');
    wordText.className = 'character-word-text';
    Array.from(word).forEach(glyph => {
      if (glyph === character){
        const highlighted = document.createElement('strong');
        highlighted.className = 'character-word-highlight';
        highlighted.textContent = glyph;
        wordText.appendChild(highlighted);
      } else {
        wordText.appendChild(document.createTextNode(glyph));
      }
    });
    example.appendChild(wordText);
    const reading = window.HANZI_WORD_READINGS
      && window.HANZI_WORD_READINGS[character]
      && window.HANZI_WORD_READINGS[character][word];
    if (reading){
      const pronunciation = document.createElement('small');
      pronunciation.className = 'character-word-reading';
      pronunciation.textContent = reading;
      example.appendChild(pronunciation);
    }
    words.appendChild(example);
  });
  if (!examples.length){
    words.textContent = isCurrentCharacter ? '暂时没有组词示例' : '这条旧记录仍会保留，但这个字已不在当前人教版练习范围内。';
  }
  panel.appendChild(words);

  const next = document.createElement('button');
  next.className = 'les-btn primary character-word-continue';
  next.textContent = reviewSession ? '返回复习本' : '继续认下一个字 ➜';
  next.onclick = () => {
    next.disabled = true;
    onContinue();
  };
  panel.appendChild(next);
  $('#q-box').appendChild(panel);
  panel.scrollIntoView({behavior:'smooth', block:'nearest'});
}
function getQuestionHintSteps(question, gameId){
  const correct = (question.options || []).find(option => option.ok);
  const answer = correct ? (correct.label || correct.name || '') : '';
  const explanation = question.explanation ? ' '+question.explanation : '';
  const finalStep = answer
    ? '正确答案是“'+answer+'”。'+explanation
    : (question.explanation || '再读一遍题目，想想刚才学到的方法。');
  if (Array.isArray(question.hintSteps) && question.hintSteps.length){
    return [...question.hintSteps.filter(step => typeof step === 'string'), finalStep];
  }
  const calculation = String(question.prompt || '').match(/(\d+)\s*([+−-])\s*(\d+)/);
  if (calculation){
    const first = Number(calculation[1]), operation = calculation[2], second = Number(calculation[3]);
    if (operation === '+'){
      const needToTen = 10 - first;
      const hints = first < 10 && second > needToTen
        ? ['把 '+second+' 拆成 '+needToTen+' 和 '+(second-needToTen)+'，先和 '+first+' 凑成 10。','再算 10 加上剩下的 '+(second-needToTen)+'。']
        : ['先看第一个数 '+first+'。','从 '+first+' 开始，再往后数 '+second+' 个。'];
      return [...hints, finalStep];
    }
    const units = first % 10;
    const hints = first > 10 && units > 0 && second > units
      ? ['把 '+first+' 看成 10 和 '+units+'；先减去个位 '+units+'，回到 10。','还要减 '+(second-units)+'，从 10 里继续减。']
      : ['从 '+first+' 开始。','从 '+first+' 倒着数 '+second+' 次。'];
    return [...hints, finalStep];
  }
  const hintsByGame = {
    sent:['先把句子完整读一遍。','找找句子里的动作或描述，想想哪个词最合适。'],
    antonym:['先说说这个词的意思。','想一个意思相反的词。'],
    zhengti:['先完整听这个音节。','整体认读音节要连着读，不拆开。'],
    compare:['先比较两个数的十位。','十位相同再比个位；两个数一样时用“=”。'],
    pattern:['比较前两个数的变化。','看看是不是按相同的步数变化。'],
    word:['先找出题目里“原来有多少”和“又得到/拿走多少”。','想想是把东西合起来，还是从原来数量里拿走。']
  };
  return [...(hintsByGame[gameId] || ['再读一遍题目，找一找关键词。','逐个看看选项，排除和题意不符合的内容。']), finalStep];
}
function showQuestionHints(box, question, gameId){
  if (box.querySelector('.question-hint-panel')) return;
  const panel = document.createElement('section');
  panel.className = 'question-hint-panel';
  panel.setAttribute('aria-live','polite');
  const title = document.createElement('strong');
  title.textContent = '一步步想一想';
  const text = document.createElement('p');
  text.textContent = '需要帮助时，点下面的按钮看一步提示。';
  const button = document.createElement('button');
  button.className = 'question-hint-button';
  button.textContent = '给我一步提示';
  const steps = getQuestionHintSteps(question, gameId);
  let stepIndex = 0;
  button.onclick = () => {
    text.textContent = steps[stepIndex];
    stepIndex++;
    if (stepIndex >= steps.length){
      button.textContent = '提示已显示完';
      button.disabled = true;
    } else {
      button.textContent = '再看一步提示';
    }
  };
  panel.append(title, text, button);
  box.appendChild(panel);
}
function renderQuestion(savedQuestion){
  if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  if (questionFeedbackTimer){ clearTimeout(questionFeedbackTimer); questionFeedbackTimer = null; }
  const g = reviewGame(CUR.subject, CUR.game);
  const generatedQuestion = savedQuestion || nextFreshQuestion(g, CUR.subject, CUR.game);
  const q = savedQuestion ? savedQuestion : applyQuestionDifficulty(generatedQuestion, CUR.game);
  currentQ = q;
  const box = $('#q-box');
  let html = '<div class="prompt">'
    + (q.speech ? '<button type="button" class="speak-btn" id="sp-btn" aria-label="播放题目">'+appIconSvg('sound')+'</button>' : '')
    + '<span>'+escapeText(q.prompt)+'</span></div>';
  if (!reviewSession){
    const answered = gameRoundAnswered % GAME_ROUND_QUESTION_COUNT;
    html += '<div class="question-progress">'
      + '<span>第 <b>'+(answered+1)+'</b> / '+GAME_ROUND_QUESTION_COUNT+' 题</span>'
      + '<div class="question-progress-track" role="progressbar" aria-label="本轮答题进度" aria-valuemin="0" aria-valuemax="'+GAME_ROUND_QUESTION_COUNT+'" aria-valuenow="'+answered+'">'
      + '<i style="width:'+Math.round(answered/GAME_ROUND_QUESTION_COUNT*100)+'%"></i></div></div>';
  }
  if (q.difficultyLevel && !reviewSession){
    const labels = ['','基础','进阶','挑战'];
    html += '<div class="difficulty-tier">当前难度：<b>'+labels[q.difficultyLevel]+'</b></div>';
  }
  if (q.parentJudgment && !reviewSession && CHAR_BANK_BY_LEVEL[2].length){
    const foundationCount = CHAR_BANK_BY_LEVEL[1].length;
    const extensionCount = CHAR_BANK_BY_LEVEL[2].length;
    html += '<div class="hanzi-levels" role="group" aria-label="选择识字难度">'
      + '<button class="hanzi-level'+(hanziLevel === 1 ? ' active' : '')+'" data-hanzi-level="1" aria-pressed="'+(hanziLevel === 1)+'">常用基础 · '+foundationCount+'字</button>'
      + '<button class="hanzi-level'+(hanziLevel === 2 ? ' active' : '')+'" data-hanzi-level="2" aria-pressed="'+(hanziLevel === 2)+'">进阶拓展 · '+extensionCount+'字</button>'
      + '<div class="hanzi-level-note">进阶包含一年级拓展字和精选二年级字</div>'
      + '</div>';
  }
  const questionDisplay = typeof q.display === 'string'
    && !(CUR.game === 'hanzi-shapes' && q.display.includes('🀄')) ? q.display : '';
  if (questionDisplay){
    html += '<div class="display">'+(reviewSession ? safeQuestionDisplay(questionDisplay) : questionDisplay)+'</div>';
  }
  const tools = questionMathTools(CUR.subject, CUR.game);
  if (tools.length){
    html += '<div class="math-tool-actions question-tools">'
      + (tools.includes('count') ? '<button type="button" data-math-tool="count"><span class="math-tool-button-icon">'+appIconSvg('math')+'</span>摆苹果试试</button>' : '')
      + (tools.includes('line') ? '<button type="button" data-math-tool="line"><span class="math-tool-button-icon">'+appIconSvg('number')+'</span>用数轴看看</button>' : '') + '</div>';
  }
  if (q.keypad){
    html += '<div class="keypad'+(q.options.length > 15 ? ' wide' : '')+'">'
      + q.options.map((o,i)=>'<button class="opt" data-i="'+i+'">'+escapeText(o.label)+'</button>').join('')
      + '</div>';
  } else if (q.parentJudgment){
    html += '<div class="recognition-actions">'
      + '<button class="recognition-action known" data-recognized="true">认识</button>'
      + '<button class="recognition-action unknown" data-recognized="false">还不认识</button>'
      + '</div>';
  } else {
    html += '<div class="options">'
      + q.options.map((o,i)=>'<button class="opt" data-i="'+i+'">'
        + (o.emoji ? '<span class="opt-emoji">'+escapeText(o.emoji)+'</span>' : '')
        + (o.label ? escapeText(o.label) : '&nbsp;') + '</button>').join('')
      + '</div>';
  }
  html += '<div class="question-feedback" id="questionFeedback" role="status" aria-live="polite" hidden></div>';
  box.innerHTML = html;
  box.querySelectorAll('[data-math-tool]').forEach(button => {
    button.onclick = () => openMathTools(button.dataset.mathTool, 'game');
  });
  box.querySelectorAll('[data-hanzi-level]').forEach(button => {
    button.onclick = () => setHanziLevel(Number(button.dataset.hanziLevel));
  });
  if (q.parentJudgment){
    box.querySelectorAll('.recognition-action').forEach(button => {
      button.onclick = () => {
        const recognized = button.dataset.recognized === 'true';
        track(CUR.game, recognized, false);
        box.querySelectorAll('.recognition-action').forEach(action => action.disabled = true);
        box.querySelectorAll('[data-hanzi-level]').forEach(action => action.disabled = true);
        if (recognized){
          markCharacterKnown(q.knownChar);
          if (reviewSession){
            showFeedback(true, '可以在复习本中标记是否掌握');
          } else {
            const answerStats = stats[CUR.game];
            const earnsStar = answerStats.c % 2 === 0;
            showFeedback(true, earnsStar ? '获得 1 颗星星' : '再认识 1 个字就能获得星星');
            if (earnsStar) addStar(CUR.game, button);
            dailyEvent('answer', CUR.subject);
          }
        } else {
          recordReviewMistake();
          recordWrong(CUR.subject, CUR.game, q, '还不认识');
          showFeedback(false, '没关系，下次再认识这个字');
        }
        if (!reviewSession) gameRoundAnswered = (gameRoundAnswered + 1) % GAME_ROUND_QUESTION_COUNT;
        showCharacterWordExamples(q.knownChar, () => {
          if (reviewSession) finishReview(recognized);
          else renderQuestion();
        });
      };
    });
  }
  box.querySelectorAll('.story-fruit.take-away').forEach(item => {
    item.addEventListener('animationend', () => item.remove(), {once:true});
  });
  const sp = $('#sp-btn');
  if (sp) sp.onclick = () => speak(q.speech, q.speechLang);
  const replay = reviewSession && box.querySelector('.display .speak-btn');
  if (replay && q.autoSpeech) replay.onclick = () => speak(q.autoSpeech, q.autoSpeechLang);
  if (q.autoSpeech) setTimeout(() => speak(q.autoSpeech, q.autoSpeechLang), 350);
  box.querySelectorAll('.opt').forEach(btn => {
    btn.onclick = () => {
      const o = q.options[+btn.dataset.i];
      const progress = track(CUR.game.startsWith('lesson-') ? 'lesson' : CUR.game, !!o.ok);
      const difficultyNote = difficultyChangeMessage(progress);
      if (o.ok){
        if (q.knownChar) markCharacterKnown(q.knownChar);
        btn.classList.add('correct');
        box.querySelectorAll('.opt').forEach(b => b.disabled = true);
        box.querySelectorAll('[data-math-tool]').forEach(b => b.disabled = true);
        if (reviewSession){
          showFeedback(true, '可以在复习本中标记是否掌握');
        } else {
          const answerStats = stats[CUR.game];
          const earnsStar = answerStats.c % 2 === 0;
          const rewardMessage = earnsStar ? '获得 1 颗星星' : '再答对 1 题就能获得星星';
          showFeedback(true, difficultyNote ? difficultyNote+' · '+rewardMessage : rewardMessage);
          if (earnsStar) addStar(CUR.game, btn);
          dailyEvent('answer', CUR.subject);
        }
        const optionSpeech = q.optSpeech ? q.optSpeech(o) : o.reviewSpeech;
        if (optionSpeech) speak(optionSpeech, q.optSpeechLang || q.speechLang || 'zh-CN');
        if (q.showWordAfter){
          const d = document.createElement('div');
          d.style.cssText = 'font-size:26px;font-weight:800;color:#2ea44f;margin-top:12px;';
          d.textContent = o.name || '';
          box.appendChild(d);
        }
        if (!reviewSession) gameRoundAnswered = (gameRoundAnswered + 1) % GAME_ROUND_QUESTION_COUNT;
        if (reviewSession) finishReview(true);
        else nextTimer = setTimeout(renderQuestion, 1400);
      } else {
        recordReviewMistake();
        recordWrong(CUR.subject, CUR.game, q, [o.emoji, o.label || o.name].filter(Boolean).join(' '));
        const starLost = loseStar(CUR.game);
        btn.classList.add('wrong'); btn.disabled = true;
        const correctIndex = q.options.findIndex(option => option.ok);
        const correctOption = correctIndex >= 0 ? q.options[correctIndex] : null;
        const correctButton = correctIndex >= 0 ? box.querySelector('.opt[data-i="'+correctIndex+'"]') : null;
        if (correctButton) correctButton.classList.add('answer-reveal');
        const correctLabel = correctOption && (correctOption.label || correctOption.name);
        const wrongNote = [
          difficultyNote,
          starLost ? '答错了，扣除 1 颗星星' : null,
          correctLabel ? '正确答案：'+correctLabel : null
        ].filter(Boolean).join(' · ');
        showFeedback(false, wrongNote);
        showQuestionHints(box, q, CUR.game);
        const card = $('#gameCard');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      }
    };
  });
}
function showFeedback(ok, note){
  sfx(ok ? 'correct' : 'wrong');
  const good = ['太棒了！','真聪明！','答对啦！','You did it!','好厉害！'];
  const inline = $('#questionFeedback');
  const gameScreen = $('#scr-game');
  if (inline && gameScreen && gameScreen.classList.contains('active')){
    if (questionFeedbackTimer) clearTimeout(questionFeedbackTimer);
    inline.className = 'question-feedback ' + (ok ? 'good' : 'bad');
    inline.textContent = ok
      ? good[Math.floor(Math.random()*good.length)] + (note ? ' · '+note : '')
      : (note || '再想一想！');
    inline.hidden = false;
    requestAnimationFrame(() => inline.classList.add('show'));
    questionFeedbackTimer = setTimeout(() => {
      inline.classList.remove('show');
      inline.hidden = true;
      questionFeedbackTimer = null;
    }, ok ? 1200 : 1600);
    return;
  }
  const fb = $('#feedback');
  fb.className = 'feedback ' + (ok ? 'good' : 'bad');
  fb.innerHTML = ok
    ? '<span class="fb-emoji">🎉</span>' + good[Math.floor(Math.random()*good.length)]
      + (note ? '<span class="fb-progress">'+note+'</span>' : '')
    : '<span class="fb-emoji">🤔</span>'+(note || '再想一想！');
  requestAnimationFrame(() => fb.classList.add('show'));
  setTimeout(() => fb.classList.remove('show'), ok ? 900 : 700);
}

/* ================= 12 周课表 ================= */
const WEEKS = [
  ['拼音：单韵母+声母', '10以内加减复习', '字母 A–H', '五感小侦探'],
  ['拼音：声母+两拼', '11–20与数的分解', '字母 I–Q', '生物与非生物'],
  ['拼音：整体认读', '20以内加法（不进位）', '字母 R–Z', '种豆观察'],
  ['易混字复习', '凑十法', '颜色主题', '植物生长'],
  ['读句子与反义词', '20以内加法综合', '动物主题', '动物的家'],
  ['短句阅读 ①', '20以内减法', '数字与身体', '动物保护色'],
  ['短句阅读 ②', '破十法', 'This is…', '天气与四季'],
  ['绘本共读 ①', '加减混合', 'I like…', '水的三态'],
  ['绘本共读 ②', '空间方位', '儿歌童谣 ①', '沉与浮'],
  ['看图说话 ①', '规律推理', '儿歌童谣 ②', '影子游戏'],
  ['看图说话 ②+书写', '认识钟表', '英语绘本', '身体小秘密'],
  ['综合展示', '综合闯关', '综合展示', '小小科学家发布会']
];
function renderPlan(){
  const weekNum = Math.min(12, Math.floor((Date.now() - startDate) / (7*86400000)) + 1);
  const settings = getStudyPlanSettings();
  ensureDaily();
  const todayAnswers = Number.isFinite(daily.answers) ? Math.max(0, Math.floor(daily.answers)) : 0;
  const daysStudied = Math.min(studyDaysThisWeek(), settings.daysPerWeek);
  const recommendations = getLearningRecommendations(3);
  const gameFocus = recommendations.filter(item => item.type === 'game').slice(0,2);
  const focusBySubject = new Map(gameFocus.map(item => [item.sid, item]));

  $('#planOwner').textContent = P.name + '的专属学习计划';
  $('#planDaysPerWeek').value = String(settings.daysPerWeek);
  $('#planMinutesPerDay').value = String(settings.minutesPerDay);
  $('#planWeek').textContent = weekNum;
  $('#planProgress').textContent = '本周已学习 '+daysStudied+'/'+settings.daysPerWeek
    +' 天 · 今天答对 '+Math.min(todayAnswers,5)+'/5 题 · 建议每次 '+settings.minutesPerDay+' 分钟';
  $('#planFocus').innerHTML = recommendations.map(item => {
    const action = item.type === 'review'
      ? 'openReview()' : 'openGame(\''+item.sid+'\',\''+item.gid+'\')';
    const detail = item.type === 'review' ? item.reason : item.subject+' · '+item.reason;
    return '<button class="plan-focus-item" onclick="'+action+'">'
      + '<span class="pf-icon">'+appIconSvg(item.type === 'review' ? 'review' : gameIconName(item.gid,item.sid))+'</span>'
      + '<span class="pf-main"><b>'+escapeText(item.name)+'</b><small>'+escapeText(detail)+'</small></span>'
      + '<span class="pf-go">开始 →</span></button>';
  }).join('');
  $('#planBody').innerHTML = WEEKS.map((week, i) => {
    const current = i + 1 === weekNum;
    const cells = SUBJECT_META.map((subject, index) => {
      const focus = current && focusBySubject.get(subject.id);
      return '<td>'+escapeText(week[index])
        +(focus ? '<small class="plan-row-focus">加练：'+escapeText(focus.game.name)+'</small>' : '')
        +'</td>';
    }).join('');
    return '<tr class="'+(current ? 'now' : '')+'"><td>第 '+(i+1)+' 周</td>'+cells+'</tr>';
  }).join('');
}

/* ================= 家长报告 ================= */
function renderReport(){
  let ta = 0, tc = 0;
  const weak = [];
  let html = '';
  SUBJECT_META.forEach(m => {
    html += '<h3 style="margin:18px 0 8px;">'+escapeText(m.name)+'</h3>'
      + '<div class="tbl-wrap"><table class="tbl"><tr><th>关卡</th><th>星星</th><th>做题</th><th>正确率</th></tr>';
    GAMES[m.id].forEach(g => {
      const s = stats[g.id] || {a:0, c:0};
      ta += s.a; tc += s.c;
      const rate = s.a ? Math.round(s.c / s.a * 100) : null;
      if (s.a >= 5 && rate < 70) weak.push({name:g.name, rate:rate});
      html += '<tr><td><span class="report-game-icon">'+appIconSvg(gameIconName(g.id,m.id))+'</span>'+escapeText(g.name)+'</td>'
        + '<td>'+gameStars(g.id)+'</td>'
        + '<td>'+s.a+'</td>'
        + '<td class="'+(rate===null?'':(rate>=80?'ok':(rate<70?'low':'')))+'">'
        + (rate===null ? '—' : rate+'%') + '</td></tr>';
    });
    html += '</table></div>';
  });
  $('#reportBody').innerHTML = html;
  $('#repStars').textContent = totalStars();
  $('#repAnswered').textContent = ta;
  $('#repRate').textContent = ta ? Math.round(tc/ta*100)+'%' : '—';
  $('#repWeak').textContent = weak.length
    ? '建议多练：' + weak.map(w => '《'+w.name+'》('+w.rate+'%)').join('、')
    : '暂无明显薄弱点，继续保持！';
}

/* ================= AI 口语伙伴 ================= */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, listening = false;
const SP = { scene:null, qi:0 };

function openSpeak(){
  renderSpeakHome();
  showScreen('speak');
}
function renderSpeakHome(){
  $('#speakHome').style.display = 'block';
  $('#speakPlay').style.display = 'none';
  $('#sceneGrid').innerHTML = SPEAK_SCENES.map(s =>
    '<button class="scene-card" onclick="startScene(\''+s.id+'\')">'
    + '<span class="s-icon">'+s.icon+'</span>'
    + '<span class="s-name">'+s.name+'</span>'
    + '<span class="s-sub">'+s.sub+'</span></button>'
  ).join('');
  updateHUD();
}
function startScene(id){
  SP.scene = SPEAK_SCENES.find(s => s.id === id);
  SP.qi = 0;
  $('#speakHome').style.display = 'none';
  $('#speakPlay').style.display = 'block';
  renderSpeakQ();
}
function renderSpeakQ(){
  const scene = SP.scene, q = scene.qs[SP.qi];
  $('#speakSceneName').textContent = scene.icon + ' ' + scene.name;
  $('#botBubble').textContent = q.bot;
  $('#botBubble').classList.add('en');
  $('#speakDisplay').textContent = q.show || '';
  $('#micStatus').textContent = SR ? '点击麦克风说出答案，或点下面的提示卡跟读' : '你的浏览器不支持语音识别，请点提示卡跟读';
  $('#micBtn').style.display = SR ? '' : 'none';
  $('#hintCards').innerHTML = q.hints.map((h,i) =>
    '<button class="hint-card" onclick="useHint('+i+')">'+h+'</button>').join('');
  $('#speakProgress').innerHTML = scene.qs.map((x,i) =>
    '<span class="'+(i<SP.qi?'on':(i===SP.qi?'cur':''))+'"></span>').join('');
  speak(q.bot, 'en-US');
}
function useHint(i){
  const q = SP.scene.qs[SP.qi];
  const text = q.hints[i];
  speak(text, 'en-US');
  setTimeout(() => speakInput(text, true, $('#hintCards').children[i]), 300);
}
function speakInput(text, fromHint, srcEl){
  if (!SP.scene) return;
  const q = SP.scene.qs[SP.qi];
  const t = (text || '').toLowerCase();
  const ok = q.keys.some(k => t.includes(k));
  track('speak', ok);
  if (ok){
    $('#micStatus').textContent = '🎉 ' + (fromHint ? '说得真好！' : '我听到啦，说得很棒！');
    $('#botBubble').textContent = q.ok;
    speak(q.ok, 'en-US');
    addStar('speak', srcEl || $('#micBtn'));
    dailyEvent('speak', 'english');
    setTimeout(() => {
      SP.qi++;
      if (SP.qi >= SP.scene.qs.length){
        addStar('speak', $('#micBtn')); addStar('speak', $('#micBtn')); addStar('speak', $('#micBtn'));
        $('#botBubble').textContent = 'You finished! Great job! 🎉';
        speak('You finished! Great job!', 'en-US');
        $('#speakDisplay').textContent = '🏆';
        $('#hintCards').innerHTML = '';
        $('#speakProgress').innerHTML = SP.scene.qs.map(() => '<span class="on"></span>').join('');
        setTimeout(() => { renderSpeakHome(); }, 3000);
      } else {
        renderSpeakQ();
      }
    }, 1600);
  } else {
    $('#micStatus').textContent = '没听清哦～跟着下面的卡片说一次试试';
  }
}
function toggleMic(){
  if (!SR) return;
  if (listening && rec){ try { rec.stop(); } catch(e){} return; }
  try {
    speechSynthesis.cancel();
    rec = new SR();
    rec.lang = 'en-US';
    rec.interimResults = false;
    rec.maxAlternatives = 3;
    rec.onstart = () => {
      listening = true;
      $('#micBtn').classList.add('listening');
      $('#micStatus').textContent = '正在聆听…请大声说';
    };
    rec.onresult = (e) => {
      const alt = [...e.results[0]].map(a => a.transcript).join(' | ');
      speakInput(alt, false);
    };
    rec.onerror = () => {
      listening = false;
      $('#micBtn').classList.remove('listening');
      $('#micStatus').textContent = '没有听到声音，再试一次或点提示卡';
    };
    rec.onend = () => {
      listening = false;
      $('#micBtn').classList.remove('listening');
    };
    rec.start();
  } catch(e){
    $('#micStatus').textContent = '无法使用麦克风，请点提示卡跟读';
  }
}

/* ================= 初始化 ================= */
function boot(){
  let active = null;
  try { active = localStorage.getItem('xxl4-active'); } catch(e){}
  renderProfiles();
  if (active && PROFILES.some(p => p.id === active)){
    loadProfile(active);
    renderHome();
    showScreen('home');
  } else {
    showScreen('profiles');
  }
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')){
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
}
$('#profileChip').onclick = () => { renderProfiles(); showScreen('profiles'); };
$('#gameBack').onclick = () => {
  if (reviewSession){ reviewBatch = null; renderReviews(); showScreen('review'); }
  else { renderSubject(CUR.subject); showScreen('subject'); }
};
$('#micBtn').onclick = toggleMic;
$('#micBtn').innerHTML = appIconSvg('mic');
$('#muteBtn').onclick = toggleMute;
$('#muteBtn').innerHTML = appIconSvg(muted ? 'mute' : 'sound');
$('#badgeOverlay').onclick = closeBadge;
$('#levelOverlay').onclick = closeLevel;
$('#shopCancel').onclick = closeShop;
$('#shopConfirm').onclick = confirmRedeem;
$('#shopOverlay').onclick = e => { if (e.target === $('#shopOverlay')) closeShop(); };
$('#gateInput').addEventListener('keydown', e => { if (e.key === 'Enter') confirmRedeem(); });
document.addEventListener('click', e => {
  if (e.target.closest('.subject-card,.game-card,.my-tool-card,.parent-center-card,.continue-learning-card,.hub-entry,.bottom-nav button,.back-btn,.scene-card,.picker-card,.hint-card,.cal-nav,.badge-modal .btn-ok')) sfx('click');
});
document.addEventListener('DOMContentLoaded', boot);
