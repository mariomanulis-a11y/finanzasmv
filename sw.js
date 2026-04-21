// FinanzasMV Service Worker v1.0
// Estrategia: Cache-first para assets del shell, network-first para datos

const CACHE_NAME = 'finanzasmv-v1.0';
const SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  'https://fonts.googleapis.com/css2?family=Syne:wght@400;600;700;800&family=JetBrains+Mono:wght@300;400;500;600&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js'
];

// ─── INSTALL: precachear shell ───────────────────────────
self.addEventListener('install', event => {
  console.log('[SW] Install - FinanzasMV v1.0');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        // Cachear assets locales (no fallar si externos fallan)
        const localAssets = SHELL_ASSETS.filter(u => u.startsWith('./') || u.startsWith('/'));
        const extAssets   = SHELL_ASSETS.filter(u => u.startsWith('http'));
        return cache.addAll(localAssets)
          .then(() => Promise.allSettled(extAssets.map(u => cache.add(u).catch(()=>{}))));
      })
      .then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE: limpiar caches viejos ────────────────────
self.addEventListener('activate', event => {
  console.log('[SW] Activate');
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => {
          console.log('[SW] Eliminando cache viejo:', k);
          return caches.delete(k);
        })
      ))
      .then(() => self.clients.claim())
  );
});

// ─── FETCH: Cache-first con network fallback ─────────────
self.addEventListener('fetch', event => {
  const req = event.request;

  // Solo manejar GET
  if (req.method !== 'GET') return;

  // Ignorar chrome-extension y otras
  if (!req.url.startsWith('http')) return;

  event.respondWith(
    caches.match(req)
      .then(cached => {
        if (cached) return cached;

        // No está en cache: ir a red
        return fetch(req)
          .then(response => {
            // Solo cachear respuestas válidas
            if (!response || response.status !== 200 || response.type === 'opaque') {
              return response;
            }
            const toCache = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(req, toCache));
            return response;
          })
          .catch(() => {
            // Sin red: devolver página principal si es navegación
            if (req.destination === 'document') {
              return caches.match('./index.html');
            }
            return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
          });
      })
  );
});

// ─── MENSAJE: forzar actualización ───────────────────────
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
