const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('const MASTERY_SKILLS = {');
const end = source.indexOf('\n/* ================= 个性化推荐与学习计划', start);
assert.ok(start >= 0 && end > start);

let today = '2026-12-21';
let saves = 0;
const games = {
  math:[
    {id:'add10', icon:'➕', sub:'进位加法'}, {id:'add20', icon:'➕', sub:'20以内加法'},
    {id:'sub20', icon:'➖', sub:'20以内减法'}, {id:'word', icon:'🛒', sub:'应用题'},
    {id:'clock', icon:'🕐', sub:'钟表'}, {id:'life-tools', icon:'🍎', sub:'生活数学'},
    {id:'compare', icon:'⚖️', sub:'比大小'}, {id:'pattern', icon:'🧩', sub:'找规律'}
  ],
  chinese:[
    {id:'hanzi-shapes'}, {id:'py'}, {id:'sent'}, {id:'antonym'}, {id:'zhengti'}
  ],
  english:[
    {id:'en-letters-am'}, {id:'en-colors'}, {id:'en-picture-word'},
    {id:'en-talk'}, {id:'en-phonics'}, {id:'en-reading'}
  ],
  science:[{id:'sort'}, {id:'weather'}, {id:'senses'}, {id:'home'}]
};
const context = vm.createContext({
  mastery:{},
  todayStr:date => date
    ? date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0')
    : today,
  saveMastery:() => { saves++; },
  GAMES:games,
  SUBJECT_META:[
    {id:'math', name:'数学', icon:'🔢'}, {id:'chinese', name:'语文', icon:'📖'},
    {id:'english', name:'英语', icon:'🔤'}, {id:'science', name:'科学', icon:'🔬'}
  ]
});
vm.runInContext(source.slice(start, end), context);
const run = code => vm.runInContext(code, context);
const record = (subject, game, question, evidence) => run(
  `recordMasteryEvidence(${JSON.stringify(subject)},${JSON.stringify(game)},${JSON.stringify(question)},${JSON.stringify(evidence)})`
);

test('questions map to stable, subject-specific knowledge skills', () => {
  assert.equal(run("masterySkillFor('math','calc10',{prompt:'4 + 5 = ?'})"), 'math_calc10_add');
  assert.equal(run("masterySkillFor('math','calc10',{prompt:'9 − 4 = ?'})"), 'math_calc10_sub');
  assert.equal(run("masterySkillFor('math','add10',{prompt:'8 + 7 = ?'})"), 'math_carry_add');
  assert.equal(run("masterySkillFor('math','add20',{prompt:'9 + 5 = ?'})"), 'math_make_ten');
  assert.equal(run("masterySkillFor('math','add20',{prompt:'12 + 3 = ?'})"), 'math_add_plain');
  assert.equal(run("masterySkillFor('math','sub20',{prompt:'13 − 5 = ?'})"), 'math_sub_borrow');
  assert.equal(run("masterySkillFor('math','sub20',{prompt:'15 − 3 = ?'})"), 'math_sub_plain');
  assert.equal(run("masterySkillFor('math','word',{display:'<div class=\"story-scene addition\">'})"), 'math_word_add');
  assert.equal(run("masterySkillFor('math','word',{display:'<div class=\"story-scene subtraction\">'})"), 'math_word_sub');
  assert.equal(run("masterySkillFor('math','word',{storyType:'two-step'})"), 'math_word_two_step');
  assert.equal(run("masterySkillFor('math','clock',{clockTask:{targetMinutes:90}})"), 'math_clock_half');
  assert.equal(run("masterySkillFor('math','clock',{clockTask:{targetMinutes:60}})"), 'math_clock_whole');
  assert.equal(run("masterySkillFor('math','life-tools',{prompt:'钟面上是几点半？'})"), 'math_clock_half');
  assert.equal(run("masterySkillFor('english','en-animals',{prompt:'听一听'})"), 'en_listen');
  assert.equal(run("masterySkillFor('science','sort',{prompt:'它属于哪一类？'})"), 'sci_classify');
  assert.equal(run("masterySkillFor('science','sort',{prompt:'哪一个不是同一类？'})"), 'sci_odd');
  assert.equal(run("masterySkillFor('unknown','game',{})"), '');
});

test('first-try accuracy, hints, recovery, and days of retention determine mastery', () => {
  context.mastery = {};
  saves = 0;
  for (let i=0;i<5;i++) record('math','add10',{prompt:'8 + 7 = ?'}, {correct:true, firstTry:true, hintUsed:false, elapsedMs:1200});
  let metrics = JSON.parse(run("JSON.stringify(masteryMetrics(mastery.math_carry_add))"));
  assert.equal(saves, 5);
  assert.equal(metrics.firstAttempts, 5);
  assert.equal(metrics.firstCorrect, 5);
  assert.equal(metrics.correctDays, 1);
  assert.equal(metrics.level, 2, 'one day of success is familiar, not yet mastered');

  today = '2026-12-22';
  record('math','add10',{prompt:'8 + 7 = ?'}, {correct:true, firstTry:true});
  today = '2026-12-23';
  record('math','add10',{prompt:'8 + 7 = ?'}, {correct:true, firstTry:true});
  metrics = JSON.parse(run("JSON.stringify(masteryMetrics(mastery.math_carry_add))"));
  assert.equal(metrics.correctDays, 3);
  assert.ok(metrics.score >= 82);
  assert.equal(metrics.level, 3, 'three successful days promote to mastered');

  record('math','add10',{prompt:'8 + 7 = ?'}, {correct:false, firstTry:true, hintUsed:false});
  record('math','add10',{prompt:'8 + 7 = ?'}, {correct:true, firstTry:false, hintUsed:true});
  const stored = JSON.parse(run('JSON.stringify(mastery.math_carry_add)'));
  assert.equal(stored.firstCorrect, 7);
  assert.equal(stored.hintUses, 1);
  assert.equal(stored.recoveries, 1);
  assert.equal(stored.lastResult, 'correct');
  assert.equal(stored.nextReviewDate, '2026-12-24');
});

test('wrong first attempts schedule immediate review and weak skills lead recommendations', () => {
  context.mastery = {};
  today = '2026-12-21';
  record('math','add10',{prompt:'9 + 8 = ?'}, {correct:false, firstTry:true});
  let stored = JSON.parse(run('JSON.stringify(mastery.math_carry_add)'));
  assert.equal(stored.firstAttempts, 1);
  assert.equal(stored.firstCorrect, 0);
  assert.equal(stored.nextReviewDate, today);
  const recommendations = JSON.parse(run('JSON.stringify(masteryRecommendations(2))'));
  assert.equal(recommendations.length, 1);
  assert.equal(recommendations[0].name, '一位数进位加法');
  assert.equal(recommendations[0].gid, 'add10');
  assert.match(recommendations[0].reason, /掌握度 0%.*补牢/);
  assert.equal(recommendations[0].mastery, true);
});
