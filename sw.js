/* 离线缓存：静态资源与离线语音双缓存分离，升级应用版本不清空已缓存音频 */
const CACHE = 'xxl-v61';
const AUDIO_CACHE = 'xxl-audio-v1';
const ASSETS = ['./', 'index.html', 'style.css', 'app.js', 'hanzi-bank.js', 'hanzi-curriculum.js', 'hanzi-words.js', 'hanzi-words-curated.js', 'hanzi-learning.js', 'pinyin-course.js', 'english-course.js', 'clock-practice.js', 'github-sync.js', 'audio-manifest.js', 'manifest.json', 'icon-180.png', 'icon-512.png', 'avatar-shuyao.svg', 'avatar-shuyi.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(k => k !== CACHE && k !== AUDIO_CACHE).map(k => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  const isAudio = url.pathname.includes('/assets/audio/') || url.pathname.endsWith('.mp3');
  const bucket = isAudio ? AUDIO_CACHE : CACHE;
  e.respondWith(
    caches.open(bucket).then(cache => cache.match(e.request).then(hit => {
      if (isAudio && hit) return hit;
      const network = fetch(e.request).then(res => {
        if (res && res.ok) cache.put(e.request, res.clone());
        return res;
      }).catch(() => hit || (isAudio ? Response.error() : caches.match('./index.html')));
      return hit || network;
    }))
  );
});
