// ========================================
// KGC-WEATHER v2.0 - Service Worker
// Cache intelligent avec exclusion totale de l'admin
// ========================================

const CACHE_VERSION = 'v2.0.2';
const STATIC_CACHE = `kgc-static-${CACHE_VERSION}`;
const WEATHER_CACHE = `kgc-weather-${CACHE_VERSION}`;

// Assets statiques à mettre en cache à l'installation
const STATIC_ASSETS = [
    '/',
    '/static/css/style.css',
    '/static/js/app.js',
    '/manifest.json',
    '/static/icons/logo-72.png',
    '/static/icons/logo-96.png',
    '/static/icons/logo-128.png',
    '/static/icons/logo-144.png',
    '/static/icons/logo-152.png',
    '/static/icons/logo-192.png',
    '/static/icons/logo-384.png',
    '/static/icons/logo-512.png'
];

// ========================================
// INSTALLATION
// ========================================
self.addEventListener('install', (event) => {
    console.log(`[SW] Installation v${CACHE_VERSION}`);
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then(cache => {
                console.log('[SW] Mise en cache des assets statiques');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => self.skipWaiting())
    );
});

// ========================================
// ACTIVATION – nettoyage des anciens caches
// ========================================
self.addEventListener('activate', (event) => {
    console.log(`[SW] Activation v${CACHE_VERSION}`);
    event.waitUntil(
        caches.keys().then(cacheNames => {
            return Promise.all(
                cacheNames
                    .filter(name => name.startsWith('kgc-') && !name.includes(CACHE_VERSION))
                    .map(name => {
                        console.log(`[SW] Suppression ancien cache: ${name}`);
                        return caches.delete(name);
                    })
            );
        }).then(() => {
            console.log('[SW] Prise de contrôle immédiate');
            return self.clients.claim();
        })
    );
});

// ========================================
// INTERCEPTION DES REQUÊTES
// ========================================
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // ----- ROUTE ADMIN : JAMAIS EN CACHE -----
    // Vérifie si l'URL contient le chemin d'administration (par défaut /kgc-secure-admin-2026)
    // Tu peux adapter cette condition si ton ADMIN_URL est différent
    if (url.pathname.includes('/kgc-secure-admin-2026') || 
        url.pathname.startsWith('/kgc-secure-admin-2026')) {
        console.log('[SW] Requête admin détectée – bypass cache');
        event.respondWith(fetch(request, { cache: 'no-store' }));
        return;
    }

    // Ignorer les requêtes non GET
    if (request.method !== 'GET') return;

    // Ignorer les requêtes vers des domaines externes (geocoding, ip-api, etc.)
    if (url.hostname !== self.location.hostname) return;

    // ========================================
    // Stratégies par type de ressource
    // ========================================

    // 1. Pages HTML : Network First (toujours la version la plus récente)
    if (url.pathname === '/' || url.pathname.endsWith('.html')) {
        event.respondWith(networkFirstStrategy(request, STATIC_CACHE));
        return;
    }

    // 2. CSS et JS : Network First (pour voir rapidement les mises à jour)
    if (url.pathname.endsWith('.css') || url.pathname.endsWith('.js')) {
        event.respondWith(networkFirstStrategy(request, STATIC_CACHE));
        return;
    }

    // 3. API météo : Network First avec fallback cache (données même hors-ligne)
    if (url.pathname.startsWith('/api/weather')) {
        event.respondWith(networkFirstWithCache(request, WEATHER_CACHE));
        return;
    }

    // 4. Autres APIs (geocode, location/ip, etc.) : Network Only (pas de cache)
    if (url.pathname.startsWith('/api/')) {
        event.respondWith(fetch(request));
        return;
    }

    // 5. Images et icônes : Cache First (performance)
    if (request.destination === 'image' || url.pathname.startsWith('/static/icons/')) {
        event.respondWith(cacheFirstStrategy(request, STATIC_CACHE));
        return;
    }

    // 6. Tout le reste : Network First
    event.respondWith(networkFirstStrategy(request, STATIC_CACHE));
});

// ========================================
// STRATÉGIES DÉTAILLÉES
// ========================================

/**
 * Network First : essaie le réseau, sinon le cache
 */
