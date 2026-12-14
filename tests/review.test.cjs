const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('/* ================= 错题与复习 ================= */');
const end = source.indexOf("\ndocument.querySelectorAll('[data-review-filter]')", start);
assert.ok(start !== -1 && end !== -1);

function setup(){
  const data = new Map();
  const notices = [];
  const localStorage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
  const context = vm.createContext({
    localStorage, console: {error(){}}, toast: message => notices.push(message),
    setTimeout: fn => fn(), GAMES: {}, SUBJECT_META: []
  });
  vm.runInContext("let reviewEntries = []; let P = {id:'one'}; function lsKey(key){ return P.id + '-' + key; }", context);
  vm.runInContext(source.slice(start, end), context);
  const run = code => vm.runInContext(code, context);
  return {data, notices, localStorage, run};
}

test('records wrong answers, deduplicates the same arithmetic question, and reopens mastered entries', () => {
  const {run, data} = setup();
  run(`const q = {
    prompt:'2 + 3 = ?', speech:'2加3等于几？', display:'<div>🍎🍎</div>',
    options:[{label:'4',ok:false},{label:'5',ok:true}]
  };
  recordWrong('math', 'add10', q, '4');
  reviewEntries[0].mastered = true;
  recordWrong('math', 'add10', {...q, display:'<div>🐱🐱</div>'}, '3');`);
  const entries = JSON.parse(data.get('one-reviews'));
  assert.equal(entries.length, 1);
  assert.equal(entries[0].wrongCount, 2);
  assert.equal(entries[0].wrongAnswer, '3');
  assert.equal(entries[0].mastered, false);
  assert.ok(!Number.isNaN(Date.parse(entries[0].lastWrongAt)));
  assert.equal(entries[0].question.options[1].ok, true);
});

test('keeps records separate by profile and restores them from storage', () => {
  const {run} = setup();
  run(`recordWrong('chinese', 'py', {
    prompt:'认字', display:'<div>字</div>', knownChar:'字', parentJudgment:true, options:[]
  }, '还不认识');
  P = {id:'two'}; loadReviews();`);
  assert.equal(run('reviewEntries.length'), 0);
  run("P = {id:'one'}; loadReviews();");
  assert.equal(run('reviewEntries[0].question.knownChar'), '字');
  assert.equal(run('reviewEntries[0].wrongAnswer'), '还不认识');
});

test('preserves corrupt storage and reports load and save failures', () => {
  const {run, data, notices, localStorage} = setup();
  data.set('one-reviews', '{invalid');
  run('loadReviews()');
  assert.equal(run('reviewsAvailable'), false);
  assert.equal(data.get('one-reviews'), '{invalid');
  assert.match(notices[0], /读取失败/);
  run(`recordWrong('math', 'add10', {prompt:'x', display:'', options:[]}, '0')`);
  assert.equal(data.get('one-reviews'), '{invalid');
  run('reviewsAvailable = true');
  localStorage.setItem = () => { throw new Error('quota exceeded'); };
  assert.equal(run('saveReviews()'), false);
  assert.match(notices.at(-1), /保存失败/);
});

test('creates replayable lesson questions with one correct answer', () => {
  const {run} = setup();
  const question = JSON.parse(run("JSON.stringify(lessonReviewQuestion('ten', {a:9,b:3,ans:12}, [11,12,13,14]))"));
  assert.equal(question.prompt, '9 + 3 = ?');
  assert.deepEqual(question.options.filter(option => option.ok).map(option => option.label), ['12']);
});
