const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');

function setup(questionGenerator){
  const start = source.indexOf('const recentQuestions = new Map();');
  const end = source.indexOf('\nfunction showFeedback(', start);
  assert.ok(start >= 0 && end > start);
  const box = {innerHTML:'', querySelectorAll:() => [], querySelector:() => null};
  let generation = 0;
  const context = vm.createContext({
    CUR:{subject:'math',game:'clock'}, P:{id:'one'}, nextTimer:null, currentQ:null, reviewSession:null,
    reviewGame:() => ({gen:questionGenerator || (() => {
      const number = Math.floor(generation++ / 2);
      return {prompt:`题目 ${number}`, display:'', options:[{label:'正确',ok:true}]};
    })}),
    applyQuestionDifficulty:q => q, escapeText:String,
    questionKey:(subject,game,q) => JSON.stringify([subject,game,q.prompt,q.display]),
    $:selector => selector === '#q-box' ? box : null,
    clearTimeout(){}, setTimeout(){},
  });
  vm.runInContext(source.slice(start,end), context);
  return {box, context};
}

test('clock questions do not show arithmetic tools', () => {
  const {box, context} = setup();
  vm.runInContext('renderQuestion()', context);
  assert.doesNotMatch(box.innerHTML, /摆苹果试试|用数轴看看/);
});

test('shape questions remove the decorative mahjong and its empty display slot', () => {
  const {box, context} = setup(() => ({
    prompt:'哪个字有三点水？', display:'', options:[{label:'河',ok:true},{label:'花',ok:false}]
  }));
  context.CUR.subject = 'chinese';
  context.CUR.game = 'hanzi-shapes';
  vm.runInContext('renderQuestion()', context);
  assert.doesNotMatch(box.innerHTML, /🀄/);
  assert.doesNotMatch(box.innerHTML, /class="display"/);
  vm.runInContext(`renderQuestion({
    prompt:'旧的形近字错题', display:'<div class="big-emoji">🀄</div>',
    options:[{label:'河',ok:true},{label:'花',ok:false}]
  })`, context);
  assert.doesNotMatch(box.innerHTML, /🀄|class="display"/);
});

test('consecutive generated questions avoid short-term repeats', () => {
  const {context} = setup();
  vm.runInContext('renderQuestion()', context);
  const first = context.currentQ.prompt;
  vm.runInContext('renderQuestion()', context);
  assert.notEqual(context.currentQ.prompt, first);
});

test('small pools cycle through older questions and history is isolated by profile', () => {
  const {context} = setup();
  const result = JSON.parse(vm.runInContext(`JSON.stringify((() => {
    let i = 0;
    const game = {gen:() => ({prompt:String(i++ % 3),display:'',options:[{label:'正确',ok:true}]})};
    const first = Array.from({length:6}, () => nextFreshQuestion(game,'science','weather').prompt);
    P = {id:'two'};
    i = 0;
    const otherProfile = nextFreshQuestion(game,'science','weather').prompt;
    return {first,otherProfile};
  })())`, context));
  assert.deepEqual(result.first, ['0','1','2','0','1','2']);
  assert.equal(result.otherProfile, '0');
});

test('replaying a saved question does not change recent practice history', () => {
  const {context} = setup();
  vm.runInContext('renderQuestion()', context);
  const before = vm.runInContext('JSON.stringify([...recentQuestions])', context);
  vm.runInContext(`renderQuestion({prompt:'saved',display:'',options:[{label:'正确',ok:true}]})`, context);
  assert.equal(vm.runInContext('JSON.stringify([...recentQuestions])', context), before);
});

test('arithmetic helpers are available only for appropriate math tasks', () => {
  const {context} = setup();
  const tools = (subject, game, prompt = '') =>
    JSON.parse(vm.runInContext(`JSON.stringify(questionMathTools(${JSON.stringify(subject)},${JSON.stringify(game)},{prompt:${JSON.stringify(prompt)}}))`, context));
  assert.deepEqual(tools('math','add10'), ['count','line']);
  assert.deepEqual(tools('math','compare'), ['count','line']);
  assert.deepEqual(tools('math','pattern'), []);
  assert.deepEqual(tools('math','clock'), []);
  assert.deepEqual(tools('math','life-tools','钟面上是几点半？'), []);
  assert.deepEqual(tools('math','life-tools','平均分给两个朋友'), ['count']);
  assert.deepEqual(tools('math','life-tools','篮子里有3个苹果，又放进2个，现在一共多少？'), ['count','line']);
  assert.deepEqual(tools('math','life-tools','桌上有8块饼干，吃掉3块，还剩多少？'), ['count','line']);
  assert.deepEqual(tools('chinese','sent'), []);
});

