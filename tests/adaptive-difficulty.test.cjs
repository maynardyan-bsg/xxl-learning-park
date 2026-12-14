const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('function currentDifficultyLevel(gid){');
const end = source.indexOf('\nfunction resetAll()', start);
assert.ok(start !== -1 && end !== -1);

function setup(stats = {}){
  const context = vm.createContext({stats, saveStats(){}, shuffle:values => values.slice()});
  vm.runInContext(source.slice(start, end), context);
  return {context, run:code => vm.runInContext(code, context)};
}

test('raises difficulty after three correct answers and lowers it after two mistakes', () => {
  const app = setup();
  assert.equal(app.run("currentDifficultyLevel('math')"), 1);
  for (let i=0;i<3;i++) app.run("track('math',true)");
  assert.equal(app.context.stats.math.difficulty, 2);
  assert.equal(app.context.stats.math.correctStreak, 0);

  for (let i=0;i<3;i++) app.run("track('math',true)");
  assert.equal(app.context.stats.math.difficulty, 3);
  app.run("track('math',false)");
  const adjustment = app.run("track('math',false)");
  assert.equal(adjustment.adjustment, 'down');
  assert.equal(adjustment.level, 2);
});

test('uses saved history to seed old profiles and leaves parent judgments unchanged', () => {
  const app = setup({
    strong:{a:6,c:6},
    hanzi:{a:4,c:2,difficulty:2,correctStreak:2,wrongStreak:0}
  });
  assert.equal(app.run("currentDifficultyLevel('strong')"), 3);
  const result = app.run("track('hanzi',false,false)");
  assert.equal(result.level, 2);
  assert.equal(result.adjustment, '');
  assert.equal(app.context.stats.hanzi.correctStreak, 2);
});

test('reduces visible answer choices at lower levels and keeps the correct option', () => {
  const app = setup();
  app.context.stats.game = {difficulty:1};
  const options = [
    {label:'1',ok:false}, {label:'2',ok:true}, {label:'3',ok:false}, {label:'4',ok:false}
  ];
  let question = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'1 + 1 = ?',options})+",'game')");
  assert.equal(question.options.length, 2);
  assert.equal(question.options.filter(option => option.ok).length, 1);
  assert.equal(question.difficultyLevel, 1);

  app.context.stats.game.difficulty = 2;
  question = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'1 + 1 = ?',options})+",'game')");
  assert.equal(question.options.length, 3);
  assert.equal(question.options.filter(option => option.ok).length, 1);

  app.context.stats.game.difficulty = 3;
  question = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'1 + 1 = ?',options})+",'game')");
  assert.equal(question.options.length, 4);

  const binary = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'对还是错？',options:[{label:'对',ok:true},{label:'错',ok:false}]})+",'binary')");
  assert.equal(binary.difficultyLevel, undefined);
});

test('uses fewer and closer numeric choices for keypad questions', () => {
  const app = setup();
  app.context.stats.math = {difficulty:1};
  const options = Array.from({length:11}, (_, value) => ({label:String(value),ok:value===8}));
  const easy = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'5 + 3 = ?',keypad:true,options})+",'math')");
  assert.equal(easy.options.length, 3);
  assert.ok(easy.options.some(option => option.ok));

  app.context.stats.math.difficulty = 2;
  const medium = app.run("applyQuestionDifficulty("+
    JSON.stringify({prompt:'5 + 3 = ?',keypad:true,options})+",'math')");
  assert.equal(medium.options.length, 5);
  assert.ok(medium.options.some(option => option.ok));
});
