// Rend le jeu jouable sans connexion : à la première visite, tous ses fichiers sont gardés sur l'appareil.
// Ensuite ils sont servis depuis cette copie, même en mode avion ; une nouvelle version arrive au lancement suivant.
// CACHE et FICHIERS sont écrits par l'outil de livraison. Le reste du site n'est jamais touché ni gardé.
const CACHE = 'tour-a-tour-0cc46bb313';
const FICHIERS = [
  './',
  './icones/icone-180.png',
  './icones/icone-192.png',
  './icones/icone-512.png',
  './icones/icone-masque-512.png',
  './js/alea.js',
  './js/app.js',
  './js/betes.js',
  './js/cases.js',
  './js/ecrans.js',
  './js/encres.js',
  './js/enigmes.js',
  './js/gardiens.js',
  './js/icones.js',
  './js/jour.js',
  './js/mers.js',
  './js/monstres.js',
  './js/nuit.js',
  './js/rang.js',
  './js/sauvegarde.js',
  './js/son.js',
  './js/traversee.js',
  './js/trouvailles.js',
  './js/version.js',
  './js/vue-nuit.js',
  './manifest.webmanifest',
  './polices/rubik-500.woff2',
  './polices/rubik-700.woff2',
  './style.css',
];
const ADRESSES = new Set(FICHIERS.map((f) => new URL(f, location.href).href));

addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', (e) => e.waitUntil(caches.keys().then((l) => Promise.all(l.filter((k) => k.startsWith('tour-a-tour-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), f = (u.origin + u.pathname).replace(/index\.html$/, ''); if (e.request.method !== 'GET' || !ADRESSES.has(f)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(f)).then((r) => r || fetch(e.request)));
});
