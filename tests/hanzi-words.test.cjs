const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({window: {}});
vm.runInContext(fs.readFileSync(path.join(root, 'hanzi-bank.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'hanzi-curriculum.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'hanzi-words.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'hanzi-words-curated.js'), 'utf8'), context);

test('every recognition character has unique word examples containing that character', () => {
  const characters = context.window.CHAR_BANK.map(entry => entry.c);
  const words = context.window.HANZI_WORDS;

  for (const character of characters){
    assert.ok(Array.isArray(words[character]) && words[character].length > 0, `missing words for ${character}`);
    assert.equal(new Set(words[character]).size, words[character].length, `duplicate words for ${character}`);
    for (const word of words[character]){
      assert.ok(Array.from(word).includes(character), `${word} does not contain ${character}`);
      assert.match(word, /^[\u3400-\u9fff]+$/, `invalid word example: ${word}`);
    }
  }
});
