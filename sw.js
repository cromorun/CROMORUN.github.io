/* Cromo Run service worker: guarda os arquivos do app para abrir sem internet. */
var CACHE = "cromo-run-v27";
var PREFIX = "cromo-run-";
var SHELL = [
  "./",
  "index.html",
  "privacy.html",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
  "emblem.png",
  "emblem-s.png",
  "splash.jpg"
];
var NAV_TIMEOUT = 3000;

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
      return Promise.all(keys.filter(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* guarda a cópia só se o cache desta versão ainda existir (não recria um cache antigo já apagado) */
function store(key, res) {
  if (!res || res.status !== 200 || res.type !== "basic") return Promise.resolve();
  var copy = res.clone();
  return caches.has(CACHE).then(function (ok) {
    if (!ok) return;
    return caches.open(CACHE).then(function (c) { return c.put(key, copy); });
  }).catch(function () {});
}

function fromCache(key) {
  return caches.open(CACHE).then(function (c) { return c.match(key, {ignoreSearch: true}); }).catch(function () { return undefined; });
}

function shellPage(key) {
  return fromCache(key).then(function (hit) { return hit || fromCache("index.html"); });
}

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var key = new Request(url.origin + url.pathname);

  if (req.mode === "navigate") {
    /* páginas: rede primeiro (até 3 s); sem resposta, usa a cópia guardada */
    var net = fetch(req, {cache: "no-cache"});
    event.waitUntil(net.then(function (res) { return store(key, res); }, function () {}));
    event.respondWith(new Promise(function (resolve) {
      var done = false;
      function finish(r) { if (!done && r) { done = true; resolve(r); } }
      var timer = setTimeout(function () { shellPage(key).then(finish); }, NAV_TIMEOUT);
      net.then(function (res) {
        clearTimeout(timer);
        if (res && res.ok) { finish(res); return; }
        fromCache(key).then(function (hit) { finish(hit || res); });
      }, function () {
        clearTimeout(timer);
        shellPage(key).then(function (hit) { finish(hit || Response.error()); });
      });
    }));
    return;
  }

  /* demais arquivos (imagens, ícones, manifesto): cache primeiro, rede só se faltar */
  event.respondWith(
    fromCache(key).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        event.waitUntil(store(key, res));
        return res;
      });
    })
  );
});
