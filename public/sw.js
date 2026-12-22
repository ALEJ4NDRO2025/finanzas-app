/* Service worker mínimo: si no hay internet, muestra offline.html en vez del error del navegador.
   No guarda datos ni respuestas de la API: las finanzas nunca quedan en la caché del celular. */
'use strict';
// Dentro de un APK (WebView) no debe ponerse en medio de la carga: si se queda dormido, la app sale en blanco.
// Si ya estaba instalado ahí, esta versión se retira sola.
const WEBVIEW = /; wv\)/.test(self.navigator.userAgent);
const CACHE = 'offline-v1';
const FILES = ['/offline.html', '/offline.css', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  if (WEBVIEW) { self.skipWaiting(); return; }
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  if (WEBVIEW) { e.waitUntil(caches.delete(CACHE).then(() => self.registration.unregister())); return; }
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
if (!WEBVIEW) self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/offline.html')));
  } else if (FILES.includes(new URL(e.request.url).pathname)) {
    e.respondWith(fetch(e.request).catch(() => caches.match(e.request)));
  }
});
