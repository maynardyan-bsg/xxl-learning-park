const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const hintsStart = source.indexOf('function getQuestionHintSteps(question, gameId){');
const hintsEnd = source.indexOf('\nfunction renderQuestion(savedQuestion)', hintsStart);
assert.ok(hintsStart !== -1 && hintsEnd !== -1);
const snapshotStart = source.indexOf('function snapshotQuestion(q){');
const snapshotEnd = source.indexOf('\nfunction questionKey', snapshotStart);
assert.ok(snapshotStart !== -1 && snapshotEnd !== -1);

function setupHints(){
  const context = vm.createContext({document:{createElement:()=>({
    children:[], setAttribute(){}, append(...children){this.children.push(...children);},
    appendChild(child){this.children.push(child);}
  })}});
  vm.runInContext(source.slice(hintsStart, hintsEnd), context);
  return context;
}

test('builds accurate stepwise hints for addition and subtraction', () => {
  const context = setupHints();
  const addition = JSON.parse(context.eval ? context.eval('JSON.stringify(getQuestionHintSteps({prompt:"9 + 5 = ?",options:[{label:"14",ok:true}]}, "add20"))')
    : vm.runInContext('JSON.stringify(getQuestionHintSteps({prompt:"9 + 5 = ?",options:[{label:"14",ok:true}]}, "add20"))', context));
  assert.match(addition[0], /拆成 1 和 4/);
  assert.match(addition[1], /加上剩下的 4/);
  assert.match(addition.at(-1), /正确答案是“14”/);

  const subtraction = JSON.parse(vm.runInContext(
    'JSON.stringify(getQuestionHintSteps({prompt:"12 − 5 = ?",options:[{label:"7",ok:true}]}, "sub20"))', context
  ));
  assert.match(subtraction[0], /回到 10/);
  assert.match(subtraction.at(-1), /正确答案是“7”/);
});

test('reveals one hint step at a time and includes the final explanation', () => {
  const context = setupHints();
  const box = {
    children:[],
    querySelector(){ return null; },
    appendChild(child){ this.children.push(child); }
  };
  vm.runInContext(`
    const box = globalThis.testBox;
    showQuestionHints(box, {
      prompt:'选择词语', explanation:'它最符合句子的意思。',
      hintSteps:['先读完整句子。','找一找关键词。'],
      options:[{label:'正确词',ok:true},{label:'其他词',ok:false}]
    }, 'sent');
  `, Object.assign(context, {testBox:box}));
  const panel = box.children[0];
  const text = panel.children[1];
  const button = panel.children[2];
  button.onclick();
  assert.equal(text.textContent, '先读完整句子。');
  button.onclick();
  assert.equal(text.textContent, '找一找关键词。');
  button.onclick();
  assert.match(text.textContent, /正确答案是“正确词”/);
  assert.match(text.textContent, /符合句子的意思/);
  assert.equal(button.disabled, true);
});

test('persists hint steps and explanations with review questions', () => {
  const context = vm.createContext({});
  vm.runInContext(source.slice(snapshotStart, snapshotEnd), context);
  const question = vm.runInContext(`snapshotQuestion({
    prompt:'9 + 5 = ?', display:'9 + 5 = ?', explanation:'凑十后再加。',
    hintSteps:['先拆数。','再合起来。'],
    options:[{label:'14',ok:true}]
  })`, context);
  assert.deepEqual(Array.from(question.hintSteps), ['先拆数。','再合起来。']);
  assert.equal(question.explanation, '凑十后再加。');
});
