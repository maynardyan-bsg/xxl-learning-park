const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app.js'), 'utf8');
const start = source.indexOf('const PROFILE_RECORD_DB_NAME =');
const end = source.indexOf('\nfunction extraArr(', start);
assert.ok(start >= 0 && end > start);

function setup(indexedDB = createIndexedDB().indexedDB){
  const {database, records, getClosedCount} = (indexedDB && indexedDB.__testState) || {};
  const button = {disabled:false};
  const status = {textContent:''};
  const messages = [];
  const errors = [];
  const context = vm.createContext({
    window:{indexedDB},
    P:{id:'shuyao',name:'舒窈'},
    startDate:123,
    stars:{math:3},
    stats:{math:{a:4,c:2}},
    badges:{first:'2026-01-01'},
    checkins:['2026-01-01'],
    spent:1,
    starLog:{'2026-01-01':3},
    daily:{date:'2026-01-01',tasks:[]},
    redeems:[{name:'贴纸',cost:1,date:'2026-01-01'}],
    levelSeen:2,
    EXTRA:{hanziLevel:2},
    reviewEntries:[{id:'wrong-answer'}],
    $:selector => selector === '#saveRecordBtn' ? button
      : (selector === '#saveRecordStatus' ? status : null),
    toast:message => messages.push(message),
    console:{error:(...args) => errors.push(args)}
  });
  vm.runInContext(source.slice(start,end), context);
  return {
    run:code => vm.runInContext(code, context),
    button, status, messages, errors, database, records, getClosedCount
  };
}

function createIndexedDB(){
  const records = new Map();
  let storeCreated = false;
  let closed = 0;
  const database = {
    objectStoreNames:{contains:name => storeCreated && name === 'profile-records'},
    createObjectStore(name, options){
      assert.equal(name, 'profile-records');
      assert.equal(options.keyPath, 'profileId');
      storeCreated = true;
    },
    transaction(name, mode){
      assert.equal(name, 'profile-records');
      assert.equal(mode, 'readwrite');
      const transaction = {oncomplete:null, onerror:null, onabort:null, error:null};
      transaction.objectStore = () => ({
        put:record => records.set(record.profileId, JSON.parse(JSON.stringify(record))),
        delete:profileId => records.delete(profileId)
      });
      setTimeout(() => transaction.oncomplete && transaction.oncomplete(), 0);
      return transaction;
    },
    close(){ closed++; }
  };
  const indexedDB = {
    open(name, version){
      assert.equal(name, 'xxl-learning-park');
      assert.equal(version, 1);
      const request = {};
      setTimeout(() => {
        request.result = database;
        if (!storeCreated && request.onupgradeneeded) request.onupgradeneeded();
        if (request.onsuccess) request.onsuccess();
      }, 0);
      return request;
    }
  };
  indexedDB.__testState = {database, records, getClosedCount:() => closed};
  return {indexedDB, database, records, getClosedCount:() => closed};
}

test('saves the current profile snapshot to IndexedDB and replaces it on later saves', async () => {
  const db = createIndexedDB();
  const {run, button, status, messages, errors, records, getClosedCount} = setup(db.indexedDB);
  assert.equal(await run('saveCurrentRecordToDatabase()'), true);
  assert.equal(button.disabled, false);
  assert.match(status.textContent, /已将舒窈的当前记录保存到本机数据库/);
  assert.match(messages.at(-1), /本机数据库/);
  assert.equal(errors.length, 0);
  assert.equal(getClosedCount(), 1);

  const firstSnapshot = records.get('shuyao');
  assert.equal(firstSnapshot.profileName, '舒窈');
  assert.deepEqual(firstSnapshot.stars, {math:3});
  assert.deepEqual(firstSnapshot.stats, {math:{a:4,c:2}});
  assert.deepEqual(firstSnapshot.reviews, [{id:'wrong-answer'}]);
  assert.ok(!Number.isNaN(Date.parse(firstSnapshot.savedAt)));

  run('stars.math = 5');
  assert.equal(await run('saveCurrentRecordToDatabase()'), true);
  assert.equal(records.get('shuyao').stars.math, 5);
  assert.equal(getClosedCount(), 2);

  await run("deleteProfileRecordFromDatabase('shuyao')");
  assert.equal(records.has('shuyao'), false);
  assert.equal(getClosedCount(), 3);
});

test('reports unavailable local database storage instead of silently succeeding', async () => {
  const {run, button, status, messages, errors} = setup(null);
  assert.equal(await run('saveCurrentRecordToDatabase()'), false);
  assert.equal(button.disabled, false);
  assert.match(status.textContent, /保存失败/);
  assert.match(messages.at(-1), /保存失败/);
  assert.equal(errors.length, 1);
});
