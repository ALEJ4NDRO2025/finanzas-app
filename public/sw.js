/* Service worker mínimo: abre la app con el cascarón guardado (sin esperar a internet) y, si no hay conexión, muestra offline.html.
   El cascarón es el HTML vacío con los esqueletos, igual para todos; se renueva por detrás en cada apertura.
   No guarda datos ni respuestas de la API: las finanzas nunca quedan en la caché del celular. */
'use strict';
// Dentro de un APK (WebView) no debe ponerse en medio de la carga: si se queda dormido, la app sale en blanco.
// Si ya estaba instalado ahí, esta versión se retira sola.
const WEBVIEW = /; wv\)/.test(self.navigator.userAgent);
const CACHE = 'offline-v1', SHELL = 'cascaron-v1';
const FILES = ['/offline.html', '/offline.css', '/icons/icon-192.png'];

// Trae el HTML actual y lo guarda para la próxima apertura.
const renew = async () => { const r = await fetch('/', { cache: 'no-store' }); if (r.ok) await (await caches.open(SHELL)).put('/', r.clone()); return r; };
async function shell(e) {
  const saved = await caches.match('/', { cacheName: SHELL }), fresh = renew();
  if (!saved) return fresh.catch(() => caches.match('/offline.html'));
  e.waitUntil(fresh.catch(() => {}));
  return saved;
}

self.addEventListener('install', (e) => {
  if (WEBVIEW) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(renew).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  if (WEBVIEW) { e.waitUntil(Promise.all([caches.delete(CACHE), caches.delete(SHELL)]).then(() => self.registration.unregister())); return; }
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== SHELL).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
if (!WEBVIEW) self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate' && new URL(e.request.url).pathname === '/') e.respondWith(shell(e));
  else if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  } else if (FILES.includes(new URL(e.request.url).pathname)) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
  }
});
