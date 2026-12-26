import { useSyncExternalStore } from 'react'
import { envoyerPhotoMission } from '../serveur'

/**
 * Migration 0029 : photos d'intervention prises sans réseau. Gardées sur le téléphone (IndexedDB), envoyées au retour
 * du réseau, toujours avant le rapport de la mission. Seule l'équipe les voit, jamais le client.
 */
export type PhotoEnAttente = { id: string; code: string; fichier: File; depuis: string; erreur?: string }

const BASE = 'hudhud-photos-en-attente'
const MAGASIN = 'photos'

let liste: PhotoEnAttente[] = []
let lu = false
const abonnes = new Set<() => void>()
const publier = (suite: PhotoEnAttente[]) => {
  liste = suite
  abonnes.forEach((f) => f())
}

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((ok, echec) => {
    if (typeof indexedDB === 'undefined') return echec(new Error('indexeddb_absent'))
    const r = indexedDB.open(BASE, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(MAGASIN, { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => echec(r.error)
  })
}

async function transaction<T>(mode: IDBTransactionMode, faire: (m: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir()
  try {
    return await new Promise<T>((ok, echec) => {
      const t = base.transaction(MAGASIN, mode)
      const r = faire(t.objectStore(MAGASIN))
      t.oncomplete = () => ok(r.result)
      t.onerror = () => echec(t.error)
      t.onabort = () => echec(t.error)
    })
  } finally {
    base.close()
  }
}

/** Relit la file depuis le téléphone (au premier usage). */
export async function lirePhotosEnAttente() {
  if (lu) return liste
  lu = true
  try {
    const toutes = (await transaction('readonly', (m) => m.getAll())) as PhotoEnAttente[]
    publier(toutes.sort((a, b) => a.depuis.localeCompare(b.depuis)))
  } catch {
    // Navigateur sans IndexedDB : la file reste vide.
  }
  return liste
}

/** Garde une photo sur le téléphone en attendant le réseau. Faux si le téléphone ne peut pas la garder. */
export async function garderPhoto(code: string, fichier: File) {
  await lirePhotosEnAttente()
  const photo: PhotoEnAttente = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, code, fichier, depuis: new Date().toISOString() }
  try {
    await transaction('readwrite', (m) => m.put(photo))
  } catch {
    return false
  }
  publier([...liste, photo])
  return true
}

async function retirer(id: string) {
  await transaction('readwrite', (m) => m.delete(id)).catch(() => undefined)
  publier(liste.filter((p) => p.id !== id))
}

export const oublierPhoto = retirer

let envoi: Promise<number> | undefined

/**
 * Envoie les photos gardées (d'une mission, ou toutes). Rend le nombre de photos encore en attente de réseau
 * pour cette mission (ou en tout). Une photo refusée par le serveur garde son message et ne bloque pas le rapport.
 */
export function envoyerPhotosEnAttente(code?: string, estCoupure: (e: unknown) => boolean = coupure): Promise<number> {
  const suite = (envoi ?? Promise.resolve(0)).then(async () => {
    await lirePhotosEnAttente()
    for (const p of liste.filter((x) => !x.erreur && (!code || x.code === code))) {
      try {
        await envoyerPhotoMission(p.code, p.fichier)
        await retirer(p.id)
      } catch (e) {
        if (estCoupure(e)) break
        const message = (e as { message?: string })?.message ?? ''
        const texte = message === 'trop_de_photos' ? '12 photos au plus par mission.' : message === 'mission_fermee' ? 'Mission close.' : 'Refusée par le serveur.'
        const marquee = { ...p, erreur: texte }
        await transaction('readwrite', (m) => m.put(marquee)).catch(() => undefined)
        publier(liste.map((x) => (x.id === p.id ? marquee : x)))
      }
    }
    return liste.filter((x) => !x.erreur && (!code || x.code === code)).length
  })
  envoi = suite.catch(() => 0)
  return suite
}

const coupure = (e: unknown) =>
  (typeof navigator !== 'undefined' && !navigator.onLine) ||
  /failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout/i.test(String((e as { message?: string })?.message ?? e))

export function usePhotosEnAttente(code?: string) {
  const toutes = useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      void lirePhotosEnAttente()
      return () => abonnes.delete(f)
    },
    () => liste,
  )
  return code ? toutes.filter((p) => p.code === code) : toutes
}
