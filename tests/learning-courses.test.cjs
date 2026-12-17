const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({window: {}});
for (const file of [
  'hanzi-bank.js', 'hanzi-curriculum.js', 'hanzi-words.js',
  'hanzi-words-curated.js', 'hanzi-learning.js', 'pinyin-course.js'
]){
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context);
}

test('hanzi theme lessons use active characters with pronunciation and word examples', () => {
  const active = new Set(context.window.CHAR_BANK.map(entry => entry.c));
  const entries = new Map(context.window.CHAR_BANK.map(entry => [entry.c, entry]));
  const words = context.window.HANZI_WORDS;
  for (const group of context.window.HANZI_LEARNING_GROUPS){
    assert.ok(group.characters.length > 0, `empty group ${group.id}`);
    for (const character of group.characters){
      assert.ok(active.has(character), `inactive character ${character} in ${group.id}`);
      assert.ok(entries.get(character).py, `missing pronunciation for ${character}`);
      assert.ok(Array.isArray(words[character]) && words[character].length, `missing examples for ${character}`);
    }
  }
  for (const character of Object.keys(context.window.HANZI_CHARACTER_CLUES)){
    assert.ok(active.has(character), `clue for inactive character ${character}`);
  }
});

test('pinyin course covers the full sound progression and valid quiz answers', () => {
  const units = context.window.PINYIN_COURSE;
  assert.deepEqual(Array.from(units, unit => unit.id), [
    'initials','finals','tones','whole','two-spelling','three-spelling'
  ]);
  assert.equal(units[0].cards.length, 23);
  assert.equal(units[1].cards.length, 24);
  assert.equal(units[2].cards.length, 4);
  assert.equal(units[3].cards.length, 16);
  for (const unit of units){
    assert.ok(unit.cards.every(card => card.symbol && card.sound && card.note), `incomplete card in ${unit.id}`);
    assert.ok(unit.quiz.length >= 2, `missing practice quiz in ${unit.id}`);
    for (const question of unit.quiz){
      assert.ok(question.options.includes(question.answer), `invalid answer in ${unit.id}`);
      assert.ok(question.hint, `missing hint in ${unit.id}`);
    }
  }
});

test('hanzi scenes contain their target and games have one unambiguous answer', () => {
  const active = new Set(context.window.CHAR_BANK.map(entry => entry.c));
  for (const [character, scene] of Object.entries(context.window.HANZI_SCENES)){
    assert.ok(active.has(character), `inactive scene character ${character}`);
    assert.ok(scene[0] && scene[1].includes(character), `invalid scene for ${character}`);
  }
  for (const group of context.window.HANZI_LEARNING_GROUPS){
    for (const character of group.characters){
      assert.ok(context.window.HANZI_SCENES[character], `missing scene for ${character}`);
    }
  }
  for (const game of context.window.HANZI_MINI_GAMES){
    assert.ok(game.hint && game.prompt);
    assert.equal(game.options.filter(option => option === game.answer).length, 1);
    assert.equal(new Set(game.options).size, game.options.length);
    assert.ok(game.options.every(option => active.has(option)));
  }
  assert.ok(context.window.HANZI_MINI_GAMES.length >= 40);
  assert.equal(new Set(context.window.HANZI_MINI_GAMES.map(game => game.prompt)).size,
    context.window.HANZI_MINI_GAMES.length);
});
