/* Cromo Run service worker: guarda os arquivos do app para abrir sem internet. */
var CACHE = "cromo-run-v20";
var SHELL = [
  "./",
  "index.html",
  "privacy.html",
  "manifest.webmanifest",
  "icon-192.png",
  "emblem.png",
  "emblem-s.png",
  "splash.jpg"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) { return cache.addAll(SHELL.map(function (u) { return new Request(u, {cache: "reload"}); })); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, {ignoreSearch: true}).then(function (hit) {
      var net = fetch(req, {cache: "no-cache"}).then(function (res) {
        if (res && res.status === 200) {
          var copy = res.clone();
          event.waitUntil(caches.open(CACHE).then(function (c) { return c.put(new Request(url.origin + url.pathname), copy); }).catch(function () {}));
        }
        return res;
      }).catch(function () { return hit || (req.mode === "navigate" ? caches.match("index.html") : undefined); });
      return hit || net;
    })
  );
});
