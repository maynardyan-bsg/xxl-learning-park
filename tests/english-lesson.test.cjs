const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const courseContext = vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(root, 'english-course.js'), 'utf8'), courseContext);
const course = courseContext.window.ENGLISH_COURSE;
const start = source.indexOf('const EL = {');
const end = source.indexOf('\nfunction openSubject(', start);
assert.ok(start >= 0 && end > start);

const nodes = {englishLessonTitle:{textContent:''}, englishLessonBody:{innerHTML:''}};
const spoken = [], timers = [], events = [];
let gameStarts = 0;
const context = vm.createContext({
  window:{ENGLISH_COURSE:course},
  GAMES:{
    english:[
      {id:'en-letters-am', icon:'🔠', name:'字母 A–M'}, {id:'en-letters-nz', icon:'🔤', name:'字母 N–Z'},
      {id:'en-colors', icon:'🌈', name:'颜色与数字'}, {id:'en-animals', icon:'🐾', name:'动物朋友'},
      {id:'en-daily', icon:'🏠', name:'食物与身边物品'}, {id:'en-picture-word', icon:'🖼️', name:'看图认词'},
      {id:'en-talk', icon:'💬', name:'生活短句'}, {id:'en-phonics', icon:'🚂', name:'拼读小火车'},
      {id:'en-reading', icon:'📚', name:'听句选图'}
    ],
    math:[{id:'add10'}]
  },
  escapeText:String, shuffle:values => values.slice(),
  $:selector => nodes[selector.slice(1)],
  speak:(text, lang) => { spoken.push([text,lang]); return Promise.resolve('ended'); },
  sfx:name => events.push(name),
  setTimeout:(fn, ms) => { timers.push({fn, ms}); return timers.length; },
  renderEnglishLesson:() => {},
  showScreen:() => {},
  startGame:(sid,gid) => { gameStarts++; events.push('start:'+sid+':'+gid); }
});
vm.runInContext(source.slice(start, end), context);
const run = code => vm.runInContext(code, context);

test('every English game has concrete teaching cards before practice', () => {
  const counts = JSON.parse(run(`JSON.stringify(GAMES.english.map(game => englishLessonCards(game.id).length))`));
  assert.deepEqual(counts, [13,13,18,16,16,12,16,24,12]);
  for (const game of context.GAMES.english){
    const cards = JSON.parse(run(`JSON.stringify(englishLessonCards(${JSON.stringify(game.id)}))`));
    assert.ok(cards.every(card => card.emoji && card.title && card.detail && card.speak && card.tip));
  }
  run(`startEnglishLesson('en-letters-am')`);
  assert.match(nodes.englishLessonTitle.textContent, /字母 A–M/);
  assert.match(nodes.englishLessonBody.innerHTML, /先听一听、读一读/);
  assert.match(nodes.englishLessonBody.innerHTML, /disabled/);
});

test('a lesson requires listening, then guides two unscored questions, then unlocks the game', () => {
  run(`startEnglishLesson('en-colors')`);
  assert.equal(run('EL.phase'), 'learn');
  run('beginEnglishGuided()');
  assert.equal(run('EL.phase'), 'learn', 'guided practice stays locked before listening');
  run('playEnglishLessonCard(0); playEnglishLessonCard(1); playEnglishLessonCard(2)');
  assert.equal(spoken.length, 3);
  run('beginEnglishGuided()');
  assert.equal(run('EL.phase'), 'guided');
  assert.equal(run('EL.options.filter(option => option.ok).length'), 1);

  const wrong = run('EL.options.findIndex(option => !option.ok)');
  run(`answerEnglishGuided(${wrong})`);
  assert.equal(run('EL.phase'), 'guided');
  assert.equal(run('EL.index'), 0);
  assert.match(run('EL.feedback'), /不扣星星/);

  for (let question=0; question<2; question++){
    const correct = run('EL.options.findIndex(option => option.ok)');
    run(`answerEnglishGuided(${correct})`);
    const timer = timers.pop();
    assert.equal(timer.ms, 1100);
    timer.fn();
  }
  assert.equal(run('EL.phase'), 'ready');
  assert.match(nodes.englishLessonBody.innerHTML, /开始独立闯关/);
  run(`startGame('english','en-colors')`);
  assert.equal(gameStarts, 1);
});

test('opening an English card starts its micro-lesson instead of jumping straight to questions', () => {
  gameStarts = 0;
  run(`openGame('english','en-animals')`);
  assert.equal(gameStarts, 0);
  assert.equal(run('EL.gameId'), 'en-animals');
  assert.equal(run('EL.phase'), 'learn');
  run(`openGame('math','add10')`);
  assert.equal(gameStarts, 1);
});
