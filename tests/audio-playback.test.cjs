const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const start = source.indexOf('let voices = [];');
const end = source.indexOf('/* ================= 音效', start);
assert.ok(start >= 0 && end > start);

class FakeAudio {
  constructor(){
    this.listeners = {};
    this.paused = false;
    this.currentTime = 0;
    FakeAudio.instances.push(this);
  }
  addEventListener(name, callback){ (this.listeners[name] ||= []).push(callback); }
  emit(name){
    for (const callback of this.listeners[name] || []) callback();
  }
  play(){ return Promise.resolve(); }
  pause(){ this.paused = true; }
}
FakeAudio.instances = [];

const fetched = [];
const speech = {getVoices:() => [], cancel(){}, speak(){}};
const context = vm.createContext({
  window:{speechSynthesis:speech},
  speechSynthesis:speech,
  SpeechSynthesisUtterance:class {},
  Audio:FakeAudio,
  fetch:url => { fetched.push(url); return Promise.resolve({}); }
});
vm.runInContext(source.slice(start, end), context);

test('speech promise resolves only after playback ends', async () => {
  let resolved = false;
  const pending = context.speak('Hello', 'en-US').then(value => { resolved = true; return value; });
  await Promise.resolve();
  assert.equal(resolved, false);
  const audio = FakeAudio.instances.at(-1);
  assert.match(audio.src, /api\/tts\?text=Hello/);
  assert.match(audio.src, /lang=en-US/);
  audio.emit('ended');
  assert.equal(await pending, 'online-ended');
});

test('a new utterance stops and releases the previous wait', async () => {
  const first = context.speak('first', 'en-US');
  const firstAudio = FakeAudio.instances.at(-1);
  const second = context.speak('second', 'en-US');
  assert.equal(firstAudio.paused, true);
  assert.equal(await first, 'stopped');
  FakeAudio.instances.at(-1).emit('ended');
  assert.equal(await second, 'online-ended');
});

test('speech can be prefetched using the same cached URL as playback', async () => {
  fetched.length = 0;
  context.prefetchSpeech('apple', 'en-US');
  assert.equal(fetched.length, 1);
  assert.equal(fetched[0], '/api/tts?text=apple&lang=en-US&v=1');
  const playback = context.speak('apple', 'en-US');
  assert.equal(FakeAudio.instances.at(-1).src, fetched[0]);
  FakeAudio.instances.at(-1).emit('ended');
  await playback;
});

test('GitHub Pages uses a public online voice endpoint instead of the local Python route', async () => {
  const hosted = vm.createContext({
    window:{speechSynthesis:speech},
    speechSynthesis:speech,
    SpeechSynthesisUtterance:class {},
    Audio:FakeAudio,
    location:{hostname:'maynardyan-bsg.github.io'},
    fetch:() => Promise.resolve({})
  });
  vm.runInContext(source.slice(start, end), hosted);
  assert.match(hosted.speechUrl('苹果', 'zh-CN'), /^https:\/\/fanyi\.baidu\.com\/gettts\?lan=zh&text=%E8%8B%B9%E6%9E%9C/);
  assert.match(hosted.speechUrl('apple', 'en-US'), /^https:\/\/fanyi\.baidu\.com\/gettts\?lan=en&text=apple/);
  const playback = hosted.speak('苹果', 'zh-CN');
  assert.match(FakeAudio.instances.at(-1).src, /^https:\/\/fanyi\.baidu\.com\/gettts/);
  FakeAudio.instances.at(-1).emit('ended');
  assert.equal(await playback, 'online-ended');
});

test('correct-answer flow waits for option speech before scheduling the next question', () => {
  const correctStart = source.indexOf('const optionSpeech = noQuestionVoice');
  const correctEnd = source.indexOf('\n      } else {', correctStart);
  assert.ok(correctStart >= 0 && correctEnd > correctStart);
  const block = source.slice(correctStart, correctEnd);
  assert.match(block, /Promise\.resolve\(speak\(optionSpeech, optionSpeechLang\)\)\.then\(advanceAfterSpeech\)/);
  assert.match(block, /optionSpeech \? 450 : \(q\.clockTask \? 1250 : 700\)/);
  assert.doesNotMatch(block, /setTimeout\(renderQuestion, 1400\)/);
  assert.match(source, /prefetchSpeech\(q\.optSpeech\(correctOption\), optionSpeechLang\)/);
  assert.match(source, /addEventListener\('pointerenter', warmOptionSpeech/);
});

test('external TTS requests strip Referer for GitHub Pages and iPad Safari compatibility', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /<meta\s+name="referrer"\s+content="no-referrer">/i);
  assert.match(source, /referrerPolicy\s*=\s*'no-referrer'/);
  assert.match(source, /referrerPolicy:'no-referrer'/);
});

test('zhengti whole-syllable questions provide a manual speech button alongside autoSpeech', () => {
  const startIdx = source.indexOf("{id:'zhengti'");
  const endIdx = source.indexOf("{id:'measure'", startIdx);
  assert.ok(startIdx >= 0 && endIdx > startIdx);
  const block = source.slice(startIdx, endIdx);
  assert.match(block, /speech:t\.word,\s*speechLang:'zh-CN'/);
  assert.match(block, /autoSpeech:t\.word,\s*autoSpeechLang:'zh-CN'/);
});

test('offline neural audio manifest covers English letters and zhengti words with real MP3 files', () => {
  const manifestCtx = vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.join(root, 'audio-manifest.js'), 'utf8'), manifestCtx);
  const manifest = manifestCtx.window.OFFLINE_AUDIO_MANIFEST;
  assert.ok(Object.keys(manifest).length >= 800);
  for (const [key, expected] of [
    ['en|A, A is for apple.', true],
    ['en|X, X is in fox.', true],
    ['en|Letter A', true],
    ['en|apple', true],
    ['zh|知道', true],
    ['zh|zhī', true]
  ]){
    const relPath = manifest[key];
    assert.ok(relPath && expected, `missing offline audio entry for ${key}`);
    const stat = fs.statSync(path.join(root, relPath));
    assert.ok(stat.size > 1000, `empty audio file for ${key}: ${relPath}`);
  }
  const hosted = vm.createContext({
    window:{speechSynthesis:speech, OFFLINE_AUDIO_MANIFEST:manifest},
    speechSynthesis:speech,
    SpeechSynthesisUtterance:class {},
    Audio:FakeAudio,
    location:{hostname:'maynardyan-bsg.github.io'},
    fetch:() => Promise.resolve({})
  });
  vm.runInContext(source.slice(start, end), hosted);
  assert.match(hosted.speechUrl('A, A is for apple.', 'en-US'), /^assets\/audio\/en-[a-f0-9]+\.mp3$/);
});
