// Cerveau Malin - service worker : l'application s'ouvre toujours, même sans connexion
var CACHE = 'cerveau-malin-v3';
var COURS = 'cerveau-malin-cours';
var FICHIERS = [
  '/',
  '/index.html',
  '/offline.html',
  '/offline-features.js',
  '/mes-cours-pdf.js',
  '/manifest.webmanifest',
  '/icon-192.png',
  '/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // 'reload' = toujours la dernière version publiée sur GitHub
      return Promise.all(FICHIERS.map(function (f) {
        return c.add(new Request(f, { cache: 'reload' })).catch(function () {});
      }));
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (noms) {
      return Promise.all(
        noms.filter(function (n) {
          return n.indexOf('cerveau-malin-v') === 0 && n !== CACHE;
        }).map(function (n) { return caches.delete(n); })
      );
    })
  );
  self.clients.claim();
});

// Téléchargement de cours pour les avoir sans Internet (message envoyé par offline-features.js)
self.addEventListener('message', function (e) {
  var d = e.data || {};
  var urls = [].concat(d.urls || d.url || d.URL || []);
  if (!urls.length) return;
  e.waitUntil(
    caches.open(COURS).then(function (c) {
      return Promise.all(urls.map(function (u) {
        return c.add(u).catch(function () {});
      }));
    })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // L'IA, Supabase et les pubs passent toujours par Internet
  if (url.origin !== location.origin) return;
  if (url.pathname === '/sw.js') return;

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (enCache) {
      // 'no-cache' : on contourne la mémoire de GitHub pour avoir la version la plus récente
      var reseau = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (rep) {
        if (rep && rep.ok) {
          var copie = rep.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copie); });
        }
        return rep;
      }).catch(function () { return null; });

      // Fichier déjà en mémoire : on l'ouvre tout de suite, et on le met à jour en arrière-plan
      if (enCache) {
        e.waitUntil(reseau);
        return enCache;
      }
      // Sinon on essaie Internet, puis on se rabat sur l'application
      return reseau.then(function (rep) {
        if (rep) return rep;
        if (req.mode === 'navigate') {
          return caches.match('/index.html').then(function (r) {
            return r || caches.match('/offline.html');
          });
        }
        return new Response('', { status: 504 });
      });
    })
  );
});
