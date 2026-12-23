const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const moduleSource = fs.readFileSync(path.join(root, 'clock-practice.js'), 'utf8');
const context = vm.createContext({window:{}});
vm.runInContext(moduleSource, context);
const ClockPractice = context.window.ClockPractice;
const model = ClockPractice.model;

test('clock model handles whole hours, half hours, and wrapping across 12', () => {
  assert.equal(model.changeTime(0, -30), 690);
  assert.equal(model.changeTime(690, 30), 0);
  assert.equal(model.changeTime(690, 60), 30);
  for (let minutes = 0; minutes < 720; minutes += 30){
    const angles = model.clockAngles(minutes);
    assert.equal(angles.hour, minutes / 2);
    assert.equal(angles.minute, (minutes % 60) * 6);
  }
  const plain = value => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(model.clockAngles(90)), {hour:45, minute:180});
  assert.deepEqual(plain(model.formatTime(0)), {label:'12 点整', digital:'12:00'});
  assert.deepEqual(plain(model.formatTime(690)), {label:'11 点半', digital:'11:30'});
});

test('interactive clock markup offers direct hour selection, whole/half choices, undo, and reset', () => {
  const html = ClockPractice.markup(90);
  assert.match(html, /data-clock-practice/);
  assert.match(html, /长针指向 6，短针在 1 和 2 中间/);
  assert.match(html, /data-clock-action="set-whole"/);
  assert.match(html, /data-clock-action="set-half"/);
  assert.match(html, /data-clock-action="undo"/);
  assert.match(html, /data-clock-action="reset"/);
  assert.equal((html.match(/data-clock-number="/g) || []).length, 12);
  assert.doesNotMatch(html, /data-clock-readout|现在拨到了|1点半/);
  const staticClock = ClockPractice.markup(90, {controls:false, readout:false});
  assert.match(staticClock, /data-clock-practice/);
  assert.match(staticClock, /data-clock-face/);
  assert.doesNotMatch(staticClock, /data-clock-action|data-clock-guidance|data-clock-readout|1 点半/);

  function element(dataset = {}){
    const classes = new Set();
    return {
      attributes:{}, dataset, innerHTML:'', disabled:false, listeners:{},
      classList:{
        toggle(name, force){ if (force) classes.add(name); else classes.delete(name); },
        contains:name => classes.has(name)
      },
      setAttribute(name, value){ this.attributes[name] = String(value); },
      addEventListener(name, callback){ this.listeners[name] = callback; }
    };
  }
  const face = element();
  const hour = element();
  const minute = element();
  const guidance = element();
  const numbers = Array.from({length:12}, (_, index) => element({clockNumber:String(index+1)}));
  const actions = ['set-whole','set-half','undo','reset']
    .map(name => element({clockAction:name}));
  const container = {
    dataset:{},
    querySelector(selector){
      return {
        '[data-clock-face]':face, '[data-clock-hour]':hour,
        '[data-clock-minute]':minute, '[data-clock-guidance]':guidance
      }[selector] || null;
    },
    querySelectorAll(selector){
      if (selector === '[data-clock-action]') return actions;
      if (selector === '[data-clock-number]') return numbers;
      return [];
    }
  };
  const changes = [];
  const control = ClockPractice.bind(container, 0, value => changes.push(value));
  assert.equal(control.getMinutes(), 0);
  assert.equal(control.getLabel(), '12 点整');
  assert.match(guidance.innerHTML, /短针指向 12，长针指向 12/);
  assert.equal(hour.attributes.transform, 'rotate(0 120 120)');
  assert.equal(numbers[11].attributes['aria-pressed'], 'true');
  assert.equal(actions[0].attributes['aria-pressed'], 'true');
  assert.equal(actions[2].disabled, true);
  assert.equal(actions[3].disabled, true);

  numbers[3].onclick();
  assert.equal(control.getMinutes(), 240);
  assert.equal(control.getLabel(), '4 点整');
  assert.match(guidance.innerHTML, /短针指向 4，长针指向 12/);
  assert.equal(hour.attributes.transform, 'rotate(120 120 120)');
  assert.equal(numbers[3].attributes['aria-pressed'], 'true');
  assert.equal(actions[2].disabled, false);

  actions[1].onclick();
  assert.equal(control.getMinutes(), 270);
  assert.equal(control.getLabel(), '4 点半');
  assert.match(guidance.innerHTML, /长针指向 6，短针在 4 和 5 中间/);
  assert.equal(hour.attributes.transform, 'rotate(135 120 120)');
  assert.equal(minute.attributes.transform, 'rotate(180 120 120)');
  assert.equal(actions[1].attributes['aria-pressed'], 'true');
  assert.equal(container.dataset.minutes, '270');
  assert.equal(changes.at(-1), 270);

  actions[2].onclick();
  assert.equal(control.getLabel(), '4 点整');
  actions[2].onclick();
  assert.equal(control.getLabel(), '12 点整');
  assert.equal(actions[2].disabled, true);

  actions[1].onclick();
  numbers[3].onclick();
  assert.equal(control.getLabel(), '4 点半', 'choosing an hour preserves the chosen half hour');
  numbers[5].listeners.keydown({key:'Enter', preventDefault(){}});
  assert.equal(control.getLabel(), '6 点半', 'clock numbers work with a keyboard');
  actions[3].onclick();
  assert.equal(control.getLabel(), '12 点整');
  assert.equal(actions[2].disabled, true);
  control.setMinutes(90);
  assert.equal(control.getLabel(), '1 点半');
  control.undo();
  assert.equal(control.getLabel(), '12 点整');
});

test('clock is moved into the math game and removed math tools stay gone', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.doesNotMatch(html, /id="scr-math-tools"|data-tab="(?:count|line|clock|shapes)"|data-panel="(?:count|line|clock|shapes)"/);
  assert.doesNotMatch(html, /数轴跳一跳|图形拼摆|数一数|src="math-tools\.js"/);
  assert.match(html, /src="clock-practice\.js"/);
  assert.equal(fs.existsSync(path.join(root, 'math-tools.js')), false);
  assert.doesNotMatch(app, /openMathTools|closeMathTools|MathTools|questionMathTools|data-math-tool|摆苹果试试|用数轴看看|数学操作工具/);
  assert.match(app, /\{id:'clock', name:'认识钟表'/);
  assert.match(app, /window\.ClockPractice\.bind\(box\.querySelector\('\[data-clock-practice\]'\)/);
  assert.match(app, /clockControl\.getMinutes\(\) === q\.clockTask\.targetMinutes/);
  assert.match(app, /clockTask:q\.clockTask \? \{/);
  assert.match(worker, /'clock-practice\.js'/);
  assert.doesNotMatch(worker, /'math-tools\.js'/);
});
