const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const context = vm.createContext({window:{}});
vm.runInContext(fs.readFileSync(path.join(root, 'english-course.js'), 'utf8'), context);
const course = JSON.parse(JSON.stringify(context.window.ENGLISH_COURSE));
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

test('English course starts with listening and letters, then moves to words, talk, phonics and reading', () => {
  assert.deepEqual(course.stages.map(stage => stage.id), ['letters','words','talk','phonics']);
  assert.deepEqual(course.stages.map(stage => stage.weeks), ['第 1–2 周','第 3–5 周','第 6–8 周','第 9–12 周']);
  assert.ok(course.stages.every(stage => stage.title && stage.goal && stage.detail));
  assert.equal(course.dailyRoutine.length, 4);
  assert.match(course.stages[0].goal, /不要求默写/);
  assert.match(course.stages[1].detail, /不解释语法/);
});

test('alphabet and themed vocabulary are complete, concrete, and unambiguous', () => {
  assert.equal(course.alphabet.length, 26);
  assert.equal(new Set(course.alphabet.map(item => item.L)).size, 26);
  assert.deepEqual(course.alphabet.map(item => item.L).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  for (const item of course.alphabet){
    assert.equal(item.l, item.L.toLowerCase());
    assert.ok(item.word && item.zh && item.emoji);
  }
  assert.deepEqual(course.wordThemes.map(theme => theme.id), ['basics','animals','daily','family','nature','actions']);
  assert.ok(course.allWords.length >= 48);
  assert.equal(new Set(course.allWords.map(word => word.en)).size, course.allWords.length);
  assert.equal(new Set(course.allWords.map(word => word.emoji)).size, course.allWords.length);
  assert.ok(course.allWords.every(word => word.zh && word.theme));
  assert.ok(course.wordThemes.find(theme => theme.id === 'basics').words.some(word => word.en === 'red'));
  assert.ok(course.wordThemes.find(theme => theme.id === 'animals').words.some(word => word.en === 'cat'));
  assert.ok(course.wordThemes.find(theme => theme.id === 'daily').words.some(word => word.en === 'milk'));
});

test('situations, phonics, and reading material have one clear answer', () => {
  assert.ok(course.situations.length >= 16);
  for (const item of course.situations){
    assert.equal(item.options.filter(option => option === item.answer).length, 1);
    assert.equal(new Set(item.options).size, 3);
    assert.ok(item.options.every(option => course.phrases[option]), `missing translation for ${item.options}`);
    assert.ok(item.emoji && item.zh && item.audio);
  }
  assert.ok(course.phonics.length >= 20);
  for (const item of course.phonics){
    assert.match(item.w, /^[a-z]{3}$/);
    assert.ok(item.e && item.zh);
  }
  assert.ok(course.reading.length >= 12);
  for (const item of course.reading){
    assert.ok(item.s.endsWith('.') || item.s.endsWith('!'));
    assert.ok(item.zh && item.ok.e && item.ok.zh);
    assert.equal(item.wrong.length, 2);
    const emojis = [item.ok.e, ...item.wrong.map(choice => choice.e)];
    const meanings = [item.ok.zh, ...item.wrong.map(choice => choice.zh)];
    assert.equal(new Set(emojis).size, 3);
    assert.equal(new Set(meanings).size, 3);
  }
});

test('old unsystematic English quizzes and microphone chat are removed', () => {
  assert.match(html, /src="english-course\.js"/);
  assert.doesNotMatch(html, /id="scr-phonics"|id="scr-speak"|自然拼读|口语伙伴/);
  assert.match(worker, /'english-course\.js'/);
  assert.doesNotMatch(app, /openPhonics|openSpeak|SpeechRecognition|SPEAK_SCENES|LETTER_BANK|LISTEN_BANK|CVC_WORDS|AI 口语伙伴|字母开头单词/);
  assert.match(app, /id:'en-letters-am'/);
  assert.match(app, /id:'en-reading'/);
  assert.match(app, /class="english-roadmap"/);
});
