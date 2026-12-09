// sw.js — à placer à la RACINE du site (à côté de index.html)
const VERSION = 'cm-v1';
const SHELL = `shell-${VERSION}`;   // pages et fichiers de base
const LESSONS = `lessons-${VERSION}`; // leçons déjà consultées

// Adapte cette liste aux vrais fichiers de ton site
const SHELL_FILES = [
  '/',
  '/index.html',
  '/offline.html',
  '/offline-features.js',
  '/manifest.webmanifest',
  '/a-propos.html',
  '/contact.html',
  '/confidentialite.html',
  '/telecharger.html',
  '/icon-192.png',
  '/icon-512.png'
];

self.addEventListener('install', (e) => {
  // Chaque fichier est ajouté séparément : un fichier manquant ne bloque pas le reste
  e.waitUntil(
    caches.open(SHELL).then((c) =>
      Promise.all(SHELL_FILES.map((f) => c.add(f).catch(() => {})))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => ![SHELL, LESSONS].includes(k))
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Ne jamais mettre en cache les appels à l'IA / Supabase
  if (url.origin !== location.origin) return;

  // Pages : réseau d'abord, sinon cache, sinon écran hors connexion
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(LESSONS).then((c) => c.put(req, copy));
          return res;
        })
        .catch(async () =>
          (await caches.match(req)) || (await caches.match('/offline.html'))
        )
    );
    return;
  }

  // Autres fichiers (css, js, images, audio) : cache d'abord
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          const copy = res.clone();
          caches.open(LESSONS).then((c) => c.put(req, copy));
          return res;
        })
    )
  );
});

// Téléchargement explicite d'un cours : le site envoie la liste des fichiers
self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'DOWNLOAD_COURSE') {
    e.waitUntil(
      caches.open(LESSONS).then((c) => c.addAll(e.data.urls))
    );
  }
});
