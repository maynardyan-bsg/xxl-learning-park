const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('const CN_BOOKS = [');
const end = source.indexOf('\n/* ---------- 科学实验 ---------- */', start);
assert.ok(start !== -1 && end !== -1);

function setup(){
  const completed = [];
  const rewards = [];
  const context = vm.createContext({
    window:{}, document:{querySelector(){ return null; }},
    extraArr:() => completed,
    saveExtra(){},
    grantReward:(...args) => rewards.push(args),
    showScreen(){}, console
  });
  vm.runInContext(source.slice(start, end), context);
  return {run: code => vm.runInContext(code, context), completed, rewards};
}

test('books retain original indices and include complete themed activities', () => {
  const {run} = setup();
  const books = JSON.parse(run('JSON.stringify(CN_BOOKS)'));
  assert.deepEqual(books.slice(0,4).map(book => book.title), ['太阳公公','小鸭子学游泳','大象的鼻子','下雨了']);
  assert.ok(books.length >= 8);
  assert.ok(new Set(books.map(book => book.theme)).size >= 3);
  for (const book of books){
    assert.ok(book.parentTip && book.picturePrompt);
    assert.ok(book.pages.length >= 3);
    assert.ok(book.pages.every(page => page.e && page.t));
    assert.ok(book.picturePage >= 0 && book.picturePage < book.pages.length);
    assert.ok(book.questions.length >= 1 && book.questions.length <= 2);
    for (const question of book.questions){
      assert.ok(question.prompt && question.hint);
      assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length);
      assert.equal(new Set(question.options).size, question.options.length);
    }
    assert.equal(book.sequence.length, 3);
    assert.equal(new Set(book.sequence).size, 3);
    assert.ok(book.sequence.every((value,index) => Number.isInteger(value) && value >= 0
      && value < book.pages.length && (!index || value > book.sequence[index-1])));
  }
});

test('finishing an existing book preserves its old key and does not reward again', () => {
  const {run, completed, rewards} = setup();
  completed.push('cn0');
  run("RB.book = CN_BOOKS[0]; RB.key = 'cn0'; openBooks = () => {}; finishCnBook()");
  assert.deepEqual(completed, ['cn0']);
  assert.equal(rewards.length, 0);
  run("RB.book = CN_BOOKS[4]; RB.key = 'cn4'; finishCnBook()");
  assert.deepEqual(completed, ['cn0','cn4']);
  assert.equal(rewards.length, 1);
});

test('a late microphone permission is released after leaving the reader', async () => {
  const {run} = setup();
  run(`var releasePermission;
    var stopped = 0;
    var navigator = {mediaDevices:{getUserMedia:() => new Promise(resolve => { releasePermission = resolve; })}};
    renderBookPage = () => {};
    var recordingPromise = toggleRec();`);
  assert.equal(run('RB.recordingPending'), true);
  run(`stopRec(true);
    releasePermission({getTracks:() => [{stop:() => { stopped++; }}]});`);
  await run('recordingPromise');
  assert.equal(run('stopped'), 1);
  assert.equal(run('RB.recordingPending'), false);
  assert.equal(run('RB.recording'), false);
});

test('a stopped recording cannot repaint an abandoned page', async () => {
  const {run} = setup();
  run(`var stopped = 0;
    var paints = 0;
    var navigator = {mediaDevices:{getUserMedia:async () => ({getTracks:() => [{stop:() => { stopped++; }}]})}};
    var MediaRecorder = class {
      constructor(){ this.state = 'inactive'; }
      start(){ this.state = 'recording'; }
      stop(){ this.state = 'inactive'; }
    };
    var toast = () => {};
    renderBookPage = () => { paints++; };
    var recordingPromise = toggleRec();`);
  await run('recordingPromise');
  assert.equal(run('RB.recording'), true);
  run('var recorder = RB.rec; stopRec(true); var paintsBeforeStop = paints; recorder.onstop();');
  assert.equal(run('stopped'), 1);
  assert.equal(run('paints'), run('paintsBeforeStop'));
  assert.equal(run('RB.blobUrl'), null);
});

test('ordering activity supports incorrect attempts, reset, and correct order without recording scores', () => {
  const {run, completed, rewards} = setup();
  run(`var handlers = [];
    var reader = {
      innerHTML:'',
      querySelectorAll(selector){
        if (selector === '[data-book-question]') return [];
        return [0,1,2,3,4].map(index => ({dataset:{bookPage:String(index)}, set onclick(fn){ handlers[index] = fn; }}));
      }
    };
    var reset = {};
    function $(selector){ return selector === '#bookReader' ? reader : reset; }
    function escapeText(text){ return String(text); }
    RB.book = CN_BOOKS[0]; RB.activity = {answers:[],order:[],orderMessage:''};
    renderBookActivity();`);
  run('handlers[1](); handlers[0](); handlers[3]();');
  assert.match(run('RB.activity.orderMessage'), /顺序还不太一样/);
  run('reset.onclick(); handlers[0](); handlers[1](); handlers[3]();');
  assert.match(run('RB.activity.orderMessage'), /排对啦/);
  assert.deepEqual(completed, []);
  assert.deepEqual(rewards, []);
});
