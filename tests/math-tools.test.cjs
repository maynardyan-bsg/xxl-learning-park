const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(root, 'math-tools.js'), 'utf8'), context);
const model = context.window.MathTools.model;

test('counting operations cover the whole 0–10 range without negative results', () => {
  for (let a = 0; a <= 10; a++){
    for (let b = 0; b <= 10; b++){
      assert.equal(model.countResult(a, b, 'add'), `${a} + ${b} = ${a + b}`);
      if (a >= b) assert.equal(model.countResult(a, b, 'subtract'), `${a} − ${b} = ${a - b}`);
      else assert.match(model.countResult(a, b, 'subtract'), /第二组比第一组多/);
    }
  }
  assert.equal(model.clamp(-1, 0, 20), 0);
  assert.equal(model.clamp(21, 0, 20), 20);
});

test('clock hands and half-hour steps wrap correctly across 12', () => {
  assert.equal(model.changeTime(0, -30), 690);
  assert.equal(model.changeTime(690, 30), 0);
  assert.equal(model.changeTime(690, 60), 30);
  for (let minutes = 0; minutes < 720; minutes += 30){
    const angles = model.clockAngles(minutes);
    assert.equal(angles.hour, minutes / 2);
    assert.equal(angles.minute, (minutes % 60) * 6);
  }
  assert.equal(model.clockAngles(90).hour, 45);
  assert.equal(model.clockAngles(90).minute, 180);
});

test('math tools are reachable and included in the offline cache', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(html, /id="scr-math-tools"/);
  assert.match(html, /src="math-tools\.js"/);
  assert.match(app, /fn:"openMathTools\(\)"/);
  assert.match(worker, /'math-tools\.js'/);
});

function createUI(){
  const all = [];
  class Element {
    constructor(dataset = {}){
      this.dataset = dataset;
      this.attributes = {};
      this.textContent = '';
      this.innerHTML = '';
      this.offsetLeft = 0;
      this.offsetWidth = 48;
      this.clientWidth = 300;
      this.scrollLeft = 0;
      this.hidden = false;
      this.disabled = false;
      all.push(this);
    }
    setAttribute(name, value){ this.attributes[name] = String(value); }
    appendChild(child){ child.offsetLeft = all.filter(node => node.dataset.number !== undefined).length * 53; }
    closest(){ return this; }
    contains(node){ return all.includes(node); }
    addEventListener(name, callback){ this.listener = callback; }
    querySelectorAll(selector){
      const key = selector.match(/^\[data-(\w+)\]$/)[1];
      return all.filter(node => node.dataset[key] !== undefined);
    }
    querySelector(selector){
      const [, key, value] = selector.match(/^\[data-(\w+)="([^"]+)"\]$/);
      return all.find(node => node.dataset[key] === value);
    }
    click(){ if (!this.disabled) rootElement.listener({target:this}); }
  }
  const nodes = {};
  for (const id of ['mathTools','mathCountA','mathCountB','mathCountResult','mathNumberLine','mathLineResult',
    'mathClock','mathClockNumbers','mathHourHand','mathMinuteHand','mathClockResult','mathShapeBoard','mathShapeStatus']){
    nodes[id] = new Element();
  }
  const rootElement = nodes.mathTools;
  for (const name of ['count','line','clock','shapes']){
    new Element({tab:name});
    new Element({panel:name});
  }
  for (const action of ['count-a-minus','count-a-plus','count-b-minus','count-b-plus','count-reset',
    'operation-add','operation-subtract','line-minus','line-plus','line-reset','clock-hour-minus',
    'clock-hour-plus','clock-minute-minus','clock-minute-plus','clock-reset','shapes-reset']){
    new Element({action});
  }
  for (const shape of ['circle','square','triangle','rectangle','erase']) new Element({shape});
  const document = {
    getElementById:id => nodes[id],
    createElement:() => new Element(),
    createElementNS:() => new Element()
  };
  const sandbox = vm.createContext({window:{}, document});
  vm.runInContext(fs.readFileSync(path.join(root, 'math-tools.js'), 'utf8'), sandbox);
  const tools = sandbox.window.MathTools;
  tools.open();
  return {
    tools, nodes,
    find:(key, value) => rootElement.querySelector(`[data-${key}="${value}"]`)
  };
}

test('tool interactions update displays, respect boundaries, and reset on reopening', () => {
  const ui = createUI();
  const click = (key, value) => ui.find(key, value).click();
  for (let n = 0; n < 11; n++) click('action','count-a-plus');
  click('action','count-b-plus');
  assert.equal(ui.nodes.mathCountResult.textContent, '10 + 1 = 11');
  assert.equal(ui.find('action','count-a-plus').disabled, true);
  click('action','operation-subtract');
  assert.equal(ui.nodes.mathCountResult.textContent, '10 − 1 = 9');
  click('tab','line');
  click('number','19');
  click('action','line-plus');
  assert.equal(ui.nodes.mathLineResult.textContent, '19 + 1 = 20');
  assert.equal(ui.find('action','line-plus').disabled, true);
  click('tab','clock');
  click('action','clock-minute-minus');
  assert.equal(ui.nodes.mathClockResult.textContent, '11 点半（11:30）');
  assert.equal(ui.nodes.mathHourHand.attributes.transform, 'rotate(345 120 120)');
  click('tab','shapes');
  click('shape','triangle');
  click('cell','0');
  assert.match(ui.find('cell','0').attributes['aria-label'], /三角形/);
  click('shape','erase');
  click('cell','0');
  assert.match(ui.find('cell','0').attributes['aria-label'], /空/);
  click('shape','square');
  click('cell','1');
  click('action','shapes-reset');
  assert.match(ui.find('cell','1').attributes['aria-label'], /空/);
  ui.tools.open();
  assert.equal(ui.nodes.mathCountResult.textContent, '0 + 0 = 0');
  assert.equal(ui.nodes.mathClockResult.textContent, '12 点整（12:00）');
  assert.equal(ui.find('tab','count').attributes['aria-pressed'], 'true');
});
