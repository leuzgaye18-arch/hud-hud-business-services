// Une seule tâche : afficher une page claire quand il n'y a pas de connexion.
// Aucune page ni donnée n'est gardée : le site affiché est toujours le plus récent.
const CACHE = 'hudhud-hors-ligne-v1'
const FICHIERS = ['/hors-ligne.html', '/logo-vertical.svg', '/logo-vertical-blanc.svg']

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((noms) => Promise.all(noms.filter((n) => n.startsWith('hudhud-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const { pathname, origin } = new URL(e.request.url)
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/hors-ligne.html')))
  else if (origin === location.origin && FICHIERS.includes(pathname))
    e.respondWith(fetch(e.request).catch(() => caches.match(pathname)))
})
