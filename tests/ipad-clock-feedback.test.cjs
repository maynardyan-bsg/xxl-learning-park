const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('iPad viewport prevents accidental page zoom and avoids input focus zoom', () => {
  assert.match(html, /name="viewport"[^>]*width=device-width[^>]*maximum-scale=1\.0[^>]*user-scalable=no/);
  assert.match(html, /addEventListener\('gesturestart', blockZoom/);
  assert.match(html, /addEventListener\('touchmove'/);
  assert.match(html, /event\.touches\.length > 1\) event\.preventDefault\(\)/);
  assert.match(css, /touch-action:pan-x pan-y/);
  assert.match(css, /min-height:100dvh/);
  assert.match(css, /input, select, textarea \{ font-size:16px/);
  assert.match(css, /\.github-sync-form input \{[^}]*font-size:16px/);
});

test('iPad text selection is disabled globally while keeping form fields editable', () => {
  assert.match(css, /-webkit-user-select:none;\s*user-select:none;\s*-webkit-touch-callout:none;/);
  assert.match(css, /input, select, textarea \{[^}]*-webkit-user-select:text;\s*user-select:text;\s*-webkit-touch-callout:default;/);
  assert.match(css, /\[contenteditable="true"\] \{[^}]*-webkit-user-select:text;\s*user-select:text;/);
  assert.match(html, /addEventListener\('selectstart'/);
});

test('iPad mini and Pro layouts include tablet spacing, landscape, and coarse-touch rules', () => {
  assert.match(css, /@media \(min-width:600px\) and \(max-width:900px\)/);
  assert.match(css, /@media \(orientation:landscape\) and \(max-height:850px\) and \(pointer:coarse\)/);
  assert.match(css, /@media \(hover:none\), \(pointer:coarse\)/);
  assert.match(css, /\.opt:not\(\.correct\):hover \{ border-color:#eee; background:#fbfbfb; transform:none; \}/);
  assert.match(css, /\.opt \{ min-height:62px; \}/);
});

test('clock gameplay has no voice button, speech wait, preview, or review playback', () => {
  const clockStart = app.indexOf("{id:'clock', name:'认识钟表'");
  const clockEnd = app.indexOf('\n    }}\n  ],\n  english:', clockStart);
  assert.ok(clockStart >= 0 && clockEnd > clockStart);
  const clockGenerator = app.slice(clockStart, clockEnd);
  assert.doesNotMatch(clockGenerator, /speech:|optSpeech|autoSpeech|speak\(/);
  assert.match(app, /const noClockVoice = CUR\.game === 'clock' \|\| !!q\.clockTask/);
  assert.match(app, /q\.speech && !noQuestionVoice/);
  assert.match(app, /const optionSpeech = noQuestionVoice \? ''/);
  assert.match(app, /q\.clockTask \? 1250 : 700/);
});

test('all math questions skip voice and advance directly after a correct answer', () => {
  const mathStart = app.indexOf('  math: [');
  const mathEnd = app.indexOf('\n  english: [', mathStart);
  assert.ok(mathStart >= 0 && mathEnd > mathStart);
  const mathGames = app.slice(mathStart, mathEnd);
  assert.doesNotMatch(mathGames, /speech:|optSpeech|autoSpeech|speak\(/);
  const lessonStart = app.indexOf('function renderLesson(){');
  const lessonEnd = app.indexOf('\nfunction answerLesQuiz(', lessonStart);
  assert.ok(lessonStart >= 0 && lessonEnd > lessonStart);
  assert.doesNotMatch(app.slice(lessonStart, lessonEnd), /speak\(/);
  assert.match(app, /const noMathVoice = CUR\.subject === 'math'/);
  assert.match(app, /const noQuestionVoice = noMathVoice \|\| noClockVoice/);
  assert.match(app, /const noQuestionVoice = noMathVoice \|\| noClockVoice[\s\S]*?const optionSpeech = noQuestionVoice \? ''/);
});

test('new questions clear focus and touch hover cannot make the next button look selected', () => {
  assert.match(app, /if \(document\.activeElement && typeof document\.activeElement\.blur === 'function'\) document\.activeElement\.blur\(\)/);
  assert.match(app, /if \(event && event\.detail > 0 && typeof btn\.blur === 'function'\) btn\.blur\(\)/);
  assert.match(css, /\.opt\.clock-submit-opt:not\(\.correct\):hover \{ border-color:#53b77d; background:#e9f8ee; color:#17633a/);
  assert.match(app, /classList\.toggle\('touch-input'/);
  assert.match(css, /body\.touch-input \.opt:not\(\.correct\):not\(\.wrong\):not\(\.answer-reveal\):not\(\.clock-submit-opt\):hover/);
  assert.match(css, /body\.touch-input\.night-mode \.opt:not\(\.correct\):not\(\.wrong\):not\(\.answer-reveal\):not\(\.clock-submit-opt\):hover/);
  assert.match(app, /function renderPinyinUnitQuiz\(unit\)\{\s*if \(typeof document !== 'undefined' && document\.activeElement/);
  assert.match(app, /function renderLabDetail\(\)\{\s*if \(typeof document !== 'undefined' && document\.activeElement/);
  assert.match(app, /function renderEnglishLesson\(\)\{\s*if \(typeof document !== 'undefined' && document\.activeElement/);
});

test('clock submit and answer feedback use distinct, prominent visual states', () => {
  assert.match(app, /' clock-submit-opt' : ''/);
  assert.match(app, /showFeedback\(false, wrongNote, 0\)/);
  assert.match(app, /showWrongReviewPanel\(box, q, CUR\.game/);
  assert.match(app, /const hideAfter = duration === undefined \? \(ok \? 1200 : 1600\) : duration/);
  assert.match(css, /\.opt\.clock-submit-opt \{[^}]*background:#e9f8ee; color:#17633a/);
  assert.match(css, /\.opt\.clock-submit-opt\.correct::after \{[^}]*✓ 已拨对/);
  assert.match(css, /\.question-feedback\.bad \{[^}]*border:2px solid #ed8a80[^}]*color:#9e2c2c/);
  assert.match(css, /\.question-feedback\.bad\.show::before \{ content:'❌'/);
  assert.match(css, /\.question-feedback\.good\.show::before \{ content:'🎉'/);
});
