const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app.js'), 'utf8');

function makeClassList(){
  const classes = new Set();
  return {
    add(name){ classes.add(name); },
    remove(name){ classes.delete(name); },
    contains(name){ return classes.has(name); }
  };
}

function setup(questionGenerator, interactive = false){
  const start = source.indexOf('const recentQuestions = new Map();');
  const end = source.indexOf('\nfunction showFeedback(', start);
  assert.ok(start >= 0 && end > start);
  const box = interactive ? {
    _innerHTML:'',
    options:[],
    appended:[],
    set innerHTML(value){
      this._innerHTML = value;
      this.appended = [];
      this.options = Array.from(value.matchAll(/<button class="opt" data-i="(\d+)"/g), match => ({
        dataset:{i:match[1]}, classList:makeClassList(), disabled:false, onclick:null
      }));
    },
    get innerHTML(){ return this._innerHTML; },
    querySelectorAll(selector){ return selector === '.opt' ? this.options : []; },
    querySelector(selector){
      const match = selector.match(/data-i="(\d+)"/);
      if (match) return this.options.find(option => option.dataset.i === match[1]) || null;
      if (selector === '.wrong-review-panel') return this.appended.find(node => node.className === 'wrong-review-panel') || null;
      return null;
    },
    appendChild(child){ this.appended.push(child); }
  } : {innerHTML:'', querySelectorAll:() => [], querySelector:() => null};
  const gameCard = {classList:makeClassList(), offsetWidth:0};
  const feedback = [];
  let lostStars = 0;
  let generation = 0;
  const context = vm.createContext({
    CUR:{subject:'math',game:'clock'}, P:{id:'one'}, nextTimer:null, currentQ:null, reviewSession:null,
    GAME_ROUND_QUESTION_COUNT:10, gameRoundAnswered:0, questionFeedbackTimer:null,
    stats:{clock:{a:0,c:0}},
    masterySkillFor:() => '', recordMasteryEvidence:() => null,
    reviewGame:() => ({gen:questionGenerator || (() => {
      const number = Math.floor(generation++ / 2);
      return {prompt:`题目 ${number}`, display:'', options:[{label:'正确',ok:true}]};
    })}),
    appIconSvg:() => '<svg class="ui-icon"></svg>',
    applyQuestionDifficulty:q => q, escapeText:String,
    questionKey:(subject,game,q) => JSON.stringify([subject,game,q.prompt,q.display]),
    $:selector => selector === '#q-box' ? box : (selector === '#gameCard' ? gameCard : null),
    track:() => ({}), difficultyChangeMessage:() => null, recordReviewMistake(){}, recordWrong(){},
    loseStar:() => { lostStars++; return true; }, showFeedback:(ok,note) => feedback.push({ok,note}),
    addStar(){}, dailyEvent(){},
    document:{createElement:() => ({
      className:'', textContent:'', disabled:false, children:[],
      setAttribute(){},
      append(...nodes){ this.children.push(...nodes); },
      appendChild(node){ this.children.push(node); }
    })},
    clearTimeout(){}, setTimeout(){ return 1; },
  });
  vm.runInContext(source.slice(start,end), context);
  return {box, context, feedback, gameCard, lostStars:() => lostStars};
}

