const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const homeStart = appSource.indexOf('function renderSubjectGrid(');
const homeEnd = appSource.indexOf('\nfunction openGame(', homeStart);
assert.ok(homeStart >= 0 && homeEnd > homeStart);

test('home prioritizes the continue card, daily tasks, and subjects without dashboard blocks', () => {
  const start = html.indexOf('<section class="screen" id="scr-home">');
  const end = html.indexOf('</section>', start);
  assert.ok(start >= 0 && end > start);
  const home = html.slice(start, end);

  const continueIndex = home.indexOf('id="continueLearningCard"');
  const tasksIndex = home.indexOf('id="taskList"');
  const subjectsIndex = home.indexOf('id="subjectGrid"');
  assert.ok(continueIndex > home.indexOf('id="homeChips"'));
  assert.ok(tasksIndex > continueIndex);
  assert.ok(subjectsIndex > tasksIndex);
  assert.doesNotMatch(home, /家庭总排名|家长报告|打卡日历|装扮橱窗|quick-link|rec-row/);

  const nav = html.slice(html.indexOf('<nav class="bottom-nav"'), html.indexOf('</nav>', html.indexOf('<nav class="bottom-nav"')));
  assert.deepEqual(Array.from(nav.matchAll(/data-main-tab="([^"]+)"/g), match => match[1]), ['home','learn','review','my']);
  assert.match(html, /id="scr-parent-center"/);
  assert.match(html, /id="parentCenterGrid"/);
  assert.match(appSource, /action:"openParentCenter\(\)"/);
});

test('continue card shows recommendation progress and opens its lesson', () => {
  const calls = [];
  const continueButton = {onclick:null};
  const continueContainer = {
    _innerHTML:'',
    set innerHTML(value){ this._innerHTML = value; },
    get innerHTML(){ return this._innerHTML; },
    querySelector(){ return continueButton; }
  };
  const nodes = {
    '#helloName':{textContent:''},
    '#homeChips':{innerHTML:''},
    '#continueLearningCard':continueContainer,
    '#taskList':{innerHTML:''},
    '#subjectGrid':{innerHTML:''}
  };
  const context = vm.createContext({
    P:{name:'小星'}, stats:{add10:{a:5,c:4}},
    SUBJECT_META:[{id:'math',name:'数学',desc:'数字与计算',cls:'c-math'}],
    GAMES:{math:[{id:'add10'}]},
    getLearningRecommendations:() => [{
      type:'game', sid:'math', gid:'add10', subject:'数学', name:'10以内加法', reason:'继续练习'
    }],
    appIconSvg:() => '<svg class="ui-icon"></svg>',
    escapeText:String,
    subjectStars:() => 8,
    renderTasks:() => calls.push('tasks'),
    renderStudyClock:() => calls.push('clock'),
    updateHUD:() => calls.push('hud'),
    openGame:(sid,gid) => calls.push(`game:${sid}:${gid}`),
    openReview:() => calls.push('review'),
    $:selector => nodes[selector] || null
  });
  vm.runInContext(appSource.slice(homeStart, homeEnd), context);
  vm.runInContext('renderHome()', context);

  assert.equal(nodes['#helloName'].textContent, '小星');
  assert.match(continueContainer.innerHTML, /10以内加法/);
  assert.match(continueContainer.innerHTML, /已练 5 题 · 正确率 80%/);
  assert.match(continueContainer.innerHTML, /继续学习/);
  assert.match(nodes['#subjectGrid'].innerHTML, /数学/);
  continueButton.onclick();
  assert.deepEqual(calls, ['tasks','clock','hud','game:math:add10']);
});