test('expanded fixed question banks have valid, distinct answers and sufficient coverage', () => {
  const context = vm.createContext({window:{}, currentDifficultyLevel:() => 2, hanziLevel:1, CHAR_BANK_BY_LEVEL:{1:[{c:'大',py:'dà'}]}});
  const hanzi = fs.readFileSync(require('node:path').join(__dirname, '../hanzi-learning.js'), 'utf8');
  vm.runInContext(hanzi, context);
  const start = source.indexOf('function pick(arr, n, exclude){');
  const end = source.indexOf('\nconst SUBJECT_META = [', start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(source.slice(start,end), context);
  const sizes = JSON.parse(vm.runInContext(`JSON.stringify({
    sentences:SENT_BANK.length, measure:MEASURE_BANK.length, antonyms:ANTONYM_BANK.length,
    pattern:PATTERN_BANK.length, lifeMath:LIFE_MATH_TASKS.length, clock:CLOCK_QUESTION_BANK.length,
    letters:LETTER_BANK.length, cases:CASE_PAIRS.length,
    listen:LISTEN_BANK.length, sort:SORT_BANK.length, weather:WEATHER_BANK.length,
    senses:SENSES_BANK.length, homes:HOME_BANK.length, tones:TONE_BANK.length
  })`, context));
  assert.ok(sizes.sentences >= 40);
  assert.ok(sizes.measure >= 25);
  assert.ok(sizes.antonyms >= 20);
  assert.ok(sizes.pattern >= 50);
  assert.ok(sizes.lifeMath >= 30);
  assert.equal(sizes.clock, 24);
  assert.equal(sizes.letters, 26);
  assert.equal(sizes.cases, 26);
  assert.ok(sizes.listen >= 25 && sizes.sort >= 25 && sizes.weather >= 10 && sizes.senses >= 15 && sizes.homes >= 10 && sizes.tones >= 30);
  assert.equal(vm.runInContext(`GAMES.chinese.find(game => game.id === 'hanzi-shapes').gen().display`, context), '');
  const lifeTasks = JSON.parse(vm.runInContext('JSON.stringify(LIFE_MATH_TASKS)', context));
  for (const task of lifeTasks){
    assert.ok(task.prompt && task.display && task.hint);
    assert.equal(task.options.filter(option => option === task.answer).length, 1);
    assert.equal(new Set(task.options).size, task.options.length);
  }
  const patterns = JSON.parse(vm.runInContext('JSON.stringify(PATTERN_BANK)', context));
  assert.equal(new Set(patterns.map(pattern => pattern.seq.join(','))).size, patterns.length);
  for (const pattern of patterns){
    assert.equal(pattern.seq.length, 3);
    const step = pattern.seq[1] - pattern.seq[0];
    assert.equal(pattern.seq[2] - pattern.seq[1], step);
    assert.equal(pattern.a, pattern.seq[2] + step);
    assert.ok(pattern.seq.every(number => number >= 1 && number <= 20));
    assert.ok(pattern.a >= 1 && pattern.a <= 20);
  }
  const clockTimes = JSON.parse(vm.runInContext('JSON.stringify(CLOCK_QUESTION_BANK)', context));
  assert.equal(new Set(clockTimes.map(time => time.answer)).size, 24);
  assert.ok(clockTimes.every(time => time.emoji && [0,30].includes(time.minute)));
  vm.runInContext(`for (const subject of Object.keys(GAMES)){
    for (const game of GAMES[subject]){
      if (!game.gen || game.id === 'compare') continue;
      for (let i=0;i<100;i++){
        const q = game.gen();
        if (q.parentJudgment) continue;
        if (q.options.filter(o => o.ok).length !== 1) throw Error(game.id+': expected one answer');
        const labels = q.options.map(o => o.label || o.name);
        if (new Set(labels).size !== labels.length) throw Error(game.id+': duplicate options');
      }
    }
  }`, context, {timeout:10000});
});
