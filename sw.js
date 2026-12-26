// Offline support: everything is cached on first visit, then served from the phone.
const CACHE = "origami-0d2c963f97";
const FILES = ["./", "css/style.css", "favicon.ico", "fonts/fonts.css", "fonts/ibm-plex-sans-hebrew-400-hebrew.woff2", "fonts/ibm-plex-sans-hebrew-400-latin.woff2", "fonts/ibm-plex-sans-hebrew-600-hebrew.woff2", "fonts/ibm-plex-sans-hebrew-600-latin.woff2", "fonts/karantina-400-hebrew.woff2", "fonts/karantina-400-latin.woff2", "fonts/karantina-700-hebrew.woff2", "fonts/karantina-700-latin.woff2", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "img/cover-tall.jpg", "img/cover-wide.jpg", "index.html", "js/guide.js", "manifest.webmanifest", "models/airplane.html", "models/balloon.html", "models/camellia.html", "models/cicada.html", "models/crane.html", "models/cup.html", "models/dog.html", "models/fan.html", "models/flapping.html", "models/fortune.html", "models/frame.html", "models/frog.html", "models/heart.html", "models/helmet.html", "models/iris.html", "models/kusudama.html", "models/lotus.html", "models/sailboat.html", "models/star.html", "models/swan.html", "models/tulip.html", "models/turtle.html", "models/whale.html", "tips.html", "welcome.html"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("origami-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  const page = e.request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.endsWith("/");
  if (page) {
    // pages: fresh from the network when online (so updates show at once), the saved copy when offline.
    // "no-cache": the browser keeps pages of its own for a while, and without it an updated page came up in its old version
    e.respondWith(
      fetch(e.request, { cache: "no-cache" }).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(url.pathname, copy));
        }
        return res;
      }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || caches.match("index.html")))
    );
    return;
  }
  // everything else (css, js, fonts, images): the exact saved copy first, then the network,
  // and only when offline any saved copy of the same file (an older ?v= is better than nothing)
  e.respondWith(
    caches.match(e.request).then((hit) => hit || fetch(e.request).catch(() =>
      caches.match(e.request, { ignoreSearch: true })))
  );
});
