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

test('gradual clockwise minute controls show smooth hour-hand progression and clockwise trails', () => {
  const html = ClockPractice.markup(180);
  assert.match(html, /data-clock-slider/);
  assert.match(html, /data-clock-minute-handle/);
  assert.match(html, /data-clock-minute-arc/);
  assert.match(html, /data-clock-hour-arc/);
  assert.match(html, /data-clock-hour-origin/);
  assert.match(html, /data-clock-action="step-5"/);
  assert.match(html, /data-clock-action="step-15"/);
  assert.match(html, /data-clock-action="play-clockwise"/);
  assert.match(html, /class="clock-cw-guide"/);

  const staticHtml = ClockPractice.markup(180, {controls:false, readout:false});
  assert.doesNotMatch(staticHtml, /data-clock-slider|data-clock-minute-handle|data-clock-hour-arc|clock-cw-guide/);

  assert.deepEqual(JSON.parse(JSON.stringify(model.formatTime(195))), {label:'3 点 15 分', digital:'3:15'});
  assert.match(model.guidance(195), /长针顺时针指向 3，短针离开 3 正慢慢走向 4/);
  assert.match(model.sweepSummary(180, 30), /半圈（30分钟）.*3 和 4 正中间/);
  assert.match(model.sweepSummary(180, 60), /1 整圈.*从 3 走到 4/);
  assert.match(model.sweepSummary(180, -10), /逆时针.*1→2→3/);
  assert.equal(model.arcPath(120, 120, 48, 90, 0), '');
  assert.match(model.arcPath(120, 120, 48, 90, 15), /^M .* A 48 48 0 0 1 /);
  assert.match(model.arcPath(120, 120, 72, 0, 360), /A 72 72 0 1 1 .* A 72 72 0 1 1/);

  function element(dataset = {}){
    const classes = new Set();
    return {
      attributes:{}, dataset, innerHTML:'', textContent:'', value:'0', disabled:false, listeners:{},
      classList:{
        add(name){ classes.add(name); },
        remove(name){ classes.delete(name); },
        toggle(name, force){ if (force) classes.add(name); else classes.delete(name); },
        contains:name => classes.has(name)
      },
      setAttribute(name, value){ this.attributes[name] = String(value); },
      addEventListener(name, callback){ this.listeners[name] = callback; },
      getBoundingClientRect(){ return {left:0, top:0, width:240, height:240}; }
    };
  }
  const face = element();
  const hour = element();
  const minute = element();
  const handle = element();
  const minuteArc = element();
  const hourArc = element();
  const hourOrigin = element();
  const guidance = element();
  const sweepNote = element();
  const slider = element();
  const numbers = Array.from({length:12}, (_, index) => element({clockNumber:String(index+1)}));
  const actions = ['step-5','step-15','play-clockwise','set-whole','set-half','undo','reset']
    .map(name => element({clockAction:name}));
  const container = {
    dataset:{},
    querySelector(selector){
      return {
        '[data-clock-face]':face, '[data-clock-hour]':hour, '[data-clock-minute]':minute,
        '[data-clock-minute-handle]':handle, '[data-clock-minute-arc]':minuteArc,
        '[data-clock-hour-arc]':hourArc, '[data-clock-hour-origin]':hourOrigin,
        '[data-clock-guidance]':guidance, '[data-clock-sweep-note]':sweepNote,
        '[data-clock-slider]':slider
      }[selector] || null;
    },
    querySelectorAll(selector){
      if (selector === '[data-clock-action]') return actions;
      if (selector === '[data-clock-number]') return numbers;
      return [];
    }
  };

  const control = ClockPractice.bind(container, 180);
  assert.equal(control.getLabel(), '3 点整');
  assert.equal(hourOrigin.attributes.opacity, '0');
  assert.equal(hourArc.attributes.d, '');

  // Gradually slide minute hand clockwise: 0 -> 15 -> 30 -> 60
  slider.listeners.pointerdown();
  slider.value = '15';
  slider.listeners.input();
  assert.equal(control.getMinutes(), 195);
  assert.equal(control.getLabel(), '3 点 15 分');
  assert.equal(hour.attributes.transform, 'rotate(97.5 120 120)');
  assert.equal(minute.attributes.transform, 'rotate(90 120 120)');
  assert.equal(handle.attributes.transform, 'rotate(90 120 120)');
  assert.equal(hourOrigin.attributes.opacity, '1');
  assert.equal(hourOrigin.attributes.transform, 'rotate(90 120 120)');
  assert.ok(hourArc.attributes.d.startsWith('M '));
  assert.ok(minuteArc.attributes.d.startsWith('M '));
  assert.equal(actions[3].attributes['aria-pressed'], 'false');
  assert.equal(actions[4].attributes['aria-pressed'], 'false');

  slider.value = '60';
  slider.listeners.input();
  slider.listeners.change();
  assert.equal(control.getMinutes(), 240);
  assert.equal(control.getLabel(), '4 点整');
  assert.equal(hour.attributes.transform, 'rotate(120 120 120)');
  assert.match(sweepNote.textContent, /1 整圈.*从 3 走到 4/);

  // Undo reverts the entire slide in one step
  actions[5].onclick();
  assert.equal(control.getMinutes(), 180);
  assert.equal(hourOrigin.attributes.opacity, '0');

  // Step buttons advance clockwise smoothly
  actions[0].onclick();
  assert.equal(control.getMinutes(), 185);
  assert.equal(hour.attributes.transform, 'rotate(92.5 120 120)');
  actions[1].onclick();
  assert.equal(control.getMinutes(), 200);
  assert.equal(hour.attributes.transform, 'rotate(100 120 120)');

  // Direct dragging on minute handle across 12 advances hour clockwise
  control.setMinutes(235); // 3:55 (minute at 330 deg)
  handle.listeners.pointerdown({pointerId:1, clientX:85, clientY:60, preventDefault(){}});
  // Move clockwise to 12 o'clock (0 deg) then 1 o'clock (30 deg -> 4:05)
  handle.listeners.pointermove({pointerId:1, clientX:120, clientY:40});
  handle.listeners.pointermove({pointerId:1, clientX:160, clientY:50});
  handle.listeners.pointerup({pointerId:1});
  assert.equal(control.getMinutes(), 245);
  assert.equal(control.getLabel(), '4 点 5 分');
  assert.equal(control.getSweepDelta(), 10);
  assert.equal(hour.attributes.transform, 'rotate(122.5 120 120)');
});
