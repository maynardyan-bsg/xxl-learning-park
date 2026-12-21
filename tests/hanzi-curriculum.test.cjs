const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({window: {}});
for (const file of ['hanzi-bank.js', 'hanzi-curriculum.js', 'hanzi-words.js', 'hanzi-words-curated.js']){
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
}

const {CHAR_BANK, CHAR_BANK_BY_GRADE, CHAR_BANK_BY_LEVEL, HANZI_WORDS, HANZI_WORD_READINGS} = context.window;

test('builds a 690-character grade-one foundation and a 200-character grade-two extension', () => {
  assert.equal(CHAR_BANK_BY_GRADE[1].length, 690);
  assert.equal(CHAR_BANK_BY_GRADE[2].length, 200);
  assert.equal(CHAR_BANK_BY_LEVEL[1].length, 500);
  assert.equal(CHAR_BANK_BY_LEVEL[2].length, 390);
  assert.equal(CHAR_BANK.length, 890);
  assert.equal(new Set(CHAR_BANK.map(entry => entry.c)).size, CHAR_BANK.length);
  assert.ok(CHAR_BANK_BY_GRADE[1].every(entry => entry.grade === 1));
  assert.ok(CHAR_BANK_BY_GRADE[2].every(entry => entry.grade === 2));
  assert.ok(CHAR_BANK_BY_LEVEL[1].every(entry => entry.grade === 1));
  assert.equal(new Set([...CHAR_BANK_BY_LEVEL[1], ...CHAR_BANK_BY_LEVEL[2]].map(entry => entry.c)).size, 890);
});

test('prioritizes familiar characters and omits the excluded mature topics', () => {
  const active = new Set(CHAR_BANK.map(entry => entry.c));
  for (const character of '爸爷奶妹羊兔鸡鸭鹅猪虎夏秋冬雪蓝绿唱歌跳舞'){
    assert.ok(active.has(character), `missing familiar character ${character}`);
  }
  for (const character of '政杀税罪枪炮'){
    assert.ok(!active.has(character), `unexpected mature-topic character ${character}`);
  }
  assert.ok(!CHAR_BANK_BY_LEVEL[1].some(entry => '斯而于者意所然'.includes(entry.c)));
});

test('provides age-appropriate examples and labels polyphonic readings', () => {
  const unsuitableWords = new Set([
    '妈的', '你妈', '朋克', '朋党', '中校', '上校', '发春',
    '鸟道', '鸟事', '好鸟', '不月', '人球', '杀人', '他杀',
    '的姐', '一姐', '姐们', '马但', '他性', '业大', '重又', '又及',
    '和政', '政和', '人相', '大化', '在教', '不儿', '原人', '中声',
    '人师', '作件', '得直', '克国', '法克', '里社', '会阴', '下阴',
    '阴道', '龟头', '人精', '精子', '吗啡', '吗啉', '吗哪', '要击',
    '人流', '中流', '上云', '一哥', '哥们', '出包', '大田'
  ]);
  for (const {c} of CHAR_BANK){
    const examples = HANZI_WORDS[c];
    assert.ok(Array.isArray(examples) && examples.length >= 2, `missing examples for ${c}`);
    for (const word of examples){
      assert.ok(Array.from(word).includes(c), `${word} does not contain ${c}`);
      assert.ok(!unsuitableWords.has(word), `unsuitable example ${word} for ${c}`);
    }
  }
  assert.deepEqual(Array.from(HANZI_WORDS['姐']), ['姐姐', '姐妹', '表姐']);
  assert.deepEqual(Array.from(HANZI_WORDS['吗']), ['好吗', '对吗', '是吗']);
  assert.deepEqual(Array.from(HANZI_WORDS['精']), ['精彩', '精神', '精心']);
  assert.equal(HANZI_WORD_READINGS['只']['一只'], 'zhī');
  assert.equal(HANZI_WORD_READINGS['只']['只有'], 'zhǐ');
  assert.equal(HANZI_WORD_READINGS['漂']['漂亮'], 'piào');
});

test('switches and persists the selected practice level', () => {
  const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const start = source.indexOf('function setHanziLevel(level){');
  const end = source.indexOf('\nfunction markCharacterKnown', start);
  assert.ok(start !== -1 && end !== -1);

  let saves = 0;
  let renders = 0;
  const app = vm.createContext({
    CHAR_BANK_BY_LEVEL,
    EXTRA: {},
    saveExtra: () => { saves++; },
    renderQuestion: () => { renders++; }
  });
  vm.runInContext('let hanziLevel = 1;\n' + source.slice(start, end), app);
  vm.runInContext('setHanziLevel(2)', app);

  assert.equal(vm.runInContext('hanziLevel', app), 2);
  assert.equal(app.EXTRA.hanziLevel, 2);
  assert.equal(saves, 1);
  assert.equal(renders, 1);
  assert.throws(() => vm.runInContext('setHanziLevel(3)', app), /Unsupported hanzi level/);
});
