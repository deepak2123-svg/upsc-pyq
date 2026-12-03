const CACHE = "upsc-pyq-practise-shell-v4";
const SHELL = ["/", "/manifest.webmanifest", "/favicon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  const legacyHome = request.mode === "navigate" && (url.pathname === "/app" || url.pathname === "/app/");

  event.respondWith(
    fetch(request).then((response) => {
      if (!legacyHome) {
        const copy = response.clone();
        void caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    }).catch(() => {
      if (legacyHome) return Response.redirect(new URL("/", url), 307);
      return caches.match(request).then((cached) => cached ?? new Response("UPSC.PYQ.Practise is offline. Reconnect to continue.", { status: 503, headers: { "Content-Type": "text/plain" } }));
    }),
  );
});
