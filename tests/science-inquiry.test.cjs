const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const dataStart = source.indexOf('const LABS = [');
const stateStart = source.indexOf('let LAB = {', dataStart);
const flowEnd = source.indexOf('\nfunction currentDifficultyLevel(', stateStart);
assert.ok(dataStart >= 0 && stateStart > dataStart && flowEnd > stateStart);

const nodes = {
  labGrid:{innerHTML:'',style:{}}, labDetail:{innerHTML:'',style:{}}
};
const events = [];
const context = vm.createContext({
  EXTRA:{}, $:selector => nodes[selector.slice(1)],
  showScreen:name => events.push('screen:'+name), escapeText:String,
  sfx:name => events.push('sfx:'+name), todayStr:() => '2026-12-21',
  saveExtra:() => events.push('saveExtra'),
  grantReward:(stars) => events.push('reward:'+stars),
  extraArr:key => { if (!Array.isArray(context.EXTRA[key])) context.EXTRA[key] = []; return context.EXTRA[key]; }
});
vm.runInContext(source.slice(dataStart, stateStart) + '\nthis.__LABS = LABS;', context);
vm.runInContext(source.slice(stateStart, flowEnd), context);
const labs = JSON.parse(JSON.stringify(context.__LABS));
const run = code => vm.runInContext(code, context);

test('all ten science labs include prediction, observation, and conclusion inquiry steps', () => {
  assert.equal(labs.length, 10);
  assert.deepEqual(labs.map(lab => lab.id), ['rainbow','float','bean','ice','shadow','volcano','magnet','bridge','sound','evaporate']);
  for (const lab of labs){
    assert.ok(lab.mats.length >= 2 && lab.steps.length >= 4 && lab.principle);
    assert.ok(lab.prediction.q && lab.prediction.options.length === 3);
    assert.ok(lab.observation.q && lab.observation.options.length === 3);
    assert.ok(lab.observation.options.includes(lab.observation.answer));
    assert.ok(lab.conclusion.q && lab.conclusion.options.length === 3);
    assert.ok(lab.conclusion.options.includes(lab.conclusion.answer));
    assert.equal(new Set(lab.observation.options).size, 3);
    assert.equal(new Set(lab.conclusion.options).size, 3);
  }
  assert.match(labs.find(lab => lab.id === 'volcano').safe, /家长陪同/);
});

test('a lab cannot be completed by only pressing next; evidence is recorded step by step', () => {
  run(`openLabDetail('float')`);
  assert.equal(run('LAB.step'), 0);
  assert.match(nodes.labDetail.innerHTML, /猜一猜/);
  assert.doesNotMatch(nodes.labDetail.innerHTML, /记一记|想一想|完成探究记录/);

  run('selectLabPrediction(0)');
  assert.equal(run('LAB.prediction'), 0);
  assert.match(nodes.labDetail.innerHTML, /做一做/);
  assert.match(nodes.labDetail.innerHTML, /预测已记录/);
  assert.doesNotMatch(nodes.labDetail.innerHTML, /记一记/);

  run('LAB.step = LAB.lab.steps.length; renderLabDetail()');
  assert.match(nodes.labDetail.innerHTML, /记一记/);
  assert.doesNotMatch(nodes.labDetail.innerHTML, /想一想|完成探究记录/);

  const observationWrong = run('LAB.lab.observation.options.findIndex(option => option !== LAB.lab.observation.answer)');
  run(`answerLabObservation(${observationWrong})`);
  assert.equal(run('LAB.observation'), null);
  assert.equal(run('LAB.observationTried.length'), 1);
  assert.match(run('LAB.feedback'), /再仔细观察/);

  const observationRight = run('LAB.lab.observation.options.indexOf(LAB.lab.observation.answer)');
  run(`answerLabObservation(${observationRight})`);
  assert.equal(run('LAB.observation'), '积木和水果');
  assert.match(nodes.labDetail.innerHTML, /想一想/);
  assert.doesNotMatch(nodes.labDetail.innerHTML, /完成探究记录/);

  const conclusionWrong = run('LAB.lab.conclusion.options.findIndex(option => option !== LAB.lab.conclusion.answer)');
  run(`answerLabConclusion(${conclusionWrong})`);
  assert.equal(run('LAB.conclusion'), null);
  assert.match(run('LAB.feedback'), /结合刚才的观察/);
  const conclusionRight = run('LAB.lab.conclusion.options.indexOf(LAB.lab.conclusion.answer)');
  run(`answerLabConclusion(${conclusionRight})`);
  assert.ok(run('LAB.conclusion'));
  assert.match(nodes.labDetail.innerHTML, /完成探究记录/);
  assert.match(nodes.labDetail.innerHTML, /物体有的浮、有的沉/);
});

test('finishing saves the child prediction, observation, and conclusion for that profile', () => {
  events.length = 0;
  run('finishLab()');
  const record = JSON.parse(run('JSON.stringify(EXTRA.labRecords.float)'));
  assert.equal(record.prediction, '沉下去');
  assert.equal(record.observation, '积木和水果');
  assert.equal(record.conclusion, '它们相对较轻，有些内部还有空气');
  assert.equal(record.date, '2026-12-21');
  assert.deepEqual(events.filter(event => event.startsWith('reward:')), ['reward:3']);
  run('finishLab()');
  assert.deepEqual(events.filter(event => event.startsWith('reward:')), ['reward:3'], 'repeating a lab does not farm stars');
});