test('question screens no longer show removed arithmetic tools', () => {
  const {box, context} = setup();
  context.CUR.subject = 'math';
  context.CUR.game = 'add10';
  vm.runInContext('renderQuestion()', context);
  assert.doesNotMatch(box.innerHTML, /摆苹果试试|用数轴看看/);
  assert.doesNotMatch(box.innerHTML, /data-math-tool|math-tool-actions question-tools/);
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

test('wrong answers cost one star and a new question clears the prior selection', () => {
  const questions = [
    {prompt:'题目一', display:'', hintSteps:['再看一看'], options:[{label:'错误',ok:false},{label:'正确',ok:true}]},
    {prompt:'题目二', display:'', options:[{label:'正确',ok:true},{label:'错误',ok:false}]}
  ];
  let generation = 0;
  const {box, context, feedback, gameCard, lostStars} = setup(() => questions[Math.min(generation++, 1)], true);
  vm.runInContext('renderQuestion()', context);
  assert.match(box.innerHTML, /第 <b>1<\/b> \/ 10 题/);
  const previousOptions = box.options;
  previousOptions[0].onclick();
  assert.equal(lostStars(), 1);
  assert.equal(gameCard.classList.contains('shake'), true);
  assert.equal(previousOptions[0].classList.contains('wrong'), true);
  assert.equal(previousOptions[1].classList.contains('answer-reveal'), true);
  assert.match(feedback.at(-1).note, /扣除 1 颗星星.*正确答案：正确/);
  assert.ok(previousOptions.every(option => option.disabled));
  assert.equal(context.gameRoundAnswered, 1);
  assert.equal(context.nextTimer, null, 'wrong answers stay on the current question without auto-advancing');
  const reviewPanel = box.appended.find(node => node.className === 'wrong-review-panel');
  assert.ok(reviewPanel, 'wrong answers render an inline explanation panel');
  const nextBtn = reviewPanel.children.find(node => String(node.className || '').includes('wrong-review-next'));
  assert.ok(nextBtn && /下一题/.test(nextBtn.textContent));
  previousOptions[1].onclick();
  assert.equal(lostStars(), 1, 'a wrong question is locked after the first answer');

  nextBtn.onclick();
  assert.equal(context.currentQ.prompt, '题目二');
  assert.match(box.innerHTML, /第 <b>2<\/b> \/ 10 题/);
  assert.equal(context.gameRoundAnswered, 1);
  assert.ok(box.options.every(option => !option.disabled
    && !option.classList.contains('wrong') && !option.classList.contains('correct')));
});

test('game answer feedback appears inline without covering the question', () => {
  const start = source.indexOf('function showFeedback(ok, note, duration){');
  const end = source.indexOf('\n/* ================= 12 周课表', start);
  assert.ok(start >= 0 && end > start);
  const classes = new Set();
  const inline = {
    className:'', textContent:'', hidden:true,
    classList:{add:name => classes.add(name), remove:name => classes.delete(name)}
  };
  const context = vm.createContext({
    questionFeedbackTimer:null,
    $:selector => selector === '#questionFeedback' ? inline
      : (selector === '#scr-game' ? {classList:{contains:() => true}} : {className:'',innerHTML:''}),
    sfx(){}, requestAnimationFrame:callback => callback(), setTimeout(){ return 1; }, clearTimeout(){}
  });
  vm.runInContext(source.slice(start,end), context);
  vm.runInContext("showFeedback(false,'扣除 1 颗星星 · 正确答案：2')", context);
  assert.equal(inline.hidden, false);
  assert.match(inline.className, /bad/);
  assert.equal(classes.has('show'), true);
  assert.match(inline.textContent, /正确答案：2/);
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

test('removed counting and number-line helper code is not left behind', () => {
  assert.doesNotMatch(source, /function questionMathTools|data-math-tool|openMathTools|摆苹果试试|用数轴看看/);
});

test('expanded fixed question banks have valid, distinct answers and sufficient coverage', () => {
  const context = vm.createContext({window:{}, currentDifficultyLevel:() => 2, hanziLevel:1, CHAR_BANK_BY_LEVEL:{1:[{c:'大',py:'dà'}]}});
  const hanzi = fs.readFileSync(require('node:path').join(__dirname, '../hanzi-learning.js'), 'utf8');
  vm.runInContext(hanzi, context);
  const clockPractice = fs.readFileSync(require('node:path').join(__dirname, '../clock-practice.js'), 'utf8');
  vm.runInContext(clockPractice, context);
  const englishCourse = fs.readFileSync(require('node:path').join(__dirname, '../english-course.js'), 'utf8');
  vm.runInContext(englishCourse, context);
  const start = source.indexOf('function pick(arr, n, exclude){');
  const end = source.indexOf('\nconst SUBJECT_META = [', start);
  assert.ok(start >= 0 && end > start);
  vm.runInContext(source.slice(start,end), context);
  const difficultyStart = source.indexOf('function applyQuestionDifficulty(question, gid){');
  const difficultyEnd = source.indexOf('\nfunction difficultyChangeMessage(', difficultyStart);
  assert.ok(difficultyStart >= 0 && difficultyEnd > difficultyStart);
  vm.runInContext(source.slice(difficultyStart,difficultyEnd), context);
  context.currentDifficultyLevel = () => 1;
  const sizes = JSON.parse(vm.runInContext(`JSON.stringify({
    sentences:SENT_BANK.length, measure:MEASURE_BANK.length, antonyms:ANTONYM_BANK.length,
    pattern:PATTERN_BANK.length, lifeMath:LIFE_MATH_TASKS.length, clock:CLOCK_QUESTION_BANK.length,
    alphabet:window.ENGLISH_COURSE.alphabet.length, wordThemes:window.ENGLISH_COURSE.wordThemes.length,
    englishWords:window.ENGLISH_COURSE.allWords.length, situations:window.ENGLISH_COURSE.situations.length,
    phonics:window.ENGLISH_COURSE.phonics.length, reading:window.ENGLISH_COURSE.reading.length,
    englishStages:window.ENGLISH_COURSE.stages.length, sort:SORT_BANK.length, weather:WEATHER_BANK.length,
    senses:SENSES_BANK.length, homes:HOME_BANK.length, tones:TONE_BANK.length, zhengti:ZT_BANK.length,
    miniGames:window.HANZI_MINI_GAMES.length
  })`, context));
  assert.ok(sizes.sentences >= 70);
  assert.ok(sizes.measure >= 25);
  assert.ok(sizes.antonyms >= 40);
  assert.ok(sizes.pattern >= 70);
  assert.ok(sizes.lifeMath >= 50);
  assert.equal(sizes.clock, 24);
  assert.equal(sizes.alphabet, 26);
  assert.equal(sizes.wordThemes, 6);
  assert.ok(sizes.englishWords >= 48 && sizes.situations >= 16 && sizes.phonics >= 20
    && sizes.reading >= 12 && sizes.englishStages === 4);
  assert.ok(sizes.sort >= 50 && sizes.weather >= 25 && sizes.senses >= 28
    && sizes.homes >= 22 && sizes.tones >= 50 && sizes.zhengti >= 30 && sizes.miniGames >= 50);
  const englishIds = JSON.parse(vm.runInContext('JSON.stringify(GAMES.english.map(game => game.id))', context));
  assert.deepEqual(englishIds, [
    'en-letters-am','en-letters-nz','en-colors','en-animals','en-daily',
    'en-family','en-nature','en-actions',
    'en-picture-word','en-talk','en-phonics','en-reading'
  ]);
  const zhengtiSample = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:30}, () =>
    GAMES.chinese.find(game => game.id === 'zhengti').gen()))`, context));
  assert.ok(zhengtiSample.every(question => !question.optSpeech && !Object.prototype.hasOwnProperty.call(question, 'optSpeech')));
  assert.equal(vm.runInContext(`GAMES.chinese.find(game => game.id === 'hanzi-shapes').gen().display`, context), '');
  const lifeTasks = JSON.parse(vm.runInContext('JSON.stringify(LIFE_MATH_TASKS)', context));
  for (const task of lifeTasks){
    assert.ok(task.prompt && task.display && task.hint);
    assert.equal(task.options.filter(option => option === task.answer).length, 1);
    assert.equal(new Set(task.options).size, task.options.length);
  }
  const clockLifeSamples = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:700}, () =>
    GAMES.math.find(game => game.id === 'life-tools').gen()).filter(question => question.prompt.includes('钟面')))`, context));
  assert.ok(clockLifeSamples.length >= 8);
  assert.ok(clockLifeSamples.every(question => question.display.includes('class="clock-practice"')
    && question.display.includes('class="math-clock"') && !question.display.includes('data-clock-readout')
    && !question.display.includes('data-clock-action') && !/[\u{1F550}-\u{1F567}]/u.test(question.display)));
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
  const chineseGameIds = JSON.parse(vm.runInContext('JSON.stringify(GAMES.chinese.map(game => game.id))', context));
  assert.ok(chineseGameIds.includes('measure'));
  assert.ok(chineseGameIds.includes('tone'));
  const compareQuestions = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:200}, () =>
    GAMES.math.find(game => game.id === 'compare').gen()))`, context));
  for (const question of compareQuestions){
    const numbers = Array.from(question.display.matchAll(/class="comparison-value">(\d+)/g),
      match => Number(match[1]));
    assert.equal(numbers.length, 2);
    const [left, right] = numbers;
    const expected = left > right ? '>' : (left < right ? '<' : '=');
    assert.deepEqual(question.options.map(option => option.label).sort(), ['<','=','>']);
    assert.deepEqual(question.options.filter(option => option.ok).map(option => option.label), [expected]);
    assert.match(question.prompt, /符号/);
  }
  const baseCompareOptions = JSON.parse(vm.runInContext(`JSON.stringify(
    applyQuestionDifficulty(GAMES.math.find(game => game.id === 'compare').gen(), 'compare')
      .options.map(option => option.label))`, context));
  assert.deepEqual(baseCompareOptions.sort(), ['<','=','>']);
  const calc10Levels = [1,2,3].map(level => {
    context.currentDifficultyLevel = () => level;
    const questions = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:300}, () =>
      GAMES.math.find(game => game.id === 'calc10').gen()))`, context));
    let addCount = 0, subCount = 0;
    const allValid = questions.every(question => {
      const m = question.prompt.match(/^(\d+) ([+−]) (\d+) = \?$/);
      if (!m) return false;
      const a = Number(m[1]), op = m[2], b = Number(m[3]);
      const ans = op === '+' ? a + b : a - b;
      if (op === '+') addCount++; else subCount++;
      const maxOperand = level === 1 ? 6 : 10;
      return a >= 0 && b >= 0 && a <= maxOperand && b <= maxOperand
        && ans >= 0 && ans <= maxOperand
        && question.keypad === true
        && question.options.length === 11
        && question.options.filter(option => option.ok).length === 1
        && question.options.find(option => option.ok).label === String(ans)
        && Array.isArray(question.hintSteps) && question.hintSteps.length >= 2;
    });
    return {allValid, addCount, subCount};
  });
  assert.ok(calc10Levels.every(level => level.allValid && level.addCount > 80 && level.subCount > 80));
  const additionLevels = [1,2,3].map(level => {
    context.currentDifficultyLevel = () => level;
    const questions = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:300}, () =>
      GAMES.math.find(game => game.id === 'add10').gen()))`, context));
    const pairs = questions.map(question => question.prompt.match(/^(\d+) \+ (\d+)/).slice(1).map(Number));
    return {
      sums:pairs.map(pair => pair[0] + pair[1]),
      operands:pairs.flat(),
      optionMax:Math.max(...questions.flatMap(question => question.options.map(option => Number(option.label)))),
      allCorrect:questions.every(question => {
        const [a, b] = question.prompt.match(/^(\d+) \+ (\d+)/).slice(1).map(Number);
        return question.options.filter(option => option.ok).length === 1
          && question.options.find(option => option.ok).label === String(a + b);
      })
    };
  });
  assert.ok(additionLevels.every(level => level.sums.every(sum => sum > 10 && sum <= 18)));
  assert.ok(additionLevels[0].operands.every(value => value >= 2));
  assert.ok(additionLevels[1].operands.every(value => value >= 3));
  assert.ok(additionLevels[2].operands.every(value => value >= 4));
  assert.ok(Math.min(...additionLevels[0].sums) >= 11 && Math.min(...additionLevels[1].sums) >= 12
    && Math.min(...additionLevels[2].sums) >= 13);
  assert.ok(additionLevels.every(level => level.optionMax === 18 && level.allCorrect));
  const wordLevels = [1,2,3].map(level => {
    context.currentDifficultyLevel = () => level;
    return JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:320}, () =>
      GAMES.math.find(game => game.id === 'word').gen()))`, context));
  });
  for (const questions of wordLevels){
    for (const question of questions){
      assert.match(question.prompt, /先想清楚发生了什么/);
      assert.match(question.display, /story-story-text/);
      assert.doesNotMatch(question.display, /story-equation/);
      assert.doesNotMatch(question.display, /\d+\s*[+＋−-]\s*\d+\s*=/);
      assert.equal(question.options.filter(option => option.ok).length, 1);
      assert.equal(new Set(question.options.map(option => option.label)).size, 4);
      const answer = question.options.find(option => option.ok).label;
      assert.ok(Number(answer) >= 0 && Number(answer) <= 20);
      assert.match(question.explanation, new RegExp('= '+answer));
      assert.ok(question.hintSteps.length >= 3);
    }
  }
  assert.ok(wordLevels[0].every(question => question.storyType !== 'two-step'));
  assert.ok(wordLevels[1].every(question => question.storyType !== 'two-step'));
  const twoStepWords = wordLevels[2].filter(question => question.storyType === 'two-step');
  assert.ok(twoStepWords.length >= 40);
  assert.ok(twoStepWords.every(question => /又得到.*送给朋友/.test(question.display)
    && question.hintSteps.length === 3 && /\d+ \+ \d+ − \d+ =/.test(question.explanation)));
  assert.ok(wordLevels[0].some(question => question.storyType === 'subtraction'));
  assert.ok(wordLevels[0].some(question => question.storyType === 'addition'));
  const sortSamples = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:240}, () =>
    GAMES.science.find(game => game.id === 'sort').gen()))`, context));
  assert.ok(sortSamples.some(question => /属于哪一类/.test(question.prompt)));
  assert.ok(sortSamples.some(question => /不是同一类/.test(question.prompt)));
  const classification = sortSamples.find(question => /属于哪一类/.test(question.prompt));
  assert.deepEqual(classification.options.map(option => option.label).sort(), ['动物','植物','非生物'].sort());
  assert.equal(classification.options.filter(option => option.ok).length, 1);
  const oddOneOut = sortSamples.find(question => /不是同一类/.test(question.prompt));
  assert.equal(oddOneOut.options.length, 3);
  assert.equal(oddOneOut.options.filter(option => option.ok).length, 1);
  assert.match(oddOneOut.explanation, /所以.*不同类/);
  const clockSamples = JSON.parse(vm.runInContext(`JSON.stringify(Array.from({length:120}, () =>
    GAMES.math.find(game => game.id === 'clock').gen()))`, context));
  assert.ok(clockSamples.every(question => question.clockTask
    && question.clockTask.initialMinutes !== question.clockTask.targetMinutes
    && question.prompt.includes(question.clockTask.targetLabel)
    && question.options.filter(option => option.ok).length === 1
    && !question.speech && !question.optSpeech));
  assert.ok(clockSamples.some(question => question.clockTask.targetLabel.endsWith(' 点')));
  assert.ok(clockSamples.some(question => question.clockTask.targetLabel.endsWith('点半')));
  vm.runInContext(`for (const subject of Object.keys(GAMES)){
    for (const game of GAMES[subject]){
      if (!game.gen) continue;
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
