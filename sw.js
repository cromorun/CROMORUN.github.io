/* Cromo Run service worker: guarda os arquivos do app para abrir sem internet. */
var CACHE = "cromo-run-v22";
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
  /* responde com o cache na hora e atualiza a cópia em segundo plano */
  var net = fetch(req, {cache: "no-cache"}).then(function (res) {
    if (res && res.status === 200) {
      var copy = res.clone();
      return caches.open(CACHE).then(function (c) { return c.put(new Request(url.origin + url.pathname), copy); }).catch(function () {}).then(function () { return res; });
    }
    return res;
  });
  event.respondWith(
    caches.match(req, {ignoreSearch: true}).then(function (hit) {
      return hit || net.catch(function () { return req.mode === "navigate" ? caches.match("index.html") : undefined; });
    })
  );
  event.waitUntil(net.then(function () {}, function () {}));
});
