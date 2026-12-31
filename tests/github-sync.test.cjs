const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {webcrypto} = require('node:crypto');

const root = path.join(__dirname, '..');
const moduleSource = fs.readFileSync(path.join(root, 'github-sync.js'), 'utf8');
const context = vm.createContext({
  window:{}, crypto:webcrypto, TextEncoder, TextDecoder, btoa, atob, console
});
vm.runInContext(moduleSource, context);
const sync = context.window.GitHubSync;

class MemoryStorage {
  constructor(initial = {}){ this.data = new Map(Object.entries(initial)); }
  get length(){ return this.data.size; }
  key(index){ return Array.from(this.data.keys())[index] || null; }
  getItem(key){ return this.data.has(key) ? this.data.get(key) : null; }
  setItem(key, value){ this.data.set(String(key), String(value)); }
  removeItem(key){ this.data.delete(String(key)); }
}

test('backup payload collects both children, excludes sync credentials, and can overwrite a clean profile state', () => {
  const storage = new MemoryStorage({
    'xxl4-active':'shuyao',
    'xxl4-muted':'1',
    'xxl4-github-sync-config':'{"token":"secret","passphrase":"private"}',
    'xxl4-shuyao-stars':'{"add10":12}',
    'xxl4-shuyao-mastery':'{"math_carry_add":{"firstAttempts":2}}',
    'xxl4-shuyao-extra':'{"old":"keep-in-backup"}',
    'xxl4-shuyi-stars':'{"py":8}',
    'xxl4-shuyi-review-format':'[]'
  });
  const backup = sync.collectBackup(storage, ['shuyao','shuyi']);
  assert.equal(backup.format, 'xxl-learning-park-backup');
  assert.equal(backup.profiles.shuyao.stars, '{"add10":12}');
  assert.equal(backup.profiles.shuyi.stars, '{"py":8}');
  assert.equal(JSON.stringify(backup).includes('xxl4-github-sync-config'), false);
  assert.equal(JSON.stringify(backup).includes('secret'), false);

  const target = new MemoryStorage({
    'xxl4-active':'shuyi',
    'xxl4-muted':'1',
    'xxl4-github-sync-config':'{"token":"stay"}',
    'xxl4-shuyao-stars':'{"add10":1}',
    'xxl4-shuyao-obsolete':'remove-me',
    'xxl4-shuyi-stars':'{"py":1}',
    'other-key':'keep'
  });
  const result = sync.applyBackup(target, backup, ['shuyao','shuyi']);
  assert.equal(result.profiles, 2);
  assert.equal(target.getItem('xxl4-shuyao-stars'), '{"add10":12}');
  assert.equal(target.getItem('xxl4-shuyao-obsolete'), null);
  assert.equal(target.getItem('xxl4-shuyi-stars'), '{"py":8}');
  assert.equal(target.getItem('xxl4-active'), 'shuyao');
  assert.equal(target.getItem('xxl4-github-sync-config'), '{"token":"stay"}');
  assert.equal(target.getItem('xxl4-muted'), '1');
  assert.equal(target.getItem('other-key'), 'keep');
});

test('invalid profiles or local storage keys are rejected before overwrite', () => {
  const backup = {
    format:'xxl-learning-park-backup', version:1,
    profiles:{intruder:{stars:'{}'}}
  };
  assert.throws(() => sync.applyBackup(new MemoryStorage(), backup, ['shuyao','shuyi']), /无法识别/);
  const badKey = {
    format:'xxl-learning-park-backup', version:1,
    profiles:{shuyao:{'../github-token':'x'}}
  };
  assert.throws(() => sync.applyBackup(new MemoryStorage(), badKey, ['shuyao','shuyi']), /本地数据格式无效/);
});

test('backup is encrypted with a passphrase and fails closed with a wrong passphrase', async () => {
  const backup = {
    format:'xxl-learning-park-backup', version:1, createdAt:'2026-12-22T00:00:00.000Z',
    profiles:{shuyao:{stars:'{"add10":12}', mastery:'{"math_carry_add":{}}'}}
  };
  const envelope = await sync.encryptBackup(backup, 'my-secret-passphrase');
  assert.equal(envelope.algorithm, 'AES-256-GCM');
  assert.equal(envelope.kdf.iterations, 250000);
  const serialized = JSON.stringify(envelope);
  assert.equal(serialized.includes('add10'), false);
  assert.equal(serialized.includes('shuyao'), false);
  const decrypted = JSON.parse(JSON.stringify(await sync.decryptBackup(envelope, 'my-secret-passphrase')));
  assert.deepEqual(decrypted.profiles.shuyao, backup.profiles.shuyao);
  await assert.rejects(() => sync.decryptBackup(envelope, 'wrong-passphrase'), /口令不正确/);
  await assert.rejects(() => sync.encryptBackup(backup, 'short'), /至少需要 8 个字符/);
});

