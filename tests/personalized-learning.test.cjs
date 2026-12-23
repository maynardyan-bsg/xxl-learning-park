const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const learningStart = source.indexOf('/* ================= 个性化推荐与学习计划 ================= */');
const learningEnd = source.indexOf('/* ================= 错题与复习 ================= */', learningStart);
assert.ok(learningStart !== -1 && learningEnd !== -1);
const dailyStart = source.indexOf('function ensureDaily(){');
const dailyEnd = source.indexOf('\nfunction renderTasks()', dailyStart);
assert.ok(dailyStart !== -1 && dailyEnd !== -1);
const studyDayStart = source.indexOf('function recordStudyDay(){');
const studyDayEnd = source.indexOf('\nfunction knownCharacterCount', studyDayStart);
assert.ok(studyDayStart !== -1 && studyDayEnd !== -1);

function setupLearning({stats = {}, reviewEntries = [], extra = {}, today} = {}){
  let saves = 0;
  let renders = 0;
  const context = vm.createContext({
    GAMES:{
      chinese:[
        {id:'py', name:'汉字认读', icon:'🔤', sub:'认识常用字', gen(){}},
        {id:'sent', name:'读句子', icon:'📖', sub:'句子练习', gen(){}}
      ],
      math:[
        {id:'add10', name:'10以内加法', icon:'➕', sub:'看图计算', gen(){}},
        {id:'add20', name:'20以内加法', icon:'➕', sub:'凑十法', gen(){}}
      ]
    },
    SUBJECT_META:[
      {id:'chinese', name:'语文'},
      {id:'math', name:'数学'}
    ],
    stats, reviewEntries, EXTRA:extra, reviewsAvailable:true, studyClockState:null,
    masteryRecommendations:() => [],
    saveExtra:() => { saves++; },
    renderPlan:() => { renders++; },
    todayStr:() => today || new Date().toLocaleDateString('en-CA')
  });
  context.extraArr = key => {
    if (!Array.isArray(context.EXTRA[key])) context.EXTRA[key] = [];
    return context.EXTRA[key];
  };
  vm.runInContext(source.slice(studyDayStart, studyDayEnd), context);
  vm.runInContext(source.slice(learningStart, learningEnd), context);
  return {
    context, run:code => vm.runInContext(code, context),
    get saves(){ return saves; },
    get renders(){ return renders; }
  };
}

test('recommends pending review first and then the weakest practiced game', () => {
  const app = setupLearning({
    stats:{
      add10:{a:5,c:4}, add20:{a:8,c:8}, py:{a:5,c:2}
    },
    reviewEntries:[
      {subject:'math',game:'add10',mastered:false},
      {subject:'chinese',game:'py',mastered:true}
    ]
  });
  const items = JSON.parse(app.run('JSON.stringify(getLearningRecommendations(2))'));
  assert.equal(items[0].type, 'review');
  assert.match(items[0].reason, /1 项待复习/);
  assert.equal(items[1].gid, 'py');
  assert.match(items[1].reason, /正确率 40%/);
});

test('recommends untried content when no mastery history exists', () => {
  const app = setupLearning();
  const items = JSON.parse(app.run('JSON.stringify(getLearningRecommendations(2))'));
  assert.equal(items.length, 2);
  assert.ok(items.every(item => item.type === 'game'));
  assert.ok(items.every(item => item.reason.includes('还没练过')));
  assert.notEqual(items[0].gid, items[1].gid);
});

test('stores per-child plan preferences and counts study days once', () => {
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  const app = setupLearning({today:todayString});
  assert.deepEqual(JSON.parse(app.run('JSON.stringify(getStudyPlanSettings())')), {
    daysPerWeek:5, minutesPerDay:10
  });

  app.run("setStudyPlanPreference('daysPerWeek','3'); setStudyPlanPreference('minutesPerDay','15')");
  assert.deepEqual(JSON.parse(app.run('JSON.stringify(EXTRA.studyPlan)')), {
    daysPerWeek:3, minutesPerDay:15
  });
  assert.equal(app.saves, 2);
  assert.equal(app.renders, 2);
  assert.throws(() => app.run("setStudyPlanPreference('daysPerWeek','4')"), /Unsupported study plan preference/);

  app.run('recordStudyDay(); recordStudyDay()');
  assert.deepEqual(Array.from(app.context.EXTRA.studyDays), [todayString]);
  assert.equal(app.run('studyDaysThisWeek()'), 1);
});

