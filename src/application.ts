import { useSyncExternalStore } from 'react'

/** Site installable sur téléphone et ordinateur : voir public/*.webmanifest et public/sw.js. */

type Invitation = Event & { prompt: () => Promise<unknown> }

let invitation: Invitation | undefined
const abonnes = new Set<() => void>()
const changer = (i?: Invitation) => {
  invitation = i
  abonnes.forEach((f) => f())
}

// Android et ordinateur : le navigateur prévient quand l'installation est possible.
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  changer(e as Invitation)
})
addEventListener('appinstalled', () => changer())

// Après une mise en ligne, une application restée ouverte demande des fichiers remplacés : on recharge, une fois.
addEventListener('vite:preloadError', (e) => {
  const CLE = 'hudhud-rechargee'
  try {
    if (Date.now() - Number(sessionStorage.getItem(CLE)) < 10_000) return
    sessionStorage.setItem(CLE, String(Date.now()))
  } catch {
    return
  }
  e.preventDefault()
  location.reload()
})

if (import.meta.env.PROD && 'serviceWorker' in navigator)
  addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}))

export const installee =
  matchMedia('(display-mode: standalone)').matches || Boolean((navigator as { standalone?: boolean }).standalone)
// Un iPad se présente comme un Mac, mais avec un écran tactile.
export const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export async function installer() {
  const i = invitation
  if (!i) return
  // Une invitation ne sert qu'une fois ; si le navigateur la refuse, le bouton reste proposé.
  changer()
  try {
    await i.prompt()
  } catch {
    changer(i)
  }
}

/** 'directe' : le bouton installe. 'iphone' : il explique le geste, seul possible chez Apple. Sinon, rien à proposer. */
export const useInstallation = (): 'directe' | 'iphone' | undefined =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => (installee ? undefined : invitation ? 'directe' : iphone ? 'iphone' : undefined),
  )
