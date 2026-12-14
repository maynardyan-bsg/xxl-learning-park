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
    'studySessionMinutes','studyTodayMinutes','planTimeProgress'
  ].map(id => [id, {hidden:true,textContent:''}]));
  const FakeDate = class extends Date {
    static now(){ return currentNow; }
  };
  const context = vm.createContext({
    P:{id:'child'}, EXTRA:{}, studyClockState:state,
    STUDY_REMINDER_MS:15*60*1000, STUDY_BREAK_MS:5*60*1000, STUDY_IDLE_TIMEOUT_MS:2*60*1000,
    todayStr:() => '2026-12-14', document:{visibilityState:'visible'},
    window:{addEventListener(){}}, Date:FakeDate,
    $:selector => nodes.get(selector.slice(1)) || null,
    saveExtra(){}, toast(){}, clearInterval(){}, setInterval(){ return 1; }
  });
  vm.runInContext(source.slice(start, end), context);
  return {
    context, nodes,
    setNow(value){ currentNow = value; },
    run:code => vm.runInContext(code, context)
  };
}

test('reminds after 15 active minutes and pauses while hidden or idle', () => {
  const now = 1_000_000;
  const state = {
    date:'2026-12-14', dailyActiveMs:0, sessionMs:15*60*1000-1000,
    lastActivityAt:now, lastTickAt:now-1000, lastSavedAt:now,
    restingUntil:0, reminderVisible:false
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
    restingUntil:now+1000, reminderVisible:false
  };
  const app = setup(state, now+1500);
  app.run('advanceStudyClock(Date.now())');
  assert.equal(state.restingUntil, 0);
  assert.equal(state.sessionMs, 0);
  assert.equal(state.dailyActiveMs, 15*60*1000);
  assert.equal(app.nodes.get('studyBreakOverlay').hidden, true);
});
