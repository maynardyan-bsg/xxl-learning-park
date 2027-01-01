/* =========================================================
   小小学习乐园 · app.js
   原创儿童互动学习应用 · 本地存储，无需登录服务器
   ========================================================= */

const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

/* ================= 朗读（在线神经语音，失败时回退到浏览器语音） ================= */
let voices = [];
function loadVoices(){ if ('speechSynthesis' in window) voices = speechSynthesis.getVoices() || []; }
if ('speechSynthesis' in window) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
let speechAudio = null;
let speechAudioCleanup = null;
let speechRequestId = 0;
let speechResolve = null;
let speechTimer = null;
let speechSlowMode = false;
try { speechSlowMode = localStorage.getItem('xxl4-speech-slow') === '1'; } catch(e){}
function getSpeechAudio(){
  if (!speechAudio){
    speechAudio = new Audio();
    speechAudio.preload = 'auto';
    if ('referrerPolicy' in speechAudio) speechAudio.referrerPolicy = 'no-referrer';
  }
  return speechAudio;
}
function clearSpeechAudioListeners(){
  if (typeof speechAudioCleanup === 'function'){
    const cleanup = speechAudioCleanup;
    speechAudioCleanup = null;
    cleanup();
  }
}
function clearSpeechTimer(){
  if (speechTimer !== null && typeof clearTimeout === 'function'){
    clearTimeout(speechTimer);
    speechTimer = null;
  }
}
function toggleSlowSpeech(){
  speechSlowMode = !speechSlowMode;
  try { localStorage.setItem('xxl4-speech-slow', speechSlowMode ? '1' : '0'); } catch(e){}
  if (typeof renderSlowSpeechBtn === 'function') renderSlowSpeechBtn();
  if (typeof toast === 'function') toast(speechSlowMode ? '🐢 已开启慢速朗读（0.7×）' : '已恢复正常语速');
}
function renderSlowSpeechBtn(){
  const btn = typeof $ === 'function' ? $('#slowSpeechBtn') : null;
  if (!btn) return;
  btn.classList.toggle('active', speechSlowMode);
  btn.setAttribute('aria-pressed', String(speechSlowMode));
  btn.textContent = speechSlowMode ? '🐢 慢' : '🐢';
  btn.title = speechSlowMode ? '慢速朗读已开启（0.7×），点击恢复正常' : '开启慢速朗读（0.7×）';
}
function offlineSpeechUrl(text, lang){
  const manifest = typeof window !== 'undefined' && window.OFFLINE_AUDIO_MANIFEST;
  if (!manifest || typeof manifest !== 'object') return '';
  const langKey = String(lang || 'zh-CN').toLowerCase().startsWith('en') ? 'en' : 'zh';
  const cleaned = String(text || '').trim();
  if (!cleaned) return '';
  return manifest[langKey + '|' + cleaned] || '';
}
function speechUrl(text, lang){
  const localUrl = offlineSpeechUrl(text, lang);
  if (localUrl) return localUrl;
  if (typeof location !== 'undefined' && /\.github\.io$/i.test(location.hostname)){
    const language = String(lang || 'zh-CN').toLowerCase().startsWith('en') ? 'en' : 'zh';
    const spd = language === 'en' ? '3' : '4';
    return 'https://fanyi.baidu.com/gettts?lan=' + language
      + '&text=' + encodeURIComponent(text) + '&spd=' + spd + '&source=web';
  }
  return '/api/tts?text=' + encodeURIComponent(text)
    + '&lang=' + encodeURIComponent(lang || 'zh-CN') + '&v=1';
}
function prefetchSpeech(text, lang){
  if (!text || typeof fetch !== 'function') return;
  try {
    const request = fetch(speechUrl(text, lang), {referrerPolicy:'no-referrer'});
    if (request && request.catch) request.catch(() => {});
  } catch(e){}
}
function stopSpeech(){
  speechRequestId++;
  clearSpeechTimer();
  clearSpeechAudioListeners();
  if (speechResolve){
    const resolve = speechResolve;
    speechResolve = null;
    resolve('stopped');
  }
  if (speechAudio){
    try { speechAudio.pause(); speechAudio.currentTime = 0; } catch(e){}
  }
  if ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending)){
    speechSynthesis.cancel();
  }
}
function speakFallback(text, lang, requestId, finish, rate){
  if (requestId !== speechRequestId || !('speechSynthesis' in window)){
    finish('unavailable');
    return;
  }
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    u.rate = (rate && rate < 0.9) ? 0.62 : 0.82;
    const key = lang.slice(0,2).toLowerCase();
    const v = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(key));
    if (v) u.voice = v;
    let done = false;
    let fbTimer = null;
    const complete = status => {
      if (done) return;
      done = true;
      if (fbTimer !== null && typeof clearTimeout === 'function'){ clearTimeout(fbTimer); fbTimer = null; }
      finish(status);
    };
    u.onend = () => complete('fallback-ended');
    u.onerror = () => complete('fallback-error');
    if (typeof setTimeout === 'function'){
      fbTimer = setTimeout(() => complete('fallback-timeout'), 4500);
    }
    speechSynthesis.speak(u);
  } catch(e){ finish('fallback-error'); }
}
function speak(text, lang, options){
  if (!text) return Promise.resolve('empty');
  stopSpeech();
  const requestId = speechRequestId;
  const language = lang || 'zh-CN';
  const requestedRate = options && Number(options.rate);
  const rate = Number.isFinite(requestedRate) && requestedRate > 0.3 && requestedRate <= 2
    ? requestedRate : (speechSlowMode ? 0.7 : 1);
  const audio = getSpeechAudio();
  if ('referrerPolicy' in audio) audio.referrerPolicy = 'no-referrer';
  audio.src = speechUrl(text, language);
  const applyRate = () => {
    try {
      audio.playbackRate = rate;
      if ('preservesPitch' in audio) audio.preservesPitch = true;
    } catch(e){}
  };
  applyRate();
  return new Promise(resolve => {
    let settled = false;
    let switchingToFallback = false;
    let startedPlaying = false;
    speechResolve = resolve;
    const finish = value => {
      if (settled) return;
      settled = true;
      clearSpeechTimer();
      clearSpeechAudioListeners();
      if (speechResolve === resolve) speechResolve = null;
      resolve(value);
    };
    const fallback = () => {
      if (settled || switchingToFallback) return;
      if (requestId !== speechRequestId){ finish('stopped'); return; }
      clearSpeechTimer();
      clearSpeechAudioListeners();
      switchingToFallback = true;
      speakFallback(text, language, requestId, finish, rate);
    };
    const onPlaying = () => {
      if (requestId !== speechRequestId) return;
      startedPlaying = true;
      clearSpeechTimer();
    };
    const onEnded = () => {
      if (requestId !== speechRequestId) return;
      finish('online-ended');
    };
    const onError = () => {
      if (requestId !== speechRequestId) return;
      fallback();
    };
    const onLoaded = () => {
      if (requestId !== speechRequestId) return;
      applyRate();
    };
    audio.addEventListener('playing', onPlaying, {once:true});
    audio.addEventListener('ended', onEnded, {once:true});
    audio.addEventListener('error', onError, {once:true});
    audio.addEventListener('loadedmetadata', onLoaded, {once:true});
    speechAudioCleanup = () => {
      if (typeof audio.removeEventListener === 'function'){
        audio.removeEventListener('playing', onPlaying);
        audio.removeEventListener('ended', onEnded);
        audio.removeEventListener('error', onError);
        audio.removeEventListener('loadedmetadata', onLoaded);
      }
    };
    if (typeof setTimeout === 'function'){
      speechTimer = setTimeout(() => {
        if (!startedPlaying && !settled) fallback();
      }, 4000);
    }
    const playing = audio.play();
    if (playing && playing.catch){
      playing.catch(err => {
        if (!err || err.name !== 'AbortError') fallback();
      });
    }
  });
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
let nightMode = false;
try { nightMode = localStorage.getItem('xxl4-night-mode') === '1'; } catch(e){}
function applyNightMode(){
  if (typeof document !== 'undefined' && document.body){
    document.body.classList.toggle('night-mode', nightMode);
    document.body.dataset.theme = nightMode ? 'night' : 'day';
  }
  const btn = $('#nightModeBtn');
  if (btn){
    btn.classList.toggle('active', nightMode);
    btn.setAttribute('aria-pressed', String(nightMode));
    btn.textContent = nightMode ? '☀️' : '🌙';
    btn.title = nightMode ? '切换回日间暖纸模式' : '开启睡前暖光夜读模式';
  }
}
function toggleNightMode(){
  nightMode = !nightMode;
  try { localStorage.setItem('xxl4-night-mode', nightMode ? '1' : '0'); } catch(e){}
  applyNightMode();
  if (typeof sfx === 'function') sfx('click');
  if (typeof toast === 'function') toast(nightMode ? '🌙 已开启睡前暖光夜读模式' : '☀️ 已切换回日间模式');
}

/* ================= 账号系统 ================= */
const PROFILES = [
  { id:'shuyao', name:'舒窈', avatar:'🦊', img:'avatar-shuyao.svg' },
  { id:'shuyi',  name:'舒祎', avatar:'🐼', img:'avatar-shuyi.svg' }
];
let P = null;            // 当前账号
let stars = {};          // {gameId: 星星数}
let stats = {};          // {gameId: {a:尝试, c:正确}}
let mastery = {};        // {skillId: {首次正确、提示、掌握度等证据}}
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
  try { mastery = JSON.parse(localStorage.getItem(lsKey('mastery')) || '{}') || {}; } catch(e){ mastery = {}; }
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
  syncMilestoneDressupGifts(false);
  startStudyTimer();
}
function saveStars(){ try { localStorage.setItem(lsKey('stars'), JSON.stringify(stars)); } catch(e){} }
function saveStats(){ try { localStorage.setItem(lsKey('stats'), JSON.stringify(stats)); } catch(e){} }
function saveMastery(){ try { localStorage.setItem(lsKey('mastery'), JSON.stringify(mastery)); } catch(e){} }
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
    mastery:typeof mastery === 'undefined' ? {} : mastery,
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
function dailyLimitMs(){
  if (typeof getStudyPlanSettings === 'function'){
    return getStudyPlanSettings().minutesPerDay * 60 * 1000;
  }
  const saved = typeof EXTRA !== 'undefined' && EXTRA && EXTRA.studyPlan && EXTRA.studyPlan.minutesPerDay;
  if ([10, 15].includes(Number(saved))) return Number(saved) * 60 * 1000;
  return STUDY_DAILY_LIMIT_MS;
}
function renderStudyClock(){
  if (!studyClockState) return;
  const limitMinutes = Math.floor(dailyLimitMs() / 60000);
  const sessionMinutes = Math.floor(studyClockState.sessionMs / 60000);
  const dailyMinutes = Math.floor(studyClockState.dailyActiveMs / 60000);
  const sessionNode = $('#studySessionMinutes');
  const dailyNode = $('#studyTodayMinutes');
  const dailyLimitNode = $('#studyTodayLimitSuffix');
  const planNode = $('#planTimeProgress');
  if (sessionNode) sessionNode.textContent = sessionMinutes;
  if (dailyNode) dailyNode.textContent = dailyMinutes;
  if (dailyLimitNode) dailyLimitNode.textContent = studyClockState.dailyLimitUnlocked
    ? ' 分钟 · 家长已解锁' : '/'+limitMinutes+' 分钟';
  if (planNode) planNode.textContent = '本次学习 '+sessionMinutes+' 分钟 · 今日累计 '+dailyMinutes
    +'/'+limitMinutes+' 分钟'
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
  const desc = $('#dailyLimitDesc');
  if (desc){
    const limitMinutes = Math.floor(dailyLimitMs() / 60000);
    desc.textContent = '每日可使用 '+limitMinutes+' 分钟。想继续学习，请家长完成确认；解锁后可使用到今天结束。';
  }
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
  const limitMs = dailyLimitMs();
  if (!studyClockState.dailyLimitUnlocked && studyClockState.dailyActiveMs >= limitMs){
    studyClockState.dailyActiveMs = limitMs;
    showDailyLimitOverlay();
    persistStudyClock();
    renderStudyClock();
    return;
  }
  const visible = document.visibilityState !== 'hidden';
  const recentlyActive = now - studyClockState.lastActivityAt <= STUDY_IDLE_TIMEOUT_MS;
  if (visible && recentlyActive && !studyClockState.reminderVisible){
    const activeElapsed = studyClockState.dailyLimitUnlocked
      ? elapsed : Math.min(elapsed, limitMs - studyClockState.dailyActiveMs);
    studyClockState.sessionMs += activeElapsed;
    studyClockState.dailyActiveMs += activeElapsed;
    if (!studyClockState.dailyLimitUnlocked && studyClockState.dailyActiveMs >= limitMs){
      studyClockState.dailyActiveMs = limitMs;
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
  const limitMs = dailyLimitMs();
  const dailyActiveMs = dailyLimitUnlocked ? savedDailyActiveMs
    : Math.min(savedDailyActiveMs, limitMs);
  dailyLimitGateAnswer = null;
  const now = Date.now();
  studyClockState = {
    date:today, dailyActiveMs, sessionMs:0, lastActivityAt:now, lastTickAt:now,
    lastSavedAt:now, restingUntil:0, reminderVisible:false, dailyLimitUnlocked
  };
  hideStudyBreakOverlay();
  hideDailyLimitOverlay();
  if (dailyActiveMs >= limitMs && !dailyLimitUnlocked) showDailyLimitOverlay();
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
function getStarPenaltyMode(){
  const mode = typeof EXTRA !== 'undefined' && EXTRA && EXTRA.starPenaltyMode;
  return ['strict','gentle','encourage'].includes(mode) ? mode : 'strict';
}
function setStarPenaltyMode(mode){
  if (!['strict','gentle','encourage'].includes(mode)) return;
  if (typeof EXTRA !== 'undefined' && EXTRA){
    EXTRA.starPenaltyMode = mode;
    if (typeof saveExtra === 'function') saveExtra();
  }
  if (typeof renderParentCenter === 'function') renderParentCenter();
  if (typeof toast === 'function') toast('已更新答错扣星设置');
}
function shouldPenalizeStar(gid, options){
  const mode = getStarPenaltyMode();
  if (mode === 'encourage') return false;
  if (mode === 'gentle'){
    const streak = options && Number.isInteger(options.wrongStreak)
      ? options.wrongStreak
      : (typeof stats !== 'undefined' && stats && stats[gid] ? (stats[gid].wrongStreak || 0) : 0);
    return streak >= 2 && streak % 2 === 0;
  }
  return true;
}
function loseStar(gid, options){
  if (!shouldPenalizeStar(gid, options)) return false;
  if (availableStars() <= 0) return false;
  const source = [gid, ...Object.keys(stars).filter(key => key !== gid)]
    .find(key => Number(stars[key]) > 0);
  if (!source) return false;
  stars[source] = Number(stars[source]) - 1;
  if (!stars[source]) delete stars[source];
  saveStars();
  if (typeof starLog !== 'undefined' && starLog && typeof todayStr === 'function'){
    const today = todayStr();
    if (starLog[today] > 0){
      starLog[today]--;
      if (!starLog[today]) delete starLog[today];
      if (typeof saveStarLog === 'function') saveStarLog();
    }
  }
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
function isoWeekKey(dateStr){
  const parts = String(dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return '';
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  const day = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - day);
  return todayStr(d);
}
function computeStreakInfo(){
  const set = new Set(checkins);
  if (!set.size) return {streak:0, shieldedDays:[], usedThisWeek:false};
  const usedWeeks = new Set();
  const shieldedDays = [];
  let streak = 0;
  let d = new Date();
  if (!set.has(todayStr(d))) d.setDate(d.getDate() - 1);
  while (true){
    const ds = todayStr(d);
    if (set.has(ds)){
      streak++;
      d.setDate(d.getDate() - 1);
      continue;
    }
    if (streak > 0){
      const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
      const prevStr = todayStr(prev);
      const wk = isoWeekKey(ds);
      if (set.has(prevStr) && wk && !usedWeeks.has(wk)){
        usedWeeks.add(wk);
        shieldedDays.push(ds);
        streak++;
        d.setDate(d.getDate() - 1);
        continue;
      }
    }
    break;
  }
  const currentWk = isoWeekKey(todayStr());
  return {streak, shieldedDays, usedThisWeek:usedWeeks.has(currentWk)};
}
function currentStreak(){
  return computeStreakInfo().streak;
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
  const streakInfo = computeStreakInfo();
  const shieldedSet = new Set(streakInfo.shieldedDays);
  let html = ['一','二','三','四','五','六','日'].map(d => '<div class="cal-dow">'+d+'</div>').join('');
  for (let i=0;i<offset;i++) html += '<div class="cal-day blank"></div>';
  for (let d=1; d<=days; d++){
    const ds = y + '-' + String(m+1).padStart(2,'0') + '-' + String(d).padStart(2,'0');
    const stamped = checkins.includes(ds);
    const shielded = !stamped && shieldedSet.has(ds);
    html += '<div class="cal-day'+(ds===today?' today':'')+(shielded?' shielded':'')+'" title="'+(stamped?'已打卡':(shielded?'休息保护卡已守护':''))+'">'
      + (stamped ? '<span class="stamp">'+appIconSvg('star')+'</span>' : (shielded ? '<span class="stamp shield" aria-label="休息保护">🛡️</span>' : d)) + '</div>';
  }
  $('#calGrid').innerHTML = html;
  const shieldHint = streakInfo.usedThisWeek ? ' · 🛡️ 本周保护卡已自动生效' : ' · 🛡️ 本周休息保护卡：可用（1次）';
  $('#calStreak').innerHTML = appIconSvg('calendar')+'连续打卡 <b>' + streakInfo.streak + '</b> 天 · 累计 <b>' + checkins.length + '</b> 天' + shieldHint;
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
  {id:'letter',  icon:'🔠', name:'字母启蒙星', desc:'字母 A–Z 关卡累计获得 10 颗星', test:()=>gameStars('en-letters-am')+gameStars('en-letters-nz')>=10},
  {id:'listen',  icon:'👂', name:'听词小达人', desc:'看图听词关卡累计获得 10 颗星', test:()=>gameStars('en-colors')+gameStars('en-animals')+gameStars('en-daily')+gameStars('en-family')+gameStars('en-nature')+gameStars('en-actions')>=10},
  {id:'speak',   icon:'🗣️', name:'英语小勇士', desc:'英语学科累计获得 15 颗星', test:()=>subjectStars('english')>=15},
  {id:'science', icon:'🔬', name:'科学小侦探', desc:'科学关卡累计 15 颗星', test:()=>subjectStars('science')>=15},
  {id:'streak3', icon:'🔥', name:'坚持三天',   desc:'连续打卡 3 天', test:()=>currentStreak()>=3},
  {id:'streak7', icon:'🏆', name:'七日之星',   desc:'连续打卡 7 天', test:()=>currentStreak()>=7},
  {id:'lab3',    icon:'🧪', name:'小小实验家', desc:'完成 3 个科学实验', test:()=>extraArr('labs').length>=3},
  {id:'lab6',    icon:'🚀', name:'科学探险王', desc:'完成 6 个科学实验', test:()=>extraArr('labs').length>=6},
  {id:'math_life', icon:'🧭', name:'生活小管家', desc:'方位与排队、认识人民币累计 10 颗星', test:()=>gameStars('space')+gameStars('money')>=10},
  {id:'hanzi100', icon:'🎓', name:'识字百字王', desc:'认出 100 个不同汉字', test:()=>knownCharacterCount()>=100}
];
const BADGE_ART = {
  first:{glyph:'star', tone:'gold'},
  s10:{glyph:'star', tone:'amber'},
  s30:{glyph:'star', tone:'orange'},
  s100:{glyph:'star', tone:'indigo'},
  py:{glyph:'chinese', tone:'coral'},
  char:{glyph:'chinese', tone:'rose'},
  sent:{glyph:'word', tone:'rose'},
  add20:{glyph:'math', tone:'blue'},
  sub20:{glyph:'math', tone:'sky'},
  clock:{glyph:'clock', tone:'sky'},
  letter:{glyph:'english', tone:'green'},
  listen:{glyph:'sound', tone:'green'},
  speak:{glyph:'speak', tone:'green'},
  science:{glyph:'science', tone:'violet'},
  streak3:{glyph:'calendar', tone:'orange'},
  streak7:{glyph:'badge', tone:'gold'},
  lab3:{glyph:'science', tone:'violet'},
  lab6:{glyph:'science', tone:'indigo'},
  math_life:{glyph:'compare', tone:'blue'},
  hanzi100:{glyph:'chinese', tone:'gold'}
};
const BADGE_TONES = {
  gold:   {rim:['#fff6c9','#f2b02f'], disc:['#ffd966','#e98a1a'], ribbon:['#ff9a6b','#e0553f']},
  amber:  {rim:['#ffedb8','#ef9f35'], disc:['#ffc45c','#e57a15'], ribbon:['#ffb05c','#e8792f']},
  orange: {rim:['#ffe1c4','#f39b52'], disc:['#ffb46b','#df6e1e'], ribbon:['#ff9d5c','#d9642e']},
  coral:  {rim:['#ffdac9','#ef8874'], disc:['#ff9e8a','#d85a55'], ribbon:['#ff8f9e','#d94b68']},
  rose:   {rim:['#ffdce9','#ef89b1'], disc:['#ffa8c8','#d45a90'], ribbon:['#ff9ec7','#c94b86']},
  sky:    {rim:['#dcf0ff','#7ab6e8'], disc:['#90caf5','#3f86c9'], ribbon:['#8fd0ff','#4b8fd8']},
  blue:   {rim:['#d8e9ff','#789de8'], disc:['#8fb4ff','#486fc9'], ribbon:['#8fa8ff','#4f6bd6']},
  green:  {rim:['#daf5e1','#70c08a'], disc:['#8fdc9f','#3e9860'], ribbon:['#8fe0a5','#3f9d63']},
  teal:   {rim:['#d5f4ef','#5fb5af'], disc:['#7dd8cf','#2f8f8b'], ribbon:['#7fd9d2','#2f9999']},
  violet: {rim:['#e9ddff','#9a83df'], disc:['#b7a0f5','#7458c9'], ribbon:['#b89cf7','#7a59d1']},
  indigo: {rim:['#dedeff','#7979df'], disc:['#9e9ef7','#5454c9'], ribbon:['#9a9cff','#5b5bd6']}
};
const BADGE_GLYPHS = {
  star:'<path d="m24 5 5.7 11.6 12.8 1.9-9.2 9 2.2 12.7L24 34.2l-11.5 6 2.2-12.7-9.2-9 12.8-1.9z"/>',
  chinese:'<path d="M6 11q9-4 18 2v26q-9-6-18-2zM42 11q-9-4-18 2v26q9-6 18-2z"/><path d="M12 19h8M12 25h8M28 19h8M28 25h8"/>',
  word:'<path d="M10 7h21l7 7v27H10zM31 7v8h7M16 22h16M16 29h16M16 36h10"/>',
  math:'<rect x="10" y="6" width="28" height="36" rx="5"/><path d="M16 13h16v7H16zM17 27h2M24 27h2M31 27h1M17 34h2M24 34h2M31 34h1"/>',
  clock:'<circle cx="24" cy="24" r="18"/><path d="M24 13v12l8 5"/>',
  english:'<path d="M7 9h34v24H23l-9 8v-8H7z"/><path d="M16 25l5-12 5 12M18 21h7M29 19h7M29 24h7"/>',
  sound:'<path d="M8 19h8l10-8v26l-10-8H8z"/><path d="M31 18q8 6 0 12M35 13q13 11 0 22"/>',
  speak:'<path d="M7 10h34v24H23l-10 8v-8H7z"/><path d="M17 20v5M24 16v13M31 19v7"/>',
  science:'<path d="M18 7h12M21 7v12L11 37a3 3 0 0 0 3 4h20a3 3 0 0 0 3-4L27 19V7"/><path d="M16 31h16M19 26h10"/>',
  calendar:'<rect x="7" y="10" width="34" height="31" rx="4"/><path d="M15 6v8M33 6v8M7 19h34M15 26h4M25 26h4M15 33h4M25 33h4"/>',
  badge:'<circle cx="24" cy="18" r="12"/><path d="m18 29-3 14 9-5 9 5-3-14M24 11l2.2 4.5 5 .7-3.6 3.5.8 5-4.4-2.4-4.4 2.4.8-5-3.6-3.5 5-.7z"/>',
  learn:'<path d="M6 11q9-4 18 2v26q-9-6-18-2zM42 11q-9-4-18 2v26q9-6 18-2z"/><path d="M11 18q5-2 9 1M37 18q-5-2-9 1"/>',
  compare:'<path d="M7 15h34M7 33h34M18 9 8 15l10 6M30 27l10 6-10 6"/>'
};
let badgeArtSeq = 0;
function badgeArt(badge, options){
  const opts = options || {};
  let meta = BADGE_ART[badge.id];
  if (!meta && /^lv\d+$/.test(badge.id)){
    const tones = ['sky','green','amber','rose','violet','teal','orange','indigo','gold'];
    meta = {glyph:'badge', tone:tones[(Number(badge.id.slice(2)) - 2) % tones.length]};
  }
  meta = meta || {glyph:'badge', tone:'gold'};
  const locked = !!opts.locked;
  const tone = locked
    ? {rim:['#ece7df','#b8b0a4'], disc:['#d8d2c8','#a59d90'], ribbon:['#cbc4b9','#a39b8e']}
    : (BADGE_TONES[meta.tone] || BADGE_TONES.gold);
  const uid = 'ba' + (++badgeArtSeq);
  let petals = '';
  for (let i = 0; i < 12; i++){
    const angle = i * Math.PI / 6;
    const px = (48 + 30 * Math.cos(angle)).toFixed(1);
    const py = (44 + 30 * Math.sin(angle)).toFixed(1);
    petals += '<circle cx="'+px+'" cy="'+py+'" r="7.4" fill="url(#'+uid+'rim)"/>';
  }
  const glyph = locked
    ? '<rect x="31" y="40" width="34" height="26" rx="7"/><path d="M38 40v-7a10 10 0 0 1 20 0v7"/><circle cx="48" cy="52" r="3.4"/>'
    : '<g transform="translate(25.2 21.2) scale(.95)">'+(BADGE_GLYPHS[meta.glyph] || BADGE_GLYPHS.badge)+'</g>';
  return '<svg class="badge-art'+(locked?' is-locked':'')+'" viewBox="0 0 96 96" aria-hidden="true" focusable="false">'
    + '<defs>'
    + '<linearGradient id="'+uid+'rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+tone.rim[0]+'"/><stop offset="1" stop-color="'+tone.rim[1]+'"/></linearGradient>'
    + '<radialGradient id="'+uid+'disc" cx="35%" cy="28%" r="80%"><stop offset="0" stop-color="'+tone.disc[0]+'"/><stop offset="1" stop-color="'+tone.disc[1]+'"/></radialGradient>'
    + '<linearGradient id="'+uid+'rib" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="'+tone.ribbon[0]+'"/><stop offset="1" stop-color="'+tone.ribbon[1]+'"/></linearGradient>'
    + '</defs>'
    + '<path d="M33 61 L24 92 L41 84 L48 94 Z" fill="url(#'+uid+'rib)" stroke="'+tone.ribbon[1]+'" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<path d="M63 61 L72 92 L55 84 L48 94 Z" fill="url(#'+uid+'rib)" stroke="'+tone.ribbon[1]+'" stroke-width="1.6" stroke-linejoin="round"/>'
    + petals
    + '<circle cx="48" cy="44" r="33" fill="url(#'+uid+'rim)" stroke="'+tone.rim[1]+'" stroke-width="2.2"/>'
    + '<circle cx="48" cy="44" r="27" fill="url(#'+uid+'disc)" stroke="rgba(255,255,255,.7)" stroke-width="1.6"/>'
    + '<path d="M28 35a23 23 0 0 1 27-12" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" opacity=".5"/>'
    + '<g fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">'+glyph+'</g>'
    + (locked ? '' : '<path d="M75 17l2.2 4.6 4.8 2.2-4.8 2.2L75 31l-2.2-5-4.8-2.2 4.8-2.2z" fill="#fff6c9" opacity=".95"/>'
      + '<path d="M20 21l1.7 3.5 3.5 1.7-3.5 1.7L20 31.4l-1.7-3.5-3.5-1.7 3.5-1.7z" fill="#fff6c9" opacity=".85"/>')
    + '</svg>';
}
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
  if (typeof syncMilestoneDressupGifts === 'function') syncMilestoneDressupGifts(true);
  pumpBadges();
}
function pumpBadges(){
  if (badgeShowing || !badgeQueue.length) return;
  badgeShowing = true;
  const b = badgeQueue.shift();
  $('#badgeMedal').innerHTML = badgeArt(b);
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
      + '<span class="b-icon">'+badgeArt(b, {locked:!got})+'</span>'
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
    const levelChar = $('#levelCharacter');
    if (levelChar && typeof renderVirtualCharacter === 'function' && typeof getDressupState === 'function'){
      levelChar.innerHTML = renderVirtualCharacter(getDressupState(), {mini:true});
    }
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
  {id:'any5',    name:'答对 5 道题',           target:5,  type:'any'},
  {id:'math5',   name:'答对 5 道数学题',       target:5,  type:'subject', sid:'math'},
  {id:'cn5',     name:'答对 5 道语文题',       target:5,  type:'subject', sid:'chinese'},
  {id:'en3',     name:'答对 3 道英语题',       target:3,  type:'subject', sid:'english'},
  {id:'sci3',    name:'答对 3 道科学题',       target:3,  type:'subject', sid:'science'},
  {id:'star10',  name:'收集 10 颗星星',        target:10, type:'stars'},
  {id:'two',     name:'学习 2 个不同学科',     target:2,  type:'subjects'},
  {id:'review1', name:'复习 1 项错题或生字',   target:1,  type:'review', light:true},
  {id:'lab1',    name:'完成 1 个科学探究步骤', target:1,  type:'lab',    light:true},
  {id:'trace3',  name:'用田字格描 3 个汉字',   target:3,  type:'trace',  light:true}
];
function ensureDaily(){
  const t = todayStr();
  if (daily && daily.date === t
      && Array.isArray(daily.tasks) && daily.tasks.every(task => TASK_POOL.some(def => def.id === task.id))){
    if (!Number.isFinite(daily.answers)) daily.answers = 0;
    return;
  }
  const day = Math.max(0, Math.floor((Date.now() - startDate) / 86400000));
  const corePool = TASK_POOL.filter(x => !x.light);
  const lightPool = TASK_POOL.filter(x => x.light);
  const picks = [];
  const coreCands = [corePool[day % corePool.length], corePool[(day * 3 + 1) % corePool.length]];
  coreCands.forEach(def => { if (def && !picks.includes(def.id)) picks.push(def.id); });
  const lightPick = lightPool[day % lightPool.length];
  if (lightPick && !picks.includes(lightPick.id)) picks.push(lightPick.id);
  for (const def of TASK_POOL){
    if (picks.length >= 3) break;
    if (!picks.includes(def.id)) picks.push(def.id);
  }
  daily = { date: t, tasks: picks.slice(0,3).map(id => ({ id, prog: 0, done: false })), subs: [], answers:0 };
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
    else if (def.type === 'review' && kind === 'review') inc = 1;
    else if (def.type === 'lab' && kind === 'lab') inc = 1;
    else if (def.type === 'trace' && kind === 'trace') inc = 1;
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
    cloud:'<path d="M14 36h22a8 8 0 0 0 1-16 13 13 0 0 0-24-3 10 10 0 0 0 1 19z"/><path d="M24 32V19m-5 5 5-5 5 5"/>',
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
  if (task.type === 'review') return 'review';
  if (task.type === 'lab') return 'science';
  if (task.type === 'trace') return 'chinese';
  if (task.type === 'subjects') return 'learn';
  return 'check';
}
function gameIconName(gameId, subject){
  const icons = {
    'hanzi-shapes':'shapes', py:'chinese', sent:'word', antonym:'opposites', zhengti:'sound',
    measure:'shapes', tone:'sound',
    'life-tools':'math', word:'word', calc10:'math', add10:'math', add20:'math', sub20:'math',
    compare:'compare', pattern:'pattern', space:'shapes', money:'number', mixed:'math', 'clock-adv':'clock', clock:'clock',
    'en-letters-am':'english', 'en-letters-nz':'english',
    'en-colors':'sound', 'en-animals':'sound', 'en-daily':'sound', 'en-family':'sound', 'en-nature':'sound', 'en-actions':'sound',
    'en-picture-word':'word', 'en-talk':'speak', 'en-phonics':'sound', 'en-reading':'learn',
    senses:'science', sort:'sort', weather:'weather', home:'home', body:'science', nature:'weather'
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
function rankHonorArt(){
  return '<span class="rank-honor" aria-label="第一名皇冠和金牌">'
    + '<svg class="honor-crown" viewBox="0 0 64 48" aria-hidden="true" focusable="false">'
    + '<defs><linearGradient id="rankCrownGold" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#fff7b8"/><stop offset=".48" stop-color="#ffd54f"/><stop offset="1" stop-color="#e89612"/>'
    + '</linearGradient></defs>'
    + '<path d="M8 35 L5 13 L19 23 L32 5 L45 23 L59 13 L56 35 Z" fill="url(#rankCrownGold)" stroke="#b06f06" stroke-width="2.8" stroke-linejoin="round"/>'
    + '<path d="M9.5 35h45l-2.6 8H12.1Z" fill="#f7b72b" stroke="#b06f06" stroke-width="2.6" stroke-linejoin="round"/>'
    + '<circle cx="32" cy="5.5" r="4.2" fill="#fffbe0" stroke="#b06f06" stroke-width="2.2"/>'
    + '<circle cx="19" cy="23" r="2.8" fill="#ff6f85" stroke="#b23f55" stroke-width="1.4"/>'
    + '<circle cx="45" cy="23" r="2.8" fill="#ff6f85" stroke="#b23f55" stroke-width="1.4"/>'
    + '<circle cx="32" cy="26" r="3.2" fill="#6fc3ff" stroke="#2f78b5" stroke-width="1.4"/>'
    + '<circle cx="20" cy="39" r="1.8" fill="#fff8d6"/><circle cx="32" cy="39" r="1.8" fill="#fff8d6"/><circle cx="44" cy="39" r="1.8" fill="#fff8d6"/>'
    + '<path d="M12 28 Q18 24 24 27" fill="none" stroke="#fffbe4" stroke-width="2.2" stroke-linecap="round" opacity=".8"/>'
    + '</svg>'
    + '<svg class="honor-medal" viewBox="0 0 48 60" aria-hidden="true" focusable="false">'
    + '<defs><radialGradient id="rankMedalGold" cx="35%" cy="30%" r="78%">'
    + '<stop offset="0" stop-color="#fff6b5"/><stop offset=".55" stop-color="#ffcf4a"/><stop offset="1" stop-color="#e08e0a"/>'
    + '</radialGradient><linearGradient id="rankMedalRibbon" x1="0" y1="0" x2="0" y2="1">'
    + '<stop offset="0" stop-color="#ff7a86"/><stop offset="1" stop-color="#d93b52"/>'
    + '</linearGradient></defs>'
    + '<path d="M15 30 L9 57 L24 49 L24 34 Z" fill="url(#rankMedalRibbon)" stroke="#b62d43" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<path d="M33 30 L39 57 L24 49 L24 34 Z" fill="url(#rankMedalRibbon)" stroke="#b62d43" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<path d="M13 34 L11 49" stroke="#ffd0d5" stroke-width="2" stroke-linecap="round" opacity=".7"/>'
    + '<circle cx="24" cy="24" r="19" fill="url(#rankMedalGold)" stroke="#b06f06" stroke-width="2.6"/>'
    + '<circle cx="24" cy="24" r="14.6" fill="#fff0ad" stroke="#d89a16" stroke-width="1.6"/>'
    + '<path d="M24 13.8l3 6.2 6.8 1-4.9 4.8 1.2 6.8L24 29.4l-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1z" fill="#f1a51c" stroke="#b06f06" stroke-width="1.4" stroke-linejoin="round"/>'
    + '<path d="M12.5 18.5 Q18 11.5 26.5 10.5" fill="none" stroke="#fffdf0" stroke-width="2.4" stroke-linecap="round" opacity=".85"/>'
    + '</svg></span>';
}
function renderBoard(){
  const rows = PROFILES.map(p => ({p, score:profileTotalStars(p)}))
    .sort((a, b) => b.score - a.score);
  $('#boardList').innerHTML = rows.map((r, i) =>
    '<div class="board-row'+(r.p.id === P.id ? ' me' : '')+(i === 0 ? ' board-first' : '')+'">'
    + '<span class="rank rank-'+Math.min(i+1,3)+'">'+(i+1)+'</span>'
    + (i === 0 ? rankHonorArt() : '')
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
const FAMILY_CONFIG_KEY = 'xxl4-family-config';
const DEFAULT_EN_NAMES = {shuyao:'Yao', shuyi:'Yi'};
function defaultFamilyConfig(){
  return {
    coTarget:30,
    coReward:'周末家庭电影夜 / 公园野餐',
    customShop:null,
    enNames:{...DEFAULT_EN_NAMES},
    updatedAt:0
  };
}
function getFamilyConfig(){
  const base = defaultFamilyConfig();
  let shared = null;
  try { shared = JSON.parse(localStorage.getItem(FAMILY_CONFIG_KEY) || 'null'); } catch(e){}
  const profileCopy = typeof EXTRA !== 'undefined' && EXTRA && EXTRA.familyConfig ? EXTRA.familyConfig : null;
  const winner = (shared && profileCopy)
    ? ((Number(profileCopy.updatedAt) || 0) > (Number(shared.updatedAt) || 0) ? profileCopy : shared)
    : (shared || profileCopy || {});
  const coTarget = Number.isInteger(Number(winner.coTarget)) && Number(winner.coTarget) >= 5 && Number(winner.coTarget) <= 500
    ? Number(winner.coTarget) : base.coTarget;
  const coReward = typeof winner.coReward === 'string' && winner.coReward.trim()
    ? winner.coReward.trim().slice(0, 40) : base.coReward;
  const enNames = {...base.enNames, ...(winner.enNames && typeof winner.enNames === 'object' ? winner.enNames : {})};
  const customShop = Array.isArray(winner.customShop) && winner.customShop.length
    ? winner.customShop.filter(it => it && typeof it.id === 'string' && typeof it.name === 'string' && it.name.trim() && Number(it.cost) > 0)
        .map(it => ({id:it.id, name:it.name.trim().slice(0,24), desc:String(it.desc || '家庭小奖励，兑换前需家长确认。').trim().slice(0,60), cost:Math.max(1, Math.min(999, Math.round(Number(it.cost))))}))
    : null;
  return {coTarget, coReward, customShop:customShop && customShop.length ? customShop : null, enNames, updatedAt:Number(winner.updatedAt) || 0};
}
function saveFamilyConfig(patch){
  const next = {...getFamilyConfig(), ...patch, updatedAt:Date.now()};
  try { localStorage.setItem(FAMILY_CONFIG_KEY, JSON.stringify(next)); } catch(e){}
  if (typeof EXTRA !== 'undefined' && EXTRA){
    EXTRA.familyConfig = next;
    if (typeof saveExtra === 'function') saveExtra();
  }
  return next;
}
function getShopItems(){
  const cfg = getFamilyConfig();
  return cfg.customShop && cfg.customShop.length ? cfg.customShop : SHOP;
}
function getProfileEnglishName(){
  if (typeof P === 'undefined' || !P) return 'Mimi';
  const cfg = getFamilyConfig();
  const raw = cfg.enNames && cfg.enNames[P.id];
  const clean = typeof raw === 'string' ? raw.replace(/[^A-Za-z -]/g, '').trim().slice(0, 18) : '';
  return clean || DEFAULT_EN_NAMES[P.id] || 'Mimi';
}
function personalizeEnglishPhrase(text, zhText){
  const name = getProfileEnglishName();
  if (text === 'My name is Mimi.'){
    return {en:'My name is '+name+'.', zh:'我叫'+name+'。'};
  }
  return {en:text, zh:zhText};
}
function parseCustomHanziInput(raw){
  const chars = [];
  const seen = new Set();
  for (const ch of Array.from(String(raw || ''))){
    if (/^[\u3400-\u9fff]$/.test(ch) && !seen.has(ch)){
      seen.add(ch);
      chars.push(ch);
      if (chars.length >= 40) break;
    }
  }
  return chars;
}
function getCustomHanziPack(){
  return typeof EXTRA !== 'undefined' && EXTRA && Array.isArray(EXTRA.customHanziPack)
    ? EXTRA.customHanziPack.filter(ch => /^[\u3400-\u9fff]$/.test(ch))
    : [];
}
let customHanziQueue = null;
function saveCustomHanziPack(raw){
  const chars = parseCustomHanziInput(raw);
  if (!chars.length){
    if (typeof toast === 'function') toast('请输入至少 1 个汉字再保存哦');
    return [];
  }
  EXTRA.customHanziPack = chars;
  saveExtra();
  if (typeof renderParentCenter === 'function') renderParentCenter();
  if (typeof toast === 'function') toast('✅ 已保存本周生字包（共 '+chars.length+' 个字）');
  return chars;
}
function clearCustomHanziPack(){
  EXTRA.customHanziPack = [];
  saveExtra();
  if (typeof renderParentCenter === 'function') renderParentCenter();
  if (typeof toast === 'function') toast('已清空本周生字包');
}
function startCustomHanziPractice(){
  const pack = getCustomHanziPack();
  if (!pack.length){
    toast('请先在上方输入并保存本周生字');
    return false;
  }
  reviewSession = null;
  reviewBatch = null;
  gameRoundAnswered = 0;
  CUR.subject = 'chinese';
  CUR.game = 'py';
  customHanziQueue = {chars:pack.slice(), index:0};
  if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  $('#gameTitle').textContent = '本周生字包（共 '+pack.length+' 字）';
  updateHUD();
  showScreen('game');
  renderQuestion(makeHanziReviewQuestion(pack[0]));
  return true;
}
function renderFamilyCoopCard(){
  const container = $('#familyCoopCard');
  if (!container || typeof PROFILES === 'undefined') return;
  const cfg = getFamilyConfig();
  const weekStart = weekStartStr(0);
  const members = PROFILES.map(p => ({p, weekly:scoreSince(p.id, weekStart, '9999-12-31')}));
  const totalWeekly = members.reduce((sum, item) => sum + item.weekly, 0);
  const pct = Math.min(100, Math.round(totalWeekly / cfg.coTarget * 100));
  const reached = totalWeekly >= cfg.coTarget;
  container.innerHTML = '<div class="card coop-card'+(reached ? ' reached' : '')+'">'
    + '<div class="coop-head"><b>🤝 本周姐妹合作目标</b>'
    + '<span class="coop-badge">'+(reached ? '🎉 已达成！' : totalWeekly+' / '+cfg.coTarget+' 颗星')+'</span></div>'
    + '<div class="coop-reward">目标奖励：<b>'+escapeText(cfg.coReward)+'</b></div>'
    + '<div class="coop-bar"><i style="width:'+pct+'%"></i></div>'
    + '<div class="coop-members">'
    + members.map(m => '<span><img src="'+escapeText(m.p.img)+'" alt="">'+escapeText(m.p.name)+' 本周 '+m.weekly+'⭐</span>').join('')
    + '</div></div>';
}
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
  princess:{name:'粉粉公主'},
  fairy:{name:'梦幻仙子'},
  sweet:{name:'甜美蝴蝶结'}
};
const DRESSUP_CATEGORIES = [
  {id:'head', name:'头饰'},
  {id:'hairstyle', name:'发型'},
  {id:'outfit', name:'服装'},
  {id:'face', name:'脸饰'},
  {id:'sticker', name:'可爱贴纸'},
  {id:'hand', name:'手持'},
  {id:'shoesbag', name:'鞋包'}
];
const DRESSUP_ITEMS = [
  {id:'hairclip', slot:'hair', name:'草莓蝴蝶结', desc:'粉粉的大蝴蝶结，别上就是小公主', cost:50, category:'head', theme:'sweet'},
  {id:'necklace', slot:'neck', name:'爱心宝石项链', desc:'粉红爱心吊坠，闪着小星光', cost:80, category:'face', theme:'princess'},
  {id:'earrings', slot:'ears', name:'樱花耳坠', desc:'耳边轻轻摇晃的樱花花瓣', cost:60, category:'face', theme:'fairy'},
  {id:'glasses', slot:'face', name:'爱心公主眼镜', desc:'粉红爱心镜框，甜甜的公主风', cost:70, category:'face', theme:'sweet'},
  {id:'shoes', slot:'shoes', name:'水晶芭蕾鞋', desc:'带蝴蝶结的粉色芭蕾舞鞋', cost:100, category:'shoesbag', theme:'princess'},
  {id:'bag', slot:'bag', name:'甜心蝴蝶结手提包', desc:'捧着粉红小包，装满闪亮魔法', cost:90, category:'shoesbag', theme:'sweet'},
  {id:'wand', slot:'hand', name:'星星魔法棒', desc:'挥一挥魔法棒，让小小愿望发光', cost:120, category:'hand', theme:'fairy'},
  {id:'cape', slot:'back', name:'星光仙子翅膀', desc:'粉紫色的透明仙子翅膀', cost:180, category:'outfit', theme:'fairy'},
  {id:'crown', slot:'head', name:'水晶公主皇冠', desc:'亮晶晶的粉色水晶小皇冠', cost:150, category:'head', theme:'princess'},
  {id:'dress', slot:'dress', name:'樱花公主裙', desc:'层叠粉色裙摆和大蝴蝶结的公主礼服', cost:200, category:'outfit', theme:'princess'},
  {id:'long-curl', slot:'hairstyle', name:'公主长卷发', desc:'像童话公主一样柔顺的棕色长卷发', cost:110, category:'hairstyle', theme:'princess'},
  {id:'twin-tails', slot:'hairstyle', name:'甜美双马尾', desc:'扎着粉色蝴蝶结的俏皮双马尾', cost:90, category:'hairstyle', theme:'sweet'},
  {id:'bun-princess', slot:'hairstyle', name:'花苞丸子头', desc:'头顶两个圆圆的小花苞，俏皮又可爱', cost:140, category:'hairstyle', theme:'fairy'},
  {id:'heart-blush', slot:'cheekSticker', name:'爱心腮红贴', desc:'脸颊上两枚粉粉的爱心', cost:35, category:'sticker', theme:'sweet'},
  {id:'star-sparkles', slot:'eyeSticker', name:'星星亮片贴', desc:'眼角闪闪发光的小星星', cost:40, category:'sticker', theme:'fairy'},
  {id:'rainbow-sticker', slot:'templeSticker', name:'小彩虹贴纸', desc:'把一道粉彩小彩虹贴在脸上', cost:45, category:'sticker', theme:'princess'},
  {id:'flower-sticker', slot:'foreheadSticker', name:'樱花贴纸', desc:'额角盛开一朵粉粉的小樱花', cost:50, category:'sticker', theme:'sweet'},
  {id:'ribbon-band', slot:'hair', name:'糖果发带', desc:'轻轻戴上的可爱细发带，轻松解锁第一件装扮', cost:15, category:'head', theme:'sweet'},
  {id:'clover-sticker', slot:'templeSticker', name:'幸运四叶草贴', desc:'额角贴一枚清新的四叶草，带来满满好运', cost:20, category:'sticker', theme:'fairy'},
  {id:'pinwheel', slot:'hand', name:'彩虹小风车', desc:'风一吹就转呀转的七彩小风车', cost:25, category:'hand', theme:'sweet'},
  {id:'star-beret', slot:'head', name:'星光小贝雷帽', desc:'软萌小贝雷帽，连续打卡 3 天自动免费赠送', cost:0, unlockBadge:'streak3', unlockLabel:'连续打卡 3 天', category:'head', theme:'sweet'},
  {id:'aurora-dress', slot:'dress', name:'七日星愿礼服', desc:'蓝紫星愿小礼服，连续打卡 7 天自动免费赠送', cost:0, unlockBadge:'streak7', unlockLabel:'连续打卡 7 天', category:'outfit', theme:'fairy'},
  {id:'bunny-ears', slot:'head', name:'软萌兔耳发箍', desc:'高高翘起的奶油粉兔耳朵，配一朵蝴蝶结', cost:65, category:'head', theme:'sweet'},
  {id:'flower-wreath', slot:'hair', name:'春日花环', desc:'缀满樱花与雏菊的清新小花环', cost:85, category:'head', theme:'fairy'},
  {id:'braid-princess', slot:'hairstyle', name:'童话长麻花辫', desc:'垂落肩侧的温柔麻花辫，点缀珍珠小花', cost:130, category:'hairstyle', theme:'princess'},
  {id:'bob-cat', slot:'hairstyle', name:'俏皮猫耳短发', desc:'头顶一对软萌小猫耳发髻的灵动短发', cost:75, category:'hairstyle', theme:'sweet'},
  {id:'strawberry-dress', slot:'dress', name:'草莓蛋糕裙', desc:'奶油花边叠层裙摆，点缀甜甜的小草莓', cost:160, category:'outfit', theme:'sweet'},
  {id:'mermaid-dress', slot:'dress', name:'人鱼泡泡裙', desc:'海蓝渐紫的贝壳鱼尾礼服，闪着珍珠泡泡', cost:220, category:'outfit', theme:'fairy'},
  {id:'butterfly-wings', slot:'back', name:'彩虹蝴蝶翅', desc:'梦幻流光的大蝴蝶翅膀，像在花丛里飞舞', cost:170, category:'outfit', theme:'fairy'},
  {id:'pearl-necklace', slot:'neck', name:'珍珠贝壳项链', desc:'圆润奶白小珍珠串起一枚粉色贝壳吊坠', cost:55, category:'face', theme:'princess'},
  {id:'star-glasses', slot:'face', name:'星光圆框眼镜', desc:'精致淡金圆框眼镜，镜角闪着小星星', cost:45, category:'face', theme:'fairy'},
  {id:'bunny-plush', slot:'hand', name:'软绵绵小兔玩偶', desc:'抱在怀里的奶白垂耳小兔，陪你一起学习', cost:95, category:'hand', theme:'sweet'},
  {id:'rainbow-umbrella', slot:'hand', name:'彩虹小晴伞', desc:'撑在肩头的粉彩彩虹花边小晴伞', cost:110, category:'hand', theme:'fairy'},
  {id:'cat-bag', slot:'bag', name:'小猫咪斜挎包', desc:'带尖尖猫耳和小胡须的奶白猫咪包包', cost:80, category:'shoesbag', theme:'sweet'},
  {id:'star-boots', slot:'shoes', name:'星光小短靴', desc:'毛绒滚边的薰衣草紫小短靴，镶着金星扣', cost:95, category:'shoesbag', theme:'fairy'},
  {id:'peach-blush', slot:'cheekSticker', name:'蜜桃小雀斑贴', desc:'脸颊贴上甜萌小水蜜桃，元气满满', cost:30, category:'sticker', theme:'sweet'}
];
const DRESSUP_BASE_THEMES = {
  pink:{name:'粉粉樱花', swatch:'#f8a6c9', dress:'#ffd3e3', dressStroke:'#bd6d91', hem:'#fff8fb', shoe:'#eaa3ba', shadow:'#f0d7e4', bg:'radial-gradient(circle at 50% 38%,#fff 0%,#fff0f7 58%,#f8d9ea 100%)'},
  sky:{name:'蓝白晴空', swatch:'#8cc4f4', dress:'#cbe6ff', dressStroke:'#5b87b5', hem:'#ffffff', shoe:'#8ebce6', shadow:'#d4e5f5', bg:'radial-gradient(circle at 50% 38%,#fff 0%,#eef7ff 58%,#d4e9fb 100%)'},
  mint:{name:'薄荷星糖', swatch:'#89d4b4', dress:'#d5f4e6', dressStroke:'#569b7f', hem:'#ffffff', shoe:'#8bc9ae', shadow:'#d4eee2', bg:'radial-gradient(circle at 50% 38%,#fff 0%,#eefbf5 58%,#d2f2e3 100%)'},
  lavender:{name:'香芋梦境', swatch:'#c2a4f4', dress:'#e7dbff', dressStroke:'#7b62ad', hem:'#fffcff', shoe:'#bba0ea', shadow:'#e2d6f5', bg:'radial-gradient(circle at 50% 38%,#fff 0%,#f5efff 58%,#e4d6fb 100%)'},
  butter:{name:'奶油向日葵', swatch:'#f6cf6e', dress:'#fff0bd', dressStroke:'#b88a34', hem:'#fffdf6', shoe:'#ebc163', shadow:'#f1e4c4', bg:'radial-gradient(circle at 50% 38%,#fff 0%,#fff9e6 58%,#faebc2 100%)'}
};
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
  shoes:'64 250 112 112',
  'long-curl':'18 24 204 204',
  'twin-tails':'12 26 216 216',
  'bun-princess':'34 6 190 190',
  'heart-blush':'62 92 116 116',
  'star-sparkles':'52 80 136 136',
  'rainbow-sticker':'54 78 122 122',
  'flower-sticker':'116 84 100 100',
  'ribbon-band':'54 22 132 132',
  'clover-sticker':'54 78 122 122',
  'pinwheel':'153 140 112 112',
  'star-beret':'38 8 164 164',
  'aurora-dress':'48 166 144 144',
  'bunny-ears':'36 0 168 168',
  'flower-wreath':'44 14 152 152',
  'braid-princess':'26 42 204 204',
  'bob-cat':'28 16 184 184',
  'strawberry-dress':'48 166 144 144',
  'mermaid-dress':'48 166 144 144',
  'butterfly-wings':'20 144 200 200',
  'pearl-necklace':'66 150 108 108',
  'star-glasses':'62 72 116 116',
  'bunny-plush':'148 148 112 112',
  'rainbow-umbrella':'130 96 126 126',
  'cat-bag':'0 186 116 116',
  'star-boots':'62 246 116 116',
  'peach-blush':'60 92 120 120'
};
let dressupSelectedId = null;
let dressupCategory = 'head';
function defaultDressupBaseTheme(){
  return typeof P !== 'undefined' && P && P.id === 'shuyao' ? 'sky' : 'pink';
}
function activeDressupBaseTheme(outfit){
  const chosen = outfit && outfit.baseTheme;
  if (chosen && DRESSUP_BASE_THEMES[chosen]) return chosen;
  return defaultDressupBaseTheme();
}
function hasDressupUnlockBadge(item){
  if (!item || !item.unlockBadge) return true;
  return !!(typeof badges !== 'undefined' && badges && badges[item.unlockBadge]);
}
function syncMilestoneDressupGifts(announce){
  if (typeof EXTRA === 'undefined' || !EXTRA || typeof badges === 'undefined' || !badges) return [];
  const eligible = DRESSUP_ITEMS.filter(item => item.unlockBadge && badges[item.unlockBadge]);
  if (!eligible.length) return [];
  const outfit = getDressupState();
  const unlocked = [];
  eligible.forEach(item => {
    if (!outfit.owned.includes(item.id)){
      outfit.owned.push(item.id);
      unlocked.push(item);
    }
  });
  if (unlocked.length){
    if (typeof saveExtra === 'function') saveExtra();
    if (announce && typeof toast === 'function'){
      unlocked.forEach(item => toast('🎁 达成「'+item.unlockLabel+'」，免费解锁装扮：'+item.name+'！'));
    }
  }
  return unlocked;
}
function setDressupBaseTheme(themeId){
  if (!DRESSUP_BASE_THEMES[themeId]) return false;
  const outfit = getDressupState();
  outfit.baseTheme = themeId;
  if (typeof saveExtra === 'function') saveExtra();
  if (typeof renderShop === 'function') renderShop();
  if (typeof toast === 'function') toast('已切换基础底色：'+DRESSUP_BASE_THEMES[themeId].name);
  return true;
}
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
  const outline = '#6a4056';
  const eq = outfit && outfit.equipped ? outfit.equipped : {};
  const basePalette = DRESSUP_BASE_THEMES[activeDressupBaseTheme(outfit)] || DRESSUP_BASE_THEMES.pink;
  const wings = eq.back === 'cape'
    ? '<g class="virtual-layer back">'
      + '<path d="M102 204 C82 175 54 143 29 154 C8 164 19 193 43 206 C62 217 84 214 103 213 Z" fill="#ffc7df" fill-opacity=".9" stroke="#ad5f91" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M138 204 C158 175 186 143 211 154 C232 164 221 193 197 206 C178 217 156 214 137 213 Z" fill="#ffc7df" fill-opacity=".9" stroke="#ad5f91" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M104 213 C83 216 38 231 34 256 C32 277 56 281 70 262 C86 242 95 223 104 213 Z" fill="#e7d3ff" fill-opacity=".92" stroke="#8466ab" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M136 213 C157 216 202 231 206 256 C208 277 184 281 170 262 C154 242 145 223 136 213 Z" fill="#e7d3ff" fill-opacity=".92" stroke="#8466ab" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M99 207 Q57 175 30 167 M98 211 Q59 197 31 194 M101 218 Q65 234 45 258" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>'
      + '<path d="M141 207 Q183 175 210 167 M142 211 Q181 197 209 194 M139 218 Q175 234 195 258" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".8"/>'
      + '<circle cx="39" cy="185" r="5" fill="#fff" opacity=".8"/><circle cx="62" cy="200" r="3" fill="#fff" opacity=".85"/>'
      + '<circle cx="201" cy="185" r="5" fill="#fff" opacity=".8"/><circle cx="178" cy="200" r="3" fill="#fff" opacity=".85"/>'
      + '<path d="M48 240 L51 247 L58 250 L51 253 L48 260 L45 253 L38 250 L45 247 Z" fill="#fff4a9" stroke="#b07771" stroke-width="1.5"/>'
      + '<path d="M192 240 L195 247 L202 250 L195 253 L192 260 L189 253 L182 250 L189 247 Z" fill="#fff4a9" stroke="#b07771" stroke-width="1.5"/>'
      + '<circle cx="57" cy="164" r="2.5" fill="#fff"/><circle cx="183" cy="164" r="2.5" fill="#fff"/>'
      + '</g>'
    : eq.back === 'butterfly-wings'
      ? '<g class="virtual-layer back butterfly-wings">'
        + '<path d="M104 202 C78 158 38 134 18 154 C4 170 20 208 52 218 C72 224 90 218 104 214 Z" fill="#9ed8ff" fill-opacity=".92" stroke="#5b7fb8" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M136 202 C162 158 202 134 222 154 C236 170 220 208 188 218 C168 224 150 218 136 214 Z" fill="#9ed8ff" fill-opacity=".92" stroke="#5b7fb8" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M98 205 C76 178 48 160 32 170 C24 178 34 198 58 206 C74 210 88 209 98 205 Z" fill="#d9c6ff" fill-opacity=".85"/>'
        + '<path d="M142 205 C164 178 192 160 208 170 C216 178 206 198 182 206 C166 210 152 209 142 205 Z" fill="#d9c6ff" fill-opacity=".85"/>'
        + '<path d="M104 214 C78 218 32 232 26 262 C22 284 48 292 66 272 C84 252 94 228 104 214 Z" fill="#ffd2e4" fill-opacity=".92" stroke="#b0658f" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M136 214 C162 218 208 232 214 262 C218 284 192 292 174 272 C156 252 146 228 136 214 Z" fill="#ffd2e4" fill-opacity=".92" stroke="#b0658f" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<ellipse cx="46" cy="182" rx="11" ry="8" transform="rotate(-22 46 182)" fill="#fff4b8" stroke="#c89448" stroke-width="1.6"/>'
        + '<ellipse cx="194" cy="182" rx="11" ry="8" transform="rotate(22 194 182)" fill="#fff4b8" stroke="#c89448" stroke-width="1.6"/>'
        + '<circle cx="48" cy="256" r="7" fill="#fff6c7" opacity=".92"/><circle cx="192" cy="256" r="7" fill="#fff6c7" opacity=".92"/>'
        + '<circle cx="34" cy="164" r="3.5" fill="#fff"/><circle cx="206" cy="164" r="3.5" fill="#fff"/>'
        + '<circle cx="64" cy="238" r="3" fill="#fff"/><circle cx="176" cy="238" r="3" fill="#fff"/>'
        + '</g>'
      : '';
  const hairstyleBack = eq.hairstyle === 'long-curl'
    ? '<g class="virtual-layer hairstyle">'
      + '<path d="M64 88 C34 110 28 154 42 188 C49 207 72 208 83 191 C65 174 64 137 83 108 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M176 88 C206 110 212 154 198 188 C191 207 168 208 157 191 C175 174 176 137 157 108 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M49 129 Q39 158 51 184 Q61 193 68 184 M191 129 Q201 158 189 184 Q179 193 172 184" fill="none" stroke="#a36d8c" stroke-width="4" stroke-linecap="round"/>'
      + '<circle cx="46" cy="184" r="4" fill="#ff9fc4"/><circle cx="194" cy="184" r="4" fill="#ff9fc4"/>'
      + '</g>'
    : eq.hairstyle === 'twin-tails'
      ? '<g class="virtual-layer hairstyle">'
        + '<path d="M55 113 C31 99 9 118 14 146 C18 172 40 184 54 166 C39 157 37 136 61 132 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M185 113 C209 99 231 118 226 146 C222 172 200 184 186 166 C201 157 203 136 179 132 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M24 132 Q18 150 29 165 M216 132 Q222 150 211 165" fill="none" stroke="#a36d8c" stroke-width="4" stroke-linecap="round"/>'
        + '<path d="M35 124 C20 115 15 121 21 130 C25 136 32 131 35 128 Z M35 124 C50 113 56 120 50 129 C46 135 39 131 35 128 Z" fill="#ff8fbd" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<path d="M205 124 C220 115 225 121 219 130 C215 136 208 131 205 128 Z M205 124 C190 113 184 120 190 129 C194 135 201 131 205 128 Z" fill="#ff8fbd" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<circle cx="35" cy="126" r="5" fill="#ffe28a" stroke="'+outline+'" stroke-width="2.5"/>'
        + '<circle cx="205" cy="126" r="5" fill="#ffe28a" stroke="'+outline+'" stroke-width="2.5"/>'
        + '</g>'
      : eq.hairstyle === 'bun-princess'
        ? '<g class="virtual-layer hairstyle">'
          + '<circle cx="84" cy="47" r="21" fill="#76526a" stroke="'+outline+'" stroke-width="4"/>'
          + '<circle cx="156" cy="47" r="21" fill="#76526a" stroke="'+outline+'" stroke-width="4"/>'
          + '<path d="M75 49 Q74 37 86 36 Q96 38 93 48 M165 49 Q166 37 154 36 Q144 38 147 48" fill="none" stroke="#a36d8c" stroke-width="3.5" stroke-linecap="round"/>'
          + '<circle cx="76" cy="38" r="4" fill="#ff9fc4"/><circle cx="164" cy="38" r="4" fill="#ff9fc4"/>'
          + '<circle cx="91" cy="54" r="3" fill="#ffe28a"/><circle cx="149" cy="54" r="3" fill="#ffe28a"/>'
          + '</g>'
        : eq.hairstyle === 'braid-princess'
          ? '<g class="virtual-layer hairstyle braid-princess">'
            + '<path d="M62 96 C40 122 38 164 56 186 C66 196 80 190 84 176 C70 162 68 130 82 108 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
            + '<ellipse cx="178" cy="138" rx="17" ry="15" fill="#76526a" stroke="'+outline+'" stroke-width="4"/>'
            + '<ellipse cx="186" cy="160" rx="15" ry="14" fill="#825b75" stroke="'+outline+'" stroke-width="4"/>'
            + '<ellipse cx="182" cy="182" rx="14" ry="13" fill="#76526a" stroke="'+outline+'" stroke-width="4"/>'
            + '<ellipse cx="188" cy="202" rx="12" ry="12" fill="#825b75" stroke="'+outline+'" stroke-width="4"/>'
            + '<path d="M180 212 Q188 228 196 238 Q182 240 174 226 Z" fill="#76526a" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
            + '<circle cx="182" cy="150" r="4" fill="#ffd9ec" stroke="'+outline+'" stroke-width="1.6"/>'
            + '<circle cx="185" cy="172" r="4" fill="#fff0a6" stroke="'+outline+'" stroke-width="1.6"/>'
            + '<circle cx="184" cy="193" r="3.8" fill="#b8e4ff" stroke="'+outline+'" stroke-width="1.6"/>'
            + '<path d="M185 215 C172 208 168 216 176 221 C180 223 184 220 185 217 Z M185 215 C198 208 202 216 194 221 C190 223 186 220 185 217 Z" fill="#ff7db2" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
            + '<circle cx="185" cy="217" r="4" fill="#ffe28a" stroke="'+outline+'" stroke-width="2"/>'
            + '</g>'
          : eq.hairstyle === 'bob-cat'
            ? '<g class="virtual-layer hairstyle bob-cat">'
              + '<path d="M62 72 L52 30 Q74 32 94 56 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
              + '<path d="M178 72 L188 30 Q166 32 146 56 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
              + '<path d="M66 64 L61 42 Q74 44 85 57 Z" fill="#ffb8d4"/>'
              + '<path d="M174 64 L179 42 Q166 44 155 57 Z" fill="#ffb8d4"/>'
              + '<path d="M52 106 C34 126 36 164 56 178 C66 184 74 176 74 166 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
              + '<path d="M188 106 C206 126 204 164 184 178 C174 184 166 176 166 166 Z" fill="#76526a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
              + '<circle cx="68" cy="52" r="3.5" fill="#ffe58a"/><circle cx="172" cy="52" r="3.5" fill="#ffe58a"/>'
              + '</g>'
            : '';
  const dress = eq.dress === 'dress'
    ? '<g class="virtual-layer dress">'
      + '<path d="M55 278 Q120 296 185 278 L198 295 Q161 313 120 307 Q79 313 42 295 Z" fill="#fff0f8" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M82 218 Q120 207 158 218 Q173 246 197 291 Q162 304 120 298 Q78 304 43 291 Q67 246 82 218 Z" fill="#f58db8" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M84 220 Q68 250 43 291 Q77 301 105 298 Q97 262 104 222 Z" fill="#ffaccb" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M156 220 Q172 250 197 291 Q163 301 135 298 Q143 262 136 222 Z" fill="#ffaccb" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M104 222 Q96 267 105 298 Q120 301 135 298 Q144 267 136 222 Q120 234 104 222 Z" fill="#ffd9e9" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
      + '<path d="M104 235 Q94 266 82 293 M136 235 Q146 266 158 293 M120 238 L120 296" fill="none" stroke="#d65b90" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>'
      + '<path d="M72 289 Q78 295 85 290 M91 295 Q98 301 105 295 M118 298 Q125 303 132 297 M143 296 Q151 301 158 294 M168 290 Q175 295 182 288" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'
      + '<circle cx="58" cy="202" r="12" fill="#ffb4d0" stroke="'+outline+'" stroke-width="4"/>'
      + '<circle cx="182" cy="202" r="12" fill="#ffb4d0" stroke="'+outline+'" stroke-width="4"/>'
      + '<path d="M83 193 Q120 184 157 193 L154 224 Q120 238 86 224 Z" fill="#ff9fc4" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M89 192 Q102 210 120 199 Q138 210 151 192 Q135 183 120 183 Q105 183 89 192 Z" fill="#ffdfc0" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M107 202 Q120 210 133 202 M108 209 Q120 216 132 209 M109 216 Q120 222 131 216" fill="none" stroke="#fff0f6" stroke-width="2.5" stroke-linecap="round"/>'
      + '<path d="M86 221 Q120 233 154 221 L155 231 Q120 244 85 231 Z" fill="#ffd56b" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M120 231 C101 217 91 234 108 238 C114 239 119 235 120 231 Z" fill="#ff69a5" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
      + '<path d="M120 231 C139 217 149 234 132 238 C126 239 121 235 120 231 Z" fill="#ff69a5" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
      + '<circle cx="120" cy="232" r="6" fill="#ffe48f" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<path d="M60 268 L63 275 L70 278 L63 281 L60 288 L57 281 L50 278 L57 275 Z" fill="#fff3a6" stroke="#c27a68" stroke-width="1.5"/>'
      + '<path d="M178 263 L181 270 L188 273 L181 276 L178 283 L175 276 L168 273 L175 270 Z" fill="#fff3a6" stroke="#c27a68" stroke-width="1.5"/>'
      + '<circle cx="88" cy="272" r="4" fill="#fff" opacity=".9"/><circle cx="151" cy="255" r="3.5" fill="#fff" opacity=".9"/>'
      + '<circle cx="165" cy="284" r="3" fill="#fff" opacity=".9"/><circle cx="75" cy="254" r="3" fill="#fff" opacity=".9"/>'
      + '<path d="M94 210 C99 202 108 202 111 210 C107 207 101 207 94 210 Z" fill="#ff6da6" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '</g>'
    : eq.dress === 'aurora-dress'
      ? '<g class="virtual-layer dress aurora-dress">'
        + '<path d="M56 278 Q120 295 184 278 L196 294 Q158 310 120 305 Q82 310 44 294 Z" fill="#eef6ff" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M82 216 Q120 206 158 216 Q173 246 196 289 Q160 302 120 296 Q80 302 44 289 Q67 246 82 216 Z" fill="#9bc7f7" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M102 220 Q94 265 104 296 Q120 299 136 296 Q146 265 138 220 Q120 232 102 220 Z" fill="#d8c8ff" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<circle cx="58" cy="202" r="11" fill="#b7d8fc" stroke="'+outline+'" stroke-width="4"/>'
        + '<circle cx="182" cy="202" r="11" fill="#b7d8fc" stroke="'+outline+'" stroke-width="4"/>'
        + '<path d="M84 193 Q120 184 156 193 L154 222 Q120 236 86 222 Z" fill="#b0d2fa" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M86 220 Q120 231 154 220 L155 229 Q120 241 85 229 Z" fill="#ffe28a" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M120 223 L123 230 L130 232 L123 234 L120 241 L117 234 L110 232 L117 230 Z" fill="#fff6b8" stroke="'+outline+'" stroke-width="1.8"/>'
        + '<circle cx="76" cy="264" r="3.5" fill="#fff"/><circle cx="164" cy="264" r="3.5" fill="#fff"/>'
        + '<path d="M150 274 L152 279 L157 281 L152 283 L150 288 L148 283 L143 281 L148 279 Z" fill="#fff5aa"/>'
        + '<path d="M88 276 L90 281 L95 283 L90 285 L88 290 L86 285 L81 283 L86 281 Z" fill="#fff5aa"/>'
        + '</g>'
      : eq.dress === 'strawberry-dress'
        ? '<g class="virtual-layer dress strawberry-dress">'
          + '<path d="M56 278 Q120 295 184 278 L195 294 Q160 310 120 305 Q80 310 45 294 Z" fill="#fff6eb" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
          + '<path d="M78 220 Q120 209 162 220 Q176 248 194 288 Q158 302 120 296 Q82 302 46 288 Q64 248 78 220 Z" fill="#ff90ac" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
          + '<path d="M74 248 Q86 260 98 249 Q110 262 120 250 Q130 262 142 249 Q154 260 166 248 L158 220 Q120 211 82 220 Z" fill="#fff6ea" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
          + '<circle cx="58" cy="202" r="11" fill="#fff4e6" stroke="'+outline+'" stroke-width="4"/>'
          + '<circle cx="182" cy="202" r="11" fill="#fff4e6" stroke="'+outline+'" stroke-width="4"/>'
          + '<path d="M84 193 Q120 184 156 193 L154 222 Q120 234 86 222 Z" fill="#fff4e6" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
          + '<path d="M86 220 Q120 230 154 220 L155 229 Q120 240 85 229 Z" fill="#89d6b0" stroke="'+outline+'" stroke-width="3.2" stroke-linejoin="round"/>'
          + '<path d="M120 227 C106 218 100 229 112 233 C116 234 119 231 120 228 Z M120 227 C134 218 140 229 128 233 C124 234 121 231 120 228 Z" fill="#ff5b7e" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
          + '<circle cx="120" cy="229" r="4.5" fill="#ffe68c" stroke="'+outline+'" stroke-width="2"/>'
          + '<path d="M78 274 C73 266 84 264 84 274 C84 281 78 284 78 274 Z" fill="#ff4d6d" stroke="'+outline+'" stroke-width="2"/>'
          + '<path d="M120 278 C115 270 126 268 126 278 C126 285 120 288 120 278 Z" fill="#ff4d6d" stroke="'+outline+'" stroke-width="2"/>'
          + '<path d="M160 274 C155 266 166 264 166 274 C166 281 160 284 160 274 Z" fill="#ff4d6d" stroke="'+outline+'" stroke-width="2"/>'
          + '<circle cx="79" cy="267" r="3" fill="#63c78a"/><circle cx="121" cy="271" r="3" fill="#63c78a"/><circle cx="161" cy="267" r="3" fill="#63c78a"/>'
          + '<circle cx="96" cy="266" r="2.8" fill="#fff"/><circle cx="144" cy="266" r="2.8" fill="#fff"/>'
          + '</g>'
        : eq.dress === 'mermaid-dress'
          ? '<g class="virtual-layer dress mermaid-dress">'
            + '<path d="M52 280 Q86 266 120 284 Q154 266 188 280 L198 298 Q160 314 120 304 Q80 314 42 298 Z" fill="#d8c8ff" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
            + '<path d="M82 218 Q120 208 158 218 Q172 248 190 288 Q156 300 120 295 Q84 300 50 288 Q68 248 82 218 Z" fill="#7fd8d4" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
            + '<path d="M100 222 Q94 262 104 295 Q120 298 136 295 Q146 262 140 222 Q120 234 100 222 Z" fill="#a8e8ea" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
            + '<path d="M74 256 Q84 264 94 256 M96 264 Q108 272 120 264 M120 264 Q132 272 144 264 M146 256 Q156 264 166 256 M86 280 Q98 288 110 280 M130 280 Q142 288 154 280" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" opacity=".82"/>'
            + '<path d="M84 194 Q120 184 156 194 L154 222 Q120 234 86 222 Z" fill="#c7b5ff" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
            + '<path d="M92 204 Q106 192 120 204 Q134 192 148 204 Q134 218 120 212 Q106 218 92 204 Z" fill="#ffb8d9" stroke="'+outline+'" stroke-width="2.8" stroke-linejoin="round"/>'
            + '<circle cx="120" cy="222" r="6" fill="#fff9ea" stroke="'+outline+'" stroke-width="2.5"/>'
            + '<circle cx="105" cy="222" r="4" fill="#fff9ea" stroke="'+outline+'" stroke-width="2"/><circle cx="135" cy="222" r="4" fill="#fff9ea" stroke="'+outline+'" stroke-width="2"/>'
            + '<circle cx="64" cy="272" r="5" fill="#fff" fill-opacity=".8" stroke="#6aa9c7" stroke-width="1.5"/>'
            + '<circle cx="176" cy="270" r="5" fill="#fff" fill-opacity=".8" stroke="#6aa9c7" stroke-width="1.5"/>'
            + '<circle cx="168" cy="252" r="3" fill="#fff" opacity=".9"/>'
            + '</g>'
          : '<path class="virtual-base-dress" d="M82 196 Q120 184 158 196 L188 258 Q120 280 52 258 Z" fill="'+basePalette.dress+'" stroke="'+basePalette.dressStroke+'" stroke-width="4" stroke-linejoin="round"/>'
            + '<path d="M62 252 Q120 270 178 252" fill="none" stroke="'+basePalette.hem+'" stroke-width="6" stroke-linecap="round"/>';
  const hairclip = eq.hair === 'hairclip'
    ? '<g class="virtual-layer hairclip">'
      + '<path d="M166 68 C149 50 138 58 144 73 C148 84 159 78 166 72 Z" fill="#ff8fbd" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M170 68 C187 50 198 58 192 73 C188 84 177 78 170 72 Z" fill="#ff8fbd" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M163 74 Q157 86 150 92 M173 74 Q179 86 186 92" fill="none" stroke="'+outline+'" stroke-width="7" stroke-linecap="round"/>'
      + '<path d="M163 74 Q157 86 150 92 M173 74 Q179 86 186 92" fill="none" stroke="#ffabc9" stroke-width="3.5" stroke-linecap="round"/>'
      + '<circle cx="168" cy="69" r="8" fill="#ffd56b" stroke="'+outline+'" stroke-width="3"/>'
      + '<path d="M150 63 Q156 59 161 65 M184 63 Q178 59 173 65" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
      + '<circle cx="163" cy="67" r="2.2" fill="#fff"/>'
      + '</g>'
    : eq.hair === 'ribbon-band'
      ? '<g class="virtual-layer hairclip ribbon-band">'
        + '<path d="M64 90 Q120 50 176 90" fill="none" stroke="'+outline+'" stroke-width="11" stroke-linecap="round"/>'
        + '<path d="M64 90 Q120 50 176 90" fill="none" stroke="#8dc8f8" stroke-width="6" stroke-linecap="round"/>'
        + '<path d="M86 68 Q120 52 154 68" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="5 6" stroke-linecap="round"/>'
        + '<path d="M148 64 C138 54 134 62 141 69 C144 72 147 69 148 66 Z M148 64 C160 54 164 62 157 69 C153 72 150 69 148 66 Z" fill="#ff9cc2" stroke="'+outline+'" stroke-width="2.8" stroke-linejoin="round"/>'
        + '<circle cx="148" cy="66" r="4.5" fill="#ffe28a" stroke="'+outline+'" stroke-width="2.2"/>'
        + '</g>'
      : eq.hair === 'flower-wreath'
        ? '<g class="virtual-layer hairclip flower-wreath">'
          + '<path d="M64 88 Q120 46 176 88" fill="none" stroke="#6bb886" stroke-width="7" stroke-linecap="round"/>'
          + '<ellipse cx="78" cy="76" rx="8" ry="4" transform="rotate(-30 78 76)" fill="#89d6a0" stroke="'+outline+'" stroke-width="2"/>'
          + '<ellipse cx="162" cy="76" rx="8" ry="4" transform="rotate(30 162 76)" fill="#89d6a0" stroke="'+outline+'" stroke-width="2"/>'
          + '<ellipse cx="106" cy="58" rx="8" ry="4" transform="rotate(-12 106 58)" fill="#89d6a0" stroke="'+outline+'" stroke-width="2"/>'
          + '<ellipse cx="134" cy="58" rx="8" ry="4" transform="rotate(12 134 58)" fill="#89d6a0" stroke="'+outline+'" stroke-width="2"/>'
          + '<circle cx="92" cy="66" r="9" fill="#ff9cc4" stroke="'+outline+'" stroke-width="2.5"/><circle cx="92" cy="66" r="3.5" fill="#ffe682"/>'
          + '<circle cx="120" cy="56" r="10.5" fill="#fff29a" stroke="'+outline+'" stroke-width="2.5"/><circle cx="120" cy="56" r="4" fill="#ff8db8"/>'
          + '<circle cx="148" cy="66" r="9" fill="#9cd2ff" stroke="'+outline+'" stroke-width="2.5"/><circle cx="148" cy="66" r="3.5" fill="#ffe682"/>'
          + '<circle cx="72" cy="81" r="7" fill="#d9c2ff" stroke="'+outline+'" stroke-width="2.2"/><circle cx="72" cy="81" r="2.6" fill="#fff"/>'
          + '<circle cx="168" cy="81" r="7" fill="#ffb8d4" stroke="'+outline+'" stroke-width="2.2"/><circle cx="168" cy="81" r="2.6" fill="#fff"/>'
          + '</g>' : '';
  const crown = eq.head === 'crown'
    ? '<g class="virtual-layer crown">'
      + '<path d="M74 94 L70 60 L92 77 L105 42 L120 68 L135 42 L148 77 L170 60 L166 94 Q120 109 74 94 Z" fill="#ffc4dd" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<path d="M105 48 L112 80 M135 48 L128 80 M93 80 L103 91 M147 80 L137 91" fill="none" stroke="#fff4fa" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M70 90 Q120 105 170 90 L172 102 Q120 118 68 102 Z" fill="#ffd56b" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<circle cx="105" cy="44" r="5" fill="#fff" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="135" cy="44" r="5" fill="#fff" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<path d="M120 72 L126.2 84.2 L139.6 86.1 L129.8 95.7 L132.1 109 L120 102.6 L107.9 109 L110.2 95.7 L100.4 86.1 L113.8 84.2 Z" fill="#ff69a5" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<circle cx="120" cy="102" r="4" fill="#fff" stroke="'+outline+'" stroke-width="2"/>'
      + '<circle cx="84" cy="100" r="3.5" fill="#fff"/><circle cx="156" cy="100" r="3.5" fill="#fff"/>'
      + '</g>'
    : eq.head === 'star-beret'
      ? '<g class="virtual-layer crown star-beret">'
        + '<path d="M64 88 C58 50 96 34 132 38 C170 42 186 62 174 88 Q120 76 64 88 Z" fill="#ffcf78" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
        + '<path d="M122 37 L126 26" fill="none" stroke="'+outline+'" stroke-width="5" stroke-linecap="round"/>'
        + '<path d="M74 84 Q120 72 166 84" fill="none" stroke="#fff6db" stroke-width="4" stroke-linecap="round"/>'
        + '<path d="M146 54 L149.5 62 L158 63 L151.5 68.5 L153.5 77 L146 72.5 L138.5 77 L140.5 68.5 L134 63 L142.5 62 Z" fill="#fff4a6" stroke="'+outline+'" stroke-width="2.2" stroke-linejoin="round"/>'
        + '</g>'
      : eq.head === 'bunny-ears'
        ? '<g class="virtual-layer crown bunny-ears">'
          + '<path d="M68 84 Q120 46 172 84" fill="none" stroke="'+outline+'" stroke-width="10" stroke-linecap="round"/>'
          + '<path d="M68 84 Q120 46 172 84" fill="none" stroke="#ffbad6" stroke-width="5.5" stroke-linecap="round"/>'
          + '<path d="M96 66 C82 36 74 10 88 8 C102 6 112 34 110 62 Z" fill="#fffaf7" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
          + '<path d="M144 66 C158 36 166 10 152 8 C138 6 128 34 130 62 Z" fill="#fffaf7" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
          + '<path d="M96 58 C88 38 84 20 90 19 C98 18 104 38 104 56 Z" fill="#ffaccb"/>'
          + '<path d="M144 58 C152 38 156 20 150 19 C142 18 136 38 136 56 Z" fill="#ffaccb"/>'
          + '<path d="M120 62 C108 53 103 61 111 66 C115 68 119 65 120 63 Z M120 62 C132 53 137 61 129 66 C125 68 121 65 120 63 Z" fill="#ffe07c" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
          + '<circle cx="120" cy="63" r="4.5" fill="#ff7ab0" stroke="'+outline+'" stroke-width="2.2"/>'
          + '</g>' : '';
  const shoes = eq.shoes === 'shoes'
    ? '<g class="virtual-layer shoes">'
      + '<ellipse cx="101" cy="302" rx="22" ry="12" fill="#f989b8" stroke="'+outline+'" stroke-width="4"/>'
      + '<ellipse cx="139" cy="302" rx="22" ry="12" fill="#f989b8" stroke="'+outline+'" stroke-width="4"/>'
      + '<path d="M81 304 Q101 311 121 303 M119 304 Q139 311 159 303" fill="none" stroke="#fff0f7" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M91 292 Q101 286 111 292 M129 292 Q139 286 149 292" fill="none" stroke="#ffe08a" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M101 290 C91 280 84 285 89 292 C92 296 97 294 101 292 Z M101 290 C111 280 118 285 113 292 C110 296 105 294 101 292 Z" fill="#fff0f7" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<path d="M139 290 C129 280 122 285 127 292 C130 296 135 294 139 292 Z M139 290 C149 280 156 285 151 292 C148 296 143 294 139 292 Z" fill="#fff0f7" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<circle cx="101" cy="291" r="3.5" fill="#ffd56b" stroke="'+outline+'" stroke-width="2"/>'
      + '<circle cx="139" cy="291" r="3.5" fill="#ffd56b" stroke="'+outline+'" stroke-width="2"/>'
      + '</g>'
    : eq.shoes === 'star-boots'
      ? '<g class="virtual-layer shoes star-boots">'
        + '<path d="M88 278 H114 V296 Q118 310 99 312 Q78 312 81 298 Q83 288 88 286 Z" fill="#b79df2" stroke="'+outline+'" stroke-width="3.8" stroke-linejoin="round"/>'
        + '<path d="M126 278 H152 V286 Q157 288 159 298 Q162 312 141 312 Q122 310 126 296 Z" fill="#b79df2" stroke="'+outline+'" stroke-width="3.8" stroke-linejoin="round"/>'
        + '<rect x="85" y="274" width="32" height="10" rx="5" fill="#fff9f0" stroke="'+outline+'" stroke-width="3"/>'
        + '<rect x="123" y="274" width="32" height="10" rx="5" fill="#fff9f0" stroke="'+outline+'" stroke-width="3"/>'
        + '<path d="M82 308 Q100 314 118 308 M122 308 Q140 314 158 308" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round"/>'
        + '<path d="M101 289 L103 294 L108 295 L104 298 L105 303 L101 300 L97 303 L98 298 L94 295 L99 294 Z" fill="#ffe27a" stroke="'+outline+'" stroke-width="1.6"/>'
        + '<path d="M139 289 L141 294 L146 295 L142 298 L143 303 L139 300 L135 303 L136 298 L132 295 L137 294 Z" fill="#ffe27a" stroke="'+outline+'" stroke-width="1.6"/>'
        + '</g>' : '';
  const necklace = eq.neck === 'necklace'
    ? '<g class="virtual-layer necklace">'
      + '<path d="M100 191 Q120 211 140 191" fill="none" stroke="'+outline+'" stroke-width="6" stroke-linecap="round"/>'
      + '<path d="M100 191 Q120 211 140 191" fill="none" stroke="#ffd56b" stroke-width="3" stroke-linecap="round"/>'
      + '<path d="M120 225 C111 218 103 210 110 204 C114 200 118 202 120 207 C122 202 126 200 130 204 C137 210 129 218 120 225 Z" fill="#ff5e9e" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M111 207 Q115 204 117 209" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>'
      + '<circle cx="104" cy="195" r="2.5" fill="#fff"/><circle cx="136" cy="195" r="2.5" fill="#fff"/>'
      + '</g>'
    : eq.neck === 'pearl-necklace'
      ? '<g class="virtual-layer necklace pearl-necklace">'
        + '<circle cx="99" cy="193" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<circle cx="106" cy="199" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<circle cx="113" cy="203" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<circle cx="127" cy="203" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<circle cx="134" cy="199" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<circle cx="141" cy="193" r="4.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2.2"/>'
        + '<path d="M120 202 C110 202 108 216 120 220 C132 216 130 202 120 202 Z" fill="#ffb3d3" stroke="'+outline+'" stroke-width="2.8" stroke-linejoin="round"/>'
        + '<path d="M120 205 V218 M115 207 L119 217 M125 207 L121 217" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'
        + '<circle cx="120" cy="222" r="3.5" fill="#fffaf0" stroke="'+outline+'" stroke-width="2"/>'
        + '</g>' : '';
  const earrings = eq.ears === 'earrings'
    ? '<g class="virtual-layer earrings">'
      + '<path d="M56 146 L57 153 M184 146 L183 153" fill="none" stroke="#c94d86" stroke-width="3" stroke-linecap="round"/>'
      + '<circle cx="57" cy="161" r="6" fill="#ff82b4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="46" cy="157" r="6" fill="#ffd3e4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="68" cy="157" r="6" fill="#ffd3e4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="49" cy="169" r="6" fill="#ffabc9" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="65" cy="169" r="6" fill="#ffabc9" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="183" cy="161" r="6" fill="#ff82b4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="172" cy="157" r="6" fill="#ffd3e4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="194" cy="157" r="6" fill="#ffd3e4" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="175" cy="169" r="6" fill="#ffabc9" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="191" cy="169" r="6" fill="#ffabc9" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="57" cy="161" r="2.5" fill="#ffe28a"/><circle cx="183" cy="161" r="2.5" fill="#ffe28a"/>'
      + '</g>' : '';
  const glasses = eq.face === 'glasses'
    ? '<g class="virtual-layer glasses">'
      + '<path d="M78 126 L64 121 M162 126 L176 121" fill="none" stroke="#cf4d84" stroke-width="5" stroke-linecap="round"/>'
      + '<path d="M96 111 C85 111 78 119 78 128 C78 140 96 151 96 151 C96 151 114 140 114 128 C114 119 107 111 96 111 Z" fill="#ffd9e8" fill-opacity=".42" stroke="#d7548b" stroke-width="5" stroke-linejoin="round"/>'
      + '<path d="M144 111 C133 111 126 119 126 128 C126 140 144 151 144 151 C144 151 162 140 162 128 C162 119 155 111 144 111 Z" fill="#ffd9e8" fill-opacity=".42" stroke="#d7548b" stroke-width="5" stroke-linejoin="round"/>'
      + '<path d="M113 124 Q120 118 127 124" fill="none" stroke="#d7548b" stroke-width="5" stroke-linecap="round"/>'
      + '<path d="M85 123 Q90 117 98 116 M133 123 Q138 117 146 116" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
      + '<path d="M78 118 C69 110 65 113 68 120 C71 125 75 122 78 119 Z M78 118 C85 108 89 112 86 119 C84 123 81 121 78 119 Z" fill="#ff7eae" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '</g>'
    : eq.face === 'star-glasses'
      ? '<g class="virtual-layer glasses star-glasses">'
        + '<path d="M78 127 L64 122 M162 127 L176 122" fill="none" stroke="#d9a443" stroke-width="4" stroke-linecap="round"/>'
        + '<circle cx="96" cy="128" r="18" fill="#e6f5ff" fill-opacity=".35" stroke="#dfb04f" stroke-width="4"/>'
        + '<circle cx="144" cy="128" r="18" fill="#e6f5ff" fill-opacity=".35" stroke="#dfb04f" stroke-width="4"/>'
        + '<path d="M114 127 Q120 122 126 127" fill="none" stroke="#dfb04f" stroke-width="4" stroke-linecap="round"/>'
        + '<path d="M86 122 Q91 116 99 116 M134 122 Q139 116 147 116" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>'
        + '<path d="M76 114 L78.5 119 L84 121 L78.5 123 L76 128 L73.5 123 L68 121 L73.5 119 Z" fill="#ffe77a" stroke="#b57d24" stroke-width="1.4"/>'
        + '<path d="M164 114 L166.5 119 L172 121 L166.5 123 L164 128 L161.5 123 L156 121 L161.5 119 Z" fill="#ffe77a" stroke="#b57d24" stroke-width="1.4"/>'
        + '</g>' : '';
  const bag = eq.bag === 'bag'
    ? '<g class="virtual-layer bag">'
      + '<path d="M60 250 Q70 224 84 202" fill="none" stroke="'+outline+'" stroke-width="9" stroke-linecap="round"/>'
      + '<path d="M60 250 Q70 224 84 202" fill="none" stroke="#ffd56b" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M39 250 Q23 245 29 232 Q35 236 43 244 M43 244 Q59 245 53 232 Q47 236 39 244" fill="none" stroke="'+outline+'" stroke-width="6" stroke-linecap="round"/>'
      + '<path d="M39 250 Q23 245 29 232 Q35 236 43 244 M43 244 Q59 245 53 232 Q47 236 39 244" fill="none" stroke="#ffe28a" stroke-width="2.5" stroke-linecap="round"/>'
      + '<rect x="14" y="246" width="54" height="46" rx="13" fill="#ff83b3" stroke="'+outline+'" stroke-width="4"/>'
      + '<path d="M15 258 Q41 243 67 258 L67 269 Q41 258 15 269 Z" fill="#ffd0e2" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
      + '<path d="M41 266 C31 257 25 262 29 268 C32 272 37 269 41 267 Z M41 266 C51 257 57 262 53 268 C50 272 45 269 41 267 Z" fill="#fff0f7" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<circle cx="41" cy="267" r="4.5" fill="#ffd56b" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="27" cy="279" r="3" fill="#fff" opacity=".85"/><circle cx="55" cy="279" r="3" fill="#fff" opacity=".85"/>'
      + '</g>'
    : eq.bag === 'cat-bag'
      ? '<g class="virtual-layer bag cat-bag">'
        + '<path d="M58 248 Q69 224 84 202" fill="none" stroke="'+outline+'" stroke-width="8" stroke-linecap="round"/>'
        + '<path d="M58 248 Q69 224 84 202" fill="none" stroke="#ffbad6" stroke-width="3.8" stroke-linecap="round"/>'
        + '<path d="M21 254 L17 232 L35 245 Z" fill="#fffaf5" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M61 254 L65 232 L47 245 Z" fill="#fffaf5" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
        + '<path d="M22 248 L21 238 L31 245 Z M60 248 L61 238 L51 245 Z" fill="#ffb3d1"/>'
        + '<ellipse cx="41" cy="268" rx="26" ry="22" fill="#fffaf5" stroke="'+outline+'" stroke-width="4"/>'
        + '<circle cx="32" cy="265" r="3" fill="#47343f"/><circle cx="50" cy="265" r="3" fill="#47343f"/>'
        + '<circle cx="26" cy="272" r="4" fill="#ffa8c8" opacity=".75"/><circle cx="56" cy="272" r="4" fill="#ffa8c8" opacity=".75"/>'
        + '<path d="M38 271 Q41 275 44 271" fill="none" stroke="#c9637e" stroke-width="2.4" stroke-linecap="round"/>'
        + '<path d="M12 266 H20 M12 272 H20 M62 266 H70 M62 272 H70" fill="none" stroke="'+outline+'" stroke-width="2" stroke-linecap="round"/>'
        + '</g>' : '';
  const wand = eq.hand === 'wand'
    ? '<g class="virtual-layer wand">'
      + '<path d="M190 243 L216 169" fill="none" stroke="'+outline+'" stroke-width="17" stroke-linecap="round"/>'
      + '<path d="M190 243 L216 169" fill="none" stroke="#fff0f7" stroke-width="9" stroke-linecap="round"/>'
      + '<path d="M190 235 L203 229 M194 222 L207 216 M198 209 L211 203 M203 196 L215 191" fill="none" stroke="#ff6ca6" stroke-width="4" stroke-linecap="round"/>'
      + '<path d="M220 126 L225.9 139.9 L240.9 141.2 L229.5 151.1 L232.9 165.8 L220 158 L207.1 165.8 L210.5 151.1 L199.1 141.2 L214.1 139.9 Z" fill="#ffe08a" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
      + '<circle cx="220" cy="147" r="8" fill="#ff69a5" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<circle cx="217" cy="144" r="2.5" fill="#fff"/>'
      + '<path d="M217 162 Q203 168 194 180 Q207 180 217 172 Z M222 162 Q236 168 244 180 Q231 180 222 172 Z" fill="#ff8fbd" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
      + '<circle cx="220" cy="166" r="5" fill="#fff0f7" stroke="'+outline+'" stroke-width="2.5"/>'
      + '<path d="M184 178 L186 184 L192 186 L186 188 L184 194 L182 188 L176 186 L182 184 Z" fill="#fff3a6" stroke="#c27a68" stroke-width="1.5"/>'
      + '<path d="M242 195 L244 201 L250 203 L244 205 L242 211 L240 205 L234 203 L240 201 Z" fill="#ffd0e2" stroke="#b97094" stroke-width="1.5"/>'
      + '<circle cx="188" cy="205" r="2.5" fill="#fff"/><circle cx="235" cy="178" r="2.5" fill="#fff3a6"/>'
      + '</g>'
    : eq.hand === 'pinwheel'
      ? '<g class="virtual-layer wand pinwheel">'
        + '<path d="M192 246 L212 178" fill="none" stroke="'+outline+'" stroke-width="10" stroke-linecap="round"/>'
        + '<path d="M192 246 L212 178" fill="none" stroke="#ffe5a3" stroke-width="5" stroke-linecap="round"/>'
        + '<path d="M214 170 L200 146 Q216 140 222 156 Z" fill="#ff89b5" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<path d="M214 170 L238 156 Q244 172 228 178 Z" fill="#ffd96b" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<path d="M214 170 L228 194 Q212 200 206 184 Z" fill="#85d4a8" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<path d="M214 170 L190 184 Q184 168 200 162 Z" fill="#87c3f4" stroke="'+outline+'" stroke-width="3" stroke-linejoin="round"/>'
        + '<circle cx="214" cy="170" r="6" fill="#fff" stroke="'+outline+'" stroke-width="2.8"/>'
        + '</g>'
      : eq.hand === 'bunny-plush'
        ? '<g class="virtual-layer wand bunny-plush">'
          + '<ellipse cx="198" cy="172" rx="7" ry="18" transform="rotate(-14 198 172)" fill="#fff8f5" stroke="'+outline+'" stroke-width="3.5"/>'
          + '<ellipse cx="218" cy="172" rx="7" ry="18" transform="rotate(14 218 172)" fill="#fff8f5" stroke="'+outline+'" stroke-width="3.5"/>'
          + '<ellipse cx="198" cy="174" rx="3.5" ry="11" transform="rotate(-14 198 174)" fill="#ffb4d0"/>'
          + '<ellipse cx="218" cy="174" rx="3.5" ry="11" transform="rotate(14 218 174)" fill="#ffb4d0"/>'
          + '<ellipse cx="208" cy="228" rx="18" ry="20" fill="#fff8f5" stroke="'+outline+'" stroke-width="3.8"/>'
          + '<circle cx="208" cy="198" r="19" fill="#fff8f5" stroke="'+outline+'" stroke-width="3.8"/>'
          + '<circle cx="201" cy="196" r="2.6" fill="#46333e"/><circle cx="215" cy="196" r="2.6" fill="#46333e"/>'
          + '<circle cx="196" cy="202" r="3.4" fill="#ffa8c8" opacity=".75"/><circle cx="220" cy="202" r="3.4" fill="#ffa8c8" opacity=".75"/>'
          + '<path d="M205 201 Q208 205 211 201" fill="none" stroke="#c8647e" stroke-width="2.2" stroke-linecap="round"/>'
          + '<path d="M208 214 C199 208 195 215 202 218 C205 219 207 217 208 215 Z M208 214 C217 208 221 215 214 218 C211 219 209 217 208 215 Z" fill="#ff7db2" stroke="'+outline+'" stroke-width="2.2" stroke-linejoin="round"/>'
          + '<circle cx="208" cy="215" r="3.2" fill="#ffe28a" stroke="'+outline+'" stroke-width="1.8"/>'
          + '</g>'
        : eq.hand === 'rainbow-umbrella'
          ? '<g class="virtual-layer wand rainbow-umbrella">'
            + '<path d="M192 246 L212 132" fill="none" stroke="'+outline+'" stroke-width="7.5" stroke-linecap="round"/>'
            + '<path d="M192 246 L212 132" fill="none" stroke="#ffd878" stroke-width="3.5" stroke-linecap="round"/>'
            + '<path d="M192 246 Q189 258 199 258" fill="none" stroke="'+outline+'" stroke-width="5.5" stroke-linecap="round"/>'
            + '<path d="M164 148 Q192 104 236 122 Q248 134 248 156 Q228 148 206 150 Q184 148 164 148 Z" fill="#ff9cc2" stroke="'+outline+'" stroke-width="3.5" stroke-linejoin="round"/>'
            + '<path d="M180 148 Q198 110 222 117 Q218 135 214 149 Z" fill="#ffe484" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
            + '<path d="M214 149 Q222 118 234 123 Q236 138 234 152 Z" fill="#9ae2bc" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
            + '<path d="M234 152 Q238 126 244 132 Q249 144 248 156 Z" fill="#9cd3ff" stroke="'+outline+'" stroke-width="2.5" stroke-linejoin="round"/>'
            + '<circle cx="215" cy="113" r="4.5" fill="#fff2a6" stroke="'+outline+'" stroke-width="2.4"/>'
            + '</g>' : '';
  const stickers = (eq.cheekSticker === 'heart-blush'
    ? '<g class="virtual-layer cheekSticker">'
      + '<path d="M80 163 C74 158 72 154 75 151 C78 148 80 151 80 153 C80 151 82 148 85 151 C88 154 86 158 80 163 Z" fill="#ff5f9d" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<path d="M160 163 C154 158 152 154 155 151 C158 148 160 151 160 153 C160 151 162 148 165 151 C168 154 166 158 160 163 Z" fill="#ff5f9d" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>'
      + '<circle cx="77" cy="152" r="1.5" fill="#fff"/><circle cx="157" cy="152" r="1.5" fill="#fff"/>'
      + '</g>'
    : eq.cheekSticker === 'peach-blush'
      ? '<g class="virtual-layer cheekSticker peach-blush">'
        + '<circle cx="80" cy="157" r="6" fill="#ff9e8e" stroke="#fff" stroke-width="2"/>'
        + '<circle cx="160" cy="157" r="6" fill="#ff9e8e" stroke="#fff" stroke-width="2"/>'
        + '<path d="M80 151 Q84 146 88 150 Q84 153 80 151 Z" fill="#77cf94"/>'
        + '<path d="M160 151 Q164 146 168 150 Q164 153 160 151 Z" fill="#77cf94"/>'
        + '<circle cx="71" cy="152" r="1.5" fill="#d97b62"/><circle cx="89" cy="153" r="1.5" fill="#d97b62"/>'
        + '<circle cx="151" cy="153" r="1.5" fill="#d97b62"/><circle cx="169" cy="152" r="1.5" fill="#d97b62"/>'
        + '</g>' : '')
    + (eq.eyeSticker === 'star-sparkles'
      ? '<g class="virtual-layer eyeSticker">'
        + '<path d="M65 117 L68.5 125.5 L77 129 L68.5 132.5 L65 141 L61.5 132.5 L53 129 L61.5 125.5 Z" fill="#ffe17c" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>'
        + '<path d="M166 117 L169.5 125.5 L178 129 L169.5 132.5 L166 141 L162.5 132.5 L154 129 L162.5 125.5 Z" fill="#ffe17c" stroke="#fff" stroke-width="2" stroke-linejoin="round"/>'
        + '<circle cx="65" cy="129" r="2.5" fill="#ff7eae"/><circle cx="166" cy="129" r="2.5" fill="#ff7eae"/>'
        + '<circle cx="72" cy="112" r="1.8" fill="#fff"/><circle cx="168" cy="111" r="1.8" fill="#fff"/>'
        + '</g>' : '')
    + (eq.templeSticker === 'rainbow-sticker'
      ? '<g class="virtual-layer templeSticker">'
        + '<path d="M84 107 A12 12 0 0 1 108 107" fill="none" stroke="#ff6f9f" stroke-width="3.2" stroke-linecap="round"/>'
        + '<path d="M87 107 A9 9 0 0 1 105 107" fill="none" stroke="#ffd76a" stroke-width="3.2" stroke-linecap="round"/>'
        + '<path d="M90 107 A6 6 0 0 1 102 107" fill="none" stroke="#77b9ef" stroke-width="3.2" stroke-linecap="round"/>'
        + '<circle cx="84" cy="108" r="3.5" fill="#fff"/><circle cx="108" cy="108" r="3.5" fill="#fff"/>'
        + '</g>'
      : eq.templeSticker === 'clover-sticker'
        ? '<g class="virtual-layer templeSticker clover-sticker">'
          + '<circle cx="92" cy="100" r="5" fill="#7fd39b" stroke="#fff" stroke-width="1.6"/>'
          + '<circle cx="100" cy="100" r="5" fill="#95dfa9" stroke="#fff" stroke-width="1.6"/>'
          + '<circle cx="92" cy="108" r="5" fill="#95dfa9" stroke="#fff" stroke-width="1.6"/>'
          + '<circle cx="100" cy="108" r="5" fill="#7fd39b" stroke="#fff" stroke-width="1.6"/>'
          + '<circle cx="96" cy="104" r="2.5" fill="#ffe57f"/>'
          + '</g>' : '')
    + (eq.foreheadSticker === 'flower-sticker'
      ? '<g class="virtual-layer foreheadSticker">'
        + '<circle cx="145" cy="98" r="5" fill="#ff9fc5" stroke="#fff" stroke-width="1.6"/>'
        + '<circle cx="152" cy="102" r="5" fill="#ffb4d2" stroke="#fff" stroke-width="1.6"/>'
        + '<circle cx="149" cy="110" r="5" fill="#ff9fc5" stroke="#fff" stroke-width="1.6"/>'
        + '<circle cx="141" cy="110" r="5" fill="#ffb4d2" stroke="#fff" stroke-width="1.6"/>'
        + '<circle cx="138" cy="102" r="5" fill="#ff9fc5" stroke="#fff" stroke-width="1.6"/>'
        + '<circle cx="145" cy="104" r="4" fill="#ffe078" stroke="'+outline+'" stroke-width="1.6"/>'
        + '</g>' : '');
  return '<ellipse cx="120" cy="316" rx="62" ry="10" fill="'+basePalette.shadow+'"/>'
    + wings
    + hairstyleBack
    + '<path d="M82 208 Q64 224 48 240" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M82 208 Q64 224 48 240" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M158 208 Q176 224 192 240" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M158 208 Q176 224 192 240" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M104 252 L104 284" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M104 252 L104 284" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<path d="M136 252 L136 284" fill="none" stroke="'+outline+'" stroke-width="26" stroke-linecap="round"/>'
    + '<path d="M136 252 L136 284" fill="none" stroke="#ffdfc0" stroke-width="18" stroke-linecap="round"/>'
    + '<rect x="108" y="176" width="24" height="22" rx="10" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<ellipse cx="102" cy="301" rx="21" ry="11" fill="'+basePalette.shoe+'" stroke="'+outline+'" stroke-width="4"/>'
    + '<ellipse cx="138" cy="301" rx="21" ry="11" fill="'+basePalette.shoe+'" stroke="'+outline+'" stroke-width="4"/>'
    + dress
    + '<path d="M48 118 Q44 54 120 42 Q196 54 192 118 Q192 154 174 174 L66 174 Q48 154 48 118 Z" fill="#6b4e5c" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
    + '<circle cx="56" cy="126" r="20" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<circle cx="184" cy="126" r="20" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<circle cx="120" cy="120" r="64" fill="#ffdfc0" stroke="'+outline+'" stroke-width="4"/>'
    + '<path d="M62 112 Q58 62 120 50 Q182 62 178 112 Q166 96 152 100 Q144 82 128 96 Q116 80 100 98 Q82 94 62 112 Z" fill="#6b4e5c" stroke="'+outline+'" stroke-width="4" stroke-linejoin="round"/>'
    + '<circle cx="96" cy="128" r="8" fill="#3d3038"/><circle cx="144" cy="128" r="8" fill="#3d3038"/>'
    + '<circle cx="98.5" cy="125" r="2.8" fill="#fff"/><circle cx="146.5" cy="125" r="2.8" fill="#fff"/>'
    + '<circle cx="80" cy="148" r="9" fill="#ff9fba" opacity=".72"/><circle cx="160" cy="148" r="9" fill="#ff9fba" opacity=".72"/>'
    + '<path d="M112 152 Q120 160 128 152" fill="none" stroke="#a35c50" stroke-width="4" stroke-linecap="round"/>'
    + bag+necklace+earrings+glasses+hairclip+crown+stickers+wand+shoes;
}
function renderDressupItemIcon(item){
  const crop = DRESSUP_THUMB_CROPS[item.id] || '0 0 240 340';
  const previewOutfit = {equipped:{[item.slot]:item.id}};
  return '<svg class="dressup-item-art" viewBox="'+crop+'" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'
    + renderCharacterBody(previewOutfit) + '</svg>';
}
function renderVirtualCharacter(outfit, options){
  const opts = options || {};
  const eq = outfit && outfit.equipped ? outfit.equipped : {};
  const basePalette = DRESSUP_BASE_THEMES[activeDressupBaseTheme(outfit)] || DRESSUP_BASE_THEMES.pink;
  const equipped = DRESSUP_ITEMS.filter(item => eq[item.slot] === item.id);
  const label = equipped.length
    ? '虚拟角色，已穿戴：'+equipped.map(item => item.name).join('、')
    : '虚拟角色，基础造型';
  const frameClass = 'virtual-character-frame' + (opts.mini ? ' mini' : '');
  const styleAttr = basePalette.bg ? ' style="background:'+basePalette.bg+'"' : '';
  return '<div class="'+frameClass+'"'+styleAttr+'><div class="virtual-character-motion"><svg class="virtual-character" viewBox="0 0 240 340" role="img" aria-label="'
    + escapeText(label)+'" xmlns="http://www.w3.org/2000/svg">'
    + renderCharacterBody(outfit) + '</svg></div></div>';
}
function availableStars(){ return Math.max(0, totalStars() - spent); }
function renderShop(){
  $('#shopBalance').innerHTML =
    '<div class="num">'+appIconSvg('star')+' '+availableStars()+'</div>'
    + '<div class="lbl">可兑换星星</div>'
    + '<div class="sub">累计获得 '+totalStars()+' 颗星 · 已兑换 '+spent+' 颗星（兑换不会降低等级）</div>';
  syncMilestoneDressupGifts(false);
  const outfit = getDressupState();
  const activeBase = activeDressupBaseTheme(outfit);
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
  const baseSwitcher = $('#dressupBaseSwitcher');
  if (baseSwitcher){
    baseSwitcher.innerHTML = '<span class="dressup-base-label">基础底色（免费）：</span>'
      + Object.entries(DRESSUP_BASE_THEMES).map(([id, theme]) =>
        '<button type="button" class="dressup-base-pill'+(id === activeBase ? ' active' : '')
        +'" aria-pressed="'+(id === activeBase)+'" onclick="setDressupBaseTheme(\''+id+'\')">'
        +'<i style="background:'+theme.swatch+'"></i>'+escapeText(theme.name)+'</button>'
      ).join('');
  }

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
    const isGiftLocked = !!item.unlockBadge && !owned;
    let badge = '';
    if (isPreviewed) badge = '<span class="dressup-badge previewing">'+dressupBadgeIcon('previewing')+'试穿中</span>';
    else if (isShown) badge = '<span class="dressup-badge equipped">'+dressupBadgeIcon('equipped')+'已穿戴</span>';
    else if (owned) badge = '<span class="dressup-badge owned">'+dressupBadgeIcon('owned')+'已拥有</span>';
    else if (isGiftLocked) badge = '<span class="dressup-badge gift">🎁 打卡赠礼</span>';
    const costLine = item.unlockBadge
      ? '<span class="dressup-cost gift">'+(owned ? '🎁 已免费解锁' : '🎁 '+escapeText(item.unlockLabel)+'免费赠')+'</span>'
      : '<span class="dressup-cost">'+appIconSvg('star')+item.cost+' 颗星'+(owned ? ' · 已拥有' : '')+'</span>';
    return '<button type="button" class="dressup-card'+(isShown ? ' equipped' : '')
      + (isPreviewed ? ' previewing' : '')+(isSelected ? ' selected' : '')
      + '" onclick="toggleDressupPreview(\''+item.id+'\')">'
      + '<span class="dressup-thumb">'+badge+renderDressupItemIcon(item)+'</span>'
      + '<span class="dressup-card-body">'
      + '<b>'+escapeText(item.name)+'</b>'
      + '<span class="dressup-theme theme-'+item.theme+'">'+escapeText(theme.name)+'</span>'
      + '<small>'+escapeText(item.desc)+'</small>'
      + costLine
      + '</span></button>';
  }).join('');
  renderDressupActionBar(outfit);

  $('#shopGrid').innerHTML = getShopItems().map(it => {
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
  } else if (selected.unlockBadge){
    hint = '试穿中 · 达成「'+selected.unlockLabel+'」自动免费解锁';
    label = '待解锁 · '+selected.unlockLabel;
    disabled = ' disabled';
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
  if (item.unlockBadge && !outfit.owned.includes(item.id)){
    if (hasDressupUnlockBadge(item)){
      outfit.owned.push(item.id);
    } else {
      toast('达成「'+item.unlockLabel+'」就能免费获得'+item.name+'哦！');
      sfx('wrong');
      return false;
    }
  }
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
  const it = getShopItems().find(x => x.id === id);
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
    {icon:'english', name:'英语启蒙课', sub:'字母 → 核心词 → 短句 → 拼读', prog:'零基础路线 · 已获得 '+subjectStars('english')+' 颗星', fn:"openSubject('english','home')"},
    {icon:'chinese', name:'拼音与识字', sub:'汉字认读 · 形近字 · 四声调', prog:'已认识 '+knownCharacterCount()+'/'+CHAR_BANK.length+' 个字', fn:"openSubject('chinese','my')"},
    {icon:'math', name:'数学小课堂', sub:'凑十法 · 破十法动画', prog:'动画讲解 + 小练习', fn:"openLessonHome()"},
    {icon:'science', name:'科学实验', sub:'在家能做的小实验', prog:'已完成 '+extraArr('labs').length+'/'+LABS.length+' 个', fn:"openLab()"},
    {icon:'chinese', name:'汉字主题课', sub:'分组认字 · 读音 · 组词', prog:'已学 '+extraArr('hanziLessonChars').length+' 个字', fn:"openHanziClass()"},
    {icon:'sound', name:'拼音系统课', sub:'声母 · 韵母 · 声调 · 拼读', prog:'已完成 '+extraArr('pinyinLessons').length+'/'+window.PINYIN_COURSE.length+' 课', fn:"openPinyinCourse()"}
  ].map(c => '<button class="hub-card" onclick="'+c.fn+'">'
    + '<span class="h-icon">'+appIconSvg(c.icon)+'</span>'
    + '<span class="h-name">'+c.name+'</span>'
    + '<span class="h-sub">'+c.sub+'</span>'
    + '<span class="h-prog">'+c.prog+'</span></button>').join('');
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
    + '<button class="les-btn" id="hanziLessonTraceToggle">✍️ 田字格描一描</button>'
    + '<button class="les-btn" id="hanziLessonNext">下一个</button>'
    + '<button class="les-btn primary" id="hanziLessonKnown">'+(learned?'已认识 ✓':'我认识了')+'</button>'
    + '</div>'
    + '<div class="hanzi-trace-panel" id="hanziTracePanel" hidden>'
    + '<p class="hanzi-trace-tip">用手指或触控笔沿着淡色字影描一描，感受字的间架结构。</p>'
    + '<div class="hanzi-trace-stage"><canvas id="hanziTraceCanvas" width="260" height="260" aria-label="汉字描红田字格"></canvas></div>'
    + '<div class="hanzi-trace-toolbar">'
    + '<button type="button" class="trace-tool-btn active" data-trace-color="#2f2a25">墨黑</button>'
    + '<button type="button" class="trace-tool-btn" data-trace-color="#c94b3b">朱红</button>'
    + '<button type="button" class="trace-tool-btn" data-trace-color="#2e6fb5">靛蓝</button>'
    + '<button type="button" class="trace-tool-btn" id="traceWidthBtn">笔粗：中</button>'
    + '<button type="button" class="trace-tool-btn" id="traceUndoBtn">↶ 撤销一笔</button>'
    + '<button type="button" class="trace-tool-btn" id="traceClearBtn">🧹 清空</button>'
    + '</div></div>'
    + '<button class="hanzi-class-back" onclick="returnToHanziGroups()">返回主题列表</button></div>';
  $('#hanziLessonPrevious').onclick = () => {
    hanziClassState.index = Math.max(hanziClassState.start, hanziClassState.index - 1);
    renderHanziLesson();
  };
  $('#hanziLessonSpeak').onclick = () => speak(character, 'zh-CN');
  const traceToggle = $('#hanziLessonTraceToggle');
  const tracePanel = $('#hanziTracePanel');
  if (traceToggle && tracePanel){
    let tracerReady = false;
    traceToggle.onclick = () => {
      tracePanel.hidden = !tracePanel.hidden;
      traceToggle.textContent = tracePanel.hidden ? '✍️ 田字格描一描' : '收起描红板';
      if (!tracePanel.hidden && !tracerReady){
        tracerReady = true;
        initHanziTracer($('#hanziTraceCanvas'), character);
      }
    };
  }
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

function initHanziTracer(canvas, character){
  if (!canvas || !canvas.getContext) return null;
  const size = 260;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  canvas.width = size * dpr;
  canvas.height = size * dpr;
  canvas.style.width = size + 'px';
  canvas.style.height = size + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);

  const strokes = [];
  let activeStroke = null;
  let inkColor = '#2f2a25';
  let inkWidth = 10;
  let tracedEventSent = false;

  function drawGuide(){
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#fffdf8';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#e2b99b';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, size - 8, size - 8);
    ctx.save();
    ctx.strokeStyle = '#edd2bc';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(size / 2, 4); ctx.lineTo(size / 2, size - 4);
    ctx.moveTo(4, size / 2); ctx.lineTo(size - 4, size / 2);
    ctx.moveTo(4, 4); ctx.lineTo(size - 4, size - 4);
    ctx.moveTo(size - 4, 4); ctx.lineTo(4, size - 4);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.fillStyle = 'rgba(160, 140, 120, 0.24)';
    ctx.font = '188px "Kaiti SC", "STKaiti", "KaiTi", "Songti SC", "PingFang SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(character, size / 2, size / 2 + 8);
    ctx.restore();
  }
  function redraw(){
    drawGuide();
    strokes.forEach(stroke => {
      if (!stroke.points.length) return;
      ctx.save();
      ctx.strokeStyle = stroke.color;
      ctx.fillStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (stroke.points.length === 1){
        ctx.beginPath();
        ctx.arc(stroke.points[0].x, stroke.points[0].y, stroke.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
        for (let i = 1; i < stroke.points.length; i++){
          ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
        }
        ctx.stroke();
      }
      ctx.restore();
    });
  }
  function pointFromEvent(event){
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (size / (rect.width || size)),
      y: (event.clientY - rect.top) * (size / (rect.height || size))
    };
  }
  canvas.addEventListener('pointerdown', event => {
    event.preventDefault();
    if (canvas.setPointerCapture) try { canvas.setPointerCapture(event.pointerId); } catch(e){}
    activeStroke = {color:inkColor, width:inkWidth, points:[pointFromEvent(event)]};
    strokes.push(activeStroke);
    if (!tracedEventSent){
      tracedEventSent = true;
      if (typeof dailyEvent === 'function') dailyEvent('trace');
    }
    redraw();
  });
  canvas.addEventListener('pointermove', event => {
    if (!activeStroke) return;
    event.preventDefault();
    activeStroke.points.push(pointFromEvent(event));
    redraw();
  });
  const endStroke = () => { activeStroke = null; };
  canvas.addEventListener('pointerup', endStroke);
  canvas.addEventListener('pointercancel', endStroke);

  const panel = canvas.closest && canvas.closest('.hanzi-trace-panel');
  if (panel){
    panel.querySelectorAll('[data-trace-color]').forEach(btn => {
      btn.onclick = () => {
        inkColor = btn.dataset.traceColor;
        panel.querySelectorAll('[data-trace-color]').forEach(b => b.classList.toggle('active', b === btn));
      };
    });
    const widthBtn = panel.querySelector('#traceWidthBtn');
    if (widthBtn) widthBtn.onclick = () => {
      inkWidth = inkWidth === 10 ? 16 : (inkWidth === 16 ? 6 : 10);
      widthBtn.textContent = '笔粗：' + (inkWidth === 6 ? '细' : (inkWidth === 10 ? '中' : '粗'));
    };
    const undoBtn = panel.querySelector('#traceUndoBtn');
    if (undoBtn) undoBtn.onclick = () => { if (strokes.length){ strokes.pop(); redraw(); } };
    const clearBtn = panel.querySelector('#traceClearBtn');
    if (clearBtn) clearBtn.onclick = () => { strokes.length = 0; redraw(); };
  }
  drawGuide();
  return {clear(){ strokes.length = 0; redraw(); }, undo(){ strokes.pop(); redraw(); }};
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
  const specials = Array.isArray(window.PINYIN_SPECIAL_TOPICS) ? window.PINYIN_SPECIAL_TOPICS : [];
  const specialsHtml = specials.length
    ? '<div class="section-title pinyin-special-title">🎯 易错专项互动</div><div class="pinyin-unit-grid pinyin-special-grid">'
      + specials.map(topic => {
        const done = completed.includes('special-' + topic.id);
        return '<button class="pinyin-unit-card special" onclick="startPinyinSpecial(\''+topic.id+'\')">'
          + '<span class="pinyin-unit-number">'+(done ? '✓ 已完成' : (topic.icon || '⭐')+' 专项')+'</span>'
          + '<b>'+escapeText(topic.title)+'</b><small>'+escapeText(topic.subtitle)+'</small>'
          + '<span class="pinyin-unit-progress">卡片 + 随机小测</span></button>';
      }).join('')
      + '</div>'
    : '';
  $('#pinyinCourseHome').innerHTML = '<div class="pinyin-course-summary">'
    + '从声母、韵母和声调开始，循序练习整体认读与拼读。已完成 '+completed.filter(id=>units.some(unit=>unit.id===id)).length+'/'+units.length+' 课（每课练习随机抽 4 题）。'
    + '</div>' + specialsHtml + '<div class="section-title pinyin-special-title">📚 系统课程</div><div class="pinyin-unit-grid">'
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
function findActivePinyinUnit(){
  if (!pinyinCourseState) return null;
  if (pinyinCourseState.isSpecial){
    const specials = Array.isArray(window.PINYIN_SPECIAL_TOPICS) ? window.PINYIN_SPECIAL_TOPICS : [];
    return specials.find(item => item.id === pinyinCourseState.unitId) || null;
  }
  return window.PINYIN_COURSE.find(item => item.id === pinyinCourseState.unitId) || null;
}
function samplePinyinQuiz(unit){
  const list = Array.isArray(unit.quiz) ? unit.quiz : [];
  if (list.length <= 4) return list.slice();
  return shuffle(list).slice(0, 4);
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
  const unit = units[index];
  pinyinCourseState = {unitId, isSpecial:false, index:0, stage:'cards', quizIndex:0, wrongStreak:0, quizPool:samplePinyinQuiz(unit)};
  renderPinyinCourseUnit();
}
function startPinyinSpecial(topicId){
  const specials = Array.isArray(window.PINYIN_SPECIAL_TOPICS) ? window.PINYIN_SPECIAL_TOPICS : [];
  const topic = specials.find(item => item.id === topicId);
  if (!topic) throw new Error('Unknown pinyin special topic: ' + topicId);
  pinyinCourseState = {unitId:topicId, isSpecial:true, index:0, stage:'cards', quizIndex:0, wrongStreak:0, quizPool:samplePinyinQuiz(topic)};
  renderPinyinCourseUnit();
}
function returnToPinyinCourseHome(){
  pinyinCourseState = null;
  renderPinyinCourseHome();
}
function finishPinyinUnit(){
  const unit = findActivePinyinUnit();
  if (!unit) throw new Error('Unknown active pinyin lesson');
  const key = pinyinCourseState.isSpecial ? ('special-' + unit.id) : unit.id;
  const completed = extraArr('pinyinLessons');
  if (!completed.includes(key)){
    completed.push(key);
    saveExtra();
    grantReward(2, null, '完成拼音课《'+unit.title+'》');
  }
  returnToPinyinCourseHome();
}
function renderPinyinCourseUnit(){
  const unit = findActivePinyinUnit();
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
    + '<button class="les-btn" id="pinyinLessonSlow">🐢 慢读</button>'
    + (isLast
      ? '<button class="les-btn primary" id="pinyinLessonPractice">开始小练习</button>'
      : '<button class="les-btn primary" id="pinyinLessonNext">下一个</button>')
    + '</div></div>';
  $('#pinyinLessonPrevious').onclick = () => {
    pinyinCourseState.index = Math.max(0, pinyinCourseState.index - 1);
    renderPinyinCourseUnit();
  };
  $('#pinyinLessonListen').onclick = () => speak(card.sound, 'zh-CN');
  const slowBtn = $('#pinyinLessonSlow');
  if (slowBtn) slowBtn.onclick = () => speak(card.sound, 'zh-CN', {rate:0.7});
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
/* 全局触控识别：iPad Pro 配有键鼠/触控笔时 hover:none 可能不生效，用 touch-input 彻底消除残留 hover */
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function'){
  document.addEventListener('pointerdown', event => {
    if (!document.body) return;
    const isTouch = event && (event.pointerType === 'touch' || event.pointerType === 'pen');
    document.body.classList.toggle('touch-input', isTouch);
  }, {passive:true});
}

function renderPinyinUnitQuiz(unit){
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function'){
    document.activeElement.blur();
  }
  const pool = (pinyinCourseState && Array.isArray(pinyinCourseState.quizPool) && pinyinCourseState.quizPool.length) ? pinyinCourseState.quizPool : unit.quiz;
  const question = pool[pinyinCourseState.quizIndex];
  if (!question) throw new Error('Missing pinyin quiz question for ' + unit.id);
  const lesson = $('#pinyinCourseLesson');
  lesson.style.display = 'block';
  $('#pinyinCourseHome').style.display = 'none';
  lesson.innerHTML = '<div class="card pinyin-lesson-card">'
    + '<button class="pinyin-course-back" onclick="returnToPinyinCourseHome()">← 课程列表</button>'
    + '<div class="pinyin-lesson-progress">'+escapeText(unit.title)+' · 小练习 '+(pinyinCourseState.quizIndex+1)+'/'+pool.length+'</div>'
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
  const unit = (typeof findActivePinyinUnit === 'function')
    ? findActivePinyinUnit()
    : window.PINYIN_COURSE.find(item => item.id === pinyinCourseState.unitId);
  if (!unit) throw new Error('Unknown active pinyin lesson');
  const pool = (pinyinCourseState && Array.isArray(pinyinCourseState.quizPool) && pinyinCourseState.quizPool.length) ? pinyinCourseState.quizPool : unit.quiz;
  const question = pool[pinyinCourseState.quizIndex];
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
    pinyinCourseState.wrongStreak = (pinyinCourseState.wrongStreak || 0) + 1;
    const starLost = loseStar('pinyin', {wrongStreak: pinyinCourseState.wrongStreak});
    $('#pinyinQuizHint').textContent = question.hint
      + (starLost ? ' 答错了，扣除 1 颗星星。' : '');
    return;
  }
  pinyinCourseState.wrongStreak = 0;
  sfx('correct');
  dailyEvent('answer','chinese');
  pinyinCourseState.quizIndex++;
  if (pinyinCourseState.quizIndex >= pool.length) finishPinyinUnit();
  else renderPinyinCourseUnit();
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
function tenFrameHtml(filledA, filledB){
  let cells = '';
  for (let i = 0; i < 10; i++){
    let cls = 'tf-cell';
    let dot = '';
    if (i < filledA){ cls += ' a'; dot = '●'; }
    else if (i < filledA + filledB){ cls += ' b'; dot = '●'; }
    cells += '<span class="'+cls+'">'+dot+'</span>';
  }
  return '<div class="ten-frame" aria-label="十格阵">'+cells+'</div>';
}
function generateLessonQuiz(type){
  if (type === 'ten'){
    const a = [9,8,7][Math.floor(Math.random()*3)];
    const b = Math.min(9, 10 - a + 1 + Math.floor(Math.random()*(a-1)));
    return {a:a, b:b, ans:a+b, op:'+'};
  }
  if (type === 'split10'){
    const total = [6,7,8,9,10][Math.floor(Math.random()*5)];
    const a = 1 + Math.floor(Math.random()*(total - 1));
    return {a:total, b:a, ans:total - a, promptText:total+' 可以分成 '+a+' 和几？'};
  }
  if (type === 'queue'){
    const front = 2 + Math.floor(Math.random()*4);
    const back = 2 + Math.floor(Math.random()*4);
    return {a:front, b:back, ans:front + back + 1, promptText:'小明前面有 '+front+' 人，后面有 '+back+' 人，一共有几人？'};
  }
  if (type === 'yuan'){
    const mode = Math.random() < .5 ? 'jiao' : 'change';
    if (mode === 'jiao'){
      const y = 1 + Math.floor(Math.random()*3);
      return {a:y, b:10, ans:y * 10, unit:'角', promptText:y+' 元等于多少角？'};
    }
    const price = [3,4,6,7,8][Math.floor(Math.random()*5)];
    return {a:10, b:price, ans:10 - price, unit:'元', promptText:'付 10 元买 '+price+' 元文具，找回几元？'};
  }
  const a = 11 + Math.floor(Math.random()*8);
  const b = Math.random() < .5 ? 9 : 8;
  return {a:a, b:b, ans:a-b, op:'−'};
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
  } else if (LES.type === 'split10'){
    const total = quiz.a, left = quiz.b, right = quiz.ans;
    LES.steps = [
      { text:'十格阵里一共有 '+total+' 颗圆点',
        vis: tenFrameHtml(total, 0) + '<div class="les-eq">总数：'+total+'</div>' },
      { text:'把其中的 '+left+' 颗染成珊瑚色，看看还剩几颗？',
        vis: tenFrameHtml(left, right) + '<div class="les-op">分成 '+left+' 和 '+right+'</div>' },
      { text:'合起来检验：'+left+' + '+right+' = '+total,
        vis: tenFrameHtml(left, right) + '<div class="les-eq">'+total+' → '+left+' 与 '+right+'</div>' }
    ];
  } else if (LES.type === 'queue'){
    const front = quiz.a, back = quiz.b, total = quiz.ans;
    LES.steps = [
      { text:'画图排一排：小明前面有 '+front+' 人，后面有 '+back+' 人',
        vis: '<div class="les-group">'+'🔵'.repeat(front)+' <span>🧒</span> '+'🟢'.repeat(back)+'</div>' },
      { text:'数的时候，千万别忘记中间的小明自己（1 人）！',
        vis: '<div class="les-eq">'+front+' + 1 + '+back+'</div>' },
      { text:'所以这一队一共有 '+total+' 人！',
        vis: '<div class="les-eq">'+front+' + 1 + '+back+' = '+total+' 人</div>' }
    ];
  } else if (LES.type === 'yuan'){
    LES.steps = [
      { text:'记住人民币的好朋友关系：1 元 = 10 角，1 角 = 10 分',
        vis: '<div class="les-money-row"><span class="coin-chip yuan">1元</span><b>=</b><span class="coin-chip jiao">1角 × 10</span></div>' },
      { text:'两枚 5 角合起来也是 1 元（5 角 + 5 角 = 10 角 = 1 元）',
        vis: '<div class="les-money-row"><span class="coin-chip jiao">5角</span><b>+</b><span class="coin-chip jiao">5角</span><b>=</b><span class="coin-chip yuan">1元</span></div>' },
      { text:'买东西找零：用“付出的钱”减去“商品价格”',
        vis: '<div class="les-eq">10 元 − 6 元 = 4 元</div>' }
    ];
  } else {
    const a = quiz.a, b = quiz.b;
    const ones = a - 10, left = 10 - b, ans = a - b;
    LES.steps = [
      { text:'有 '+a+' 个苹果，要拿走 '+b+' 个',
        vis: rowOf(a,'🍎') + '<div class="les-op">− '+b+'</div>' },
      { text:'把 '+a+' 拆成 10 和 '+ones,
        vis: rowOf(10,'🍎') + '<div class="les-op">和</div>' + rowOf(ones,'🍊') },
      { text:'先用 10 减 '+b+'，剩 '+left,
        vis:'<div class="les-eq">10 − '+b+' = '+left+'</div>' },
      { text:left+' 加剩下的 '+ones+'，等于 '+ans,
        vis:'<div class="les-eq">'+left+' + '+ones+' = '+ans+'</div>' },
      { text:'所以 '+a+' − '+b+' = '+ans+'，破十法真好用！',
        vis:'<div class="les-eq">'+a+' − '+b+' = '+ans+'</div>' }
    ];
  }
  LES.quiz = quiz;
}
function renderLesson(){
  const titles = {ten:'🧮 凑十法', po:'🧮 破十法', split10:'🟦 十格阵分与合', queue:'🚶 排队画图法', yuan:'🪙 认识元角分'};
  const s = LES.steps[LES.step];
  const isLast = LES.step === LES.steps.length - 1;
  $('#lessonTitle').textContent = titles[LES.type] || '数学小课堂';
  $('#lessonVisual').innerHTML = s.vis;
  $('#lessonText').textContent = s.text;
  let btns = '';
  if (LES.step > 0) btns += '<button class="les-btn" onclick="lesStep(-1)">⬅ 上一步</button>';
  if (!isLast) btns += '<button class="les-btn primary" onclick="lesStep(1)">下一步 ➡</button>';
  else btns += '<button class="les-btn primary" onclick="showLesQuiz()">你来试一试 ✏️</button>';
  btns += '<button class="les-btn" onclick="startLesson(LES.type)">再讲一题 🔄</button>';
  $('#lessonBtns').innerHTML = btns;
}
function lesStep(n){ LES.step += n; renderLesson(); }
function showLesQuiz(){
  const q = LES.quiz;
  const set = new Set([q.ans]);
  const delta = LES.type === 'yuan' && q.unit === '角' ? [10, 5, 20] : [1, 2, 3];
  let guard = 0;
  while (set.size < 4 && guard++ < 40){
    const step = delta[Math.floor(Math.random()*delta.length)];
    const cand = Math.max(1, q.ans + (Math.random() < .5 ? 1 : -1) * step);
    set.add(cand);
  }
  const opts = shuffle([...set]);
  const isClassic = LES.type === 'ten' || LES.type === 'po';
  LES.reviewQuestion = isClassic ? lessonReviewQuestion(LES.type, q, opts) : {
    prompt:q.promptText || '算一算',
    display:'<div class="les-eq">'+escapeText(q.promptText || '')+'</div>',
    options:opts.map(v => ({label:String(v) + (q.unit || ''), ok:v === q.ans}))
  };
  $('#lessonTitle').textContent = '✏️ 你来试一试';
  $('#lessonVisual').innerHTML = q.promptText
    ? '<div class="les-eq les-eq-sm">'+escapeText(q.promptText)+'</div>'
    : '<div class="les-eq">'+q.a+' '+(LES.type==='ten'?'+':'−')+' '+q.b+' = ?</div>';
  $('#lessonText').textContent = '用刚才学的方法算一算吧！';
  $('#lessonBtns').innerHTML = opts.map(v =>
    '<button class="les-btn primary" onclick="answerLesQuiz('+v+')">'+v+(q.unit || '')+'</button>').join('');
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

/* ---------- 科学实验 ---------- */
const LABS = [
  {id:'rainbow', icon:'🍬', name:'彩虹糖彩虹', mats:['彩虹糖一包','白盘子','温水'], steps:[
    '把彩虹糖在盘子边缘摆成一个圆圈','沿着盘子中间慢慢倒入温水','安静等一等，不要碰盘子','观察颜色向哪里流动'],
   principle:'糖衣上的色素遇到水会溶解，水带着色素向盘子中间流动，就形成了彩虹。',
   prediction:{q:'猜一猜：倒入温水后，彩虹糖的颜色会怎样？', options:['向盘子中间流动','立刻全部消失','变成一种新颜色']},
   observation:{q:'实验中，糖衣的颜色主要向哪个方向移动？', options:['向盘子中间','向盘子外面','向上飞走'], answer:'向盘子中间'},
   conclusion:{q:'颜色能形成“彩虹”，主要是因为什么？', options:['色素溶解在水里，并随着水流动','颜色变成了石头','盘子把颜色吸走了'], answer:'色素溶解在水里，并随着水流动'}},
  {id:'float', icon:'⚓', name:'沉与浮', mats:['一盆水','积木','钥匙','橡皮','水果'], steps:[
    '先把每样东西猜一猜：会沉还是浮？','把它们轻轻放进水里','观察哪些浮起来、哪些沉下去','把实验结果记下来'],
   principle:'物体有的浮、有的沉，和它有多重、里面有没有空气等因素有关；不能只看大小。',
   prediction:{q:'猜一猜：把钥匙放进水里，它会怎样？', options:['沉下去','浮在水面','漂到空中']},
   observation:{q:'把钥匙、橡皮、积木和水果放进水里，哪一组更容易浮起来？', options:['积木和水果','钥匙和橡皮','它们全都沉底'], answer:'积木和水果'},
   conclusion:{q:'积木和水果容易浮起来，下面哪种解释更合理？', options:['它们相对较轻，有些内部还有空气','它们比钥匙更小','水会把所有东西都托起来'], answer:'它们相对较轻，有些内部还有空气'}},
  {id:'bean', icon:'🌱', name:'种豆宝宝', mats:['绿豆几颗','纸巾','透明杯子','水'], steps:[
    '把纸巾打湿，铺进杯子底部','把绿豆放在湿纸巾上','每天喷一点水，保持湿润','连续几天观察绿豆的变化'],
   principle:'种子萌发需要适量的水、空气和合适的温度，还要给它一点时间。',
   prediction:{q:'猜一猜：放在湿纸巾上的绿豆，几天后会怎样？', options:['吸水膨胀并长出新芽','马上变成石头','颜色完全消失']},
   observation:{q:'要让绿豆顺利发芽，杯子里应该一直保持什么状态？', options:['纸巾湿润，同时能接触空气','完全泡在没有空气的油里','放在太阳下烤干'], answer:'纸巾湿润，同时能接触空气'},
   conclusion:{q:'绿豆从种子长成豆芽，最需要下面哪一组条件？', options:['水、空气和合适的温度','糖果、玩具和阳光','大风、冰块和沙子'], answer:'水、空气和合适的温度'}},
  {id:'ice', icon:'❄️', name:'冰块化化', mats:['两块冰','两个盘子'], steps:[
    '一块冰放在桌上的盘子里','另一块冰握在手心里','同时观察两块冰的大小变化','比较哪一块化得更快'],
   principle:'温度越高，冰融化得越快。手心比桌面温暖，所以手心里的冰通常化得更快。',
   prediction:{q:'猜一猜：哪里的冰块会更快融化？', options:['手心里的冰块','桌上的冰块','两块同时完全融化']},
   observation:{q:'观察时，应该重点比较什么？', options:['同一时间里两块冰剩下的大小','盘子的颜色','手心里有几条纹路'], answer:'同一时间里两块冰剩下的大小'},
   conclusion:{q:'手心里的冰更快融化，主要因为什么？', options:['手心的温度比桌面高','手心会把冰变没有','冰块害怕手掌'], answer:'手心的温度比桌面高'}},
  {id:'shadow', icon:'💡', name:'影子变变变', mats:['手电筒','小玩偶','白墙'], steps:[
    '把房间灯光调暗一点','用手电筒照亮墙前的玩偶','慢慢改变手电筒到玩偶的距离','比较影子的大小变化'],
   principle:'光被不透明物体挡住会形成影子；光源越近，影子通常越大。',
   prediction:{q:'猜一猜：手电筒靠近玩偶时，墙上的影子会怎样？', options:['变大','一定变小','马上消失']},
   observation:{q:'要让墙上的影子变大，可以怎样移动手电筒？', options:['靠近玩偶','远离玩偶','关掉手电筒'], answer:'靠近玩偶'},
   conclusion:{q:'墙上为什么会出现玩偶的影子？', options:['光被玩偶挡住，不能到达后面的墙','玩偶会发光','白墙自己画出了影子'], answer:'光被玩偶挡住，不能到达后面的墙'}},
  {id:'volcano', icon:'🌋', name:'小苏打火山', mats:['小苏打','白醋','小杯子','托盘','红色素'], steps:[
    '在杯子里放两勺小苏打','加几滴红色素，搅一搅','把杯子放在托盘上','慢慢倒入白醋，仔细观察'],
   principle:'小苏打和白醋混合会产生二氧化碳气泡，大量气泡带着液体涌出来，看起来像火山喷发。',
   safe:'请在家长陪同下进行，别让泡泡或醋进入眼睛。',
   prediction:{q:'猜一猜：把小苏打和白醋混合，会看到什么？', options:['产生很多气泡','立刻结成一块冰','什么变化也没有']},
   observation:{q:'白醋倒进小苏打后，最明显的变化是什么？', options:['不断冒出大量气泡','杯子变大了','红色素消失了'], answer:'不断冒出大量气泡'},
   conclusion:{q:'泡泡不断涌出来，说明混合后产生了什么？', options:['一种气体','一块石头','更多的小苏打'], answer:'一种气体'}},
  {id:'magnet', icon:'🧲', name:'磁铁好朋友', mats:['一块小磁铁','回形针','钥匙','橡皮','木积木','一张白纸'], steps:[
    '把每样东西摆在桌上，先猜猜磁铁能吸起谁',
    '用磁铁慢慢靠近回形针、钥匙、橡皮和积木',
    '把能吸起来和不能吸起来的分成两堆',
    '在回形针上盖一张白纸，再用磁铁靠近试试'],
   principle:'磁铁能吸引铁、镍等磁性金属做的物体，不能吸引木头、橡皮和纸；隔着薄纸也能吸住铁制品。',
   safe:'请在家长陪同下进行，不要把小磁铁和回形针放进嘴里，也要远离银行卡和手机。',
   prediction:{q:'猜一猜：磁铁靠近木积木和回形针时，会吸起哪一个？', options:['能吸起回形针','只能吸起木积木','两个都会飞到天上']},
   observation:{q:'实验中，哪些物品被磁铁牢牢吸住了？', options:['铁制的回形针等金属物','橡皮和木积木','白纸片'], answer:'铁制的回形针等金属物'},
   conclusion:{q:'这个实验说明磁铁有什么特点？', options:['磁铁能吸引含铁的物体，而且能隔着薄纸起作用','磁铁可以吸起一切重的东西','磁铁只喜欢白色物体'], answer:'磁铁能吸引含铁的物体，而且能隔着薄纸起作用'}},
  {id:'bridge', icon:'🌉', name:'纸桥大力士', mats:['两本一样厚的书','两张 A4 白纸','几枚硬币或小积木'], steps:[
    '把两本书隔开一点，当作桥墩',
    '先平放一张白纸在书上，轻轻放硬币，看看会不会塌',
    '把另一张纸反复折成手风琴一样的波浪形，架在两本书上',
    '在波浪纸桥上慢慢放硬币，比较两次能放多少'],
   principle:'改变材料的形状能大大增强承重能力。折成波浪褶皱后，纸桥不容易向下弯曲，能托起更重的东西。',
   prediction:{q:'猜一猜：平纸桥和折成波浪形的纸桥，哪一座更能承重？', options:['波浪形的纸桥','平平的白纸桥','两座完全一样']},
   observation:{q:'往两座纸桥上放硬币时，你看到了什么现象？', options:['波浪纸桥能放更多硬币而不塌','平纸桥放十枚硬币也不弯','波浪纸桥立刻自己飞起来'], answer:'波浪纸桥能放更多硬币而不塌'},
   conclusion:{q:'同一张纸折过以后变结实了，主要是因为什么？', options:['改变纸的形状，增加了支撑和承重能力','折纸让纸变成了铁板','硬币在波浪纸上变轻了'], answer:'改变纸的形状，增加了支撑和承重能力'}},
  {id:'sound', icon:'🥁', name:'会跳舞的米粒', mats:['一个大碗','保鲜膜','一根橡皮筋','一小撮大米','铁锅和勺子'], steps:[
    '用保鲜膜紧紧蒙住碗口，再用橡皮筋套牢',
    '在绷紧的保鲜膜上撒几粒干大米',
    '把铁锅凑近碗边（不要碰到碗），用勺子轻轻敲锅',
    '仔细观察保鲜膜上的米粒，再试试大声拍手'],
   principle:'声音是由物体振动产生的。敲锅或拍手让空气跟着振动，传到保鲜膜上，就把轻小的米粒震得跳起来。',
   prediction:{q:'猜一猜：在碗边用力敲锅发出声音时，保鲜膜上的米粒会怎样？', options:['跟着上下跳动','立刻融化成水','变成绿色']},
   observation:{q:'敲锅发声时，保鲜膜上的米粒出现了什么变化？', options:['米粒跳动起来，声音越大跳得越明显','米粒一动也不动','米粒全部黏在勺子上'], answer:'米粒跳动起来，声音越大跳得越明显'},
   conclusion:{q:'没有碰到碗，米粒却跳起来了，这说明了什么？', options:['声音来自振动，振动能通过空气传到保鲜膜上','米粒长出了小脚','保鲜膜自己发出了电'], answer:'声音来自振动，振动能通过空气传到保鲜膜上'}},
  {id:'evaporate', icon:'💧', name:'消失的水印', mats:['两块湿纸巾','两个小盘子','阳光窗台和阴凉桌面'], steps:[
    '用湿纸巾在两个盘子上各抹出一块差不多大的水印',
    '一个盘子放在温暖有阳光的窗台，另一个放在阴凉处',
    '每隔几分钟去观察两个盘子上水印的大小变化',
    '比较哪一个盘子上的水印先变干消失'],
   principle:'液态的水会慢慢变成看不见的水蒸气跑到空气里，这叫蒸发。温度越高、通风越好，水蒸发得越快。',
   prediction:{q:'猜一猜：哪一个盘子里的水印会更快变干？', options:['阳光温暖处的盘子','阴凉处的盘子','两个盘子永远不会干']},
   observation:{q:'过了一会儿再观察，两个盘子上的水印有什么不同？', options:['温暖阳光处的盘子水印先变小、变干','阴凉处的水印变得越来越多','水印变成了白色的盐'], answer:'温暖阳光处的盘子水印先变小、变干'},
   conclusion:{q:'盘子上的水并不是凭空不见了，它去了哪里？', options:['慢慢蒸发成水蒸气，跑到空气中去了','全部钻进了盘子里面','被太阳吃掉了'], answer:'慢慢蒸发成水蒸气，跑到空气中去了'}}
];
let LAB = { lab:null, step:0, mats:{}, prediction:null, observation:null, observationTried:[], conclusion:null, conclusionTried:[], feedback:'' };
function openLab(){
  const done = extraArr('labs');
  $('#labGrid').innerHTML = '<div class="lab-grid">'
    + LABS.map((l, idx) => '<button class="lab-card'+(done.includes(l.id) ? ' is-done' : '')+'" onclick="openLabDetail(\''+l.id+'\')">'
        + '<span class="lab-num">实验 '+String(idx+1).padStart(2,'0')+'</span>'
        + '<span class="l-icon">'+l.icon+'</span><span class="l-name">'+l.name+'</span>'
        + (done.includes(l.id) ? '<span class="l-done">✅ 已探究</span>' : '<span class="l-tag">4 步探究</span>')
        + '</button>').join('')
    + '</div><p class="ph-note">每个实验都要经历“猜一猜、做一做、记一记、想一想”，完成探究记录奖励 ⭐。</p>';
  $('#labGrid').style.display = 'block';
  $('#labDetail').style.display = 'none';
  showScreen('lab');
}
function openLabDetail(id){
  LAB.lab = LABS.find(l => l.id === id);
  LAB.step = 0;
  LAB.mats = {};
  LAB.prediction = null;
  LAB.observation = null;
  LAB.observationTried = [];
  LAB.conclusion = null;
  LAB.conclusionTried = [];
  LAB.feedback = '';
  $('#labGrid').style.display = 'none';
  $('#labDetail').style.display = 'block';
  renderLabDetail();
}
function selectLabPrediction(index){
  const l = LAB.lab;
  if (!l || !l.prediction.options[index]) return;
  LAB.prediction = index;
  if (typeof dailyEvent === 'function') dailyEvent('lab');
  LAB.feedback = '预测已记录。接下来动手做实验，看看结果和你想的一样吗？';
  renderLabDetail();
}
function answerLabObservation(index){
  const l = LAB.lab, text = l.observation.options[index];
  if (!text) return;
  if (text !== l.observation.answer){
    if (!LAB.observationTried.includes(index)) LAB.observationTried.push(index);
    LAB.feedback = '再仔细观察一次实验现象，然后重新选择。';
    renderLabDetail();
    return;
  }
  LAB.observation = text;
  if (typeof dailyEvent === 'function') dailyEvent('lab');
  LAB.feedback = '观察记录正确！再想一想，这个现象说明了什么？';
  sfx('correct');
  renderLabDetail();
}
function answerLabConclusion(index){
  const l = LAB.lab, text = l.conclusion.options[index];
  if (!text) return;
  if (text !== l.conclusion.answer){
    if (!LAB.conclusionTried.includes(index)) LAB.conclusionTried.push(index);
    LAB.feedback = '这个解释还不太合适，结合刚才的观察再想一想。';
    renderLabDetail();
    return;
  }
  LAB.conclusion = text;
  if (typeof dailyEvent === 'function') dailyEvent('lab');
  LAB.feedback = '探究完成！你已经把预测、观察和结论连起来了。';
  sfx('correct');
  renderLabDetail();
}
function renderLabDetail(){
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function'){
    document.activeElement.blur();
  }
  const l = LAB.lab;
  const done = extraArr('labs').includes(l.id);
  const oldRecord = EXTRA.labRecords && EXTRA.labRecords[l.id];
  let html = '<div class="card" style="text-align:left;padding:18px;">'
    + '<div style="font-size:20px;font-weight:800;margin-bottom:10px;">'+l.icon+' '+l.name+'</div>'
    + (l.safe ? '<div class="safety" style="margin:0 0 12px;">⚠️ '+l.safe+'</div>' : '')
    + '<div style="font-size:13px;font-weight:700;color:var(--color-muted);margin-bottom:8px;">🧺 材料清单（点一点打勾）</div>'
    + l.mats.map((m,i) => '<div class="mat-item'+(LAB.mats[i]?' done':'')+'" onclick="toggleMat('+i+')">'
        + '<span class="cb">'+(LAB.mats[i]?'✅':'⬜')+'</span>'+m+'</div>').join('')
    + '<section class="lab-inquiry-block'+(LAB.prediction!==null?' done':'')+'"><h3><span>1</span>猜一猜</h3><p>'+l.prediction.q+'</p>'
    + '<div class="lab-choice-row">'+l.prediction.options.map((option,index) =>
      '<button class="lab-choice'+(LAB.prediction===index?' selected':'')+'" onclick="selectLabPrediction('+index+')">'+option+'</button>').join('')+'</div>'
    + (LAB.prediction!==null ? '<small>我的预测：'+l.prediction.options[LAB.prediction]+'</small>' : '')+'</section>';
  if (LAB.prediction!==null){
    html += '<section class="lab-inquiry-block"><h3><span>2</span>做一做</h3><p>准备好材料后，按步骤慢慢完成实验。</p>';
    for (let i=0;i<Math.max(1,LAB.step);i++){
      html += '<div class="lab-step"><span class="sn">'+(i+1)+'</span>'+l.steps[i]+'</div>';
    }
    html += '<div class="les-btns">';
    if (LAB.step < l.steps.length){
      html += '<button class="les-btn primary" onclick="LAB.step++;renderLabDetail()">'+(LAB.step===0?'开始实验':'下一步')+' ➡</button>';
    } else {
      html += '<span class="lab-ready-note">实验做完了，把看到的现象记下来。</span>';
    }
    html += '</div></section>';
  }
  if (LAB.prediction!==null && LAB.step >= l.steps.length){
    html += '<section class="lab-inquiry-block'+(LAB.observation?' done':'')+'"><h3><span>3</span>记一记</h3><p>'+l.observation.q+'</p>'
      + '<div class="lab-choice-row">'+l.observation.options.map((option,index) =>
        '<button class="lab-choice'+(LAB.observation===option?' selected':'')+(LAB.observationTried.includes(index)?' wrong':'')+'" onclick="answerLabObservation('+index+')"'+(LAB.observation?' disabled':'')+'>'+option+'</button>').join('')+'</div></section>';
  }
  if (LAB.observation){
    html += '<section class="lab-inquiry-block'+(LAB.conclusion?' done':'')+'"><h3><span>4</span>想一想</h3><p>'+l.conclusion.q+'</p>'
      + '<div class="lab-choice-row">'+l.conclusion.options.map((option,index) =>
        '<button class="lab-choice'+(LAB.conclusion===option?' selected':'')+(LAB.conclusionTried.includes(index)?' wrong':'')+'" onclick="answerLabConclusion('+index+')"'+(LAB.conclusion?' disabled':'')+'>'+option+'</button>').join('')+'</div></section>';
  }
  if (LAB.feedback) html += '<p class="lab-feedback" role="status">'+escapeText(LAB.feedback)+'</p>';
  if (LAB.conclusion){
    html += '<div class="principle">💡 '+l.principle+'</div>';
    html += '<div class="les-btns"><button class="les-btn primary" onclick="finishLab()">'+(done?'再做一次 ✅':'完成探究记录 🎉')+'</button></div>';
  }
  html += '<div class="les-btns"><button class="les-btn" onclick="openLab()">⬅ 返回</button></div>';
  if (oldRecord && LAB.prediction===null){
    html += '<div class="lab-old-record"><b>上次探究记录</b><br>预测：'+escapeText(oldRecord.prediction)
      +'<br>观察：'+escapeText(oldRecord.observation)+'<br>结论：'+escapeText(oldRecord.conclusion)+'</div>';
  }
  html += '</div>';
  $('#labDetail').innerHTML = html;
}
function toggleMat(i){ LAB.mats[i] = !LAB.mats[i]; renderLabDetail(); }
function finishLab(){
  const arr = extraArr('labs');
  if (!EXTRA.labRecords || typeof EXTRA.labRecords !== 'object') EXTRA.labRecords = {};
  EXTRA.labRecords[LAB.lab.id] = {
    prediction:LAB.lab.prediction.options[LAB.prediction],
    observation:LAB.observation,
    conclusion:LAB.conclusion,
    date:todayStr()
  };
  saveExtra();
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
  if (gid === 'compare' || gid === 'sort') return {...question, difficultyLevel:level};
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
  stars = {}; stats = {}; mastery = {}; badges = {}; checkins = [];
  spent = 0; starLog = {}; daily = null; redeems = []; levelSeen = 1; EXTRA = {};
  dressupPreview = {};
  dressupSelectedId = null;
  reviewEntries = []; reviewsAvailable = true;
  saveStars(); saveStats(); saveMastery(); saveBadges(); saveCheckins();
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
  if (name !== 'game') questionRenderId++;
  if (name !== 'shop'){
    if (Object.keys(dressupPreview).length) dressupPreview = {};
    dressupSelectedId = null;
  }
  if (name !== 'game' && nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  if (name !== 'game'){ reviewSession = null; customHanziQueue = null; }
  $$('.screen').forEach(s => s.classList.remove('active'));
  const targetScreen = $('#scr-' + name);
  if (targetScreen){
    if ((name === 'game' || name === 'subject') && CUR && CUR.subject){
      targetScreen.dataset.subject = CUR.subject;
    }
    targetScreen.classList.add('active');
  }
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
  {s:'妈妈给我讲了一个___。', o:['故事','桌子','苹果'], a:0},
  {s:'小鱼在池塘里___。', o:['游来游去','跑来跑去','飞来飞去'], a:0},
  {s:'春天来了，小草___。', o:['发芽了','落叶了','结冰了'], a:0},
  {s:'蜜蜂在花丛里___。', o:['采蜜','织网','冬眠'], a:0},
  {s:'太阳每天从___升起。', o:['东方','西方','床底下'], a:0},
  {s:'月亮在___发出柔和的光。', o:['夜晚','中午','早晨'], a:0},
  {s:'发现着火时，可以拨打火警电话___。', o:['119','114','12315'], a:0},
  {s:'遇到危险需要警察帮助时，可以拨打___。', o:['110','119','114'], a:0},
  {s:'小蝌蚪长大以后会变成___。', o:['青蛙','小鱼','蜻蜓'], a:0},
  {s:'毛毛虫长大以后会变成___。', o:['蝴蝶','蜜蜂','小鸟'], a:0},
  {s:'蜘蛛会吐出___来织网。', o:['蛛丝','树叶','棉花'], a:0},
  {s:'冬天，很多地方会下___。', o:['雪','芒果','荷花'], a:0},
  {s:'出门前，要记得检查电器___。', o:['有没有关好','有没有开花','会不会唱歌'], a:0},
  {s:'打开一本新书，先看到的是___。', o:['封面','鞋带','窗户'], a:0},
  {s:'地震时在教室里，应该先___。', o:['躲到坚固的桌子下','坐电梯下楼','从窗户跳出去'], a:0},
  {s:'多吃蔬菜和水果，对身体___。', o:['有好处','有坏处','没有影响'], a:0},
  {s:'过马路要走___。', o:['斑马线','快车道','水坑里'], a:0},
  {s:'用过的纸巾要扔进___。', o:['垃圾桶','花盆','书架'], a:0},
  {s:'植物生长需要___。', o:['水和阳光','糖果和玩具','电视和手机'], a:0},
  {s:'小树苗要___，才能长得更壮。', o:['经常浇水','每天摇晃','拔出来看看'], a:0},
  {s:'我们呼吸需要___。', o:['新鲜空气','塑料袋','小石头'], a:0},
  {s:'风筝需要借着___才能飞上天空。', o:['风','雨伞','树枝'], a:0},
  {s:'冰块放在太阳下会慢慢___。', o:['融化','长大','变重'], a:0},
  {s:'水烧开以后会冒出___。', o:['水蒸气','雪花','沙子'], a:0},
  {s:'妈妈把切好的水果放进___里。', o:['果盘','文具盒','鞋柜'], a:0},
  {s:'用电脑打字时，双手放在___上。', o:['键盘','水杯','窗帘'], a:0},
  {s:'太阳很大时，出门可以戴___。', o:['遮阳帽','棉手套','游泳圈'], a:0},
  {s:'秋天到了，很多树叶会慢慢___。', o:['变黄','发芽','结冰'], a:0},
  {s:'小鸟的窝常常搭在___。', o:['树上','水底','地底下'], a:0},
  {s:'上课想回答问题时，要先___。', o:['举手','跑出教室','大声喊叫'], a:0}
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
  {a:'进', b:'出'}, {a:'粗', b:'细'}, {a:'高兴', b:'难过'}, {a:'明亮', b:'黑暗'},
  {a:'呼', b:'吸'}, {a:'真', b:'假'}, {a:'对', b:'错'}, {a:'软', b:'硬'},
  {a:'甜', b:'苦'}, {a:'厚', b:'薄'}, {a:'深', b:'浅'}, {a:'宽', b:'窄'},
  {a:'松', b:'紧'}, {a:'满', b:'空'}, {a:'升', b:'降'}, {a:'起', b:'落'},
  {a:'忙', b:'闲'}, {a:'静', b:'闹'}, {a:'勇敢', b:'胆小'}, {a:'仔细', b:'粗心'},
  {a:'干净', b:'肮脏'}, {a:'漂亮', b:'难看'}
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
  {seq:[14,12,10], a:8}, {seq:[12,10,8], a:6},
  {seq:[3,4,5], a:6}, {seq:[5,6,7], a:8},
  {seq:[13,15,17], a:19}, {seq:[14,16,18], a:20},
  {seq:[10,13,16], a:19}, {seq:[11,14,17], a:20},
  {seq:[1,5,9], a:13}, {seq:[8,12,16], a:20},
  {seq:[1,6,11], a:16}, {seq:[2,7,12], a:17}, {seq:[3,8,13], a:18},
  {seq:[4,9,14], a:19}, {seq:[2,8,14], a:20},
  {seq:[13,12,11], a:10}, {seq:[9,8,7], a:6},
  {seq:[19,17,15], a:13}, {seq:[15,13,11], a:9}, {seq:[13,11,9], a:7},
  {seq:[11,9,7], a:5}, {seq:[9,7,5], a:3}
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
  {prompt:'10 个橘子平均分给 5 个小朋友，每人几个？', display:'🍊🍊🍊🍊🍊🍊🍊🍊🍊🍊', answer:'2 个', options:['1 个','2 个','3 个'], hint:'一人一个轮流分，看看每人分到几个。'},
  {prompt:'12 个苹果平均分给 3 个小朋友，每人几个？', display:'🍎🍎🍎🍎 🍎🍎🍎🍎 🍎🍎🍎🍎', answer:'4 个', options:['3 个','4 个','5 个'], hint:'先给每人分 3 个，再把剩下的苹果轮流分完。'},
  {prompt:'12 块饼干平均分给 4 个小朋友，每人几块？', display:'🍪🍪🍪 🍪🍪🍪 🍪🍪🍪 🍪🍪🍪', answer:'3 块', options:['2 块','3 块','4 块'], hint:'先每人分 2 块，再把剩下的 4 块一人分一块。'},
  {prompt:'15 颗草莓平均分给 3 个小朋友，每人几颗？', display:'🍓🍓🍓🍓🍓 🍓🍓🍓🍓🍓 🍓🍓🍓🍓🍓', answer:'5 颗', options:['4 颗','5 颗','6 颗'], hint:'三个小朋友先各分 3 颗，再把剩下的轮流分完。'},
  {prompt:'16 块积木平均分给 4 个小朋友，每人几块？', display:'🧱🧱🧱🧱 🧱🧱🧱🧱 🧱🧱🧱🧱 🧱🧱🧱🧱', answer:'4 块', options:['3 块','4 块','5 块'], hint:'把 16 每 4 块分成一组，看看能分成几组。'},
  {prompt:'小猫有 7 条鱼，小狗有 9 条鱼，谁的多？', display:'🐱 🐟🐟🐟🐟🐟🐟🐟<br>🐶 🐟🐟🐟🐟🐟🐟🐟🐟🐟', answer:'小狗', options:['小猫','小狗','一样多'], hint:'分别数出 7 和 9，再比较大小。'},
  {prompt:'小兔有 6 根胡萝卜，小熊有 8 根，谁的多？', display:'🐰 🥕🥕🥕🥕🥕🥕<br>🐻 🥕🥕🥕🥕🥕🥕🥕🥕', answer:'小熊', options:['小兔','小熊','一样多'], hint:'6 根比 8 根少，所以小熊的多。'},
  {prompt:'小华有 10 张贴纸，小丽有 7 张贴纸，谁的贴纸多？', display:'⭐×10　🌟×7', answer:'小华', options:['小华','小丽','一样多'], hint:'10 比 7 大，所以小华的贴纸多。'},
  {prompt:'小猴摘了 6 个桃子，又摘了 6 个，现在一共有多少个？', display:'🍑🍑🍑🍑🍑🍑 + 🍑🍑🍑🍑🍑🍑', answer:'12 个', options:['11 个','12 个','13 个'], hint:'6 和 6 合起来，可以想成 6 + 4 + 2。'},
  {prompt:'书架上有 7 本故事书，又放进 5 本，现在一共有几本？', display:'📚📚📚📚📚📚📚 + 📚📚📚📚📚', answer:'12 本', options:['11 本','12 本','13 本'], hint:'从 7 开始往后数 5 个数。'},
  {prompt:'花瓶里有 9 朵花，妈妈又插进 4 朵，现在一共有几朵？', display:'🌷🌷🌷🌷🌷🌷🌷🌷🌷 + 🌷🌷🌷🌷', answer:'13 朵', options:['12 朵','13 朵','14 朵'], hint:'把 4 拆成 1 和 3，9 + 1 = 10，再加 3。'},
  {prompt:'池塘里有 6 只小鸭，又游来 8 只，现在一共有几只？', display:'🦆🦆🦆🦆🦆🦆 + 🦆🦆🦆🦆🦆🦆🦆🦆', answer:'14 只', options:['13 只','14 只','15 只'], hint:'把 8 拆成 4 和 4，6 + 4 = 10，再加 4。'},
  {prompt:'小红得了 7 颗星，又得了 7 颗，现在一共有几颗？', display:'⭐⭐⭐⭐⭐⭐⭐ + ⭐⭐⭐⭐⭐⭐⭐', answer:'14 颗', options:['13 颗','14 颗','15 颗'], hint:'7 + 7 可以想成两个 7 合起来。'},
  {prompt:'笔盒里有 10 支铅笔，又放进 5 支，现在一共有几支？', display:'✏️×10 + ✏️×5', answer:'15 支', options:['14 支','15 支','16 支'], hint:'10 再加 5，就是 15。'},
  {prompt:'篮子里有 15 个苹果，拿走 6 个，还剩多少个？', display:'🍎×15 − 🍎×6', answer:'9 个', options:['8 个','9 个','10 个'], hint:'把 15 看成 10 和 5，先算 10 − 6 = 4，再算 4 + 5。'},
  {prompt:'树上有 13 只小鸟，飞走 5 只，还剩多少只？', display:'🐦×13 − 🐦×5', answer:'8 只', options:['7 只','8 只','9 只'], hint:'把 13 看成 10 和 3，先算 10 − 5 = 5，再加 3。'},
  {prompt:'池塘里有 14 只青蛙，跳走 7 只，还剩多少只？', display:'🐸×14 − 🐸×7', answer:'7 只', options:['6 只','7 只','8 只'], hint:'14 可以分成 7 和 7，去掉一个 7 还剩 7。'},
  {prompt:'盘里有 12 块饼干，吃掉 9 块，还剩多少块？', display:'🍪×12 − 🍪×9', answer:'3 块', options:['2 块','3 块','4 块'], hint:'把 12 看成 10 和 2，先算 10 − 9 = 1，再加 2。'},
  {prompt:'有 11 个气球，飞走 4 个，还剩多少个？', display:'🎈×11 − 🎈×4', answer:'7 个', options:['6 个','7 个','8 个'], hint:'把 11 看成 10 和 1，先算 10 − 4 = 6，再加 1。'},
  {prompt:'盒子里有 16 颗糖，吃掉 8 颗，还剩多少颗？', display:'🍬×16 − 🍬×8', answer:'8 颗', options:['7 颗','8 颗','9 颗'], hint:'16 可以分成 8 和 8，去掉 8 还剩 8。'},
  {prompt:'钟面上是几点半？', display:'🕦', answer:'11 点半', options:['10 点半','11 点半','11 点整'], hint:'长针指向 6，短针在 11 和 12 中间。'},
  {prompt:'钟面上是几点半？', display:'🕧', answer:'12 点半', options:['12 点半','1 点半','12 点整'], hint:'长针指向 6，短针在 12 和 1 中间。'},
  {prompt:'钟面上是几点半？', display:'🕤', answer:'9 点半', options:['8 点半','9 点半','9 点整'], hint:'长针指向 6，短针在 9 和 10 中间。'},
  {prompt:'钟面上是几点半？', display:'🕢', answer:'7 点半', options:['7 点半','8 点半','7 点整'], hint:'长针指向 6，短针在 7 和 8 中间。'},
  {prompt:'18 个橘子平均分给 3 个小朋友，每人几个？', display:'🍊×18', answer:'6 个', options:['5 个','6 个','7 个'], hint:'一人先分 5 个，还剩 3 个，再一人分 1 个。'}
];
const SORT_BANK = [
  {e:'🐱', n:'小猫', kind:'animal'}, {e:'🐶', n:'小狗', kind:'animal'}, {e:'🐟', n:'小鱼', kind:'animal'},
  {e:'🐦', n:'小鸟', kind:'animal'}, {e:'🦋', n:'蝴蝶', kind:'animal'}, {e:'🐢', n:'乌龟', kind:'animal'},
  {e:'🐰', n:'小兔', kind:'animal'}, {e:'🐝', n:'蜜蜂', kind:'animal'}, {e:'🐸', n:'青蛙', kind:'animal'},
  {e:'🐘', n:'大象', kind:'animal'}, {e:'🐼', n:'熊猫', kind:'animal'}, {e:'🦁', n:'狮子', kind:'animal'},
  {e:'🐯', n:'老虎', kind:'animal'}, {e:'🐵', n:'猴子', kind:'animal'}, {e:'🐧', n:'企鹅', kind:'animal'},
  {e:'🐬', n:'海豚', kind:'animal'}, {e:'🐴', n:'小马', kind:'animal'}, {e:'🐑', n:'绵羊', kind:'animal'},
  {e:'🦒', n:'长颈鹿', kind:'animal'}, {e:'🐿️', n:'松鼠', kind:'animal'},
  {e:'🌳', n:'大树', kind:'plant'}, {e:'🌸', n:'花朵', kind:'plant'}, {e:'🌱', n:'小草', kind:'plant'},
  {e:'🌻', n:'向日葵', kind:'plant'}, {e:'🌵', n:'仙人掌', kind:'plant'}, {e:'🎋', n:'竹子', kind:'plant'},
  {e:'🌷', n:'郁金香', kind:'plant'}, {e:'🌹', n:'玫瑰', kind:'plant'}, {e:'🍀', n:'四叶草', kind:'plant'},
  {e:'🪴', n:'盆栽', kind:'plant'}, {e:'🌲', n:'松树', kind:'plant'}, {e:'🌴', n:'椰子树', kind:'plant'},
  {e:'🌾', n:'水稻', kind:'plant'}, {e:'🌽', n:'玉米', kind:'plant'}, {e:'🪷', n:'荷花', kind:'plant'},
  {e:'🌼', n:'小雏菊', kind:'plant'},
  {e:'🚗', n:'汽车', kind:'object'}, {e:'⚽', n:'皮球', kind:'object'}, {e:'📖', n:'图书', kind:'object'},
  {e:'🪑', n:'椅子', kind:'object'}, {e:'🥄', n:'勺子', kind:'object'}, {e:'🪨', n:'石头', kind:'object'},
  {e:'🤖', n:'机器人', kind:'object'}, {e:'✏️', n:'铅笔', kind:'object'}, {e:'🚌', n:'公交车', kind:'object'},
  {e:'🧸', n:'玩具熊', kind:'object'}, {e:'🧱', n:'积木', kind:'object'}, {e:'🪁', n:'风筝', kind:'object'},
  {e:'🥣', n:'碗', kind:'object'}, {e:'🎈', n:'气球', kind:'object'}, {e:'⌚', n:'手表', kind:'object'},
  {e:'📱', n:'手机', kind:'object'}, {e:'🚲', n:'自行车', kind:'object'}, {e:'☂️', n:'雨伞', kind:'object'},
  {e:'🔑', n:'钥匙', kind:'object'}
];
const SORT_KINDS = {
  animal:{name:'动物', emoji:'🐾'},
  plant:{name:'植物', emoji:'🌱'},
  object:{name:'非生物', emoji:'🪨'}
};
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
  {w:'☀️', q:'天气很热，穿哪件衣服更凉快？', answer:'短袖', options:['短袖','棉袄','毛衣']},
  {w:'☁️', n:'阴天', outfit:'🧥 👖 👟', say:'太阳躲起来了，天气有点凉'},
  {w:'🌤️', n:'温暖', outfit:'👕 👖 👟', say:'不冷也不热，穿轻薄的长袖长裤'},
  {w:'🌧️', n:'小雨', outfit:'🧥 👖 👢', say:'下着小雨，穿上外套和雨靴'},
  {w:'🌫️', q:'雾天看不清远处的路，走路应该怎样？', answer:'慢慢走', options:['慢慢走','闭上眼睛跑','倒着跑']},
  {w:'⛈️', q:'打雷下雨时，在哪里躲雨更安全？', answer:'坚固的室内', options:['坚固的室内','大树下面','空旷的草地上']},
  {w:'❄️', q:'雪后路面结冰，走路应该怎样？', answer:'小步慢慢走', options:['小步慢慢走','飞快地跑','一边滑一边跳']},
  {w:'🥵', q:'夏天运动后出了很多汗，应该怎么做？', answer:'到阴凉处休息并喝温水', options:['到阴凉处休息并喝温水','马上吃很多冰','继续在太阳下暴晒']},
  {w:'💨', q:'刮大风时，阳台上的花盆应该怎么办？', answer:'搬进室内', options:['搬进室内','放到窗台外沿','挂在树枝上']},
  {w:'😷', q:'空气质量不好、雾霾较重时，外出可以戴什么？', answer:'口罩', options:['口罩','游泳镜','草帽']},
  {w:'☀️', q:'在太阳下玩很久，除了戴帽子还可以怎样保护皮肤？', answer:'涂儿童防晒霜', options:['涂儿童防晒霜','穿厚棉袄','用热水洗脸']},
  {w:'☀️', q:'早晨面向太阳站着，你的前面大约是什么方向？', answer:'东方', options:['东方','西方','北方']},
  {w:'❄️', q:'雪花通常是什么颜色的？', answer:'白色', options:['白色','黑色','紫色']},
  {w:'☁️', q:'天空乌云密布，空气很闷，接下来最可能发生什么？', answer:'快要下雨了', options:['快要下雨了','一定会下雪','马上变成晴天']},
  {w:'🌡️', q:'用温度计测量天气冷热，读数越高通常表示怎样？', answer:'天气越热', options:['天气越热','天气越冷','风越大']},
  {w:'🌬️', q:'风向标可以帮助我们观察什么？', answer:'风从哪里吹来', options:['风从哪里吹来','今天几月几日','月亮圆不圆']},
  {w:'🌈', q:'雨后彩虹通常出现在什么天气变化之后？', answer:'雨停后太阳出来时', options:['雨停后太阳出来时','半夜关灯时','下大雪时']},
  {w:'🧊', q:'冬天很冷时，室外水坑里的水可能会怎样？', answer:'结成冰', options:['结成冰','马上烧开','变成沙子']},
  {w:'🌱', q:'春天天气变暖，大自然常常会出现什么变化？', answer:'小草发芽、花儿开放', options:['小草发芽、花儿开放','到处结冰下雪','树叶全都落光']},
  {w:'☀️', q:'晴天在户外活动，怎样做更合适？', answer:'戴帽子、及时喝水', options:['戴帽子、及时喝水','裹着厚棉被','一直盯着太阳看']},
  {w:'🌧️', q:'雨天骑车或走路，怎样更安全？', answer:'减速慢行、避开积水', options:['减速慢行、避开积水','加快速度冲过水坑','撑伞挡住眼睛']}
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
  {q:'尝一尝温水的味道，用什么？', a:'舌头', e:'👅'}, {q:'摸摸软软的玩具熊，用什么？', a:'小手', e:'✋'},
  {q:'摸一摸冰块，感觉凉凉的，用什么？', a:'小手', e:'✋'},
  {q:'听雨点敲打窗户的声音，用什么？', a:'耳朵', e:'👂'},
  {q:'尝一尝蜂蜜甜甜的味道，用什么？', a:'舌头', e:'👅'},
  {q:'闻一闻刚烤好的面包香，用什么？', a:'鼻子', e:'👃'},
  {q:'观察天上的云朵像什么，用什么？', a:'眼睛', e:'👁️'},
  {q:'摸一摸粗糙的树皮，用什么？', a:'小手', e:'✋'},
  {q:'听救护车发出的声音，用什么？', a:'耳朵', e:'👂'},
  {q:'尝一尝西瓜甜不甜，用什么？', a:'舌头', e:'👅'},
  {q:'闻一闻薄荷叶清凉的气味，用什么？', a:'鼻子', e:'👃'},
  {q:'感受沙子在手心里的粗细，用什么？', a:'小手', e:'✋'},
  {q:'看钟表上现在是几点，用什么？', a:'眼睛', e:'👁️'},
  {q:'听风呼呼吹过的声音，用什么？', a:'耳朵', e:'👂'},
  {q:'尝一尝酸奶的味道，用什么？', a:'舌头', e:'👅'},
  {q:'闻一闻香皂的香味，用什么？', a:'鼻子', e:'👃'},
  {q:'摸一摸羽毛是不是很光滑，用什么？', a:'小手', e:'✋'}
];
const HOME_BANK = [
  {e:'🐟', n:'小鱼', h:'水里', he:'🌊'},
  {e:'🐦', n:'小鸟', h:'树上', he:'🌳'},
  {e:'🐒', n:'猴子', h:'树上', he:'🌳'},
  {e:'🐝', n:'蜜蜂', h:'蜂巢', he:'🍯'},
  {e:'🐶', n:'小狗', h:'狗窝', he:'🏠'},
  {e:'🐰', n:'小兔', h:'兔窝', he:'🛖'}, {e:'🐔', n:'小鸡', h:'鸡窝', he:'🐓'},
  {e:'🐷', n:'小猪', h:'猪圈', he:'🐖'}, {e:'🐴', n:'小马', h:'马厩', he:'🐎'},
  {e:'🐜', n:'蚂蚁', h:'蚁巢', he:'🐜'}, {e:'🐌', n:'蜗牛', h:'自己的壳里', he:'🐚'},
  {e:'🦀', n:'螃蟹', h:'水边', he:'🌊'}, {e:'🪱', n:'蚯蚓', h:'泥土里', he:'🟫'},
  {e:'🐿️', n:'松鼠', h:'树洞里', he:'🌳'}, {e:'🦇', n:'蝙蝠', h:'山洞里', he:'🕳️'},
  {e:'🐪', n:'骆驼', h:'沙漠里', he:'🏜️'}, {e:'🐬', n:'海豚', h:'海里', he:'🌊'},
  {e:'🦛', n:'河马', h:'河边', he:'🏞️'}, {e:'🦅', n:'老鹰', h:'悬崖上', he:'⛰️'},
  {e:'🐸', n:'青蛙', h:'池塘里', he:'🪷'}, {e:'🐠', n:'金鱼', h:'鱼缸里', he:'🏠'},
  {e:'🐄', n:'奶牛', h:'牛棚里', he:'🏠'}, {e:'🦉', n:'猫头鹰', h:'树洞里', he:'🌳'},
  {e:'🦓', n:'斑马', h:'草原上', he:'🌾'}
];

const BODY_BANK = [
  {e:'🦷', q:'每天什么时候刷牙最能保护牙齿？', a:'早晚各刷一次', wrong:['只在周末刷','吃完糖不刷']},
  {e:'🦷', q:'小朋友到了 6 岁左右，乳牙松动换新牙，应该怎么做？', a:'保持清洁、不乱舔乱抠', wrong:['用力咬硬石头','再也不刷牙']},
  {e:'👀', q:'看书、画画或用平板 15–20 分钟后，怎样保护眼睛？', a:'远眺休息、做做眼保健', wrong:['凑得更近继续看','关灯摸黑看']},
  {e:'👀', q:'看书或写字时，哪种姿势对眼睛和脊柱最好？', a:'坐姿端正、眼睛离书一尺远', wrong:['趴在桌子上贴着看','躺在被窝里看']},
  {e:'🧼', q:'饭前便后和从外面回家后，应该先做什么？', a:'用流动水和肥皂认真洗手', wrong:['直接抓零食吃','在衣服上擦一擦']},
  {e:'😴', q:'小朋友每天晚上早睡、睡足 10 小时，对身体有什么好处？', a:'帮助长高、白天更有精神', wrong:['会让人忘记认字','会让头发掉光']},
  {e:'💧', q:'运动出汗口渴时，喝什么最健康？', a:'温白开水', wrong:['冰镇含糖汽水','很多浓茶']},
  {e:'🥦', q:'为了让身体长得棒，吃饭时应该怎样？', a:'蔬菜、水果、主食和蛋肉均衡吃', wrong:['只吃糖果和薯片','不吃任何蔬菜']},
  {e:'❤️', q:'我们把小手放在左胸口，能感受到咚咚跳动的是什么？', a:'心脏', wrong:['胃','牙齿']},
  {e:'🫁', q:'我们吸进新鲜空气、呼出废气，主要靠身体里的哪个器官？', a:'肺', wrong:['耳朵','脚丫']},
  {e:'🦴', q:'支撑我们站立、走路和跑步的坚硬支架是什么？', a:'骨骼', wrong:['头发','指甲']},
  {e:'👂', q:'听到很大的鞭炮或噪音时，怎样保护耳朵？', a:'用手捂住耳朵并远离声源', wrong:['把耳朵贴得更近','用尖棍子掏耳朵']},
  {e:'👃', q:'感冒流鼻涕时，怎样擤鼻涕更安全？', a:'用纸巾轻轻按住一侧轮流擤', wrong:['把异物塞进鼻孔','用脏袖子用力擦']},
  {e:'🤧', q:'打喷嚏或咳嗽时，文明又卫生的做法是什么？', a:'用手肘或纸巾遮住口鼻', wrong:['对着同学的脸打','憋住永远不呼吸']},
  {e:'🏃', q:'跑步或跳绳前先活动手腕脚腕，有什么作用？', a:'热身，不容易扭伤身体', wrong:['让鞋子变大','让地面变软']},
  {e:'🩹', q:'不小心摔破一小块皮时，应该先怎么做？', a:'告诉家长清洗并消毒', wrong:['抹上泥巴','用手一直抠']},
  {e:'🍎', q:'吃东西的时候大声说笑或边跑边吃，为什么不好？', a:'容易呛到或卡住喉咙', wrong:['食物会飞走','牙齿会变蓝']},
  {e:'💅', q:'为什么要定期剪短指甲？', a:'不容易藏灰尘细菌，也不容易抓伤自己', wrong:['指甲剪短才能跑得快','指甲太长会发光']},
  {e:'☀️', q:'每天适当到户外晒晒太阳、运动玩耍，有什么好处？', a:'帮助骨骼生长、预防近视', wrong:['会让眼睛看不见','会让个子变矮']},
  {e:'🧠', q:'帮我们思考问题、记住故事和指挥身体动作的“总司令”是谁？', a:'大脑', wrong:['膝盖','指甲']},
  {e:'🍽️', q:'细嚼慢咽地吃饭，主要在帮哪个部位减轻负担？', a:'胃和肠道', wrong:['耳朵','眼睛']},
  {e:'🪥', q:'牙刷用久了刷毛散开变形时，应该怎么做？', a:'及时更换新牙刷', wrong:['继续用三年','和别人混着用']},
  {e:'🌡️', q:'觉得头晕、发烫、不舒服时，小朋友应该立刻怎么做？', a:'马上告诉家长或老师', wrong:['藏起来不说','跑去吹冷风']},
  {e:'🧴', q:'刚运动完满头大汗，直接对着空调猛吹风容易怎样？', a:'容易着凉感冒', wrong:['立刻长高十厘米','衣服自动洗干净']}
];
const NATURE_BANK = [
  {e:'🦎', q:'变色龙趴在绿叶上会变成绿色，这叫什么本领？', a:'保护色', wrong:['冬眠','迁徙']},
  {e:'🐻‍❄️', q:'北极熊全身雪白，在冰天雪地里有什么好处？', a:'和雪地融为一体，不容易被发现', wrong:['方便在晚上发光','让自己更容易中暑']},
  {e:'🦋', q:'枯叶蝶合上翅膀像一片干枯的树叶，这是为了什么？', a:'躲避天敌保护自己', wrong:['吸收更多雨水','学会游泳']},
  {e:'🐸', q:'绿色的小青蛙蹲在荷叶上不容易被发现，利用了什么？', a:'保护色', wrong:['磁力','声音反射']},
  {e:'🧊', q:'把液态的水放进冰箱冷冻室，温度足够低时会变成什么？', a:'固态的冰', wrong:['水蒸气','沙子']},
  {e:'💨', q:'水烧开后壶嘴冒出的“白气”，是由什么遇冷凝结成的？', a:'水蒸气', wrong:['小石头','棉花']},
  {e:'💧', q:'冰块放在温暖的房间里，会慢慢发生什么变化？', a:'融化成液态的水', wrong:['变成木头','越变越大']},
  {e:'🌧️', q:'天上的雨滴落下来，原来主要来自哪里？', a:'云层里聚集的小水滴', wrong:['月亮上的海水','树叶变出来的']},
  {e:'🧲', q:'下面哪一样东西最容易被磁铁吸起来？', a:'铁回形针', wrong:['橡皮擦','木头积木']},
  {e:'🧲', q:'用磁铁隔着一张白纸靠近铁钥匙，会发生什么？', a:'钥匙仍然会被吸住移动', wrong:['磁铁会融化','白纸会变成铁']},
  {e:'☀️', q:'白天有太阳，晚上太阳落山天黑了，这主要是因为什么？', a:'地球不停地自转', wrong:['太阳每天熄灭一次','云把太阳吃掉了']},
  {e:'🌙', q:'晚上我们看到明亮的月亮，它的光来自哪里？', a:'反射太阳的光', wrong:['月亮自己燃烧着火','手电筒照上去的']},
  {e:'🌱', q:'把一盆小植物放在窗边，过几天枝叶会偏向哪边长？', a:'偏向有阳光的窗外', wrong:['偏向最暗的墙角','朝地下钻进去']},
  {e:'🌳', q:'植物的根长在泥土里，主要帮植物做什么？', a:'固定身体并吸收水分养分', wrong:['开出美丽的花朵','发出鸟叫声']},
  {e:'🐝', q:'蜜蜂在花朵之间飞来飞去，除了采蜜还帮花朵做了什么？', a:'传播花粉帮助结果', wrong:['把花瓣全部咬掉','给泥土浇水']},
  {e:'🦔', q:'冬天天气寒冷食物少，刺猬和青蛙常常会怎样过冬？', a:'冬眠', wrong:['去海里游泳','脱掉所有皮毛']},
  {e:'🕊️', q:'秋天到了，大雁排成队往温暖的南方飞，这叫什么现象？', a:'迁徙', wrong:['冬眠','发芽']},
  {e:'💡', q:'站在阳光下，地面上为什么会出现你的影子？', a:'身体挡住了沿直线传播的光', wrong:['地面自己画出来的','风把颜色吹到地上']},
  {e:'🌈', q:'阳光穿过雨后的小水滴，可能分解出绚丽的什么？', a:'七色彩虹', wrong:['黑色雷云','白色雪人']},
  {e:'🥁', q:'敲响鼓面发出声音时，把手轻轻放上去会感觉到鼓面在怎样？', a:'轻轻振动', wrong:['变成冰块','慢慢变大']},
  {e:'🍂', q:'按顺序排列一年四季，夏天之后是哪个季节？', a:'秋天', wrong:['春天','冬天']},
  {e:'⚓', q:'把木块和铁钉放进同一盆水里，通常会看到什么现象？', a:'木块浮在水面，铁钉沉到水底', wrong:['铁钉浮在水面，木块沉底','两个都漂浮在空中']},
  {e:'🪱', q:'蚯蚓在泥土里钻来钻去，对庄稼和花草有什么好处？', a:'让泥土疏松透气', wrong:['让泥土变成石头','把太阳挡住']},
  {e:'🌊', q:'湿衣服晾在通风有太阳的地方，干得更快是因为水怎样了？', a:'蒸发得更快', wrong:['被风吹成了冰块','变成布料了']}
];
const SPACE_QUEUE_SCENES = [
  {emoji:'🐱', item:'小猫'}, {emoji:'🐶', item:'小狗'}, {emoji:'🐰', item:'小兔'},
  {emoji:'🐼', item:'熊猫'}, {emoji:'🦆', item:'小鸭'}, {emoji:'🐸', item:'青蛙'}
];
const MONEY_ITEMS = [
  {e:'✏️', n:'铅笔', p:2}, {e:'🧽', n:'橡皮', p:1}, {e:'📏', n:'尺子', p:3},
  {e:'📒', n:'练习本', p:4}, {e:'🖍️', n:'蜡笔', p:6}, {e:'✂️', n:'安全剪刀', p:5},
  {e:'🎒', n:'小笔袋', p:8}, {e:'📖', n:'绘本', p:9}, {e:'🎨', n:'水彩笔', p:7}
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
  {w:'鸟', e:'🐦', t:3, py:'niǎo'}, {w:'月', e:'🌙', t:4, py:'yuè'},
  {w:'青', e:'🌿', t:1, py:'qīng'}, {w:'晴', e:'☀️', t:2, py:'qíng'},
  {w:'请', e:'🙏', t:3, py:'qǐng'}, {w:'庆', e:'🎉', t:4, py:'qìng'},
  {w:'通', e:'🛣️', t:1, py:'tōng'}, {w:'同', e:'👫', t:2, py:'tóng'},
  {w:'桶', e:'🪣', t:3, py:'tǒng'}, {w:'痛', e:'🤕', t:4, py:'tòng'},
  {w:'弯', e:'🌙', t:1, py:'wān'}, {w:'玩', e:'🪁', t:2, py:'wán'},
  {w:'碗', e:'🥣', t:3, py:'wǎn'}, {w:'万', e:'🔢', t:4, py:'wàn'},
  {w:'西', e:'🌅', t:1, py:'xī'}, {w:'习', e:'📚', t:2, py:'xí'},
  {w:'洗', e:'🧼', t:3, py:'xǐ'}, {w:'细', e:'🧵', t:4, py:'xì'},
  {w:'猪', e:'🐷', t:1, py:'zhū'}, {w:'竹', e:'🎋', t:2, py:'zhú'},
  {w:'主', e:'👑', t:3, py:'zhǔ'}, {w:'住', e:'🏠', t:4, py:'zhù'}
];
const ZT_BANK = [
  {py:'zhi', w:'知', e:'💡', word:'知道'}, {py:'chi', w:'吃', e:'🍜', word:'吃饭'},
  {py:'shi', w:'十', e:'🔟', word:'十'}, {py:'ri', w:'日', e:'☀️', word:'日子'},
  {py:'zi', w:'字', e:'✍️', word:'写字'}, {py:'ci', w:'刺', e:'🌵', word:'刺'},
  {py:'si', w:'四', e:'4️⃣', word:'四'}, {py:'yi', w:'一', e:'1️⃣', word:'一'},
  {py:'wu', w:'五', e:'5️⃣', word:'五'}, {py:'yu', w:'鱼', e:'🐟', word:'鱼'},
  {py:'ye', w:'叶', e:'🍃', word:'叶子'}, {py:'yue', w:'月', e:'🌙', word:'月亮'},
  {py:'yuan', w:'圆', e:'⭕', word:'圆形'}, {py:'yin', w:'音', e:'🎵', word:'音乐'},
  {py:'yun', w:'云', e:'☁️', word:'白云'}, {py:'ying', w:'鹰', e:'🦅', word:'老鹰'},
  {py:'zhi', w:'纸', e:'📄', word:'纸张'}, {py:'chi', w:'尺', e:'📏', word:'尺子'},
  {py:'shi', w:'师', e:'👩‍🏫', word:'老师'}, {py:'zi', w:'子', e:'👶', word:'孩子'},
  {py:'ci', w:'词', e:'🔤', word:'词语'}, {py:'si', w:'丝', e:'🧣', word:'丝巾'},
  {py:'yi', w:'衣', e:'👕', word:'衣服'}, {py:'wu', w:'屋', e:'🏠', word:'屋子'},
  {py:'yu', w:'雨', e:'🌧️', word:'下雨'}, {py:'ye', w:'夜', e:'🌃', word:'夜晚'},
  {py:'yue', w:'乐', e:'🎶', word:'音乐'}, {py:'yuan', w:'园', e:'🏡', word:'花园'},
  {py:'yin', w:'印', e:'👣', word:'脚印'}, {py:'yun', w:'运', e:'🏃', word:'运动'},
  {py:'ying', w:'影', e:'🌑', word:'影子'}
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
      return {prompt:item.prompt, speech:item.prompt, speechLang:'zh-CN', display:'',
        hintSteps:[item.hint], explanation:item.hint,
        options:shuffle(item.options.map(label => ({label, ok:label === item.answer}))),
        optSpeech:x => x.label, optSpeechLang:'zh-CN'};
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
      const wrong = pick([...new Set(ZT_BANK.map(x => x.py))], 2, [t.py]);
      return { prompt:'听一听，选出拼音', speech:t.word, speechLang:'zh-CN', autoSpeech:t.word, autoSpeechLang:'zh-CN',
        display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:26px;font-weight:700;">'+t.word+'</div>',
        hintSteps:['先完整听这个音节，不要拆开。','比较每个拼音的开头和结尾。'],
        explanation:'“'+t.word+'”的整体认读音节是“'+t.py+'”。',
        options:shuffle([{label:t.py, ok:true}, ...wrong.map(p=>({label:p, ok:false}))]) };
    }},
    {id:'measure', name:'量词小达人', icon:'📏', sub:'一头牛 · 一条鱼', gen(){
      const t = MEASURE_BANK[Math.floor(Math.random()*MEASURE_BANK.length)];
      const wrong = pick([...new Set(MEASURE_BANK.map(x => x.m))], 2, [t.m]);
      return {
        prompt:'选出合适的量词',
        speech:'一什么'+t.n+'？选出合适的量词',
        display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:32px;font-weight:800;">一<span style="color:#d0483e;border-bottom:4px dotted #d0483e;padding:0 8px;">？</span>'+t.n+'</div>',
        hintSteps:['先看图，读一读后面的词“'+t.n+'”。','把每个量词放进“一（ ）'+t.n+'”里读一遍，听听哪个最顺口。'],
        explanation:'通常说“一'+t.m+t.n+'”。',
        options:shuffle([{label:t.m, ok:true}, ...wrong.map(m => ({label:m, ok:false}))]),
        optSpeech:x => '一'+x.label+t.n
      };
    }},
    {id:'tone', name:'拼音四声调', icon:'🎵', sub:'一声平 · 二声扬 · 三声拐 · 四声降', gen(){
      const TONE_NAMES = {1:'一声 ˉ', 2:'二声 ˊ', 3:'三声 ˇ', 4:'四声 ˋ'};
      const t = TONE_BANK[Math.floor(Math.random()*TONE_BANK.length)];
      return {
        prompt:'听一听，“'+t.w+'”是第几声？',
        speech:t.w, speechLang:'zh-CN',
        autoSpeech:t.w, autoSpeechLang:'zh-CN',
        display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:48px;font-weight:800;">'+t.w+'</div>',
        hintSteps:['再听一遍“'+t.w+'”的读音，用手跟着声音划一划方向。','一声平、二声扬、三声拐弯、四声降。'],
        explanation:'“'+t.w+'”读作 '+t.py+'，是'+TONE_NAMES[t.t]+'。',
        options:[1,2,3,4].map(n => ({label:TONE_NAMES[n], ok:n === t.t, name:t.py})),
        showWordAfter:true,
        afterDetail:t.w+'（'+t.py+'）· '+TONE_NAMES[t.t]
      };
    }}
  ],
  math: [
    {id:'life-tools', name:'生活数学小任务', icon:'🍎', sub:'分水果 · 比多少 · 加减 · 认识半点', gen(){
      const task = LIFE_MATH_TASKS[Math.floor(Math.random() * LIFE_MATH_TASKS.length)];
      const clockTime = task.answer.match(/^(\d+) 点半$/);
      const display = clockTime && window.ClockPractice
        ? '<div class="math-life-clock">'+window.ClockPractice.markup(
          (Number(clockTime[1]) % 12) * 60 + 30, {controls:false, readout:false}
        )+'</div>'
        : '<div class="math-life-display">'+task.display+'</div>';
      return {prompt:task.prompt, display,
        hintSteps:[task.hint], explanation:task.hint,
        options:shuffle(task.options.map(label => ({label, ok:label === task.answer})))};
    }},
    {id:'word', name:'生活应用题', icon:'🛒', sub:'先理解情境 · 再解决问题', gen(){
      const difficulty = currentDifficultyLevel('word');
      const twoStep = difficulty === 3 && Math.random() < .4;
      const add = Math.random() < .5;
      let a, b, c = 0, answer, storyType, story, operation, relation;
      if (twoStep){
        a = 8 + Math.floor(Math.random()*5);
        b = 2 + Math.floor(Math.random()*5);
        while (a + b > 18) b--;
        c = 2 + Math.floor(Math.random()*Math.min(4, a + b - 2));
        answer = a + b - c;
        storyType = 'two-step'; operation = '+ −'; relation = '先合起来，再送出一部分';
      } else if (add){
        const levels = [
          {minA:2,maxA:6,maxB:5},{minA:3,maxA:10,maxB:8},{minA:6,maxA:14,maxB:10}
        ][difficulty-1];
        a = levels.minA + Math.floor(Math.random()*(levels.maxA-levels.minA+1));
        b = 1 + Math.floor(Math.random()*Math.min(levels.maxB, 20-a));
        answer = a+b; storyType = 'addition'; operation = '+'; relation = '两部分合起来';
      } else {
        a = difficulty === 1 ? 11 + Math.floor(Math.random()*7)
          : (difficulty === 2 ? 12 + Math.floor(Math.random()*8) : 13 + Math.floor(Math.random()*7));
        const units = a % 10;
        const minB = difficulty === 1 ? Math.max(1, units - 2) : (difficulty === 2 ? units + 1 : 2);
        const maxB = difficulty === 1 ? Math.min(a - 1, units + 2)
          : (difficulty === 2 ? Math.min(a - 1, minB + 4) : Math.min(12, a - 2));
        b = Math.max(1, minB + Math.floor(Math.random()*(Math.max(1,maxB-minB+1))));
        if (b >= a) b = a - 1;
        answer = a-b; storyType = 'subtraction'; operation = '−'; relation = '从总数里去掉一部分';
      }
      const people = ['小明','小红','乐乐','朵朵','安安'];
      const name = people[Math.floor(Math.random()*people.length)];
      const items = [
        {name:'苹果',emoji:'🍎'},{name:'橘子',emoji:'🍊'},{name:'贴纸',emoji:'⭐'},
        {name:'积木',emoji:'🧱'},{name:'饼干',emoji:'🍪'},{name:'气球',emoji:'🎈'}
      ];
      const item = items[Math.floor(Math.random()*items.length)];
      if (twoStep){
        story = name+'有 '+a+' 个'+item.name+'，又得到 '+b+' 个，送给朋友 '+c+' 个，现在有多少个？';
      } else if (add){
        const templates = [
          name+'有 '+a+' 个'+item.name+'，又得到 '+b+' 个，现在一共有多少个？',
          name+'先拿来 '+a+' 个'+item.name+'，又拿来 '+b+' 个，一共有多少个？',
          '盘子里有 '+a+' 个'+item.name+'，又放进 '+b+' 个，现在有多少个？'
        ];
        story = templates[Math.floor(Math.random()*templates.length)];
      } else {
        const templates = [
          name+'有 '+a+' 个'+item.name+'，拿走 '+b+' 个，还剩多少个？',
          name+'原来有 '+a+' 个'+item.name+'，用掉 '+b+' 个，还剩多少个？',
          '篮子里有 '+a+' 个'+item.name+'，送出 '+b+' 个，还剩多少个？'
        ];
        story = templates[Math.floor(Math.random()*templates.length)];
      }
      const values = new Set([answer]);
      const likelyMistakes = twoStep ? [a+b, Math.max(0,a-c), a+b+c]
        : (add ? [Math.max(0,a-b),a+b+1,a+b-1,a+1] : [a+b,Math.max(0,b-1),answer+1,answer-1]);
      likelyMistakes.forEach(value => { if (value !== answer && value >= 0 && value <= 20 && values.size < 4) values.add(value); });
      for (let offset=1; values.size<4 && offset<10; offset++){
        for (const candidate of [answer-offset,answer+offset]){
          if (candidate>=0 && candidate<=20 && values.size<4) values.add(candidate);
        }
      }
      let storyDisplay;
      if (twoStep){
        storyDisplay = '<div class="story-scene addition story-two-step">'
          + '<div class="story-story-text">'+story+'</div>'
          + '<div class="story-two-step-flow"><span>原来 '+a+' 个</span><b>→</b><span>又得到 '+b+' 个</span><b>→</b><span>送出 '+c+' 个</span></div>'
          + '<div class="story-question">先想清楚每一步发生了什么，再计算。</div></div>';
      } else {
        const firstGroup = Array.from({length:a}, (_, index) =>
          '<span class="story-fruit'+(!add && index >= answer ? ' take-away' : '')+'" style="--item-index:'+index+'">'+item.emoji+'</span>'
        ).join('');
        const changedGroup = Array.from({length:b}, (_, index) =>
          '<span class="story-fruit '+(add ? 'arriving' : 'taken')+'" style="--item-index:'+index+'">'+item.emoji+'</span>'
        ).join('');
        const sign = add ? '＋' : '－';
        const changeLabel = add ? '又得到 '+b+' 个' : '拿走 '+b+' 个';
        storyDisplay = '<div class="story-scene '+(add ? 'addition' : 'subtraction')+'">'
          + '<div class="story-story-text">'+story+'</div>'
          + '<div class="story-groups">'
          + '<div class="story-group"><div class="story-group-title">原来有 '+a+' 个'+item.name+'</div><div class="story-fruits">'+firstGroup+'</div></div>'
          + '<div class="story-operation">'+sign+'</div>'
          + '<div class="story-group"><div class="story-group-title">'+changeLabel+'</div><div class="story-fruits">'+changedGroup+'</div></div>'
          + '</div><div class="story-question">看懂了故事，再算一算。</div></div>';
      }
      const hintSteps = twoStep
        ? ['先找出原来有多少个，又得到多少个。','把这两部分合起来，再找出送出了多少个。','从合起来的总数里减去送出的数量。']
        : (add
          ? ['先找出原来有多少个。','“又得到、又拿来、又放进”表示增加，要把两部分合起来。','用加法计算总数。']
          : ['先找出原来一共有多少个。','“拿走、用掉、送出”表示减少。','从总数里去掉一部分，用减法计算。']);
      return {
        prompt:'读一读，先想清楚发生了什么，再算出答案',
        display:storyDisplay, storyType, hintSteps,
        explanation:twoStep
          ? a+' + '+b+' − '+c+' = '+answer+'。先算 '+a+' + '+b+' = '+(a+b)+'，再算 '+(a+b)+' − '+c+' = '+answer+'。'
          : a+' '+operation+' '+b+' = '+answer+'。'+relation+'，所以用'+(add?'加法':'减法')+'。',
        options:shuffle([...values].map(v=>({label:String(v), ok:v===answer})))
      };
    }},
    {id:'calc10', name:'10以内加减法', icon:'🔢', sub:'看图口算 · 加减基础', gen(){
      const difficulty = currentDifficultyLevel('calc10');
      const add = Math.random() < .5;
      const e1Pool = ['🍎','🐥','⭐','🎈','🍋','🍓'];
      const e2Pool = ['🔵','🍪','🌟','🧸','🌸','🦋'];
      const opts = answer => {
        const list = [];
        for (let v = 0; v <= 10; v++) list.push({label:String(v), ok:v === answer});
        return list;
      };
      if (add){
        const pairs = [];
        const minSum = difficulty === 1 ? 2 : (difficulty === 2 ? 6 : 2);
        const maxSum = difficulty === 1 ? 6 : 10;
        for (let first = 1; first <= maxSum - 1; first++){
          for (let second = 1; second <= maxSum - first; second++){
            if (first + second >= minSum && first + second <= maxSum) pairs.push([first, second]);
          }
        }
        let a, b;
        if (difficulty === 3 && Math.random() < .15){
          const n = 1 + Math.floor(Math.random() * 10);
          [a, b] = Math.random() < .5 ? [n, 0] : [0, n];
        } else {
          [a, b] = pairs[Math.floor(Math.random() * pairs.length)];
        }
        const sum = a + b;
        const e1 = e1Pool[Math.floor(Math.random() * e1Pool.length)];
        const e2 = e2Pool[Math.floor(Math.random() * e2Pool.length)];
        const row1 = a > 0 ? e1.repeat(a) : '<span style="font-size:15px;color:#8a7860;">（0 个）</span>';
        const row2 = b > 0 ? e2.repeat(b) : '<span style="font-size:15px;color:#8a7860;">（0 个）</span>';
        const hintSteps = (a === 0 || b === 0)
          ? ['一个数加上 0，大小不会变化。','直接看不是 0 的那个数就可以。']
          : (sum === 10
            ? ['先数一数第一组有 '+a+' 个，第二组有 '+b+' 个。','想一想 10 的分与合：'+a+' 和 '+b+' 正好凑成 10！']
            : ['先看第一组有 '+a+' 个，第二组有 '+b+' 个。','从 '+Math.max(a,b)+' 开始，再往后数 '+Math.min(a,b)+' 个。']);
        return {
          prompt:a+' + '+b+' = ?',
          display:'<div class="emoji-row">'+row1+'</div><div style="font-size:26px;font-weight:800;margin:4px 0;">+</div><div class="emoji-row">'+row2+'</div>',
          hintSteps,
          explanation:a+' + '+b+' = '+sum+(sum === 10 && a > 0 && b > 0 ? '（'+a+' 和 '+b+' 正好凑成 10）' : '')+'。',
          options:opts(sum), keypad:true
        };
      }
      const pairs = [];
      const minA = difficulty === 1 ? 2 : (difficulty === 2 ? 6 : 2);
      const maxA = difficulty === 1 ? 6 : 10;
      for (let first = minA; first <= maxA; first++){
        for (let second = 1; second < first; second++){
          pairs.push([first, second]);
        }
      }
      let a, b;
      if (difficulty === 3 && Math.random() < .15){
        a = 2 + Math.floor(Math.random() * 9);
        b = Math.random() < .5 ? a : 0;
      } else {
        [a, b] = pairs[Math.floor(Math.random() * pairs.length)];
      }
      const diff = a - b;
      const e = e1Pool[Math.floor(Math.random() * e1Pool.length)];
      const hintSteps = b === 0
        ? ['拿走 0 个，表示一个也没有少。','原来有 '+a+' 个，现在还是 '+a+' 个。']
        : (a === b
          ? ['原来有 '+a+' 个，全部拿走了。','全部拿走后，一个也不剩，就是 0。']
          : (a === 10
            ? ['原来正好有 10 个，拿走 '+b+' 个。','想一想 10 可以分成 '+b+' 和几？']
            : ['原来一共有 '+a+' 个，拿走 '+b+' 个。','从 '+a+' 倒着数 '+b+' 次，或者想一想 '+b+' 加几等于 '+a+'。']));
      return {
        prompt:a+' − '+b+' = ?',
        display:'<div class="emoji-row">'+e.repeat(a)+'</div><div style="font-size:14px;color:#a09070;margin-top:8px;">拿走 '+b+' 个，还剩几个？</div>',
        hintSteps,
        explanation:a+' − '+b+' = '+diff+'。',
        options:opts(diff), keypad:true
      };
    }},
    {id:'add10', name:'一位数进位加法', icon:'➕', sub:'一位数进位 · 和超过10', gen(){
      const difficulty = currentDifficultyLevel('add10');
      const minSum = [11, 12, 13][difficulty-1];
      const minOperand = [2, 3, 4][difficulty-1];
      const pairs = [];
      for (let first = minOperand; first <= 9; first++){
        for (let second = minOperand; second <= 9; second++){
          if (first + second >= minSum) pairs.push([first, second]);
        }
      }
      const [a, b] = pairs[Math.floor(Math.random()*pairs.length)];
      const e1 = ['🍎','🐥','⭐','🎈','🍋'][Math.floor(Math.random()*5)];
      const e2 = ['🔵','🍪','🌟','🧸','🌸'][Math.floor(Math.random()*5)];
      const opts = []; for (let v=0; v<=18; v++) opts.push({label:String(v), ok:v===a+b});
      return { prompt:a+' + '+b+' = ?',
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
      return { prompt:a+' + '+b+' = ?',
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
      return { prompt:a+' − '+b+' = ?',
        display:'<div class="emoji-row" style="font-size:30px;">'+e.repeat(a)+'</div><div style="font-size:14px;color:#a09070;margin-top:8px;">拿走 '+b+' 个，还剩几个？</div>',
        options:opts, keypad:true };
    }},
    {id:'compare', name:'比大小', icon:'⚖️', sub:'＞ ＜ ＝', gen(){
      let a = 1 + Math.floor(Math.random()*20), b;
      if (Math.random() < .25){ b = a; }
      else { do { b = 1 + Math.floor(Math.random()*20); } while (b === a); }
      const sign = a > b ? '>' : (a < b ? '<' : '=');
      return { prompt:'在中间填上合适的符号',
        display:'<div class="comparison-equation"><span class="comparison-value">'+a+'</span>'
          + '<span class="comparison-slot" aria-label="待填符号">?</span>'
          + '<span class="comparison-value">'+b+'</span></div>',
        hintSteps:['先比较两个数的十位。','十位相同再比个位；两个数一样时用“=”。'],
        explanation:a+' '+sign+' '+b+'。',
        options:shuffle(['>','<','='].map(label => ({label, ok:label===sign}))) };
    }},
    {id:'pattern', name:'找规律', icon:'🧩', sub:'数字排队', gen(){
      const t = PATTERN_BANK[Math.floor(Math.random()*PATTERN_BANK.length)];
      const set = new Set([t.a]);
      while (set.size < 3) set.add(Math.max(1, t.a + (Math.random()<.5?1:-1)*(1+Math.floor(Math.random()*2))));
      return { prompt:'找规律，下一个是几？',
        display:'<div style="font-size:36px;font-weight:800;letter-spacing:6px;">'+t.seq.join('　')+'　<span style="color:#d0483e;">？</span></div>',
        hintSteps:['看看相邻两个数相差多少。','按照同样的变化规律往后推一步。'],
        explanation:'这组数按相同的步数变化，下一个数是'+t.a+'。',
        options:shuffle([...set].map(v=>({label:String(v), ok:v===t.a}))) };
    }},
    {id:'space', name:'方位与排队', icon:'🧭', sub:'上下左右 · 排队第几个', gen(){
      const difficulty = currentDifficultyLevel('space');
      const mode = difficulty === 1 ? (Math.random() < .6 ? 'direction' : 'position')
        : (Math.random() < .4 ? 'direction' : (Math.random() < .55 ? 'queue-total' : 'position'));
      if (mode === 'direction'){
        const pool = pick(SPACE_QUEUE_SCENES, 4);
        const vertical = Math.random() < .5;
        if (vertical){
          const askTop = Math.random() < .5;
          const top = pool[0], bottom = pool[1];
          const answer = askTop ? '上面' : '下面';
          const subject = askTop ? top : bottom;
          const ref = askTop ? bottom : top;
          return {
            prompt:subject.item+'在'+ref.item+'的哪一面？',
            display:'<div style="display:flex;flex-direction:column;align-items:center;gap:8px;font-size:48px;"><span>'+top.emoji+'</span><span>'+bottom.emoji+'</span></div>',
            hintSteps:['先找到'+ref.item+'的位置。','再看'+subject.item+'在它的上方还是下方。'],
            explanation:subject.item+'在'+ref.item+'的'+answer+'。',
            options:shuffle(['上面','下面','左边','右边'].slice(0, difficulty === 1 ? 2 : 4).map(label => ({label, ok:label === answer})))
          };
        }
        const left = pool[0], mid = pool[1], right = pool[2];
        const askLeft = Math.random() < .5;
        const answer = askLeft ? left.item : right.item;
        return {
          prompt:mid.item+'的'+(askLeft ? '左' : '右')+'边是谁？',
          display:'<div style="display:flex;justify-content:center;gap:22px;font-size:50px;"><span>'+left.emoji+'</span><span>'+mid.emoji+'</span><span>'+right.emoji+'</span></div>',
          hintSteps:['先找到中间的'+mid.item+'。','伸出你的'+(askLeft ? '左' : '右')+'手，看看那一侧是谁。'],
          explanation:mid.item+'的'+(askLeft ? '左' : '右')+'边是'+answer+'。',
          options:shuffle([left, mid, right].map(x => ({label:x.item, emoji:x.emoji, ok:x.item === answer})))
        };
      }
      if (mode === 'position'){
        const total = difficulty === 1 ? 4 : 5;
        const line = pick(SPACE_QUEUE_SCENES, total);
        const fromFront = Math.random() < .5;
        const idx = Math.floor(Math.random()*total);
        const target = line[idx];
        const rank = fromFront ? (idx + 1) : (total - idx);
        const wrongRanks = pick([1,2,3,4,5].filter(n => n <= total), 2, [rank]);
        return {
          prompt:'从'+(fromFront ? '左' : '右')+'边数，'+target.item+'排在第几个？',
          display:'<div style="font-size:14px;color:#7a6a50;margin-bottom:8px;">'+(fromFront ? '⬅ 从左边开始数' : '从右边开始数 ➡')+'</div>'
            + '<div style="display:flex;justify-content:center;gap:14px;font-size:44px;">'
            + line.map(x => '<span>'+x.emoji+'</span>').join('') + '</div>',
          hintSteps:['先看清题目要求从'+(fromFront ? '左' : '右')+'边开始数。','用手指着从 1 开始一个一个数到'+target.item+'。'],
          explanation:'从'+(fromFront ? '左' : '右')+'往'+(fromFront ? '右' : '左')+'数，'+target.item+'是第 '+rank+' 个。',
          options:shuffle([rank, ...wrongRanks].map(n => ({label:'第 '+n+' 个', ok:n === rank})))
        };
      }
      const front = 1 + Math.floor(Math.random()*5);
      const back = 1 + Math.floor(Math.random()*5);
      const total = front + back + 1;
      const hero = SPACE_QUEUE_SCENES[Math.floor(Math.random()*SPACE_QUEUE_SCENES.length)];
      const values = new Set([total, front + back]);
      for (const cand of [total + 1, Math.max(2, total - 1), total + 2]){
        if (values.size < 4 && cand > 0) values.add(cand);
      }
      return {
        prompt:'排队啦：'+hero.item+'前面有 '+front+' 人，后面有 '+back+' 人，这一队一共有几人？',
        display:'<div class="story-scene"><div class="story-story-text">'
          + '👤'.repeat(front)+' <span style="font-size:32px;">'+hero.emoji+'</span> '+'👤'.repeat(back)
          + '</div><div class="story-question">别忘记把'+hero.item+'自己也算进去哦！</div></div>',
        hintSteps:['先算前面 '+front+' 人和后面 '+back+' 人合起来是 '+(front+back)+' 人。','别忘了加上'+hero.item+'自己这 1 人：'+(front+back)+' + 1。'],
        explanation:front+' + '+back+' + 1 = '+total+'，加上'+hero.item+'自己，一共有 '+total+' 人。',
        options:shuffle([...values].map(v => ({label:v+' 人', ok:v === total})))
      };
    }},
    {id:'money', name:'认识人民币', icon:'💴', sub:'买文具 · 凑钱与找零', gen(){
      const difficulty = currentDifficultyLevel('money');
      const taskType = difficulty === 1 ? 'buy-two'
        : (difficulty === 2 ? (Math.random() < .5 ? 'buy-two' : 'change') : (Math.random() < .5 ? 'change' : 'combine'));
      if (taskType === 'combine'){
        const fives = 1 + Math.floor(Math.random()*2);
        const ones = 1 + Math.floor(Math.random()*4);
        const total = fives * 5 + ones;
        const coins = ('<span style="display:inline-block;padding:4px 10px;margin:3px;border-radius:10px;background:#f3e6ff;color:#623d91;font-weight:800;">5元</span>').repeat(fives)
          + ('<span style="display:inline-block;padding:4px 10px;margin:3px;border-radius:10px;background:#e6f6ec;color:#246a3f;font-weight:800;">1元</span>').repeat(ones);
        const vals = new Set([total]);
        for (const c of [total + 1, total - 1, total + 5, fives + ones]){
          if (c > 0 && c <= 20 && vals.size < 4) vals.add(c);
        }
        return {
          prompt:'数一数，这些人民币合起来一共多少钱？',
          display:'<div style="font-size:22px;line-height:2;">'+coins+'</div>',
          hintSteps:['先把 5 元合起来：'+fives+' 张 5 元是 '+(fives*5)+' 元。','再加上 '+ones+' 张 1 元，算出总钱数。'],
          explanation:(fives*5)+' 元 + '+ones+' 元 = '+total+' 元。',
          options:shuffle([...vals].map(v => ({label:v+' 元', ok:v === total})))
        };
      }
      if (taskType === 'buy-two'){
        const pair = pick(MONEY_ITEMS, 2);
        const sum = pair[0].p + pair[1].p;
        const vals = new Set([sum]);
        for (const c of [sum + 1, Math.max(1, sum - 1), sum + 2, Math.max(1, sum - 2)]){
          if (c > 0 && vals.size < 4) vals.add(c);
        }
        return {
          prompt:'买这两样文具，一共要付多少钱？',
          display:'<div style="display:flex;justify-content:center;gap:18px;flex-wrap:wrap;">'
            + pair.map(it => '<div style="padding:10px 14px;border-radius:16px;background:#fff8e9;"><div style="font-size:42px;">'+it.e+'</div><div style="font-size:16px;font-weight:800;">'+it.n+' · '+it.p+'元</div></div>').join('')
            + '</div>',
          hintSteps:['分别看清两样文具的标价：'+pair[0].p+' 元和 '+pair[1].p+' 元。','把两个价钱加起来：'+pair[0].p+' + '+pair[1].p+'。'],
          explanation:pair[0].p+' 元 + '+pair[1].p+' 元 = '+sum+' 元。',
          options:shuffle([...vals].map(v => ({label:v+' 元', ok:v === sum})))
        };
      }
      const paid = Math.random() < .65 ? 10 : 20;
      const item = MONEY_ITEMS[Math.floor(Math.random()*MONEY_ITEMS.length)];
      const change = paid - item.p;
      const vals = new Set([change]);
      for (const c of [change + 1, Math.max(1, change - 1), change + 2, Math.max(1, change - 2)]){
        if (c > 0 && c < paid && vals.size < 4) vals.add(c);
      }
      return {
        prompt:'付给收银员 '+paid+' 元买'+item.n+'，应该找回多少钱？',
        display:'<div style="display:flex;justify-content:center;align-items:center;gap:16px;flex-wrap:wrap;">'
          + '<div style="padding:10px 16px;border-radius:14px;background:#e8f4ff;color:#275d8f;font-size:24px;font-weight:800;">付 '+paid+' 元</div>'
          + '<div style="padding:10px 14px;border-radius:16px;background:#fff8e9;"><div style="font-size:42px;">'+item.e+'</div><div style="font-size:16px;font-weight:800;">'+item.n+' · '+item.p+'元</div></div>'
          + '</div>',
        hintSteps:['用付出去的 '+paid+' 元减去文具的价钱 '+item.p+' 元。','算一算 '+paid+' − '+item.p+' 等于几。'],
        explanation:paid+' 元 − '+item.p+' 元 = '+change+' 元，应该找回 '+change+' 元。',
        options:shuffle([...vals].map(v => ({label:v+' 元', ok:v === change})))
      };
    }},
    {id:'mixed', name:'加减混合', icon:'🔀', sub:'20以内两步口算', gen(){
      const difficulty = currentDifficultyLevel('mixed');
      const addFirst = Math.random() < .5;
      let a, b, c, mid, ans, expr, stepText;
      if (addFirst){
        a = (difficulty === 1 ? 4 : 6) + Math.floor(Math.random() * (difficulty === 1 ? 5 : 6));
        b = 2 + Math.floor(Math.random() * Math.min(7, 20 - a));
        mid = a + b;
        c = 1 + Math.floor(Math.random() * Math.min(difficulty === 1 ? 5 : 8, mid));
        ans = mid - c;
        expr = a + ' + ' + b + ' − ' + c + ' = ?';
        stepText = '先算 ' + a + ' + ' + b + ' = ' + mid + '，再算 ' + mid + ' − ' + c + ' = ' + ans + '。';
      } else {
        a = (difficulty === 1 ? 10 : 12) + Math.floor(Math.random() * (difficulty === 1 ? 6 : 8));
        b = 2 + Math.floor(Math.random() * Math.min(8, a - 1));
        mid = a - b;
        c = 1 + Math.floor(Math.random() * Math.min(7, 20 - mid));
        ans = mid + c;
        expr = a + ' − ' + b + ' + ' + c + ' = ?';
        stepText = '先算 ' + a + ' − ' + b + ' = ' + mid + '，再算 ' + mid + ' + ' + c + ' = ' + ans + '。';
      }
      const opts = [];
      for (let v = 0; v <= 20; v++) opts.push({label:String(v), ok:v === ans});
      return {
        prompt:expr,
        display:'<div class="les-eq">'+expr+'</div><div class="mixed-tip">按从左到右的顺序，一步一步算</div>',
        hintSteps:[
          '先算前面两个数：' + (addFirst ? (a+' + '+b+' = '+mid) : (a+' − '+b+' = '+mid)) + '。',
          '再用结果 '+mid+' 去' + (addFirst ? ('减 '+c) : ('加 '+c)) + '。'
        ],
        explanation:stepText,
        options:opts, keypad:true
      };
    }},
    {id:'clock-adv', name:'钟表进阶', icon:'⏰', sub:'快到几时 · 刚过几时 · 过1小时', gen(){
      const kind = Math.floor(Math.random() * 3);
      const hour = 1 + Math.floor(Math.random() * 12);
      const nextHour = hour % 12 + 1;
      if (kind === 0){
        const mins = ((hour % 12) * 60 + 55) % 720;
        const ans = '快到 ' + nextHour + ' 点';
        const wrong = ['刚过 ' + nextHour + ' 点', '快到 ' + hour + ' 点'];
        const markup = window.ClockPractice
          ? '<div class="math-life-clock">'+window.ClockPractice.markup(mins, {controls:false, readout:false})+'</div>'
          : '';
        return {
          prompt:'看一看钟面，现在大约是什么时间？',
          display:markup,
          hintSteps:['长针快走到 12 了（还差一点点）。','短针快要指向 '+nextHour+'，所以叫“快到 '+nextHour+' 点”。'],
          explanation:'长针在 11 附近，短针接近 '+nextHour+'，大约是'+ans+'。',
          options:shuffle([{label:ans, ok:true}, ...wrong.map(label => ({label, ok:false}))])
        };
      }
      if (kind === 1){
        const mins = ((hour % 12) * 60 + 5) % 720;
        const ans = '刚过 ' + hour + ' 点';
        const wrong = ['快到 ' + hour + ' 点', '刚过 ' + nextHour + ' 点'];
        const markup = window.ClockPractice
          ? '<div class="math-life-clock">'+window.ClockPractice.markup(mins, {controls:false, readout:false})+'</div>'
          : '';
        return {
          prompt:'看一看钟面，现在大约是什么时间？',
          display:markup,
          hintSteps:['长针刚刚走过 12（只走了一小格）。','短针在 '+hour+' 旁边，所以叫“刚过 '+hour+' 点”。'],
          explanation:'长针在 1 附近，短针刚过 '+hour+'，大约是'+ans+'。',
          options:shuffle([{label:ans, ok:true}, ...wrong.map(label => ({label, ok:false}))])
        };
      }
      const isHalf = Math.random() < .5;
      const mins = (hour % 12) * 60 + (isHalf ? 30 : 0);
      const ans = nextHour + (isHalf ? ' 点半' : ' 点整');
      const altHour = nextHour % 12 + 1;
      const wrong = [altHour + (isHalf ? ' 点半' : ' 点整'), hour + (isHalf ? ' 点整' : ' 点半')];
      const markup = window.ClockPractice
        ? '<div class="math-life-clock">'+window.ClockPractice.markup(mins, {controls:false, readout:false})+'</div>'
        : '';
      return {
        prompt:'现在钟表显示 '+hour+(isHalf?' 点半':' 点整')+'，再过 1 小时是几点？',
        display:markup,
        hintSteps:['过 1 小时，长针转一圈回到原处。','短针往前多走 1 个数字，从 '+hour+' 走到 '+nextHour+'。'],
        explanation:hour+(isHalf?' 点半':' 点整')+' 再过 1 小时是 '+ans+'。',
        options:shuffle([{label:ans, ok:true}, ...wrong.map(label => ({label, ok:false}))])
      };
    }},
    {id:'clock', name:'认识钟表', icon:'🕐', sub:'动手拨钟 · 整点与半点', gen(){
      const difficulty = currentDifficultyLevel('clock');
      const pool = difficulty === 1
        ? CLOCK_QUESTION_BANK.filter(item => item.minute === 0)
        : CLOCK_QUESTION_BANK;
      const time = pool[Math.floor(Math.random()*pool.length)];
      const targetMinutes = (time.hour % 12) * 60 + time.minute;
      const shifts = [60, -60, 120, -120, 180, -180];
      const initialMinutes = window.ClockPractice.model.normalize(
        targetMinutes + shifts[Math.floor(Math.random()*shifts.length)]
      );
      const nextHour = time.hour % 12 + 1;
      return {
        prompt:'拨一拨：请把钟表拨到 '+time.answer,
        display:'',
        clockTask:{targetMinutes, targetLabel:time.answer, initialMinutes},
        hintSteps:time.minute === 0
          ? ['长针（分针）指向 12 时，表示整点。','短针（时针）指向 '+time.hour+'，就是 '+time.answer+'。']
          : ['长针（分针）指向 6 时，表示半小时。','短针（时针）在 '+time.hour+' 和 '+nextHour+' 中间，就是 '+time.answer+'。'],
        explanation:'钟面显示 '+time.answer+'，也可以写成 '+(time.hour % 12 || 12)+':'+(time.minute === 0 ? '00' : '30')+'。',
        options:[{label:'我拨好了', emoji:'✅', ok:true}]
      };
    }}
  ],
  english: [
    {id:'en-letters-am', stage:'letters', name:'字母 A–M', icon:'🔠', sub:'听字母名 · 大写找小写', gen(){
      const pool = window.ENGLISH_COURSE.alphabet.slice(0, 13);
      const t = pool[Math.floor(Math.random()*pool.length)];
      const wrong = pick(pool, 2, [t]);
      const letterSpeech = t.L === 'X' ? 'X, X is in fox.' : t.L+', '+t.L+' is for '+t.word+'.';
      return {
        prompt:'大写 '+t.L+' 的小写朋友是哪一个？',
        speech:'大写字母 '+t.L+' 的小写朋友是哪一个？', speechLang:'zh-CN',
        autoSpeech:letterSpeech, autoSpeechLang:'en-US',
        display:'<div class="english-letter-card" role="button" tabindex="0" aria-label="再听一遍字母发音" onclick="speak(\''+letterSpeech.replace(/'/g,"\\'")+'\',\'en-US\')"><b>'+t.L+'</b><span>'+t.emoji+'</span><small>'+t.word+' · '+t.zh+(t.sound ? ' · 自然音 '+t.sound : '')+'</small></div>',
        hintSteps:[t.soundTip || '先听一听字母名，再看看大写字母的样子。','在下面找一找形状相同、个子小一点的字母。'],
        explanation:'大写 '+t.L+' 的小写是 '+t.l+'，'+t.word+' 是“'+t.zh+'”'+(t.sound ? '（常见发音 '+t.sound+'）' : '')+'。',
        options:shuffle([{label:t.l, ok:true, name:t.l}, ...wrong.map(x => ({label:x.l, ok:false, name:x.l}))]),
        optSpeech:x => 'Letter '+x.name.toUpperCase(), optSpeechLang:'en-US'
      };
    }},
    {id:'en-letters-nz', stage:'letters', name:'字母 N–Z', icon:'🔤', sub:'听字母名 · 认小写', gen(){
      const pool = window.ENGLISH_COURSE.alphabet.slice(13);
      const t = pool[Math.floor(Math.random()*pool.length)];
      const wrong = pick(pool, 2, [t]);
      const letterSpeech = t.L === 'X' ? 'X, X is in fox.' : t.L+', '+t.L+' is for '+t.word+'.';
      return {
        prompt:'大写 '+t.L+' 的小写朋友是哪一个？',
        speech:'大写字母 '+t.L+' 的小写朋友是哪一个？', speechLang:'zh-CN',
        autoSpeech:letterSpeech, autoSpeechLang:'en-US',
        display:'<div class="english-letter-card" role="button" tabindex="0" aria-label="再听一遍字母发音" onclick="speak(\''+letterSpeech.replace(/'/g,"\\'")+'\',\'en-US\')"><b>'+t.L+'</b><span>'+t.emoji+'</span><small>'+t.word+' · '+t.zh+(t.sound ? ' · 自然音 '+t.sound : '')+'</small></div>',
        hintSteps:[t.soundTip || '先听一听字母名，再看看大写字母的样子。','在下面找一找形状相同、个子小一点的字母。'],
        explanation:'大写 '+t.L+' 的小写是 '+t.l+'，'+t.word+' 是“'+t.zh+'”'+(t.sound ? '（常见发音 '+t.sound+'）' : '')+'。',
        options:shuffle([{label:t.l, ok:true, name:t.l}, ...wrong.map(x => ({label:x.l, ok:false, name:x.l}))]),
        optSpeech:x => 'Letter '+x.name.toUpperCase(), optSpeechLang:'en-US'
      };
    }},
    {id:'en-colors', stage:'words', name:'颜色与数字', icon:'🌈', sub:'听英语 · 选图片', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'basics');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出正确的图片', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['仔细听单词的开头声音。','选出和听到的词对应的图片，答对后会显示英文和中文。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-animals', stage:'words', name:'动物朋友', icon:'🐾', sub:'听懂 · 认识常见动物', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'animals');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出正确的动物', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['仔细听单词的开头声音。','先选图，再跟着读一读这个动物。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-daily', stage:'words', name:'食物与身边物品', icon:'🏠', sub:'贴近生活的第一批词', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'daily');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出正确的图片', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['仔细听单词的开头声音。','选出图片后，再说一说这个单词。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-family', stage:'words', name:'家庭与身体', icon:'👨‍👩‍👧', sub:'认识家人与身体部位', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'family');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出正确的图片', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['仔细听单词的开头声音。','选出对应的家人或身体部位图片，答对后跟读一遍。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, afterDetail:t.zh, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-nature', stage:'words', name:'天气与自然', icon:'🌤️', sub:'抬头看天 · 认识自然词', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'nature');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出正确的自然画面', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['仔细听单词的发音，想象对应的天气或自然景象。','选出正确图片后跟读两遍。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, afterDetail:t.zh, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-actions', stage:'words', name:'常见动作', icon:'🏃', sub:'一边听英语 · 一边做动作', gen(){
      const theme = window.ENGLISH_COURSE.wordThemes.find(item => item.id === 'actions');
      const t = theme.words[Math.floor(Math.random()*theme.words.length)];
      const wrong = pick(theme.words, 2, [t]);
      return {
        prompt:'听一听，选出对应的动作', autoSpeech:t.en, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.en+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次，也可以跟着做动作</small></div>',
        hintSteps:['听听这是哪一个动作词。','选出对应图片后，边做动作边跟读一遍。'],
        explanation:t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:'', emoji:t.emoji, ok:true, name:t.en}, ...wrong.map(x => ({label:'', emoji:x.emoji, ok:false, name:x.en}))]),
        showWordAfter:true, afterDetail:t.zh, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-picture-word', stage:'talk', name:'看图认词', icon:'🖼️', sub:'从听懂过渡到认读单词', gen(){
      const pool = window.ENGLISH_COURSE.allWords;
      const t = pool[Math.floor(Math.random()*pool.length)];
      const wrong = pick(pool, 2, [t]);
      return {
        prompt:'看图片，选出正确的英语单词', speech:'看图片，这个用英语怎么说？',
        display:'<div class="english-picture-question"><span>'+t.emoji+'</span><small>'+t.zh+'</small></div>',
        hintSteps:['先说出图片的中文名称。','想一想前面听过的英语发音，再选择拼写。'],
        explanation:t.emoji+' '+t.en+' 是“'+t.zh+'”。',
        options:shuffle([{label:t.en, ok:true}, ...wrong.map(x => ({label:x.en, ok:false}))]),
        optSpeech:x => x.label, optSpeechLang:'en-US'
      };
    }},
    {id:'en-talk', stage:'talk', name:'生活短句', icon:'💬', sub:'问候 · 道谢 · 表达需要', gen(){
      const t = window.ENGLISH_COURSE.situations[Math.floor(Math.random()*window.ENGLISH_COURSE.situations.length)];
      const phrases = window.ENGLISH_COURSE.phrases;
      const personalize = en => typeof personalizeEnglishPhrase === 'function'
        ? personalizeEnglishPhrase(en, phrases[en] || '')
        : {en, zh:phrases[en] || ''};
      return {
        prompt:t.zh, speech:t.zh, autoSpeech:t.audio, autoSpeechLang:'en-US',
        display:'<div class="english-situation"><span>'+t.emoji+'</span><button type="button" class="speak-btn" onclick="speak(\''+t.audio.replace(/'/g,"\\'")+'\',\'en-US\')">🔊</button><small>听一听，再选出合适的话</small></div>',
        hintSteps:['再听一遍英语，注意语气和关键词。','先选出你想表达的意思，答对后跟着读一遍。'],
        explanation:t.audio+'：'+t.zh,
        options:shuffle(t.options.map(en => {
          const item = personalize(en);
          return {label:item.en+' · '+item.zh, name:item.en, ok:en === t.answer};
        })),
        optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }},
    {id:'en-phonics', stage:'phonics', name:'拼读小火车', icon:'🚂', sub:'短元音 CVC · 听音选词', gen(){
      const pool = window.ENGLISH_COURSE.phonics;
      const t = pool[Math.floor(Math.random()*pool.length)];
      const wrong = pick(pool, 2, [t]);
      return {
        prompt:'听一听，选出拼对的单词', autoSpeech:t.w, autoSpeechLang:'en-US',
        display:'<div class="english-phonics-card"><span>'+t.e+'</span><b>'+t.w[0]+' _ _</b><small>'+t.zh+(t.family ? ' · '+t.family+' 词族' : '')+'</small><button type="button" class="speak-btn" onclick="speak(\''+t.w+'\',\'en-US\')">🔊</button></div>',
        hintSteps:['先听完整单词，再听开头的声音。','把声音和字母对应起来，选出正确拼写。'],
        explanation:t.w+' 是“'+t.zh+'”。',
        options:shuffle([{label:t.w, ok:true}, ...wrong.map(x => ({label:x.w, ok:false}))]),
        showWordAfter:true, optSpeech:x => x.label, optSpeechLang:'en-US'
      };
    }},
    {id:'en-reading', stage:'phonics', name:'听句选图', icon:'📚', sub:'听懂极短句 · 建立阅读信心', gen(){
      const t = window.ENGLISH_COURSE.reading[Math.floor(Math.random()*window.ENGLISH_COURSE.reading.length)];
      return {
        prompt:'听一听，选出对应的图片', autoSpeech:t.s, autoSpeechLang:'en-US',
        display:'<div class="english-listen-card"><button type="button" class="speak-btn" onclick="speak(\''+t.s.replace(/'/g,"\\'")+'\',\'en-US\')">🔊</button><small>点喇叭可以再听一次</small></div>',
        hintSteps:['听清楚句子里的关键词。','选出和句子意思相符的画面，答对后会显示英文句子。'],
        explanation:t.s+'：'+t.zh,
        options:shuffle([{label:t.ok.zh, emoji:t.ok.e, ok:true, name:t.s}, ...t.wrong.map(x => ({label:x.zh, emoji:x.e, ok:false, name:t.s}))]),
        showWordAfter:true, afterDetail:t.zh, optSpeech:x => x.name, optSpeechLang:'en-US'
      };
    }}
  ],
  science: [
    {id:'sort', name:'分一分', icon:'🌱', sub:'动物 · 植物 · 非生物', gen(){
      const kinds = Object.keys(SORT_KINDS);
      if (Math.random() < .55){
        const t = SORT_BANK[Math.floor(Math.random()*SORT_BANK.length)];
        const options = shuffle(kinds.map(kind => ({
          label:SORT_KINDS[kind].name, emoji:SORT_KINDS[kind].emoji,
          ok:kind === t.kind, name:SORT_KINDS[kind].name
        })));
        return {
          prompt:'它属于哪一类？', speech:t.n+'，它属于哪一类？',
          display:'<div class="big-emoji">'+t.e+'</div><div style="font-size:23px;font-weight:700;">'+t.n+'</div>',
          hintSteps:['先看看它会生长、需要吃东西或阳光吗？','再想一想：它是会活动的动物、会生长的植物，还是没有生命的物品？'],
          explanation:t.n+'属于'+SORT_KINDS[t.kind].name+'。', options, optSpeech:x=>x.name
        };
      }
      const majorityKind = kinds[Math.floor(Math.random()*kinds.length)];
      const sameKind = pick(SORT_BANK.filter(item => item.kind === majorityKind), 2);
      const otherKind = pick(kinds.filter(kind => kind !== majorityKind), 1)[0];
      const oddItem = pick(SORT_BANK.filter(item => item.kind === otherKind), 1)[0];
      const mixed = shuffle([...sameKind, oddItem]);
      return {
        prompt:'哪一个和其他两个不是同一类？', speech:'仔细看一看，哪一个和其他两个不是同一类？',
        display:'<div style="font-size:23px;font-weight:700;color:#5d4b8a;">🧐 仔细比一比它们的共同点</div>',
        hintSteps:['先分别说出每个物品的名字。','找一找哪两个属于同一类，剩下的那个就是不同类。'],
        explanation:sameKind.map(item => item.n).join('和')+'都是'+SORT_KINDS[majorityKind].name
          +'，'+oddItem.n+'是'+SORT_KINDS[otherKind].name+'，所以'+oddItem.n+'不同类。',
        options:shuffle(mixed.map(item => ({
          label:item.n, emoji:item.e, ok:item === oddItem, name:item.n
        }))),
        optSpeech:x=>x.name
      };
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
    }},
    {id:'body', name:'身体小秘密', icon:'🦷', sub:'护牙 · 护眼 · 健康习惯', gen(){
      const t = BODY_BANK[Math.floor(Math.random()*BODY_BANK.length)];
      return {
        prompt:t.q, speech:t.q,
        display:'<div class="big-emoji">'+t.e+'</div>',
        hintSteps:['想想平时在家里和学校学过的健康好习惯。','排除不安全或不卫生的做法，选出最保护身体的一项。'],
        explanation:t.q+' 正确答案是：'+t.a+'。',
        options:shuffle([{label:t.a, ok:true}, ...t.wrong.map(w => ({label:w, ok:false}))]),
        optSpeech:x => x.label
      };
    }},
    {id:'nature', name:'自然奥秘', icon:'🌈', sub:'保护色 · 水的三态 · 磁铁', gen(){
      const t = NATURE_BANK[Math.floor(Math.random()*NATURE_BANK.length)];
      return {
        prompt:t.q, speech:t.q,
        display:'<div class="big-emoji">'+t.e+'</div>',
        hintSteps:['回忆一下在自然观察或科学实验里看到的现象。','想一想哪一种解释最符合自然规律。'],
        explanation:t.q+' 正确答案是：'+t.a+'。',
        options:shuffle([{label:t.a, ok:true}, ...t.wrong.map(w => ({label:w, ok:false}))]),
        optSpeech:x => x.label
      };
    }}
  ]
};

const SUBJECT_META = [
  {id:'chinese', name:'语文', icon:'📖', cls:'c-chinese', desc:'拼音 · 识字 · 句子'},
  {id:'math', name:'数学', icon:'🔢', cls:'c-math', desc:'加减 · 方位 · 钱币 · 钟表'},
  {id:'english', name:'英语', icon:'🔤', cls:'c-english', desc:'字母 · 主题词 · 短句 · 拼读'},
  {id:'science', name:'科学', icon:'🔬', cls:'c-science', desc:'五感 · 生物 · 身体 · 自然'}
];

/* ================= 知识点掌握度 ================= */
const MASTERY_SKILLS = {
  ch_radicals:{subject:'chinese', label:'偏旁与形近字', gameId:'hanzi-shapes'},
  ch_hanzi:{subject:'chinese', label:'汉字认读', gameId:'py'},
  ch_sentence:{subject:'chinese', label:'句子语境', gameId:'sent'},
  ch_antonym:{subject:'chinese', label:'反义词', gameId:'antonym'},
  ch_whole:{subject:'chinese', label:'整体认读', gameId:'zhengti'},
  ch_measure:{subject:'chinese', label:'量词搭配', gameId:'measure'},
  ch_tone:{subject:'chinese', label:'拼音四声调', gameId:'tone'},
  math_calc10_add:{subject:'math', label:'10以内加法', gameId:'calc10'},
  math_calc10_sub:{subject:'math', label:'10以内减法', gameId:'calc10'},
  math_carry_add:{subject:'math', label:'一位数进位加法', gameId:'add10'},
  math_make_ten:{subject:'math', label:'凑十进位加法', gameId:'add20'},
  math_add_plain:{subject:'math', label:'20以内不进位加法', gameId:'add20'},
  math_sub_borrow:{subject:'math', label:'20以内退位减法', gameId:'sub20'},
  math_sub_plain:{subject:'math', label:'20以内不退位减法', gameId:'sub20'},
  math_word_add:{subject:'math', label:'应用题·加法', gameId:'word'},
  math_word_sub:{subject:'math', label:'应用题·减法', gameId:'word'},
  math_word_two_step:{subject:'math', label:'两步应用题', gameId:'word'},
  math_compare:{subject:'math', label:'比大小', gameId:'compare'},
  math_pattern:{subject:'math', label:'找规律', gameId:'pattern'},
  math_space:{subject:'math', label:'方位与排队', gameId:'space'},
  math_money:{subject:'math', label:'认识人民币', gameId:'money'},
  math_clock_whole:{subject:'math', label:'整点拨钟', gameId:'clock'},
  math_clock_half:{subject:'math', label:'半点认读与拨钟', gameId:'clock'},
  math_clock_adv:{subject:'math', label:'钟表进阶', gameId:'clock-adv'},
  math_mixed:{subject:'math', label:'加减混合', gameId:'mixed'},
  math_sharing:{subject:'math', label:'平均分', gameId:'life-tools'},
  math_life_compare:{subject:'math', label:'比多少', gameId:'life-tools'},
  math_life_add:{subject:'math', label:'生活加法', gameId:'life-tools'},
  math_life_sub:{subject:'math', label:'生活减法', gameId:'life-tools'},
  en_letters:{subject:'english', label:'字母大小写', gameId:'en-letters-am'},
  en_listen:{subject:'english', label:'听词选图', gameId:'en-colors'},
  en_picture_word:{subject:'english', label:'看图认词', gameId:'en-picture-word'},
  en_talk:{subject:'english', label:'生活短句', gameId:'en-talk'},
  en_phonics:{subject:'english', label:'短元音拼读', gameId:'en-phonics'},
  en_reading:{subject:'english', label:'听句选图', gameId:'en-reading'},
  sci_classify:{subject:'science', label:'动物植物与非生物', gameId:'sort'},
  sci_odd:{subject:'science', label:'找不同类', gameId:'sort'},
  sci_weather:{subject:'science', label:'天气与生活', gameId:'weather'},
  sci_senses:{subject:'science', label:'五感观察', gameId:'senses'},
  sci_homes:{subject:'science', label:'动物的家', gameId:'home'},
  sci_body:{subject:'science', label:'身体小秘密', gameId:'body'},
  sci_nature:{subject:'science', label:'自然奥秘', gameId:'nature'}
};
function masterySkillFor(subject, gameId, question){
  const prompt = String(question && question.prompt || '');
  if (subject === 'chinese'){
    if (gameId === 'hanzi-shapes') return 'ch_radicals';
    if (gameId === 'py') return 'ch_hanzi';
    if (gameId === 'sent') return 'ch_sentence';
    if (gameId === 'antonym') return 'ch_antonym';
    if (gameId === 'zhengti') return 'ch_whole';
    if (gameId === 'measure') return 'ch_measure';
    if (gameId === 'tone') return 'ch_tone';
  }
  if (subject === 'math'){
    if (gameId === 'calc10') return prompt.includes('+') ? 'math_calc10_add' : 'math_calc10_sub';
    if (gameId === 'add10') return 'math_carry_add';
    if (gameId === 'add20'){
      const m = prompt.match(/(\d+)\s*\+\s*(\d+)/);
      return m && (Number(m[1]) % 10 + Number(m[2]) % 10 >= 10) ? 'math_make_ten' : 'math_add_plain';
    }
    if (gameId === 'sub20'){
      const m = prompt.match(/(\d+)\s*[−-]\s*(\d+)/);
      return m && Number(m[1]) % 10 < Number(m[2]) % 10 ? 'math_sub_borrow' : 'math_sub_plain';
    }
    if (gameId === 'word'){
      if (question && question.storyType === 'two-step') return 'math_word_two_step';
      if (question && question.storyType === 'subtraction') return 'math_word_sub';
      if (/story-scene subtraction/.test(String(question && question.display))) return 'math_word_sub';
      return 'math_word_add';
    }
    if (gameId === 'compare') return 'math_compare';
    if (gameId === 'pattern') return 'math_pattern';
    if (gameId === 'mixed') return 'math_mixed';
    if (gameId === 'clock-adv') return 'math_clock_adv';
    if (gameId === 'space') return 'math_space';
    if (gameId === 'money') return 'math_money';
    if (gameId === 'clock'){
      return question && question.clockTask && question.clockTask.targetMinutes % 60 === 30
        ? 'math_clock_half' : 'math_clock_whole';
    }
    if (gameId === 'life-tools'){
      if (prompt.includes('平均分')) return 'math_sharing';
      if (prompt.includes('谁的多')) return 'math_life_compare';
      if (prompt.includes('钟面')) return 'math_clock_half';
      return prompt.includes('还剩') ? 'math_life_sub' : 'math_life_add';
    }
  }
  if (subject === 'english'){
    if (gameId === 'en-letters-am' || gameId === 'en-letters-nz') return 'en_letters';
    if (['en-colors','en-animals','en-daily','en-family','en-nature','en-actions'].includes(gameId)) return 'en_listen';
    if (gameId === 'en-picture-word') return 'en_picture_word';
    if (gameId === 'en-talk') return 'en_talk';
    if (gameId === 'en-phonics') return 'en_phonics';
    if (gameId === 'en-reading') return 'en_reading';
  }
  if (subject === 'science'){
    if (gameId === 'sort') return prompt.includes('属于哪一类') ? 'sci_classify' : 'sci_odd';
    if (gameId === 'weather') return 'sci_weather';
    if (gameId === 'senses') return 'sci_senses';
    if (gameId === 'home') return 'sci_homes';
    if (gameId === 'body') return 'sci_body';
    if (gameId === 'nature') return 'sci_nature';
  }
  return '';
}
function masteryMetrics(record){
  const firstAttempts = Number(record && record.firstAttempts) || 0;
  const firstCorrect = Number(record && record.firstCorrect) || 0;
  const attempts = Number(record && record.attempts) || 0;
  const correct = Number(record && record.correct) || 0;
  const hintUses = Number(record && record.hintUses) || 0;
  const correctDays = Array.isArray(record && record.correctDays) ? record.correctDays.length : 0;
  const firstAccuracy = firstAttempts ? firstCorrect / firstAttempts : 0;
  const accuracy = attempts ? correct / attempts : 0;
  const hintRate = firstAttempts ? Math.min(1, hintUses / firstAttempts) : 0;
  const score = firstAttempts
    ? Math.round(100 * (0.7 * firstAccuracy + 0.2 * accuracy + 0.1 * Math.min(1, correctDays / 3)) * (1 - hintRate * 0.15))
    : 0;
  let level = 0;
  if (firstAttempts){
    level = 1;
    if (firstAttempts >= 3 && score >= 62) level = 2;
    if (firstAttempts >= 5 && score >= 82 && correctDays >= 3) level = 3;
  }
  const labels = ['未开始','学习中','熟悉','已掌握'];
  return {
    score, level, label:labels[level], firstAccuracy, accuracy, hintUses, correctDays,
    firstAttempts, firstCorrect, attempts, correct
  };
}
function nextMasteryReviewDate(correct, streak){
  const intervals = [1, 2, 4, 7, 14];
  if (!correct) return todayStr();
  const parts = todayStr().split('-').map(Number);
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setDate(date.getDate() + intervals[Math.min(intervals.length - 1, Math.max(0, streak - 1))]);
  return todayStr(date);
}
function recordMasteryEvidence(subject, gameId, question, evidence){
  const skillId = masterySkillFor(subject, gameId, question);
  if (!skillId || !MASTERY_SKILLS[skillId]) return null;
  const correct = evidence && evidence.correct === true;
  const hintUsed = evidence && evidence.hintUsed === true;
  const record = mastery[skillId] || {
    attempts:0, correct:0, firstAttempts:0, firstCorrect:0, hintUses:0,
    correctDays:[], streak:0, totalElapsedMs:0, recoveries:0
  };
  record.attempts++;
  if (correct) record.correct++;
  if (!evidence || evidence.firstTry !== false){
    record.firstAttempts++;
    if (correct) record.firstCorrect++;
  } else if (correct){
    record.recoveries = (record.recoveries || 0) + 1;
  }
  if (hintUsed) record.hintUses++;
  const today = todayStr();
  if (correct && !record.correctDays.includes(today)) record.correctDays.push(today);
  if (record.correctDays.length > 14) record.correctDays = record.correctDays.slice(-14);
  record.streak = correct ? (record.lastResult === 'correct' ? (record.streak || 0) + 1 : 1) : 0;
  record.lastResult = correct ? 'correct' : 'wrong';
  record.lastAt = new Date().toISOString();
  record.lastDate = today;
  record.totalElapsedMs = (Number(record.totalElapsedMs) || 0) + Math.max(0, Math.min(600000, Number(evidence && evidence.elapsedMs) || 0));
  record.nextReviewDate = nextMasteryReviewDate(correct, record.streak);
  mastery[skillId] = record;
  saveMastery();
  return skillId;
}
function masteryRecommendations(limit){
  const rows = Object.entries(mastery).map(([id, record]) => {
    const meta = MASTERY_SKILLS[id];
    if (!meta) return null;
    const metrics = masteryMetrics(record);
    const due = !record.nextReviewDate || record.nextReviewDate <= todayStr();
    let priority = 0;
    if (metrics.score < 60) priority = 130;
    else if (metrics.score < 78) priority = due ? 118 : 96;
    else if (due && metrics.level < 3) priority = 88;
    return priority ? {id, meta, record, metrics, due, priority} : null;
  }).filter(Boolean).sort((a, b) => b.priority - a.priority || a.metrics.score - b.metrics.score);
  return rows.slice(0, Math.max(0, limit || 2)).map(row => {
    const subject = SUBJECT_META.find(item => item.id === row.meta.subject);
    const game = (GAMES[row.meta.subject] || []).find(item => item.id === row.meta.gameId);
    if (!game) return null;
    const reason = row.metrics.score < 60
      ? '掌握度 '+row.metrics.score+'% · 先补牢这个知识点'
      : (row.due ? '到了巩固时间 · 掌握度 '+row.metrics.score+'%' : '掌握度 '+row.metrics.score+'% · 再练到稳定');
    return {
      type:'game', sid:row.meta.subject, gid:row.meta.gameId, game,
      icon:game.icon || subject.icon, name:row.meta.label,
      subject:subject.name, sub:game.sub, reason, mastery:true, skillId:row.id
    };
  }).filter(Boolean);
}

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
  const chosenGames = new Set();
  const pendingCount = reviewEntries.filter(entry => !entry.mastered).length;
  if (pendingCount){
    items.push({
      type:'review', icon:'📒', name:'错题与不认识的字',
      reason:'有 '+pendingCount+' 项待复习'
    });
  }
  masteryRecommendations(maxItems).forEach(item => {
    if (items.length >= maxItems || chosenGames.has(item.sid + ':' + item.gid)) return;
    chosenGames.add(item.sid + ':' + item.gid);
    items.push(item);
  });
  getGameLearningStates().forEach(state => {
    if (items.length >= maxItems) return;
    if (chosenGames.has(state.subject.id + ':' + state.game.id)) return;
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
  if (key === 'minutesPerDay' && studyClockState){
    if (typeof hideDailyLimitOverlay === 'function' && studyClockState.dailyActiveMs < dailyLimitMs()){
      hideDailyLimitOverlay();
    }
    if (typeof renderStudyClock === 'function') renderStudyClock();
  }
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
    afterDetail:q.afterDetail || '', storyType:q.storyType || '',
    clockTask:q.clockTask ? {
      targetMinutes:q.clockTask.targetMinutes,
      targetLabel:q.clockTask.targetLabel,
      initialMinutes:q.clockTask.initialMinutes
    } : undefined,
    hintSteps:Array.isArray(q.hintSteps) ? q.hintSteps.slice(0,4) : [],
    explanation:q.explanation || '',
    options:q.options.map(o => ({
      label:String(o.label || ''), emoji:o.emoji || '', name:o.name || '', ok:!!o.ok,
      reviewSpeech:q.optSpeech ? q.optSpeech(o) : (o.reviewSpeech || '')
    }))
  };
}
function questionKey(sid, gid, q){
  const display = ['calc10','add10','add20','sub20','mixed'].includes(gid) ? '' : q.display;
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
  if (sid === 'math' && gid.startsWith('lesson-')){
    const type = gid.slice(7);
    const meta = {ten:'凑十法小课堂', po:'破十法小课堂', split10:'十格阵分与合', queue:'排队画图法', yuan:'认识元角分'};
    if (meta[type]){
      return {name:meta[type], icon:'🧮', gen(){
        const quiz = generateLessonQuiz(type);
        const values = new Set([quiz.ans]);
        const step = type === 'yuan' && quiz.unit === '角' ? 10 : 1;
        while (values.size < 4) values.add(Math.max(1, quiz.ans + (Math.random()<.5?1:-1)*step*(1+Math.floor(Math.random()*3))));
        const opts = shuffle([...values]);
        return (type === 'ten' || type === 'po')
          ? lessonReviewQuestion(type, quiz, opts)
          : {prompt:quiz.promptText, display:'<div class="les-eq">'+escapeText(quiz.promptText)+'</div>', options:opts.map(v => ({label:String(v)+(quiz.unit||''), ok:v===quiz.ans}))};
      }};
    }
  }
  return Array.isArray(GAMES[sid]) && GAMES[sid].find(g => g.id === gid && g.gen);
}
function subjectForGameId(gameId){
  if (typeof GAMES !== 'object' || !GAMES) return '';
  for (const [sid, list] of Object.entries(GAMES)){
    if (Array.isArray(list) && list.some(item => item.id === gameId)) return sid;
  }
  return '';
}
function reviewSkillKey(gameId, question, subject){
  if (gameId === 'word'){
    if (question.storyType === 'two-step') return 'two-step';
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
    const p = String(question && question.prompt || '');
    const radicals = ['三点水','草字头','木字旁','单人旁','言字旁','提手旁','口字旁','女字旁','宝盖头','禾','足字旁','走之底','竹字头','心字底','王字旁','门'];
    const matched = radicals.find(r => p.includes(r));
    if (matched) return 'radical:' + matched;
    if (/合起来|组合|组成哪个字|放在一起|聚在一起|排在一起/.test(p)) return 'combine';
    return 'compare';
  }
  if (typeof masterySkillFor === 'function'){
    const sid = subject || subjectForGameId(gameId);
    const masteryKey = sid ? masterySkillFor(sid, gameId, question) : '';
    if (masteryKey) return masteryKey;
  }
  return gameId;
}
function escapeText(value){
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function safeQuestionDisplay(html, options = {}){
  const source = document.createElement('template');
  source.innerHTML = html;
  const result = document.createElement('div');
  const allowedTags = ['DIV','SPAN','B','SMALL','BR','BUTTON'];
  const allowedStyles = ['font-size','font-weight','line-height','color','border-bottom','padding','margin','display','justify-content','gap','letter-spacing','--item-index'];
  function copy(node, parent){
    if (node.nodeType === Node.TEXT_NODE){ parent.appendChild(document.createTextNode(node.textContent)); return; }
    if (node.nodeType !== Node.ELEMENT_NODE || !allowedTags.includes(node.tagName)) return;
    if (node.tagName === 'DIV' && node.hasAttribute('data-clock-practice')){
      if (!options.allowClock || typeof window === 'undefined' || !window.ClockPractice) return;
      const mins = Number(node.getAttribute('data-minutes'));
      if (!Number.isFinite(mins)) return;
      const holder = document.createElement('div');
      holder.innerHTML = window.ClockPractice.markup(mins, {controls:false, readout:false});
      while (holder.firstChild) parent.appendChild(holder.firstChild);
      return;
    }
    if (node.tagName === 'BUTTON'){
      const cls = node.getAttribute('class') || '';
      if (!cls.split(/\s+/).includes('speak-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'speak-btn';
      btn.setAttribute('aria-label', '再听一遍');
      btn.textContent = (node.textContent || '🔊').trim() || '🔊';
      parent.appendChild(btn);
      return;
    }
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
  container.innerHTML = safeQuestionDisplay(q.display, {allowClock:false});
  if (typeof container.querySelectorAll === 'function'){
    container.querySelectorAll('.speak-btn').forEach(btn => btn.remove());
  }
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
    const skill = reviewSkillKey(entry.game, entry.question, entry.subject);
    for (let i=0; i<20; i++){
      const candidate = game.gen();
      if (skill && reviewSkillKey(entry.game, candidate, entry.subject) === skill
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
  if (correct && typeof dailyEvent === 'function') dailyEvent('review');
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
  if (item.mastery) return item.reason;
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
  if (typeof syncMilestoneDressupGifts === 'function') syncMilestoneDressupGifts(false);
  const outfit = typeof getDressupState === 'function' ? getDressupState() : {owned:[], equipped:{}};
  const equippedCount = typeof DRESSUP_ITEMS !== 'undefined'
    ? DRESSUP_ITEMS.filter(item => outfit.equipped && outfit.equipped[item.slot] === item.id).length
    : 0;
  const charPreview = typeof renderVirtualCharacter === 'function'
    ? '<button type="button" class="my-character-preview" onclick="renderShop();showScreen(\'shop\')" aria-label="去装扮橱窗换装">'
      + renderVirtualCharacter(outfit, {mini:true}) + '</button>'
    : '<img src="'+escapeText(P.img)+'" alt="">';
  const earnedBadges = BADGES.filter(b => badges[b.id])
    .sort((a, b) => (Number(badges[b.id]) || 0) - (Number(badges[a.id]) || 0));
  const shelfBadges = earnedBadges.slice(0, 5);
  const moreBadges = earnedBadges.length - shelfBadges.length;
  const badgeStrip = shelfBadges.length
    ? shelfBadges.map(b => '<span class="my-badge-item" title="'+escapeText(b.name)+'">'+badgeArt(b)+'</span>').join('')
      + (moreBadges > 0 ? '<span class="my-badge-more-count">+' + moreBadges + '</span>' : '')
    : '<span class="my-badge-empty">完成学习任务，点亮第一枚勋章吧！</span>';
  const badgeShelf = '<button type="button" class="my-badge-shelf" onclick="renderBadges();showScreen(\'badges\')" aria-label="查看我的勋章，已获得 '+earnedBadges.length+' 枚">'
    + '<span class="my-badge-shelf-head"><span class="my-badge-shelf-title">🏅 我的勋章</span>'
    + '<small>' + (earnedBadges.length ? '已获得 '+earnedBadges.length+' / '+BADGES.length+' 枚' : '共 '+BADGES.length+' 枚待点亮') + '</small></span>'
    + '<span class="my-badge-shelf-strip">'+badgeStrip+'</span>'
    + '<span class="my-badge-shelf-go">'+(earnedBadges.length ? '查看全部 ›' : '去点亮 ›')+'</span>'
    + '</button>';
  $('#myProfileCard').innerHTML = '<div class="my-profile-card">'
    + charPreview
    + '<div class="my-profile-info"><b>'+escapeText(P.name)+'</b>'
    + '<span>累计获得 '+totalStars()+' 颗星 · 可用 '+availableStars()+' 颗</span>'
    + '<small class="my-outfit-status">'+(equippedCount ? '已穿戴 '+equippedCount+' 件装扮' : '基础造型 · 点角色可免费换底色和试穿')+'</small>'
    + '</div>'
    + '<button type="button" class="my-dressup-btn" onclick="renderShop();showScreen(\'shop\')">换装 ›</button>'
    + badgeShelf
    + '</div>';
  renderLevelCard();
  if (typeof renderFamilyCoopCard === 'function') renderFamilyCoopCard();
  renderBoard();
  const tools = [
    {icon:'parent', title:'家长中心', description:'学习计划与数据报告', action:"openParentCenter()"},
    {icon:'calendar', title:'打卡日历', description:'回顾每天的学习记录', action:"calOffset=0;renderCalendar();showScreen('calendar')"},
    {icon:'badge', title:'我的勋章', description:'查看已获得的勋章', action:"renderBadges();showScreen('badges')"},
    {icon:'wardrobe', title:'装扮橱窗', description:'试穿和兑换角色装扮', action:"renderShop();showScreen('shop')"},
    {icon:'hub', title:'内容乐园', description:'拼音、数学和科学活动', action:"openHub()"}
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
  const limitMinutes = typeof dailyLimitMs === 'function' ? Math.floor(dailyLimitMs() / 60000) : 10;
  const unlocked = studyClockState && studyClockState.dailyLimitUnlocked;
  $('#parentDailyUsage').textContent = '今日已使用 '+minutes+(unlocked ? ' 分钟 · 家长已解锁' : '/'+limitMinutes+' 分钟');
  $('#parentTimeIcon').innerHTML = appIconSvg('clock');
  const penaltySelect = $('#parentPenaltyMode');
  if (penaltySelect && typeof getStarPenaltyMode === 'function'){
    penaltySelect.value = getStarPenaltyMode();
  }
  const tools = [
    {icon:'plan', title:'学习计划', description:'每周目标与建议节奏', action:"renderPlan();showScreen('plan')"},
    {icon:'report', title:'学习报告', description:'答题总数、正确率与薄弱关卡', action:"renderReport();showScreen('report')"},
    {icon:'cloud', title:'GitHub 云备份', description:'上传或拉取孩子学习记录', action:"openGitHubSync()"}
  ];
  $('#parentCenterGrid').innerHTML = tools.map(tool =>
    '<button type="button" class="parent-center-card" onclick="'+tool.action+'">'
      + '<span class="parent-center-icon">'+appIconSvg(tool.icon)+'</span>'
      + '<span><b>'+escapeText(tool.title)+'</b><small>'+escapeText(tool.description)+'</small></span>'
      + '<span class="my-tool-arrow" aria-hidden="true">›</span></button>'
  ).join('');
  renderParentCustomPanels();
}
function renderParentCustomPanels(){
  const hanziCard = $('#parentCustomHanziCard');
  if (hanziCard && typeof getCustomHanziPack === 'function'){
    const pack = getCustomHanziPack();
    hanziCard.innerHTML = '<summary class="parent-drawer-summary"><span>📝 本周生字包（'+escapeText(P ? P.name : '')+'）</span><small>'+(pack.length ? pack.length+' 字已就绪' : '未设置')+'</small></summary>'
      + '<div class="parent-drawer-body">'
      + '<p class="parent-panel-desc">输入学校本周教的生字，自动匹配拼音和组词生成认读练习；不认识的字自动加入复习本。</p>'
      + '<div class="parent-inline-form">'
      + '<input id="customHanziInput" type="text" value="'+escapeText(pack.join(''))+'" placeholder="例如：春夏秋冬花草木" maxlength="60">'
      + '<button type="button" class="les-btn primary" onclick="saveCustomHanziPack($(\'#customHanziInput\').value)">保存字包</button>'
      + '</div>'
      + (pack.length
        ? '<div class="custom-hanzi-tags">'+pack.map(ch => '<span>'+escapeText(ch)+'</span>').join('')+'</div>'
          + '<div class="parent-panel-actions">'
          + '<button type="button" class="les-btn primary" onclick="startCustomHanziPractice()">▶ 开始认读这 '+pack.length+' 个字</button>'
          + '<button type="button" class="les-btn" onclick="clearCustomHanziPack()">清空字包</button>'
          + '</div>'
        : '')
      + '</div>';
  }
  const coopCard = $('#parentFamilyCoopCard');
  if (coopCard && typeof getFamilyConfig === 'function'){
    const cfg = getFamilyConfig();
    const myEnName = getProfileEnglishName();
    coopCard.innerHTML = '<summary class="parent-drawer-summary"><span>🤝 姐妹合作目标与英文昵称</span><small>'+cfg.coTarget+'⭐ · '+escapeText(myEnName)+'</small></summary>'
      + '<div class="parent-drawer-body">'
      + '<div class="parent-coop-grid">'
      + '<label>本周合力目标（颗星）<input id="coopTargetInput" type="number" min="5" max="500" value="'+cfg.coTarget+'"></label>'
      + '<label>达成奖励名称<input id="coopRewardInput" type="text" maxlength="40" value="'+escapeText(cfg.coReward)+'"></label>'
      + '<label>'+escapeText(P ? P.name : '孩子')+'的英文昵称（英语对话用）<input id="profileEnNameInput" type="text" maxlength="18" value="'+escapeText(myEnName)+'" placeholder="如 Yao / Yi"></label>'
      + '</div>'
      + '<div class="parent-panel-actions"><button type="button" class="les-btn primary" onclick="saveParentCoopForm()">保存设置</button></div>'
      + '</div>';
  }
  const shopCard = $('#parentShopManagerCard');
  if (shopCard && typeof getShopItems === 'function'){
    const items = getShopItems();
    shopCard.innerHTML = '<summary class="parent-drawer-summary"><span>🎟️ 家庭奖励券管理</span><small>共 '+items.length+' 张</small></summary>'
      + '<div class="parent-drawer-body">'
      + '<p class="parent-panel-desc">自定义装扮橱窗下方的家庭奖励券名称和所需星星数。</p>'
      + '<div class="parent-shop-list">'
      + items.map(it => '<div class="parent-shop-row">'
        + '<span><b>'+escapeText(it.name)+'</b><small>'+it.cost+'⭐ · '+escapeText(it.desc)+'</small></span>'
        + '<button type="button" class="les-btn" onclick="removeCustomShopItem(\''+escapeText(it.id)+'\')">删除</button>'
        + '</div>').join('')
      + '</div>'
      + '<div class="parent-shop-add">'
      + '<input id="newRewardName" type="text" maxlength="24" placeholder="新奖励名称（如 一起烤饼干）">'
      + '<input id="newRewardCost" type="number" min="5" max="500" placeholder="星星数" value="30">'
      + '<input id="newRewardDesc" type="text" maxlength="60" placeholder="简短说明（选填）">'
      + '<button type="button" class="les-btn primary" onclick="addCustomShopItem()">➕ 添加奖励券</button>'
      + '</div>'
      + '<div class="parent-panel-actions"><button type="button" class="les-btn" onclick="resetShopItems()">恢复默认 5 张奖励券</button></div>'
      + '</div>';
  }
}
function saveParentCoopForm(){
  const target = Math.max(5, Math.min(500, Math.round(Number($('#coopTargetInput').value) || 30)));
  const reward = ($('#coopRewardInput').value || '').trim() || '周末家庭电影夜 / 公园野餐';
  const enRaw = ($('#profileEnNameInput').value || '').replace(/[^A-Za-z -]/g, '').trim().slice(0, 18);
  const cfg = getFamilyConfig();
  const enNames = {...cfg.enNames};
  if (P && enRaw) enNames[P.id] = enRaw;
  saveFamilyConfig({coTarget:target, coReward:reward, enNames});
  toast('✅ 已保存合作目标与英文昵称');
  renderParentCustomPanels();
}
function addCustomShopItem(){
  const name = ($('#newRewardName').value || '').trim();
  const cost = Math.round(Number($('#newRewardCost').value) || 0);
  const desc = ($('#newRewardDesc').value || '').trim() || '家庭小奖励，兑换前需要家长确认。';
  if (!name || cost < 1){
    toast('请填写奖励名称和有效的星星数');
    return false;
  }
  const list = getShopItems().slice();
  list.push({id:'custom-' + Date.now().toString(36), name:name.slice(0,24), desc:desc.slice(0,60), cost:Math.min(999, cost)});
  saveFamilyConfig({customShop:list});
  toast('✅ 已添加家庭奖励券：'+name);
  renderParentCustomPanels();
  return true;
}
function removeCustomShopItem(id){
  const list = getShopItems().filter(item => item.id !== id);
  if (!list.length){
    toast('至少保留 1 张家庭奖励券哦');
    return false;
  }
  saveFamilyConfig({customShop:list});
  toast('已删除该奖励券');
  renderParentCustomPanels();
  return true;
}
function resetShopItems(){
  saveFamilyConfig({customShop:null});
  toast('已恢复默认家庭奖励券');
  renderParentCustomPanels();
}
function openParentCenter(){
  renderParentCenter();
  showScreen('parent-center');
}
/* ================= GitHub 手动云备份 ================= */
const GITHUB_SYNC_CONFIG_KEY = 'xxl4-github-sync-config';
let githubSyncBusy = false;
function githubSyncDefaults(){
  return {owner:'maynardyan-bsg', repo:'xxl-learning-park-backup', branch:'main', path:'learning-backup.enc.json', token:'', passphrase:'', remember:true};
}
function loadGitHubSyncConfig(){
  const defaults = githubSyncDefaults();
  try {
    const saved = JSON.parse(localStorage.getItem(GITHUB_SYNC_CONFIG_KEY) || 'null');
    return saved && typeof saved === 'object' ? {...defaults, ...saved, remember:true} : defaults;
  } catch(e){ return defaults; }
}
function openGitHubSync(){
  const config = loadGitHubSyncConfig();
  $('#githubSyncOwner').value = config.owner || '';
  $('#githubSyncRepo').value = config.repo || '';
  $('#githubSyncBranch').value = config.branch || 'main';
  $('#githubSyncPath').value = config.path || 'learning-backup.enc.json';
  $('#githubSyncToken').value = config.token || '';
  $('#githubSyncPassphrase').value = config.passphrase || '';
  $('#githubSyncRemember').checked = true;
  $('#githubSyncStatus').textContent = '';
  $('#githubSyncStatus').className = 'github-sync-status';
  showScreen('github-sync');
}
function readGitHubSyncForm(){
  if (!window.GitHubSync) throw new Error('云备份模块尚未加载，请刷新页面后重试');
  const remember = $('#githubSyncRemember').checked;
  const normalized = window.GitHubSync.normalizeConfig({
    owner:$('#githubSyncOwner').value, repo:$('#githubSyncRepo').value,
    branch:$('#githubSyncBranch').value, path:$('#githubSyncPath').value,
    token:$('#githubSyncToken').value
  });
  const passphrase = $('#githubSyncPassphrase').value;
  if (passphrase.length < 8) throw new Error('备份口令至少需要 8 个字符');
  const config = {...normalized, passphrase, remember};
  try {
    if (remember) localStorage.setItem(GITHUB_SYNC_CONFIG_KEY, JSON.stringify(config));
    else localStorage.removeItem(GITHUB_SYNC_CONFIG_KEY);
  } catch(e){}
  return config;
}
function setGitHubSyncStatus(message, error){
  const node = $('#githubSyncStatus');
  node.textContent = message;
  node.className = 'github-sync-status' + (error ? ' error' : '');
}
function setGitHubSyncBusy(busy){
  githubSyncBusy = busy;
  $('#githubSyncUploadBtn').disabled = busy;
  $('#githubSyncPullBtn').disabled = busy;
}
async function uploadGitHubBackup(){
  if (githubSyncBusy) return false;
  try {
    const config = readGitHubSyncForm();
    setGitHubSyncBusy(true);
    setGitHubSyncStatus('正在加密并上传到 GitHub……');
    const profileIds = PROFILES.map(profile => profile.id);
    const backup = window.GitHubSync.collectBackup(localStorage, profileIds);
    const result = await window.GitHubSync.uploadBackup(config, backup, config.passphrase);
    const time = new Date(result.createdAt).toLocaleString('zh-CN');
    setGitHubSyncStatus('上传成功：'+Object.keys(backup.profiles).length+' 个孩子档案，加密文件约 '
      +Math.max(1, Math.ceil(result.bytes/1024))+' KB。备份时间：'+time);
    toast('✅ 学习数据已加密上传到 GitHub');
    return true;
  } catch(error){
    setGitHubSyncStatus(error.message || '上传失败，请稍后重试', true);
    sfx('wrong');
    return false;
  } finally {
    setGitHubSyncBusy(false);
  }
}
async function pullGitHubBackup(){
  if (githubSyncBusy) return false;
  try {
    const config = readGitHubSyncForm();
    if (!confirm('将从 GitHub 拉取最新备份，并覆盖当前浏览器里两个孩子的学习数据。继续吗？')) return false;
    setGitHubSyncBusy(true);
    setGitHubSyncStatus('正在从 GitHub 拉取并解密最新备份……');
    const profileIds = PROFILES.map(profile => profile.id);
    const backup = await window.GitHubSync.downloadBackup(config, config.passphrase);
    const savedTime = backup.backupCreatedAt || backup.createdAt;
    const time = savedTime ? new Date(savedTime).toLocaleString('zh-CN') : '未知时间';
    const names = Object.keys(backup.profiles).map(id => {
      const profile = PROFILES.find(item => item.id === id);
      return profile ? profile.name : id;
    }).join('、');
    if (!confirm('GitHub 备份时间：'+time+'\n包含档案：'+(names || '无')+'\n\n确认用这份备份覆盖本地数据吗？')) return false;
    try {
      const previous = window.GitHubSync.collectBackup(localStorage, profileIds);
      localStorage.setItem('xxl4-before-github-restore', JSON.stringify(previous));
    } catch(e){}
    const applied = window.GitHubSync.applyBackup(localStorage, backup, profileIds);
    setGitHubSyncStatus('恢复成功：已覆盖 '+applied.profiles+' 个孩子档案，正在重新加载页面……');
    toast('✅ 已恢复 GitHub 最新备份');
    setTimeout(() => location.reload(), 800);
    return true;
  } catch(error){
    setGitHubSyncStatus(error.message || '拉取失败，请稍后重试', true);
    sfx('wrong');
    return false;
  } finally {
    setGitHubSyncBusy(false);
  }
}
function setLocalBackupStatus(message, isError){
  const el = $('#localBackupStatus');
  if (!el) return;
  el.textContent = message || '';
  el.classList.toggle('error', !!isError);
}
function exportLocalBackupFile(){
  try {
    if (!window.GitHubSync) throw new Error('备份模块尚未加载，请刷新页面重试');
    const profileIds = PROFILES.map(profile => profile.id);
    const backup = window.GitHubSync.collectBackup(localStorage, profileIds);
    const text = JSON.stringify(backup, null, 2);
    const datePart = todayStr(new Date());
    const filename = 'xxl-learning-backup-' + datePart + '.json';
    const blob = new Blob([text], {type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    setLocalBackupStatus('已导出：' + filename + '（共 ' + Object.keys(backup.profiles).length + ' 个孩子档案，约 ' + Math.max(1, Math.ceil(text.length / 1024)) + ' KB）');
    toast('✅ 备份文件已导出');
    return true;
  } catch(error){
    setLocalBackupStatus(error.message || '导出失败，请稍后重试', true);
    sfx('wrong');
    return false;
  }
}
function triggerLocalBackupImport(){
  const input = $('#localBackupFileInput');
  if (input) input.click();
}
function readFileAsText(file){
  if (file && typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取备份文件失败，请重新选择'));
    reader.readAsText(file, 'utf-8');
  });
}
async function importLocalBackupFile(input){
  const file = input && input.files && input.files[0];
  if (!file) return false;
  try {
    if (!window.GitHubSync) throw new Error('备份模块尚未加载，请刷新页面重试');
    const text = await readFileAsText(file);
    const profileIds = PROFILES.map(profile => profile.id);
    const backup = window.GitHubSync.parseBackupFileText(text, profileIds);
    const savedTime = backup.createdAt ? new Date(backup.createdAt).toLocaleString('zh-CN') : '未知时间';
    const names = Object.keys(backup.profiles).map(id => {
      const profile = PROFILES.find(item => item.id === id);
      return profile ? profile.name : id;
    }).join('、');
    if (!confirm('备份文件时间：' + savedTime + '\n包含档案：' + (names || '无') + '\n\n确认用这份备份覆盖当前浏览器的学习记录吗？')){
      return false;
    }
    try {
      const previous = window.GitHubSync.collectBackup(localStorage, profileIds);
      localStorage.setItem('xxl4-before-file-restore', JSON.stringify(previous));
    } catch(e){}
    const applied = window.GitHubSync.applyBackup(localStorage, backup, profileIds);
    setLocalBackupStatus('恢复成功：已导入 ' + applied.profiles + ' 个孩子档案，正在重新加载页面……');
    toast('✅ 已恢复本地备份文件');
    setTimeout(() => location.reload(), 800);
    return true;
  } catch(error){
    setLocalBackupStatus(error.message || '导入失败，请检查文件是否正确', true);
    sfx('wrong');
    return false;
  } finally {
    if (input) input.value = '';
  }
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
  const homeChar = $('#homeCharacterBtn');
  if (homeChar && typeof renderVirtualCharacter === 'function' && typeof getDressupState === 'function'){
    if (typeof syncMilestoneDressupGifts === 'function') syncMilestoneDressupGifts(false);
    homeChar.innerHTML = renderVirtualCharacter(getDressupState(), {mini:true});
    homeChar.hidden = false;
  }
  $('#homeChips').innerHTML = '<span class="mini-chip">'+appIconSvg('clock')
    +'本次 <b id="studySessionMinutes">0</b> 分钟 · 今日 <b id="studyTodayMinutes">0</b><span id="studyTodayLimitSuffix">/10 分钟</span></span>';
  renderContinueLearningCard();
  renderTasks();
  renderSubjectGrid('#subjectGrid','home');
  renderStudyClock();
  updateHUD();
}
/* ================= 英语微课：先学、再带练、后闯关 ================= */
const EL = { gameId:null, cards:[], played:[], phase:'learn', guided:[], index:0, options:[], feedback:'', locked:false, token:0 };
function englishLessonCards(gameId){
  const course = window.ENGLISH_COURSE;
  if (!course) return [];
  if (gameId === 'en-letters-am' || gameId === 'en-letters-nz'){
    const pool = gameId === 'en-letters-am' ? course.alphabet.slice(0, 13) : course.alphabet.slice(13);
    return pool.map(item => ({
      emoji:item.emoji, main:item.L, title:item.L+' '+item.l+(item.sound ? ' · '+item.sound : ''),
      detail:item.word+' · '+item.zh,
      speak:item.L === 'X' ? 'X, X is in fox.' : item.L+', '+item.L+' is for '+item.word+'.',
      tip:item.soundTip || '先听字母名，再跟读后面的例词。'
    }));
  }
  if (['en-colors','en-animals','en-daily','en-family','en-nature','en-actions'].includes(gameId)){
    const themeId = {'en-colors':'basics','en-animals':'animals','en-daily':'daily','en-family':'family','en-nature':'nature','en-actions':'actions'}[gameId];
    const theme = course.wordThemes.find(item => item.id === themeId);
    return theme.words.map(item => ({
      emoji:item.emoji, main:'', title:item.en, detail:item.zh,
      speak:item.en, tip:'听一听，指着图片跟读两遍。'
    }));
  }
  if (gameId === 'en-picture-word'){
    return shuffle(course.allWords).slice(0, 12).map(item => ({
      emoji:item.emoji, main:'', title:item.en, detail:item.zh,
      speak:item.en, tip:'先看图片想英语，再点卡片核对发音。'
    }));
  }
  if (gameId === 'en-talk'){
    return course.situations.map(item => ({
      emoji:item.emoji, main:'', title:item.answer, detail:course.phrases[item.answer] || '',
      speak:item.answer, tip:item.zh
    }));
  }
  if (gameId === 'en-phonics'){
    return course.phonics.map(item => ({
      emoji:item.e, main:item.w.split('').join(' '), title:item.w, detail:item.zh,
      speak:item.w, tip:'把每个字母的声音连起来，再完整读一遍。'
    }));
  }
  if (gameId === 'en-reading'){
    return course.reading.map(item => ({
      emoji:item.ok.e, main:'', title:item.s, detail:item.zh,
      speak:item.s, tip:'先听整句，再找出句子里的关键词。'
    }));
  }
  return [];
}
function startEnglishLesson(gameId){
  const game = GAMES.english.find(item => item.id === gameId);
  const cards = englishLessonCards(gameId);
  if (!game || !cards.length){
    startGame('english', gameId);
    return;
  }
  const middle = Math.floor(cards.length / 2);
  const guided = cards.length > 3 ? [cards[1], cards[middle]] : cards.slice(0, 2);
  EL.gameId = gameId;
  EL.cards = cards;
  EL.played = [];
  EL.phase = 'learn';
  EL.guided = guided;
  EL.index = 0;
  EL.options = [];
  EL.feedback = '';
  EL.locked = false;
  EL.token++;
  renderEnglishLesson();
  showScreen('english-lesson');
}
function playEnglishLessonCard(index){
  const card = EL.cards[index];
  if (!card) return;
  if (!EL.played.includes(index)) EL.played.push(index);
  speak(card.speak, 'en-US');
  renderEnglishLesson();
}
function beginEnglishGuided(){
  if (EL.played.length < Math.min(3, EL.cards.length)) return;
  const playedCards = EL.played.map(index => EL.cards[index]).filter(Boolean);
  const pool = playedCards.length >= 2 ? playedCards : EL.cards;
  EL.guided = shuffle(pool).slice(0, Math.min(2, pool.length));
  EL.phase = 'guided';
  EL.index = 0;
  EL.feedback = '';
  EL.locked = false;
  prepareEnglishGuidedQuestion();
  renderEnglishLesson();
}
function prepareEnglishGuidedQuestion(){
  const card = EL.guided[EL.index];
  const others = EL.cards.filter(item => item !== card && item.title !== card.title).slice().sort(() => Math.random() - .5).slice(0, 2);
  EL.options = shuffle([{card, ok:true}, ...others.map(item => ({card:item, ok:false}))]);
  EL.feedback = '';
  EL.locked = false;
}
function replayEnglishGuidedCard(){
  const target = EL.guided[EL.index];
  if (target) speak(target.speak, 'en-US');
}
function answerEnglishGuided(index){
  const choice = EL.options[index];
  const target = EL.guided[EL.index];
  if (!choice || !target || EL.locked) return;
  if (!choice.ok){
    EL.feedback = '再听一听：'+target.title+'。不扣星星，慢慢来。';
    speak(target.speak, 'en-US');
    renderEnglishLesson();
    return;
  }
  sfx('correct');
  EL.locked = true;
  EL.feedback = '答对啦！跟读一遍：'+target.title;
  speak(target.speak, 'en-US');
  renderEnglishLesson();
  const token = EL.token;
  setTimeout(() => {
    if (token !== EL.token || EL.phase !== 'guided') return;
    if (EL.index + 1 < EL.guided.length){
      EL.index++;
      prepareEnglishGuidedQuestion();
    } else {
      EL.phase = 'ready';
    }
    renderEnglishLesson();
  }, 1100);
}
function renderEnglishLesson(){
  if (typeof document !== 'undefined' && document.activeElement && typeof document.activeElement.blur === 'function'){
    document.activeElement.blur();
  }
  const game = GAMES.english.find(item => item.id === EL.gameId);
  if (!game){
    $('#englishLessonBody').innerHTML = '<div class="card">微课内容暂时不可用。</div>';
    return;
  }
  $('#englishLessonTitle').textContent = game.icon+' '+game.name+' · 先学后练';
  const labels = {learn:'① 学一学', guided:'② 带一带', ready:'③ 去闯关'};
  let html = '<div class="english-micro-steps">'
    + ['learn','guided','ready'].map(phase => '<span class="'+(EL.phase === phase ? 'active' : '')+'">'+labels[phase]+'</span>').join('')
    + '</div>';
  if (EL.phase === 'learn'){
    const need = Math.min(3, EL.cards.length);
    const families = (EL.gameId === 'en-phonics' && window.ENGLISH_COURSE && Array.isArray(window.ENGLISH_COURSE.wordFamilies))
      ? window.ENGLISH_COURSE.wordFamilies : [];
    const familiesHtml = families.length
      ? '<div class="word-family-strip"><div class="wf-head"><b>🚂 词族滚雪球（点单词听押韵）</b><small>先听同一结尾的词，再拼读会轻松很多！</small></div>'
        + '<div class="wf-grid">' + families.map(f =>
          '<div class="wf-card"><div class="wf-title"><b>'+escapeText(f.id)+'</b><span>'+escapeText(f.sound)+'</span></div>'
          + '<div class="wf-words">' + f.words.map(w => {
            const stem = f.id.slice(1);
            const onset = w.endsWith(stem) ? w.slice(0, w.length - stem.length) : w;
            const rime = w.endsWith(stem) ? stem : '';
            return '<button type="button" class="wf-word-btn" onclick="speak(\''+w+'\',\'en-US\')">'
              + escapeText(onset) + (rime ? '<strong>'+escapeText(rime)+'</strong>' : '') + '</button>';
          }).join('') + '</div><small class="wf-tip">'+escapeText(f.tip)+'</small></div>'
        ).join('') + '</div></div>'
      : '';
    html += '<section class="english-micro-panel"><div class="english-micro-intro"><h2>先听一听、读一读</h2>'
      + '<p>点卡片听标准发音，并跟着读两遍。至少听 '+need+' 张卡片，再进入带练。</p></div>'
      + familiesHtml
      + '<div class="english-card-grid">'+EL.cards.map((card, index) =>
        '<button class="english-micro-card'+(EL.played.includes(index) ? ' played' : '')+'" onclick="playEnglishLessonCard('+index+')">'
        + '<span class="em-emoji">'+card.emoji+'</span>'
        + (card.main ? '<b class="em-main">'+escapeText(card.main)+'</b>' : '')
        + '<span class="em-title">'+escapeText(card.title)+'</span>'
        + '<small>'+escapeText(card.detail)+'</small>'
        + '<span class="em-tip">'+escapeText(card.tip)+'</span></button>').join('')+'</div>'
      + '<div class="english-micro-actions"><span>已听 '+EL.played.length+'/'+EL.cards.length+' 张</span>'
      + '<button class="les-btn primary" onclick="beginEnglishGuided()"'+(EL.played.length < need ? ' disabled' : '')+'>我学完了，带我练一练 →</button></div></section>';
  } else if (EL.phase === 'guided'){
    const target = EL.guided[EL.index];
    html += '<section class="english-micro-panel guided"><div class="english-micro-intro"><h2>带一带 · 第 '+(EL.index+1)+'/'+EL.guided.length+' 题</h2>'
      + '<p>这一轮不扣星星。听一听，再从下面选出刚才学过的内容。</p></div>'
      + '<div class="english-guided-card"><span>'+target.emoji+'</span><p>'+escapeText(target.detail)+'</p>'
      + '<button type="button" class="les-btn" onclick="replayEnglishGuidedCard()">🔊 再听一遍</button></div>'
      + '<div class="english-guided-options">'+EL.options.map((option, index) =>
        '<button class="eng-guided-option'+(option.ok && EL.locked ? ' correct' : '')+'" onclick="answerEnglishGuided('+index+')"'+(EL.locked?' disabled':'')+'>'+escapeText(option.card.title)+'</button>').join('')+'</div>'
      + (EL.feedback ? '<p class="english-guided-feedback" role="status">'+escapeText(EL.feedback)+'</p>' : '')+'</section>';
  } else {
    html += '<section class="english-micro-panel ready"><span class="ready-emoji">🎉</span>'
      + '<h2>准备好了，去闯关！</h2><p>刚才已经听过并跟读了 '+EL.cards.length+' 张卡片，还完成了 2 次带练。'
      + '接下来独立答题，答对可以收集星星。</p>'
      + '<div class="english-micro-actions"><button class="les-btn" onclick="startEnglishLesson(\''+EL.gameId+'\')">↺ 再学一遍</button>'
      + '<button class="les-btn primary" onclick="startGame(\'english\',\''+EL.gameId+'\')">开始独立闯关 →</button></div></section>';
  }
  $('#englishLessonBody').innerHTML = html;
}
function openGame(sid, gid){
  const englishGame = sid === 'english' && GAMES.english.find(item => item.id === gid);
  if (englishGame && window.ENGLISH_COURSE && englishLessonCards(gid).length){
    startEnglishLesson(gid);
    return;
  }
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
  const cardInner = g => '<span class="g-icon">'+appIconSvg(gameIconName(g.id,sid))+'</span>'
    + '<span class="g-name">'+g.name+'</span>'
    + '<span class="g-sub">'+g.sub+'</span>'
    + levelDots(g.id)
    + '<span class="g-stars">'+appIconSvg('star')+' '+gameStars(g.id)+' · 第'+levelOf(g.id)+'关</span>';
  if (sid === 'english' && window.ENGLISH_COURSE){
    const course = window.ENGLISH_COURSE;
    $('#gameGrid').innerHTML = '<div class="english-roadmap">'
      + '<section class="english-course-guide"><h3>给零基础孩子的 12 周路线</h3>'
      + '<p>每次 8–10 分钟：先听懂，再跟读；不要求默写，不考语法术语。</p>'
      + '<div class="english-routine">'+course.dailyRoutine.map((step, i) =>
        '<span><b>'+(i+1)+'</b>'+step.title+'<small>'+step.detail+'</small></span>').join('')+'</div></section>'
      + course.stages.map(stage => {
        const games = GAMES.english.filter(game => game.stage === stage.id);
        return '<section class="english-stage"><div class="english-stage-head">'
          + '<span class="english-stage-icon">'+stage.icon+'</span><div><small>'+stage.weeks+'</small>'
          + '<h3>'+stage.title+'</h3><p><b>目标：</b>'+stage.goal+'</p><p>'+stage.detail+'</p></div></div>'
          + '<div class="english-stage-games">'+games.map(game =>
            '<button class="game-card english-game-card" onclick="openGame(\'english\',\''+game.id+'\')">'
            + '<span class="g-icon">'+game.icon+'</span><span class="g-name">'+game.name+'</span>'
            + '<span class="g-sub">先学后练 · '+game.sub+'</span>'+levelDots(game.id)
            + '<span class="g-stars">'+appIconSvg('star')+' '+gameStars(game.id)+' · 第'+levelOf(game.id)+'关</span></button>'
          ).join('')+'</div>'
          +(stage.id === 'phonics' && Array.isArray(course.wordFamilies) && course.wordFamilies.length ? '<div class="wf-roadmap-bar"><b>词族预览：</b>'+course.wordFamilies.map(f => '<span class="wf-chip">'+escapeText(f.id)+'（'+escapeText(f.words.slice(0,3).join('/'))+'）</span>').join('')+'</div>' : '')
          +'</section>';
      }).join('')+'</div>';
    updateHUD();
    return;
  }
  $('#gameGrid').innerHTML = GAMES[sid].map((g, i) => {
    const unlocked = isUnlocked(sid, i);
    const inner = cardInner(g);
    if (!unlocked){
      const prev = GAMES[sid][i-1];
      return '<button class="game-card locked" onclick="toast(\'先在《'+prev.name+'》收集 5 颗星星就能解锁啦\')">'
        + '<span class="lock-badge">🔒</span>' + inner + '</button>';
    }
    return '<button class="game-card" onclick="openGame(\''+sid+'\',\''+g.id+'\')">' + inner + '</button>';
  }).join('');
  updateHUD();
}
let gameRoundStats = {correct:0, wrong:0, startedAt:0, wrongLabels:[]};
function resetRoundStats(){
  gameRoundStats = {correct:0, wrong:0, startedAt:Date.now(), wrongLabels:[]};
}
function recordRoundResult(ok, label){
  if (!gameRoundStats.startedAt) gameRoundStats.startedAt = Date.now();
  if (ok){
    gameRoundStats.correct++;
  } else {
    gameRoundStats.wrong++;
    if (label && gameRoundStats.wrongLabels.length < 6){
      gameRoundStats.wrongLabels.push(String(label).slice(0, 32));
    }
  }
}
function formatDurationZh(ms){
  const sec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? (m + ' 分 ' + s + ' 秒') : (s + ' 秒');
}
function showRoundSummary(){
  const overlay = $('#roundSummaryOverlay');
  if (!overlay){ renderQuestion(); return; }
  const total = GAME_ROUND_QUESTION_COUNT;
  const okCount = Math.min(total, gameRoundStats.correct);
  const wrongCount = Math.max(0, total - okCount);
  const rate = Math.round(okCount / total * 100);
  const emoji = rate === 100 ? '🏆' : (rate >= 70 ? '🎉' : '🌱');
  $('#roundSummaryEmoji').textContent = emoji;
  $('#roundSummaryTitle').textContent = rate === 100
    ? '太厉害啦，10 题全对！'
    : (rate >= 70 ? '10 题一组完成得真棒！' : '10 题一组完成啦，继续加油！');
  $('#roundSummaryStats').innerHTML =
    '<div class="rs-stat"><b>'+okCount+'/'+total+'</b><small>答对题数</small></div>'
    + '<div class="rs-stat"><b>'+wrongCount+' 题</b><small>答错题数</small></div>'
    + '<div class="rs-stat"><b>'+rate+'%</b><small>正确率</small></div>';
  const wrongBox = $('#roundSummaryWrong');
  if (wrongBox){
    if (wrongCount > 0){
      wrongBox.hidden = false;
      const labels = gameRoundStats.wrongLabels.length
        ? '<ul>'+gameRoundStats.wrongLabels.map(t => '<li>'+escapeText(t)+'</li>').join('')+'</ul>'
        : '';
      wrongBox.innerHTML = '<b>本轮答错 '+wrongCount+' 题（已自动收入错题本）：</b>'+labels;
    } else {
      wrongBox.hidden = true;
      wrongBox.innerHTML = '';
    }
  }
  overlay.hidden = false;
  if (typeof sfx === 'function') sfx('unlock');
  if (typeof burst === 'function') burst(rate >= 70 ? 22 : 10);
}
function closeRoundSummary(action){
  const overlay = $('#roundSummaryOverlay');
  if (overlay) overlay.hidden = true;
  if (action === 'again'){
    gameRoundAnswered = 0;
    resetRoundStats();
    renderQuestion();
  } else if (action === 'review'){
    openReview();
  } else {
    gameRoundAnswered = 0;
    resetRoundStats();
    renderSubject(CUR.subject);
    showScreen('subject');
  }
}
function startGame(sid, gid){
  reviewSession = null;
  reviewBatch = null;
  gameRoundAnswered = 0;
  resetRoundStats();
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
let questionRenderId = 0;
let masteryAttempt = null;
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
function showCharacterWordExamples(character, onContinue){
  const isCurrentCharacter = Array.isArray(CHAR_BANK) && CHAR_BANK.some(entry => entry.c === character);
  const extraInfo = typeof lookupHanziInfo === 'function' ? lookupHanziInfo(character) : null;
  const examples = isCurrentCharacter && window.HANZI_WORDS && Array.isArray(window.HANZI_WORDS[character])
    ? window.HANZI_WORDS[character]
    : (extraInfo && Array.isArray(extraInfo.words) ? extraInfo.words : []);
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
  next.textContent = reviewSession ? '返回复习本' : ((typeof customHanziQueue !== 'undefined' && customHanziQueue && customHanziQueue.index + 1 >= customHanziQueue.chars.length) ? '完成本周生字包 🎉' : '继续认下一个字 ➜');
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
  const answer = question.clockTask
    ? question.clockTask.targetLabel
    : (correct ? (correct.label || correct.name || '') : '');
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
    if (typeof masteryAttempt !== 'undefined' && masteryAttempt) masteryAttempt.usedHint = true;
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
function showWrongReviewPanel(box, question, gameId, onContinue, isRoundEnd){
  if (box.querySelector('.wrong-review-panel')) return;
  const panel = document.createElement('section');
  panel.className = 'wrong-review-panel';
  panel.setAttribute('aria-live', 'polite');
  const title = document.createElement('strong');
  title.textContent = '💡 看看错在哪儿';
  const list = document.createElement('ol');
  list.className = 'wrong-review-steps';
  const steps = getQuestionHintSteps(question, gameId);
  steps.forEach((stepText, idx) => {
    const li = document.createElement('li');
    if (idx === steps.length - 1) li.className = 'wrong-review-answer';
    li.textContent = stepText;
    list.appendChild(li);
  });
  const next = document.createElement('button');
  next.type = 'button';
  next.className = 'les-btn primary wrong-review-next';
  next.textContent = isRoundEnd ? '我看懂了，看本轮成绩 🎉' : '我看懂了，下一题 →';
  next.onclick = () => {
    next.disabled = true;
    onContinue();
  };
  panel.append(title, list, next);
  box.appendChild(panel);
  if (typeof panel.scrollIntoView === 'function'){
    panel.scrollIntoView({behavior:'smooth', block:'nearest'});
  }
}
function renderQuestion(savedQuestion){
  if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
  if (typeof stopSpeech === 'function') stopSpeech();
  const renderId = ++questionRenderId;
  if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
  if (questionFeedbackTimer){ clearTimeout(questionFeedbackTimer); questionFeedbackTimer = null; }
  const g = reviewGame(CUR.subject, CUR.game);
  const generatedQuestion = savedQuestion || nextFreshQuestion(g, CUR.subject, CUR.game);
  const q = savedQuestion ? savedQuestion : applyQuestionDifficulty(generatedQuestion, CUR.game);
  const noMathVoice = CUR.subject === 'math';
  const noClockVoice = CUR.game === 'clock' || !!q.clockTask;
  const noQuestionVoice = noMathVoice || noClockVoice;
  currentQ = q;
  masteryAttempt = {
    skillId:masterySkillFor(CUR.subject, CUR.game, q),
    recorded:false,
    usedHint:false,
    startedAt:Date.now()
  };
  const box = $('#q-box');
  let html = '<div class="prompt">'
    + (q.speech && !noQuestionVoice ? '<button type="button" class="speak-btn" id="sp-btn" aria-label="播放题目">'+appIconSvg('sound')+'</button><button type="button" class="speak-btn slow-btn" id="sp-slow-btn" aria-label="慢速播放">🐢</button>' : '')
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
  if (q.parentJudgment && !reviewSession && !(typeof customHanziQueue !== 'undefined' && customHanziQueue) && CHAR_BANK_BY_LEVEL[2].length){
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
  if (q.clockTask && window.ClockPractice){
    html += '<div class="display clock-task-display">'+window.ClockPractice.markup(q.clockTask.initialMinutes)+'</div>';
  } else if (questionDisplay){
    html += '<div class="display">'+(reviewSession ? safeQuestionDisplay(questionDisplay, {allowClock:true}) : questionDisplay)+'</div>';
  }
  if (q.keypad){
    html += '<div class="keypad'+(q.options.length > 15 ? ' wide' : '')+'">'
      + q.options.map((o,i)=>'<button class="opt" data-i="'+i+'">'+escapeText(o.label)+'</button>').join('')
      + '</div>';
  } else if (q.parentJudgment){
    const isCustomPack = typeof customHanziQueue !== 'undefined' && !!customHanziQueue;
    if (isCustomPack && q.knownChar && typeof lookupHanziInfo === 'function'){
      const chInfo = lookupHanziInfo(q.knownChar);
      html += '<div class="custom-hanzi-tools">'
        + '<span class="custom-hanzi-py">'+escapeText(chInfo.py || '点喇叭听读音')+'</span>'
        + '<button type="button" class="les-btn" id="customHanziSpeak">🔊 听读音</button>'
        + '<button type="button" class="les-btn" id="customHanziSlow">🐢 慢读</button>'
        + '<button type="button" class="les-btn" id="customHanziTraceToggle">✍️ 田字格描一描</button>'
        + '</div>'
        + '<div class="hanzi-trace-panel" id="hanziTracePanel" hidden>'
        + '<p class="hanzi-trace-tip">用手指或触控笔描一描“'+escapeText(q.knownChar)+'”，感受字形结构。</p>'
        + '<div class="hanzi-trace-stage"><canvas id="hanziTraceCanvas" width="260" height="260" aria-label="生字描红田字格"></canvas></div>'
        + '<div class="hanzi-trace-toolbar">'
        + '<button type="button" class="trace-tool-btn active" data-trace-color="#2f2a25">墨黑</button>'
        + '<button type="button" class="trace-tool-btn" data-trace-color="#c94b3b">朱红</button>'
        + '<button type="button" class="trace-tool-btn" data-trace-color="#2e6fb5">靛蓝</button>'
        + '<button type="button" class="trace-tool-btn" id="traceWidthBtn">笔粗：中</button>'
        + '<button type="button" class="trace-tool-btn" id="traceUndoBtn">↶ 撤销一笔</button>'
        + '<button type="button" class="trace-tool-btn" id="traceClearBtn">🧹 清空</button>'
        + '</div></div>';
    }
    html += '<div class="recognition-actions">'
      + '<button class="recognition-action known" data-recognized="true">认识</button>'
      + '<button class="recognition-action unknown" data-recognized="false">还不认识</button>'
      + '</div>';
  } else {
    html += '<div class="options">'
      + q.options.map((o,i)=>'<button class="opt'+(q.clockTask ? ' clock-submit-opt' : '')+'" data-i="'+i+'">'
        + (o.emoji ? '<span class="opt-emoji">'+escapeText(o.emoji)+'</span>' : '')
        + (o.label ? escapeText(o.label) : '&nbsp;') + '</button>').join('')
      + '</div>';
  }
  html += '<div class="question-feedback" id="questionFeedback" role="status" aria-live="polite" hidden></div>';
  box.innerHTML = html;
  const optionSpeechLang = q.optSpeechLang || q.speechLang || 'zh-CN';
  if (q.optSpeech && !noQuestionVoice && typeof prefetchSpeech === 'function'){
    const correctOption = q.options.find(option => option.ok);
    if (correctOption) prefetchSpeech(q.optSpeech(correctOption), optionSpeechLang);
  }
  const clockControl = q.clockTask && window.ClockPractice
    ? window.ClockPractice.bind(box.querySelector('[data-clock-practice]'), q.clockTask.initialMinutes)
    : null;
  box.querySelectorAll('[data-hanzi-level]').forEach(button => {
    button.onclick = () => setHanziLevel(Number(button.dataset.hanziLevel));
  });
  if (q.parentJudgment){
    const customSpeak = $('#customHanziSpeak');
    if (customSpeak) customSpeak.onclick = () => speak(q.knownChar, 'zh-CN');
    const customSlow = $('#customHanziSlow');
    if (customSlow) customSlow.onclick = () => speak(q.knownChar, 'zh-CN', {rate:0.7});
    const customTraceToggle = $('#customHanziTraceToggle');
    const customTracePanel = $('#hanziTracePanel');
    if (customTraceToggle && customTracePanel && typeof initHanziTracer === 'function'){
      let ready = false;
      customTraceToggle.onclick = () => {
        customTracePanel.hidden = !customTracePanel.hidden;
        customTraceToggle.textContent = customTracePanel.hidden ? '✍️ 田字格描一描' : '收起描红板';
        if (!customTracePanel.hidden && !ready){
          ready = true;
          initHanziTracer($('#hanziTraceCanvas'), q.knownChar);
        }
      };
    }
    box.querySelectorAll('.recognition-action').forEach(button => {
      button.onclick = () => {
        const recognized = button.dataset.recognized === 'true';
        track(CUR.game, recognized, false);
        if (masteryAttempt && masteryAttempt.skillId && !masteryAttempt.recorded){
          masteryAttempt.recorded = true;
          recordMasteryEvidence(CUR.subject, CUR.game, q, {
            correct:recognized, firstTry:true, hintUsed:false,
            elapsedMs:Date.now() - masteryAttempt.startedAt
          });
        }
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
        if (!reviewSession && !(typeof customHanziQueue !== 'undefined' && customHanziQueue)){
          if (typeof recordRoundResult === 'function') recordRoundResult(recognized, '汉字：'+q.knownChar);
          gameRoundAnswered++;
        }
        showCharacterWordExamples(q.knownChar, () => {
          if (reviewSession){
            finishReview(recognized);
          } else if (typeof customHanziQueue !== 'undefined' && customHanziQueue){
            customHanziQueue.index++;
            if (customHanziQueue.index >= customHanziQueue.chars.length){
              customHanziQueue = null;
              toast('🎉 本周生字包全部认完啦！不认识的字已收入复习本');
              openParentCenter();
            } else {
              renderQuestion(makeHanziReviewQuestion(customHanziQueue.chars[customHanziQueue.index]));
            }
          } else if (gameRoundAnswered >= GAME_ROUND_QUESTION_COUNT && typeof showRoundSummary === 'function'){
            showRoundSummary();
          } else {
            renderQuestion();
          }
        });
      };
    });
  }
  box.querySelectorAll('.story-fruit.take-away').forEach(item => {
    item.addEventListener('animationend', () => item.remove(), {once:true});
  });
  const sp = $('#sp-btn');
  if (sp) sp.onclick = () => speak(q.speech, q.speechLang);
  const spSlow = $('#sp-slow-btn');
  if (spSlow) spSlow.onclick = () => speak(q.speech, q.speechLang, {rate:0.7});
  const replay = reviewSession && box.querySelector('.display .speak-btn');
  if (replay && q.autoSpeech && !noQuestionVoice) replay.onclick = () => speak(q.autoSpeech, q.autoSpeechLang);
  if (q.autoSpeech && !noQuestionVoice) setTimeout(() => speak(q.autoSpeech, q.autoSpeechLang), 350);
  let questionLocked = false;
  box.querySelectorAll('.opt').forEach(btn => {
    if (q.optSpeech && !noQuestionVoice && typeof prefetchSpeech === 'function' && btn.addEventListener){
      const warmOptionSpeech = () => {
        const option = q.options[+btn.dataset.i];
        if (option) prefetchSpeech(q.optSpeech(option), optionSpeechLang);
      };
      btn.addEventListener('pointerenter', warmOptionSpeech, {once:true});
      btn.addEventListener('focus', warmOptionSpeech, {once:true});
    }
    btn.onclick = event => {
      if (questionLocked) return;
      if (event && event.detail > 0 && typeof btn.blur === 'function') btn.blur();
      const selectedOption = q.options[+btn.dataset.i];
      if (q.clockTask && clockControl && clockControl.stopAnimation) clockControl.stopAnimation(true);
      const o = q.clockTask
        ? {
          ...selectedOption,
          label:clockControl ? clockControl.getLabel() : '',
          ok:!!clockControl && clockControl.getMinutes() === q.clockTask.targetMinutes
        }
        : selectedOption;
      const progress = track(CUR.game.startsWith('lesson-') ? 'lesson' : CUR.game, !!o.ok);
      const difficultyNote = difficultyChangeMessage(progress);
      if (masteryAttempt && masteryAttempt.skillId){
        if (!masteryAttempt.recorded){
          masteryAttempt.recorded = true;
          recordMasteryEvidence(CUR.subject, CUR.game, q, {
            correct:!!o.ok, firstTry:true, hintUsed:masteryAttempt.usedHint,
            elapsedMs:Date.now() - masteryAttempt.startedAt
          });
        } else if (o.ok){
          recordMasteryEvidence(CUR.subject, CUR.game, q, {
            correct:true, firstTry:false, hintUsed:masteryAttempt.usedHint,
            elapsedMs:0
          });
        }
      }
      if (o.ok){
        questionLocked = true;
        if (q.knownChar) markCharacterKnown(q.knownChar);
        btn.classList.add('correct');
        box.querySelectorAll('.opt').forEach(b => b.disabled = true);
        box.querySelectorAll('[data-clock-action]').forEach(b => b.disabled = true);
        if (clockControl && clockControl.setDisabled) clockControl.setDisabled(true);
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
        const optionSpeech = noQuestionVoice ? '' : (q.optSpeech ? q.optSpeech(o) : o.reviewSpeech);
        if (q.showWordAfter){
          const d = document.createElement('div');
          d.style.cssText = 'font-size:26px;font-weight:800;color:#2ea44f;margin-top:12px;';
          d.textContent = o.name || '';
          box.appendChild(d);
          if (q.afterDetail){
            const sub = document.createElement('div');
            sub.style.cssText = 'font-size:16px;font-weight:700;color:#6f665e;margin-top:4px;';
            sub.textContent = q.afterDetail;
            box.appendChild(sub);
          }
        }
        const advanceAfterSpeech = () => {
          if (renderId !== questionRenderId || currentQ !== q) return;
          if (!reviewSession){
            if (typeof recordRoundResult === 'function') recordRoundResult(true, q.prompt);
            gameRoundAnswered = Math.min(GAME_ROUND_QUESTION_COUNT, gameRoundAnswered + 1);
          }
          if (reviewSession){
            finishReview(true);
          } else if (gameRoundAnswered >= GAME_ROUND_QUESTION_COUNT && typeof showRoundSummary === 'function'){
            nextTimer = setTimeout(() => {
              nextTimer = null;
              if (renderId === questionRenderId) showRoundSummary();
            }, optionSpeech ? 450 : (q.clockTask ? 1250 : 700));
          } else {
            nextTimer = setTimeout(() => {
              nextTimer = null;
              if (renderId === questionRenderId) renderQuestion();
            }, optionSpeech ? 450 : (q.clockTask ? 1250 : 700));
          }
        };
        if (optionSpeech){
          Promise.resolve(speak(optionSpeech, optionSpeechLang)).then(advanceAfterSpeech);
        } else {
          advanceAfterSpeech();
        }
      } else {
        recordReviewMistake();
        const oneShot = !reviewSession && !(typeof customHanziQueue !== 'undefined' && customHanziQueue);
        if (oneShot){
          questionLocked = true;
          if (typeof recordRoundResult === 'function') recordRoundResult(false, q.prompt);
          gameRoundAnswered = Math.min(GAME_ROUND_QUESTION_COUNT, gameRoundAnswered + 1);
        }
        recordWrong(CUR.subject, CUR.game, q, [o.emoji, o.label || o.name].filter(Boolean).join(' '));
        const starLost = loseStar(CUR.game);
        if (!q.clockTask){ btn.classList.add('wrong'); btn.disabled = true; }
        const correctIndex = q.options.findIndex(option => option.ok);
        const correctOption = correctIndex >= 0 ? q.options[correctIndex] : null;
        const correctButton = correctIndex >= 0 ? box.querySelector('.opt[data-i="'+correctIndex+'"]') : null;
        if (correctButton && !q.clockTask) correctButton.classList.add('answer-reveal');
        const correctLabel = q.clockTask
          ? q.clockTask.targetLabel
          : (correctOption && (correctOption.label || correctOption.name));
        const wrongNote = q.clockTask
          ? [
            difficultyNote,
            starLost ? '扣除 1 颗星星' : null,
            '还没拨对：你拨到的是 '+(clockControl ? clockControl.getLabel() : '' ),
            '正确答案是 '+correctLabel
          ].filter(Boolean).join(' · ')
          : [
            difficultyNote,
            starLost ? '答错了，扣除 1 颗星星' : null,
            correctLabel ? '正确答案：'+correctLabel : null
          ].filter(Boolean).join(' · ');
        showFeedback(false, wrongNote, 0);
        const card = $('#gameCard');
        card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
        if (oneShot){
          box.querySelectorAll('.opt').forEach(b => b.disabled = true);
          box.querySelectorAll('[data-clock-action]').forEach(b => b.disabled = true);
          if (clockControl && clockControl.setDisabled) clockControl.setDisabled(true);
          if (nextTimer){ clearTimeout(nextTimer); nextTimer = null; }
          const isRoundEnd = gameRoundAnswered >= GAME_ROUND_QUESTION_COUNT && typeof showRoundSummary === 'function';
          showWrongReviewPanel(box, q, CUR.game, () => {
            if (renderId !== questionRenderId || currentQ !== q) return;
            if (isRoundEnd) showRoundSummary();
            else renderQuestion();
          }, isRoundEnd);
        } else {
          showQuestionHints(box, q, CUR.game);
        }
      }
    };
  });
}
function showFeedback(ok, note, duration){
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
    requestAnimationFrame(() => {
      inline.classList.add('show');
      if (typeof inline.scrollIntoView === 'function'){
        inline.scrollIntoView({block:'nearest', behavior:'smooth'});
      }
    });
    const hideAfter = duration === undefined ? (ok ? 1200 : 1600) : duration;
    if (hideAfter > 0){
      questionFeedbackTimer = setTimeout(() => {
        inline.classList.remove('show');
        inline.hidden = true;
        questionFeedbackTimer = null;
      }, hideAfter);
    }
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
  ['拼音：单韵母+声母', '10以内加减复习', '字母 A–M · 听音跟读', '五感小侦探'],
  ['拼音：声母+两拼', '11–20与数的分解', '字母 N–Z · 大小写配对', '生物与非生物'],
  ['拼音：整体认读', '20以内加法（不进位）', '颜色与数字 · 看图听词', '种豆观察'],
  ['易混字复习', '凑十法', '动物朋友 · 看图听词', '植物生长'],
  ['读句子与反义词', '20以内加法综合', '食物与用品 · 看图听词', '动物的家'],
  ['短句阅读 ①', '20以内减法', '看图认词 · 听音复述', '动物保护色'],
  ['短句阅读 ②', '破十法', '问候与道谢 · 生活短句', '天气与四季'],
  ['短文阅读 ①', '加减混合', '介绍自己 · 生活短句', '水的三态'],
  ['短文阅读 ②', '空间方位', '短元音 a/e · 拼读小火车', '沉与浮'],
  ['看图说话 ①', '规律推理', '短元音 i/o/u · 拼读小火车', '影子游戏'],
  ['看图说话 ②+书写', '认识钟表', '听句选图 · 极短句', '身体小秘密'],
  ['综合展示', '综合闯关', '英语启蒙综合展示', '小小科学家发布会']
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
  const practicedSkills = Object.keys(MASTERY_SKILLS).filter(id => {
    const record = mastery[id];
    return record && Number(record.firstAttempts) > 0;
  });
  const masteryHtml = practicedSkills.length
    ? '<div class="mastery-map">' + SUBJECT_META.map(subject => {
      const ids = practicedSkills.filter(id => MASTERY_SKILLS[id].subject === subject.id);
      if (!ids.length) return '';
      return '<section class="mastery-subject"><h3>'+subject.icon+' '+subject.name+'</h3><div class="mastery-skill-list">'
        + ids.sort((a, b) => masteryMetrics(mastery[a]).score - masteryMetrics(mastery[b]).score).map(id => {
          const meta = MASTERY_SKILLS[id];
          const metrics = masteryMetrics(mastery[id]);
          const record = mastery[id];
          return '<article class="mastery-skill level-'+metrics.level+'">'
            + '<div class="mastery-skill-head"><b>'+escapeText(meta.label)+'</b><span>'+metrics.label+' · '+metrics.score+'%</span></div>'
            + '<div class="mastery-bar" role="progressbar" aria-label="'+escapeText(meta.label)+'掌握度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+metrics.score+'"><i style="width:'+metrics.score+'%"></i></div>'
            + '<small>首次正确 '+metrics.firstCorrect+'/'+metrics.firstAttempts+' · 提示 '+metrics.hintUses+' 次 · 保持 '+metrics.correctDays+' 天'
            + (record.nextReviewDate ? ' · 下次巩固 '+escapeText(record.nextReviewDate) : '')+'</small></article>';
        }).join('') + '</div></section>';
    }).join('') + '</div>'
    : '<div class="card mastery-empty">完成几道题后，这里会显示每个知识点的首次正确率、提示使用和隔日保持情况。</div>';
  const masteryTarget = $('#masteryReport');
  if (masteryTarget) masteryTarget.innerHTML = masteryHtml;
  $('#reportBody').innerHTML = html;
  $('#repStars').textContent = totalStars();
  $('#repAnswered').textContent = ta;
  $('#repRate').textContent = ta ? Math.round(tc/ta*100)+'%' : '—';
  const weakSkills = practicedSkills.map(id => ({meta:MASTERY_SKILLS[id], metrics:masteryMetrics(mastery[id])}))
    .filter(item => item.metrics.level < 3 || item.metrics.score < 78)
    .sort((a, b) => a.metrics.score - b.metrics.score);
  $('#repWeak').textContent = weakSkills.length
    ? '优先巩固：' + weakSkills.slice(0, 3).map(item => item.meta.label + '（掌握度 ' + item.metrics.score + '%）').join('、')
    : (weak.length
      ? '建议多练：' + weak.map(w => '《'+w.name+'》('+w.rate+'%)').join('、')
      : '暂无明显薄弱点，继续保持！');
  const digest = $('#reportWeeklyDigest');
  if (digest){
    const weekStart = weekStartStr(0);
    const weeklyStars = scoreSince(P.id, weekStart, '9999-12-31');
    const days = studyDaysThisWeek();
    const labsDone = extraArr('labs').length;
    const hanziLearned = extraArr('hanziLessonChars').length;
    const pyDone = extraArr('pinyinLessons').filter(id => !id.startsWith('special-')).length;
    const packLen = getCustomHanziPack().length;
    const streakInfo = computeStreakInfo();
    const printHead = '<div class="digest-print-head"><b>小小学习乐园 · '+escapeText(P.name)+' 的本周学习小报</b><span>生成日期：'+todayStr()+'</span></div>';
    digest.innerHTML = printHead
      + '<div class="weekly-digest-grid">'
      + '<div class="wd-item"><b>'+days+' 天</b><small>本周学习天数</small></div>'
      + '<div class="wd-item"><b>'+weeklyStars+' ⭐</b><small>本周获得星星</small></div>'
      + '<div class="wd-item"><b>'+labsDone+'/'+LABS.length+' 个</b><small>科学探究实验</small></div>'
      + '<div class="wd-item"><b>'+hanziLearned+' 字</b><small>主题课已学汉字</small></div>'
      + '<div class="wd-item"><b>'+pyDone+'/'+window.PINYIN_COURSE.length+' 课</b><small>拼音系统课</small></div>'
      + '<div class="wd-item"><b>'+streakInfo.streak+' 天</b><small>连续打卡'+(streakInfo.usedThisWeek ? '（本周已保护）' : '')+'</small></div>'
      + '<div class="wd-item"><b>'+packLen+' 字</b><small>本周生字包</small></div>'
      + '</div>';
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
$('#englishLessonBack').onclick = () => {
  EL.token++;
  stopSpeech();
  openSubject('english','home');
};
$('#gameBack').onclick = () => {
  if (reviewSession){ reviewBatch = null; renderReviews(); showScreen('review'); }
  else { renderSubject(CUR.subject); showScreen('subject'); }
};
$('#muteBtn').onclick = toggleMute;
$('#muteBtn').innerHTML = appIconSvg(muted ? 'mute' : 'sound');
$('#badgeOverlay').onclick = closeBadge;
$('#levelOverlay').onclick = closeLevel;
$('#shopCancel').onclick = closeShop;
$('#shopConfirm').onclick = confirmRedeem;
$('#shopOverlay').onclick = e => { if (e.target === $('#shopOverlay')) closeShop(); };
$('#gateInput').addEventListener('keydown', e => { if (e.key === 'Enter') confirmRedeem(); });
document.addEventListener('click', e => {
  if (e.target.closest('.subject-card,.game-card,.my-tool-card,.parent-center-card,.continue-learning-card,.hub-entry,.bottom-nav button,.back-btn,.picker-card,.cal-nav,.badge-modal .btn-ok')) sfx('click');
});
function initAppEnhancements(){
  applyNightMode();
  renderSlowSpeechBtn();
}
document.addEventListener('DOMContentLoaded', () => { initAppEnhancements(); boot(); });
