// Service Worker KGC Weather V3 — Cache statique, météo hors-ligne et page offline
const CACHE_NAME = 'kgc-cache-v2';

const STATIC_ASSETS = [
  '/dashboard.html',
  '/offline.html',
  '/legal.html',
  '/privacy.html',
  '/terms.html',
  '/help.html',
  '/css/reset.css',
  '/css/variables.css',
  '/css/typography.css',
  '/css/base.css',
  '/css/animations.css',
  '/css/weather-background.css',
  '/css/components.css',
  '/css/utilities.css',
  '/css/pages/dashboard.css',
  '/css/pages/series.css',
  '/css/pages/help.css',
  '/js/storage.js',
  '/js/i18n.js',
  '/js/theme.js',
  '/js/api.js',
  '/js/auth.js',
  '/js/coins.js',
  '/js/cookies.js',
  '/js/components/toast.js',
  '/js/components/navbar.js',
  '/js/components/footer.js',
  '/js/pwa.js',
  '/assets/logo/icon-192.png',
  '/assets/logo/icon-512.png',
  '/assets/logo/icon-maskable-512.png',
  '/assets/logo/kgc-logo-dark.png',
  '/assets/logo/kgc-logo-light.png',
  '/assets/logo/favicon-32.png',
  '/assets/logo/favicon-180.png',
];

const PUBLIC_CACHE_API_PREFIXES = ['/api/weather', '/api/featured-cities', '/api/geolocate'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((oldKey) => caches.delete(oldKey)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API météo publiques : Network-first avec repli cache pour consultation hors-ligne
  if (PUBLIC_CACHE_API_PREFIXES.some((prefix) => url.pathname === prefix)) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return resp;
        })
        .catch(() =>
          caches.match(req).then(
            (cached) =>
              cached ||
              new Response(JSON.stringify({ success: false, offline: true, message: 'Mode hors-ligne actif' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' },
              })
          )
        )
    );
    return;
  }

  // Ne jamais mettre en cache les routes d'authentification ou APIs privées
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) {
    return;
  }

  // Pages HTML : Network-first puis cache puis offline.html
  if (req.mode === 'navigate' && (url.pathname === '/' || url.pathname.endsWith('.html'))) {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return resp;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('/offline.html')))
    );
    return;
  }

  // Ressources statiques (CSS, JS, images, polices locales) : Cache-first
  if (/\.(css|js|png|jpg|jpeg|svg|webp|woff2?|json)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => undefined);
            }
            return resp;
          })
      )
    );
  }
});
