/* 简单离线缓存：缓存优先，后台更新 */
const CACHE = 'xxl-v50';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'hanzi-bank.js', 'hanzi-curriculum.js', 'hanzi-words.js', 'hanzi-words-curated.js', 'hanzi-learning.js', 'pinyin-course.js', 'english-course.js', 'clock-practice.js', 'github-sync.js', 'manifest.json', 'icon-180.png', 'icon-512.png', 'avatar-shuyao.svg', 'avatar-shuyi.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
