/* Jovatax PWA — SW minimal (installabilité Edge/Chrome). Pas de cache offline métier : online obligatoire en bêta. */
const CACHE = "jovatax-beta-shell-v1";
const PRECACHE = ["./", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
      .catch(() => undefined)
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  // Network-first pour l’app ; pas de mode offline fiscal
  event.respondWith(
    fetch(req)
      .then((res) => res)
      .catch(() => caches.match(req).then((cached) => cached || caches.match("./")))
  );
});
