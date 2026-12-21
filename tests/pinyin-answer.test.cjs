const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('function answerPinyinQuiz(answerIndex){');
const end = source.indexOf('\n/* ---------- 数学小课堂：凑十法 / 破十法 ---------- */', start);
assert.ok(start >= 0 && end > start);

test('wrong pinyin quiz answers cost a star, animate, and disable the chosen option', () => {
  const classes = new Set();
  const selected = {
    classList:{add:name => classes.add(name)},
    disabled:false
  };
  const cardClasses = new Set();
  const card = {
    classList:{
      add:name => cardClasses.add(name),
      remove:name => cardClasses.delete(name)
    },
    offsetWidth:0
  };
  const hint = {textContent:''};
  const other = {classList:{add(){}},disabled:false};
  const lesson = {
    querySelectorAll:() => [other,selected],
    querySelector:() => card
  };
  const events = [];
  const context = vm.createContext({
    window:{PINYIN_COURSE:[{
      id:'initials',
      quiz:[{prompt:'声母是什么？',options:['b','p'],answer:'b',hint:'听开头的声音。'}]
    }]},
    pinyinCourseState:{unitId:'initials',quizIndex:0},
    $:selector => selector === '#pinyinCourseLesson' ? lesson
      : (selector === '#pinyinQuizHint' ? hint : null),
    sfx:name => events.push(['sound',name]),
    loseStar:gameId => { events.push(['loseStar',gameId]); return true; }
  });
  vm.runInContext(source.slice(start,end), context);
  vm.runInContext('answerPinyinQuiz(1)', context);

  assert.deepEqual(events, [['sound','wrong'],['loseStar','pinyin']]);
  assert.equal(selected.disabled, true);
  assert.equal(classes.has('wrong'), true);
  assert.equal(cardClasses.has('shake'), true);
  assert.match(hint.textContent, /听开头的声音。.*扣除 1 颗星星/);
});
