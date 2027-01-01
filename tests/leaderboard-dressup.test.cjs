const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

test('family leaderboard ranks both profiles by lifetime stars', () => {
  const start = source.indexOf('function rankHonorArt(){');
  const end = source.indexOf('\n/* ================= 积分商城', start);
  assert.ok(start >= 0 && end > start);
  const board = {innerHTML:''};
  const context = vm.createContext({
    PROFILES:[
      {id:'one',name:'One',img:'one.svg'},
      {id:'two',name:'Two',img:'two.svg'}
    ],
    P:{id:'one'},
    profileTotalStars:profile => profile.id === 'one' ? 12 : 28,
    $:selector => selector === '#boardList' ? board : null
  });
  vm.runInContext(source.slice(start,end), context);
  vm.runInContext('renderBoard()', context);

  assert.ok(board.innerHTML.indexOf('Two') < board.innerHTML.indexOf('One'));
  assert.match(board.innerHTML, /28 颗星/);
  assert.match(board.innerHTML, /12 颗星/);
  assert.match(board.innerHTML, /class="board-row me"/);
  assert.match(board.innerHTML, /class="board-row board-first"/);
  assert.match(board.innerHTML, /class="honor-crown"/);
  assert.match(board.innerHTML, /class="honor-medal"/);

  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /家庭总排名/);
  assert.doesNotMatch(html, /id="tabWeek"|id="tabLast"|本周重新计算/);
});

function setupDressup(totalStars = 30){
  const counters = {extra:0, spent:0, redeems:0, renders:0};
  const context = vm.createContext({
    EXTRA:{},
    dressupPreview:{},
    spent:0,
    redeems:[],
    totalStars:() => totalStars,
    availableStars:() => Math.max(0,totalStars-context.spent),
    escapeText:String,
    saveExtra:() => { counters.extra++; },
    saveSpent:() => { counters.spent++; },
    saveRedeems:() => { counters.redeems++; },
    todayStr:() => '2026-12-21',
    sfx(){}, burst(){}, toast(){}, renderShop:() => { counters.renders++; }
  });
  const catalogStart = source.indexOf('const DRESSUP_ITEMS = [');
  const catalogEnd = source.indexOf('\nfunction availableStars(){', catalogStart);
  const previewStart = source.indexOf('function toggleDressupPreview(id){');
  const previewEnd = source.indexOf('\nfunction redeemDressup(', previewStart);
  const purchaseStart = source.indexOf('function redeemDressup(id){');
  const purchaseEnd = source.indexOf('\nlet pendingItem', purchaseStart);
  assert.ok(catalogStart >= 0 && catalogEnd > catalogStart);
  assert.ok(previewStart >= 0 && previewEnd > previewStart);
  assert.ok(purchaseStart >= 0 && purchaseEnd > purchaseStart);
  vm.runInContext(source.slice(catalogStart,catalogEnd), context);
  vm.runInContext(source.slice(previewStart,previewEnd), context);
  vm.runInContext(source.slice(purchaseStart,purchaseEnd), context);
  return {
    context, counters,
    run:code => vm.runInContext(code, context)
  };
}

