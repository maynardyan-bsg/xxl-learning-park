/* 简单离线缓存：缓存优先，后台更新 */
const CACHE = 'xxl-v54';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'hanzi-bank.js', 'hanzi-curriculum.js', 'hanzi-words.js', 'hanzi-words-curated.js', 'hanzi-learning.js', 'pinyin-course.js', 'english-course.js', 'clock-practice.js', 'github-sync.js', 'audio-manifest.js', 'manifest.json', 'icon-180.png', 'icon-512.png', 'avatar-shuyao.svg', 'avatar-shuyi.svg'];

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
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(
    caches.match(e.request).then(hit => {
      const network = fetch(e.request).then(res => {
        if (res && res.ok){
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      }).catch(() => hit || caches.match('./index.html'));
      return hit || network;
    })
  );
});
