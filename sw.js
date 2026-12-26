// 저장해 둔 파일을 먼저 보여 주고, 뒤에서 새 버전을 받아 다음 실행 때 쓴다.
const CACHE = 'word-quiz-v2';
const FILES = ['./', 'style.css', 'app.js', 'cloud.js', 'firebase-config.js', 'manifest.webmanifest', 'icons/icon-192.png'];
const OUTSIDE = ['https://fonts.googleapis.com', 'https://fonts.gstatic.com', 'https://www.gstatic.com']; // 글꼴과 Firebase SDK

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // 같은 주소를 쓰는 다른 사이트(블로그)의 캐시는 건드리지 않는다
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('word-quiz-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const { origin } = new URL(e.request.url);
  if (e.request.method !== 'GET' || (origin !== location.origin && !OUTSIDE.includes(origin))) return;
  const work = caches.open(CACHE).then(async cache => {
    const saved = await cache.match(e.request, { ignoreSearch: origin === location.origin });
    const fresh = fetch(e.request, origin === location.origin ? { cache: 'no-cache' } : {}).then(async res => {
      if (res.ok || res.type === 'opaque') await cache.put(e.request, res.clone());
      return res;
    });
    return { saved, fresh };
  });
  e.respondWith(work.then(({ saved, fresh }) => saved || fresh));
  e.waitUntil(work.then(({ fresh }) => fresh).catch(() => {}));
});
