/* Lampião Defense PWA: jogo instalável e jogável offline no modo local.
   API, login, ranking e coop sempre vão para a rede.
   v2: invalida o cache antigo que mantinha o celular na versão anterior
   do arrastar (carta em vez do bonequinho). */
const CACHE = 'lampiao-defense-v2';
const CORE = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
  '/banner-cangaceiros-fogueira.jpg?v=2',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(CORE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

async function networkFirst(request, cacheKey = request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request.url, {
      cache: 'no-store',
      credentials: 'same-origin',
    });
    if (response.ok) await cache.put(cacheKey, response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (
    event.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return;

  // HTML único, manifest e código/estilo: rede primeiro, sem cache HTTP,
  // para deploy novo aparecer no celular sem esperar expiração.
  if (
    event.request.mode === 'navigate' ||
    url.pathname === '/manifest.webmanifest' ||
    ['document', 'script', 'style', 'font', 'manifest'].includes(event.request.destination)
  ) {
    event.respondWith(
      networkFirst(event.request, event.request.mode === 'navigate' ? '/' : event.request)
    );
    return;
  }

  // Mídia versionada pode ficar em cache para abertura rápida/offline.
  event.respondWith(
    caches.match(event.request).then(
      (cached) =>
        cached ||
        fetch(event.request).then((response) => {
          if (response.ok && ['image', 'video'].includes(event.request.destination)) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return response;
        })
    )
  );
});
