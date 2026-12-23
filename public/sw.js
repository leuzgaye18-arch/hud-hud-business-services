// Deux tâches :
// - afficher une page claire quand il n'y a pas de connexion (aucune page ni donnée n'est gardée :
//   le site affiché est toujours le plus récent) ;
// - afficher les alertes de l'équipe (nouvelle demande de devis) et ouvrir le dossier au toucher.
const CACHE = 'hudhud-hors-ligne-v2'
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

self.addEventListener('push', (e) => {
  let m = {}
  try {
    m = e.data ? e.data.json() : {}
  } catch {
    m = { texte: e.data ? e.data.text() : '' }
  }
  e.waitUntil(
    self.registration.showNotification(m.titre || 'Hud Hud Administration', {
      body: m.texte || 'Nouvelle activité sur Hud Hud.',
      icon: '/icones/admin-192.png',
      badge: '/icones/admin-192.png',
      tag: m.tag || undefined,
      renotify: Boolean(m.tag),
      data: { url: m.url || '/admin' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const cible = new URL(e.notification.data?.url || '/admin', self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
      const admin = fenetres.find((f) => new URL(f.url).pathname.startsWith('/admin'))
      if (admin) return admin.navigate(cible).then((f) => (f || admin).focus())
      return self.clients.openWindow(cible)
    }),
  )
})