async function networkFirstStrategy(request, cacheName) {
    try {
        const networkResponse = await fetch(request, { cache: 'no-cache' });
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
            return networkResponse;
        }
        throw new Error('Network response not ok');
    } catch (error) {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            console.log(`[SW] Fallback cache pour: ${request.url}`);
            return cachedResponse;
        }
        return new Response('Ressource non disponible hors-ligne', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain' }
        });
    }
}

/**
 * Cache First : vérifie le cache d'abord, puis le réseau
 */
async function cacheFirstStrategy(request, cacheName) {
    const cachedResponse = await caches.match(request);
    if (cachedResponse) {
        return cachedResponse;
    }
    try {
        const networkResponse = await fetch(request);
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
            return networkResponse;
        }
        throw new Error();
    } catch (error) {
        // Pour les images, retourner une réponse vide (pas d'erreur bloquante)
        if (request.destination === 'image') {
            return new Response('', { status: 404 });
        }
        return new Response('Ressource introuvable', { status: 404 });
    }
}

/**
 * Network First spécial pour l'API météo : stocke les réponses dans un cache dédié
 */
async function networkFirstWithCache(request, cacheName) {
    try {
        const networkResponse = await fetch(request, { cache: 'no-cache' });
        if (networkResponse && networkResponse.ok) {
            const cache = await caches.open(cacheName);
            cache.put(request, networkResponse.clone());
            return networkResponse;
        }
        throw new Error('API network failed');
    } catch (error) {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            console.log(`[SW] API météo servie depuis le cache: ${request.url}`);
            // Ajouter un en-tête pour indiquer que c'est du cache
            const headers = new Headers(cachedResponse.headers);
            headers.set('X-KGC-Cached', 'true');
            return new Response(cachedResponse.body, {
                status: 200,
                statusText: 'OK (Cached)',
                headers: headers
            });
        }
        // Pas de cache : retourner une erreur JSON
        return new Response(JSON.stringify({
            success: false,
            error: 'Hors ligne - Aucune donnée météo en cache',
            offline: true,
            code: 'OFFLINE_NO_CACHE'
        }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
        });
    }
}

// ========================================
// GESTION DES MESSAGES (mise à jour, effacement cache)
// ========================================
self.addEventListener('message', (event) => {
    const { data } = event;

    if (data && data.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }

    if (data && data.type === 'CLEAR_ALL_CACHES') {
        event.waitUntil(
            caches.keys().then(cacheNames => {
                return Promise.all(
                    cacheNames
                        .filter(name => name.startsWith('kgc-'))
                        .map(name => caches.delete(name))
                );
            }).then(() => {
                console.log('[SW] Tous les caches KGC supprimés');
                if (event.source) {
                    event.source.postMessage({ type: 'CACHES_CLEARED' });
                }
            })
        );
    }

    if (data && data.type === 'GET_VERSION') {
        if (event.source) {
            event.source.postMessage({
                type: 'VERSION',
                version: CACHE_VERSION
            });
        }
    }
});

// ========================================
// NOTIFICATIONS PUSH (optionnel)
// ========================================
self.addEventListener('push', (event) => {
    if (!event.data) return;
    try {
        const data = event.data.json();
        const options = {
            body: data.message || 'Nouvelle alerte météo',
            icon: '/static/icons/logo-192.png',
            badge: '/static/icons/logo-72.png',
            tag: data.tag || 'weather-alert',
            requireInteraction: data.urgent || false,
            data: { url: data.url || '/' },
            actions: [
                { action: 'open', title: 'Voir la météo' },
                { action: 'close', title: 'Fermer' }
            ]
        };
        event.waitUntil(
            self.registration.showNotification('🌤️ KGC-WEATHER', options)
        );
    } catch (error) {
        console.error('[SW] Erreur notification push:', error);
    }
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    if (event.action === 'open' || !event.action) {
        const urlToOpen = event.notification.data?.url || '/';
        event.waitUntil(
            clients.matchAll({ type: 'window' }).then(windowClients => {
                for (const client of windowClients) {
                    if (client.url.includes(urlToOpen) && 'focus' in client) {
                        return client.focus();
                    }
                }
                if (clients.openWindow) {
                    return clients.openWindow(urlToOpen);
                }
            })
        );
    }
});

console.log(`[SW] KGC-WEATHER Service Worker ${CACHE_VERSION} chargé`);