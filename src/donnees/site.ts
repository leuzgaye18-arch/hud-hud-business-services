import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { contact } from '../mise-en-page/contact'
import { zones } from '../mise-en-page/zones'
import { ecrireHoraires, etatOuverture, horairesOrigine, lireHoraires } from './horaires'

/**
 * Textes, coordonnées et services publiés depuis l'administration (migration 0004).
 * Le site s'ouvre tout de suite avec la dernière version connue, puis vérifie s'il y a du nouveau.
 */

export type Contenu = Record<
  'slogan' | 'whatsapp' | 'telephone' | 'courriel' | 'adresse' | 'promotion' | 'bandeau' | 'zones' | 'horaires',
  string
>

export type ServicePublie = {
  id: string
  nom: string
  wolof?: string
  description: string
  tarif: number
  delai: string
  garantie: string
}

export const contenuOrigine: Contenu = {
  slogan: 'La tech, en toute confiance.',
  whatsapp: contact.whatsapp,
  telephone: contact.telephone,
  courriel: contact.courriel,
  adresse: contact.adresse,
  promotion: 'Diagnostic offert dès 25 000 FCFA',
  bandeau: 'Diagnostic transparent en FCFA avant intervention · Garantie écrite jusqu’à 12 mois sur Dakar & Banlieue',
  zones: zones.join(', '),
  horaires: ecrireHoraires(horairesOrigine),
}

type Site = {
  /** Vrai quand le serveur sait recevoir les messages et les abonnements. */
  installe: boolean
  contenu: Contenu
  /** Vide tant que le serveur n'a rien publié : l'accueil garde alors ses services d'origine. */
  services: ServicePublie[]
}

const CLE = 'hudhud-site-v1'
const url = import.meta.env.VITE_SUPABASE_URL
const cle = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

let site: Site = { installe: false, contenu: contenuOrigine, services: [] }
let brut = ''
const abonnes = new Set<() => void>()

/** « Pikine, Yoff » -> ['Pikine', 'Yoff'] */
export const lireZones = (texte: string) => [...new Set(texte.split(',').map((z) => z.trim()).filter(Boolean))]

function appliquer(texte: string) {
  const { contenu, services } = JSON.parse(texte) as { contenu: Partial<Contenu>; services: ServicePublie[] }
  // Une réponse inattendue ne doit jamais remplacer les textes du site.
  if (!contenu || typeof contenu !== 'object' || !Array.isArray(services)) throw new Error('Contenu illisible')
  const c = { ...contenuOrigine, ...contenu }
  Object.assign(contact, {
    adresse: c.adresse,
    telephone: c.telephone,
    telephoneLien: `tel:${c.telephone.replace(/[^\d+]/g, '')}`,
    whatsapp: c.whatsapp,
    whatsappLien: `https://wa.me/${c.whatsapp.replace(/\D/g, '')}`,
    courriel: c.courriel,
  })
  zones.splice(0, zones.length, ...lireZones(c.zones))
  site = { installe: true, contenu: c, services }
  brut = texte
}

/** « 11 zones » : suit la liste publiée. */
export const nombreZones = () => `${zones.length} zone${zones.length > 1 ? 's' : ''}`

/** Relit la version publiée. Sans réponse, la version déjà affichée reste en place. */
export async function actualiserSite() {
  if (!url || !cle) return
  try {
    const reponse = await fetch(`${url}/rest/v1/rpc/contenu_public`, {
      method: 'POST',
      headers: { apikey: cle, 'content-type': 'application/json' },
      body: '{}',
    })
    if (!reponse.ok) return
    const texte = await reponse.text()
    if (texte === brut) return
    appliquer(texte)
    abonnes.forEach((f) => f())
    localStorage.setItem(CLE, texte)
  } catch {
    // Pas de réseau ou stockage refusé : rien à changer.
  }
}

if (url && cle) {
  try {
    const garde = localStorage.getItem(CLE)
    if (garde) appliquer(garde)
  } catch {
    // Copie illisible : les textes d'origine suffisent.
  }
  void actualiserSite()
}

/** À appeler dans tout écran qui affiche une coordonnée, une zone ou un texte publié. */
export const useSite = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => site,
  )

/** Horaires d'ouverture publiés (voir horaires.ts). */
export function useHoraires() {
  const texte = useSite().contenu.horaires
  return useMemo(() => lireHoraires(texte), [texte])
}

/** « Ouvert · jusqu'à 22 h » / « Fermé · ouvre demain à 9 h », relu chaque minute. */
export function useOuverture() {
  const horaires = useHoraires()
  const [maintenant, setMaintenant] = useState(() => new Date())
  useEffect(() => {
    const minuteur = setInterval(() => setMaintenant(new Date()), 60_000)
    return () => clearInterval(minuteur)
  }, [])
  return etatOuverture(horaires, maintenant)
}