test('dress-up purchases immediately equip items and owned items can be worn again for free', () => {
  const app = setupDressup(300);
  const initial = app.run('renderVirtualCharacter(getDressupState())');
  assert.match(initial, /<svg class="virtual-character"/);
  assert.match(initial, /基础造型/);
  assert.doesNotMatch(initial, /class="virtual-layer/);
  assert.equal(initial, setupDressup().run('renderVirtualCharacter(getDressupState())'));
  const productArt = JSON.parse(app.run(`JSON.stringify(DRESSUP_ITEMS.map(item =>
    renderDressupItemIcon(item)))`));
  assert.equal(productArt.length, 36);
  assert.ok(productArt.every(svg => svg.startsWith('<svg class="dressup-item-art"') && svg.includes('class="virtual-layer')));
  const costs = JSON.parse(app.run('JSON.stringify(DRESSUP_ITEMS.map(item => item.cost))'));
  assert.deepEqual(costs, [
    50,80,60,70,100,90,120,180,150,200,110,90,140,35,40,45,50,15,20,25,0,0,
    65,85,130,75,160,220,170,55,45,95,110,80,95,30
  ]);
  const names = JSON.parse(app.run('JSON.stringify(DRESSUP_ITEMS.map(item => item.name))'));
  assert.ok(names.includes('公主长卷发') && names.includes('甜美双马尾') && names.includes('花苞丸子头'));
  assert.ok(names.includes('软萌兔耳发箍') && names.includes('春日花环') && names.includes('童话长麻花辫')
    && names.includes('草莓蛋糕裙') && names.includes('人鱼泡泡裙') && names.includes('彩虹蝴蝶翅')
    && names.includes('软绵绵小兔玩偶') && names.includes('彩虹小晴伞') && names.includes('小猫咪斜挎包')
    && names.includes('星光小短靴'));
  assert.ok(names.includes('爱心腮红贴') && names.includes('星星亮片贴')
    && names.includes('小彩虹贴纸') && names.includes('樱花贴纸'));
  assert.match(source, /const DRESSUP_CATEGORIES = \[[\s\S]*?\{id:'hairstyle', name:'发型'\}[\s\S]*?\{id:'sticker', name:'可爱贴纸'\}/);

  assert.equal(app.run("redeemDressup('hairclip')"), true);
  assert.equal(app.context.spent, 50);
  assert.deepEqual(Array.from(app.context.EXTRA.dressup.owned), ['hairclip']);
  assert.equal(app.context.EXTRA.dressup.equipped.hair, 'hairclip');
  assert.match(app.run('renderVirtualCharacter(getDressupState())'), /class="virtual-layer hairclip"/);
  assert.equal(app.context.redeems.length, 1);

  assert.equal(app.run("redeemDressup('hairclip')"), true);
  assert.equal(app.context.spent, 50);
  assert.equal(app.context.EXTRA.dressup.equipped.hair, undefined);
  assert.equal(app.run("redeemDressup('hairclip')"), true);
  assert.equal(app.context.EXTRA.dressup.equipped.hair, 'hairclip');
});

test('dress-up items cannot be redeemed without enough stars', () => {
  const app = setupDressup(30);
  assert.equal(app.run("redeemDressup('hairclip')"), false);
  assert.equal(app.context.spent, 0);
  assert.deepEqual(Array.from(app.context.EXTRA.dressup.owned), []);
  assert.equal(app.context.redeems.length, 0);
  assert.equal(app.counters.extra, 0);
  assert.equal(app.counters.renders, 0);
});

test('unowned items can be previewed in combination without spending or saving stars', () => {
  const app = setupDressup(30);
  app.run(`['hairclip','necklace','earrings','glasses','shoes','bag','wand','cape','crown','dress',
    'long-curl','heart-blush','star-sparkles','rainbow-sticker','flower-sticker']
    .forEach(id => toggleDressupPreview(id))`);
  assert.equal(app.context.spent, 0);
  assert.equal(app.context.EXTRA.dressup, undefined);
  const preview = app.run(`renderVirtualCharacter({
    ...getDressupState(), equipped:{...getDressupState().equipped,...dressupPreview}
  })`);
  for (const slot of ['hairclip','necklace','earrings','glasses','shoes','bag','wand','back','crown','dress',
    'hairstyle','cheekSticker','eyeSticker','templeSticker','foreheadSticker']){
    assert.match(preview, new RegExp('class="virtual-layer '+slot+'"'));
  }
  assert.deepEqual(Array.from(app.context.EXTRA.dressup.owned), []);
  assert.deepEqual(JSON.parse(JSON.stringify(app.context.EXTRA.dressup.equipped)), {});

  app.run('clearDressupPreview()');
  assert.deepEqual(JSON.parse(app.run('JSON.stringify(dressupPreview)')), {});
  assert.equal(app.context.spent, 0);
  assert.equal(app.counters.extra, 0);
});