test('tracks daily correct answers and upgrades existing daily records', () => {
  const today = new Date();
  const todayString = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
  let studyDayCount = 0;
  const context = vm.createContext({
    P:{id:'child'}, startDate:Date.now(),
    daily:{date:todayString,tasks:[{id:'any5',prog:0,done:false}],subs:[]},
    TASK_POOL:[
      {id:'any5',target:5,type:'any',name:'any'},
      {id:'math5',target:5,type:'subject',sid:'math',name:'math'},
      {id:'cn5',target:5,type:'subject',sid:'chinese',name:'chinese'},
      {id:'en3',target:3,type:'subject',sid:'english',name:'english'}
    ],
    todayStr:() => todayString, saveDaily(){}, renderTasks(){},
    recordStudyDay(){ studyDayCount++; }
  });
  vm.runInContext(source.slice(dailyStart, dailyEnd), context);
  vm.runInContext("dailyEvent('answer','math')", context);
  assert.equal(context.daily.answers, 1);
  assert.equal(context.daily.tasks[0].prog, 1);
  assert.equal(studyDayCount, 1);
});

test('renders a child-specific pace, weekly progress, and mastery-based focus', () => {
  const start = source.indexOf('function renderPlan(){');
  const end = source.indexOf('\n/* ================= 家长报告 ================= */', start);
  assert.ok(start !== -1 && end !== -1);
  const elements = new Map(['planOwner','planDaysPerWeek','planMinutesPerDay','planWeek','planProgress','planFocus','planBody']
    .map(id => [id, {textContent:'',value:'',innerHTML:''}]));
  const recommendations = [
    {type:'review',icon:'📒',name:'错题与不认识的字',reason:'有 2 项待复习'},
    {type:'game',icon:'🔢',name:'10以内加法',sid:'math',gid:'add10',subject:'数学',reason:'正确率 40%',game:{name:'10以内加法'}},
    {type:'game',icon:'📖',name:'汉字认读',sid:'chinese',gid:'py',subject:'语文',reason:'还没练过',game:{name:'汉字认读'}}
  ];
  const context = vm.createContext({
    P:{name:'舒窈'}, startDate:Date.now(), daily:{answers:2},
    WEEKS:Array.from({length:12}, () => ['语文主题','数学主题','英语主题','科学主题']),
    SUBJECT_META:[
      {id:'chinese'}, {id:'math'}, {id:'english'}, {id:'science'}
    ],
    $:selector => elements.get(selector.slice(1)),
    getStudyPlanSettings:() => ({daysPerWeek:5,minutesPerDay:10}),
    ensureDaily(){}, studyDaysThisWeek:() => 3,
    getLearningRecommendations:() => recommendations,
    appIconSvg:() => '<svg class="ui-icon"></svg>',
    gameIconName:() => 'math',
    escapeText:value => String(value),
    todayStr:() => '2026-12-14'
  });
  vm.runInContext(source.slice(start, end), context);
  vm.runInContext('renderPlan()', context);

  assert.equal(elements.get('planOwner').textContent, '舒窈的专属学习计划');
  assert.equal(elements.get('planDaysPerWeek').value, '5');
  assert.equal(elements.get('planMinutesPerDay').value, '10');
  assert.match(elements.get('planProgress').textContent, /3\/5 天/);
  assert.match(elements.get('planProgress').textContent, /2\/5 题/);
  assert.match(elements.get('planFocus').innerHTML, /错题与不认识的字/);
  assert.match(elements.get('planBody').innerHTML, /加练：10以内加法/);
  assert.match(elements.get('planBody').innerHTML, /加练：汉字认读/);
});
