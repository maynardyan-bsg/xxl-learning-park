const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('function persistStudyClock(){');
const end = source.indexOf('\nfunction knownCharacterCount', start);
assert.ok(start !== -1 && end !== -1);

function setup(state, now){
  let currentNow = now;
  const nodes = new Map([
    'studyBreakOverlay','studyBreakTitle','studyBreakMessage','studyBreakCountdown',
    'studyBreakStart','studyBreakLater','studyBreakContinue',
    'dailyLimitOverlay','dailyLimitQuestion','dailyLimitInput','dailyLimitStatus','dailyLimitConfirm',
    'studySessionMinutes','studyTodayMinutes','studyTodayLimitSuffix','planTimeProgress'
  ].map(id => [id, {hidden:true,textContent:'',value:'',onclick:null,addEventListener(){}}]));
  const FakeDate = class extends Date {
    static now(){ return currentNow; }
  };
  const context = vm.createContext({
    P:{id:'child'}, EXTRA:{}, studyClockState:state, studyClockInterval:null,
    studyClockEventsInstalled:false, dailyLimitGateAnswer:null,
    STUDY_REMINDER_MS:15*60*1000, STUDY_BREAK_MS:5*60*1000, STUDY_IDLE_TIMEOUT_MS:2*60*1000,
    STUDY_DAILY_LIMIT_MS:10*60*1000,
    todayStr:() => '2026-12-14', document:{visibilityState:'visible',addEventListener(){}},
    window:{addEventListener(){}}, Date:FakeDate,
    $:selector => nodes.get(selector.slice(1)) || null,
    saveExtra(){}, toast(){}, sfx(){}, clearInterval(){}, setInterval(){ return 1; }
  });
  vm.runInContext(source.slice(start, end), context);
  return {
    context, nodes,
    setNow(value){ currentNow = value; },
    run:code => vm.runInContext(code, context)
  };
}

test('reminds after 15 active minutes after the parent has unlocked the daily limit', () => {
  const now = 1_000_000;
  const state = {
    date:'2026-12-14', dailyActiveMs:0, sessionMs:15*60*1000-1000,
    lastActivityAt:now, lastTickAt:now-1000, lastSavedAt:now,
    restingUntil:0, reminderVisible:false, dailyLimitUnlocked:true
  };
  const app = setup(state, now);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.sessionMs, 15*60*1000);
  assert.equal(state.dailyActiveMs, 1000);
  assert.equal(state.reminderVisible, true);
  assert.equal(app.nodes.get('studyBreakOverlay').hidden, false);

  state.reminderVisible = false;
  state.sessionMs = 1000;
  state.lastTickAt = now;
  state.lastActivityAt = now - 121000;
  app.setNow(now+1000);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.sessionMs, 1000);
  app.context.document.visibilityState = 'hidden';
  state.lastActivityAt = now+1000;
  app.setNow(now+2000);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.sessionMs, 1000);
});

test('break countdown ends by resetting the continuous session', () => {
  const now = 2_000_000;
  const state = {
    date:'2026-12-14', dailyActiveMs:15*60*1000, sessionMs:15*60*1000,
    lastActivityAt:now, lastTickAt:now, lastSavedAt:now,
    restingUntil:now+1000, reminderVisible:false, dailyLimitUnlocked:true
  };
  const app = setup(state, now+1500);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.restingUntil, 0);
  assert.equal(state.sessionMs, 0);
  assert.equal(state.dailyActiveMs, 15*60*1000);
  assert.equal(app.nodes.get('studyBreakOverlay').hidden, true);
});

test('caps daily active time at 10 minutes and requires a parent calculation to unlock', () => {
  const now = 3_000_000;
  const dailyLimit = 10*60*1000;
  const state = {
    date:'2026-12-14', dailyActiveMs:dailyLimit-500, sessionMs:0,
    lastActivityAt:now, lastTickAt:now-1000, lastSavedAt:now,
    restingUntil:0, reminderVisible:false, dailyLimitUnlocked:false
  };
  const app = setup(state, now);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.dailyActiveMs, dailyLimit);
  assert.equal(state.sessionMs, 500);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, false);
  assert.equal(app.context.EXTRA.studyClock.dailyLimitUnlocked, false);

  app.nodes.get('dailyLimitInput').value = '0';
  assert.equal(app.run('unlockDailyUsageLimit()'), false);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, false);
  assert.match(app.nodes.get('dailyLimitStatus').textContent, /答案不对/);

  const [a,b] = app.nodes.get('dailyLimitQuestion').textContent.match(/\d+/g).map(Number);
  app.nodes.get('dailyLimitInput').value = String(a+b);
  assert.equal(app.run('unlockDailyUsageLimit()'), true);
  assert.equal(state.dailyLimitUnlocked, true);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, true);
  assert.equal(app.context.EXTRA.studyClock.dailyLimitUnlocked, true);
  app.run('startStudyTimer()');
  assert.equal(app.context.studyClockState.dailyLimitUnlocked, true);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, true);

  app.context.studyClockState.lastTickAt = now;
  app.context.studyClockState.lastActivityAt = now;
  app.setNow(now+1000);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(app.context.studyClockState.dailyActiveMs, dailyLimit+1000);
});

test('a new local day resets the limit and dismisses its lock screen', () => {
  const now = 4_000_000;
  const state = {
    date:'2026-12-13', dailyActiveMs:10*60*1000, sessionMs:10*60*1000,
    lastActivityAt:now, lastTickAt:now, lastSavedAt:now,
    restingUntil:0, reminderVisible:false, dailyLimitUnlocked:false
  };
  const app = setup(state, now);
  app.nodes.get('dailyLimitOverlay').hidden = false;
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.date, '2026-12-14');
  assert.equal(state.dailyActiveMs, 0);
  assert.equal(state.dailyLimitUnlocked, false);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, true);
});

test('restores a locked daily limit after the app is reopened', () => {
  const now = 5_000_000;
  const app = setup(null, now);
  app.context.EXTRA.studyClock = {
    date:'2026-12-14', dailyActiveMs:10*60*1000, dailyLimitUnlocked:false
  };
  app.run('startStudyTimer()');
  assert.equal(app.context.studyClockState.dailyActiveMs, 10*60*1000);
  assert.equal(app.context.studyClockState.dailyLimitUnlocked, false);
  assert.equal(app.nodes.get('dailyLimitOverlay').hidden, false);
  assert.match(app.nodes.get('dailyLimitQuestion').textContent, /家长确认/);
});