test('GitHub Contents API upload updates the file sha and download restores the latest encrypted backup', async () => {
  let remote = null;
  const calls = [];
  async function fetchMock(url, options){
    calls.push({url, options});
    if (options.method === 'GET'){
      if (!remote) return {status:404, ok:false, json:async()=>({message:'Not Found'})};
      return {status:200, ok:true, json:async()=>({sha:remote.sha, content:Buffer.from(remote.text).toString('base64')})};
    }
    if (options.method === 'PUT'){
      const body = JSON.parse(options.body);
      if (remote && body.sha !== remote.sha) return {status:409, ok:false, json:async()=>({message:'sha mismatch'})};
      remote = {sha:'file-sha-'+(calls.length), text:Buffer.from(body.content, 'base64').toString()};
      return {status:remote.sha ? (body.sha ? 200 : 201) : 201, ok:true, json:async()=>({content:{sha:remote.sha}, commit:{sha:'commit-'+calls.length}})};
    }
    throw new Error('unexpected method');
  }
  const config = {
    owner:'maynardyan-bsg', repo:'xxl-learning-park-backup', branch:'main',
    path:'learning-backup.enc.json', token:'github_pat_test'
  };
  const backup = {
    format:'xxl-learning-park-backup', version:1, createdAt:'2026-12-22T01:00:00.000Z',
    activeProfile:'shuyao', profiles:{shuyao:{stars:'{"add10":9}', mastery:'{"math_carry_add":{}}'}}
  };
  const first = await sync.uploadBackup(config, backup, 'backup-passphrase', fetchMock);
  assert.equal(first.fileSha, remote.sha);
  assert.equal(calls[0].options.method, 'GET');
  assert.equal(calls[1].options.method, 'PUT');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer github_pat_test');
  assert.equal(calls[0].url.includes('?ref=main'), true);
  assert.equal(calls[1].url.includes('?ref=main'), false);
  assert.equal(remote.text.includes('add10'), false, 'file content stored on GitHub stays encrypted');

  const second = await sync.uploadBackup(config, {...backup, profiles:{shuyao:{stars:'{"add10":10}'}}}, 'backup-passphrase', fetchMock);
  assert.equal(calls[3].options.body.includes(JSON.stringify('main')), true);
  const putBody = JSON.parse(calls[3].options.body);
  assert.equal(putBody.sha, first.fileSha);
  assert.equal(second.fileSha, remote.sha);

  const downloaded = JSON.parse(JSON.stringify(await sync.downloadBackup(config, 'backup-passphrase', fetchMock)));
  assert.equal(downloaded.profiles.shuyao.stars, '{"add10":10}');
  assert.match(downloaded.backupCreatedAt, /^\d{4}-\d{2}-\d{2}T/);
  await assert.rejects(() => sync.downloadBackup(config, 'wrong-passphrase', fetchMock), /口令不正确/);
});

test('GitHub backup screen and parent-center entry are wired into the app and offline cache', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const worker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  assert.match(html, /id="scr-github-sync"/);
  assert.match(html, /id="githubSyncUploadBtn"/);
  assert.match(html, /id="githubSyncPullBtn"/);
  assert.match(html, /src="github-sync\.js"/);
  assert.match(app, /title:'GitHub 云备份'/);
  assert.match(app, /async function uploadGitHubBackup\(\)/);
  assert.match(app, /async function pullGitHubBackup\(\)/);
  assert.match(worker, /'github-sync\.js'/);
  assert.match(worker, /CACHE = 'xxl-v\d+'/);
  assert.match(worker, /'audio-manifest\.js'/);
});

test('local JSON backup file export and import validate data and reject encrypted envelopes', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(html, /id="localBackupExportBtn"/);
  assert.match(html, /id="localBackupImportBtn"/);
  assert.match(html, /id="localBackupFileInput"/);
  assert.match(app, /function exportLocalBackupFile\(\)/);
  assert.match(app, /async function importLocalBackupFile\(input\)/);

  const source = new MemoryStorage({
    'xxl4-shuyao-stars':'{"calc10":8}',
    'xxl4-shuyi-stars':'{"clock":5}',
    'xxl4-active':'shuyao',
    'xxl4-github-sync-config':'{"token":"secret"}'
  });
  const exported = sync.collectBackup(source, ['shuyao','shuyi']);
  const parsed = sync.parseBackupFileText(JSON.stringify(exported), ['shuyao','shuyi']);
  assert.equal(parsed.profiles.shuyao.stars, '{"calc10":8}');
  assert.equal(parsed.profiles.shuyi.stars, '{"clock":5}');
  const target = new MemoryStorage({'xxl4-shuyao-stars':'{"calc10":1}'});
  sync.applyBackup(target, parsed, ['shuyao','shuyi']);
  assert.equal(target.getItem('xxl4-shuyao-stars'), '{"calc10":8}');
  assert.equal(target.getItem('xxl4-shuyi-stars'), '{"clock":5}');

  assert.throws(() => sync.parseBackupFileText('not-json', ['shuyao']), /有效的 JSON/);
  assert.throws(
    () => sync.parseBackupFileText(JSON.stringify({algorithm:'AES-256-GCM', cipher:{iv:'a', data:'b'}}), ['shuyao']),
    /加密的 GitHub 云备份文件/
  );
});
