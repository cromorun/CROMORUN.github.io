/* Cromo Run service worker: guarda os arquivos do app para abrir sem internet. */
var CACHE = "cromo-run-v39";
var PREFIX = "cromo-run-";
var SHELL = [
  "./",
  "index.html",
  "privacy.html",
  "manifest.webmanifest",
  "icon-96.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
  "apple-touch-icon.png",
  "emblem.png",
  "emblem-s.png",
  "splash.jpg",
  "splash-natal.svg",
  "splash-reveillon.svg",
  "splash-carnaval.svg",
  "splash-pascoa.svg",
  "splash-junina.svg",
  "splash-criancas.svg",
  "share-natal.svg",
  "share-reveillon.svg",
  "share-carnaval.svg",
  "share-pascoa.svg",
  "share-junina.svg",
  "share-criancas.svg"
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

/* sem internet: a página inicial ("/" ou "/index.html", com ou sem ?parâmetros) usa o index.html guardado;
   outro endereço desconhecido do app volta para a página inicial em vez de mostrar o app num endereço errado */
var SCOPE_PATH = new URL("./", self.location.href).pathname;
function isStartPath(path) { return path === SCOPE_PATH || path === SCOPE_PATH + "index.html"; }
function shellPage(key) {
  return fromCache(key).then(function (hit) {
    if (hit) return hit;
    var path = new URL(key.url).pathname;
    if (isStartPath(path)) return fromCache("index.html");
    if (path.indexOf(SCOPE_PATH) === 0) return Response.redirect(SCOPE_PATH, 302);
    return undefined;
  });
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
