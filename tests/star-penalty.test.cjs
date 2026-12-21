const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('function gameStars(gid){');
const end = source.indexOf('\nfunction grantReward(', start);
assert.ok(start >= 0 && end > start);

function createCounter(){
  const classes = new Set();
  return {
    textContent:'',
    innerHTML:'',
    offsetWidth:0,
    classList:{
      add:name => classes.add(name),
      remove:name => classes.delete(name),
      contains:name => classes.has(name)
    }
  };
}

function setup(initialStars, spent = 0){
  const nodes = {
    '#starCount':createCounter(),
    '#gameStarCount':createCounter(),
    '#profileChip':createCounter()
  };
  let saveCount = 0;
  const context = vm.createContext({
    P:{id:'one',name:'舒窈',img:'avatar.svg'},
    CUR:{game:'math'},
    stars:{...initialStars},
    spent,
    $:selector => nodes[selector],
    saveStars:() => { saveCount++; },
    setTimeout(){},
  });
  vm.runInContext('function availableStars(){ return Math.max(0, totalStars() - spent); }', context);
  vm.runInContext(source.slice(start,end), context);
  return {
    run:code => vm.runInContext(code, context),
    nodes,
    get saveCount(){ return saveCount; }
  };
}

test('deducts a current-game star, then keeps the total and HUD in sync', () => {
  const state = setup({math:1, word:2});
  assert.equal(state.run("loseStar('math')"), true);
  assert.equal(state.run('totalStars()'), 2);
  assert.equal(state.run('gameStars("math")'), 0);
  assert.equal(state.nodes['#starCount'].textContent, 2);
  assert.equal(state.nodes['#gameStarCount'].textContent, 0);
  assert.equal(state.nodes['#starCount'].classList.contains('star-lost'), true);
  assert.equal(state.nodes['#gameStarCount'].classList.contains('star-lost'), true);
  assert.equal(state.saveCount, 1);
});

test('deducts from another game when the current game has no stars', () => {
  const state = setup({math:0, reward:1});
  assert.equal(state.run("loseStar('math')"), true);
  assert.equal(state.run('totalStars()'), 0);
  assert.equal(state.run('gameStars("math")'), 0);
  assert.equal(state.nodes['#starCount'].classList.contains('star-lost'), true);
  assert.equal(state.nodes['#gameStarCount'].classList.contains('star-lost'), false);
  assert.equal(state.saveCount, 1);
});

test('does not make the available star balance negative', () => {
  const state = setup({math:1}, 1);
  assert.equal(state.run("loseStar('math')"), false);
  assert.equal(state.run('totalStars()'), 1);
  assert.equal(state.saveCount, 0);
});

test('lesson quiz wrong answers deduct a star and disable the chosen answer', () => {
  const lessonStart = source.indexOf('function answerLesQuiz(v){');
  const lessonEnd = source.indexOf('\n/* ---------- 绘本跟读 ---------- */', lessonStart);
  assert.ok(lessonStart >= 0 && lessonEnd > lessonStart);

  const selectedClasses = new Set();
  const selected = {
    textContent:'4',
    disabled:false,
    classList:{add:name => selectedClasses.add(name)}
  };
  const other = {textContent:'5',disabled:false,classList:{add(){}}};
  const feedback = [];
  const deducted = [];
  const context = vm.createContext({
    LES:{type:'ten',quiz:{ans:5},reviewQuestion:{prompt:'9 + 3 = ?'}},
    $:selector => selector === '#lessonBtns' ? {querySelectorAll:() => [selected,other]} : null,
    track:() => {},
    recordWrong(){},
    loseStar:gameId => { deducted.push(gameId); return true; },
    showFeedback:(ok,note) => feedback.push({ok,note})
  });
  vm.runInContext(source.slice(lessonStart,lessonEnd), context);
  vm.runInContext('answerLesQuiz(4)', context);

  assert.deepEqual(deducted, ['lesson']);
  assert.equal(selected.disabled, true);
  assert.equal(selectedClasses.has('wrong'), true);
  assert.equal(other.disabled, false);
  assert.match(feedback[0].note, /扣除 1 颗星星/);
});
