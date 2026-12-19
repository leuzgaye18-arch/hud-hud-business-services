import { useSyncExternalStore } from 'react'
import aminataImg from '../assets/portraits/aminata.webp'
import cheikhImg from '../assets/portraits/cheikh.webp'
import ibrahimaImg from '../assets/portraits/ibrahima.webp'
import moussaImg from '../assets/portraits/moussa.webp'
import { produits } from './produits'

export type StatutDemande = 'nouvelle' | 'affectee' | 'cours' | 'terminee'

export type Technicien = {
  id: string
  nom: string
  specialite: string
  zone: string
  dispo: boolean
  photo: string
}

export type DemandeAdmin = {
  code: string
  client: string
  telephone: string
  zone: string
  service: string
  estimation: string
  montantConfirme?: number
  statut: StatutDemande
  technicienId?: string
  date: string
}

export type AjustementProduit = {
  stock: number
  prix: number
  actif: boolean
}

export type CategorieJournal = 'affectation' | 'statut' | 'catalogue' | 'facturation'

export type EntreeJournal = {
  id: string
  date: string
  acteur: string
  categorie: CategorieJournal
  message: string
}

type Etat = {
  demandes: DemandeAdmin[]
  catalogue: Record<string, AjustementProduit>
  journal: EntreeJournal[]
}

export const techniciens: Technicien[] = [
  { id: 'moussa', nom: 'Moussa Diallo', specialite: 'Informatique & réseau', zone: 'Plateau', dispo: true, photo: moussaImg },
  { id: 'cheikh', nom: 'Cheikh Ndiaye', specialite: 'Vidéosurveillance & domotique', zone: 'Almadies - Ngor', dispo: true, photo: cheikhImg },
  { id: 'ibrahima', nom: 'Ibrahima Sarr', specialite: 'Réparation téléphones', zone: 'Parcelles Assainies', dispo: true, photo: ibrahimaImg },
  { id: 'aminata', nom: 'Aminata Fall', specialite: 'Maintenance TPE & audit', zone: 'Mermoz - Sacré-Cœur', dispo: false, photo: aminataImg },
]

export const statutsDemande = {
  nouvelle: { nom: 'Nouvelle', ton: 'attente' },
  affectee: { nom: 'Affectée', ton: 'info' },
  cours: { nom: 'En cours', ton: 'orange' },
  terminee: { nom: 'Terminée', ton: 'succes' },
} as const satisfies Record<StatutDemande, { nom: string; ton: string }>

export const categoriesJournal = {
  affectation: { nom: 'Affectation', ton: 'info' },
  statut: { nom: 'Statut', ton: 'orange' },
  catalogue: { nom: 'Catalogue', ton: 'attente' },
  facturation: { nom: 'Facturation', ton: 'succes' },
} as const satisfies Record<CategorieJournal, { nom: string; ton: string }>

const demandesInitiales: DemandeAdmin[] = [
  {
    code: 'HH-2026-0046',
    client: 'Boulangerie Le Soleil',
    telephone: '+221 77 512 40 18',
    zone: 'Liberté 6 - Sicap',
    service: 'Maintenance préventive TPE',
    estimation: '45 000 FCFA / mois',
    statut: 'nouvelle',
    date: '2026-12-19T11:20:00',
  },
  {
    code: 'HH-2026-0045',
    client: 'Cabinet Teranga Conseil',
    telephone: '+221 77 410 33 90',
    zone: 'Plateau',
    service: 'Maintenance informatique',
    estimation: '22 000 – 30 000 FCFA',
    statut: 'nouvelle',
    date: '2026-12-19T09:15:00',
  },
  {
    code: 'HH-2026-0044',
    client: 'Pharmacie Océan',
    telephone: '+221 77 801 12 44',
    zone: 'Almadies - Ngor',
    service: 'Caméras de surveillance',
    estimation: '35 000 – 50 000 FCFA',
    montantConfirme: 45000,
    statut: 'affectee',
    technicienId: 'cheikh',
    date: '2026-12-18T16:40:00',
  },
  {
    code: 'HH-2026-0040',
    client: 'Résidence Les Flamboyants',
    telephone: '+221 76 300 22 10',
    zone: 'Mermoz - Sacré-Cœur',
    service: 'Installation et configuration réseau',
    estimation: '30 000 – 45 000 FCFA',
    montantConfirme: 40000,
    statut: 'cours',
    technicienId: 'moussa',
    date: '2026-12-18T10:05:00',
  },
  {
    code: 'HH-2026-0036',
    client: 'Atelier Keur Ndiaye',
    telephone: '+221 77 920 55 31',
    zone: 'Pikine',
    service: 'Réparation informatique',
    estimation: '15 000 – 25 000 FCFA',
    montantConfirme: 28000,
    statut: 'terminee',
    technicienId: 'moussa',
    date: '2026-12-17T14:30:00',
  },
]

const catalogueInitial: Record<string, AjustementProduit> = Object.fromEntries(
  produits.map((p) => [p.id, { stock: p.stock, prix: p.prix, actif: true }]),
)

const journalInitial: EntreeJournal[] = [
  {
    id: 'j1',
    date: '2026-12-19T11:22:00',
    acteur: 'Système',
    categorie: 'statut',
    message: 'Nouvelle demande reçue : HH-2026-0046 (Boulangerie Le Soleil · Liberté 6 - Sicap).',
  },
  {
    id: 'j2',
    date: '2026-12-18T16:50:00',
    acteur: 'Coordination',
    categorie: 'affectation',
    message: 'Dossier HH-2026-0044 affecté à Cheikh Ndiaye.',
  },
  {
    id: 'j3',
    date: '2026-12-17T17:10:00',
    acteur: 'Coordination',
    categorie: 'facturation',
    message: 'Montant confirmé pour HH-2026-0036 : 28 000 FCFA (dossier terminé).',
  },
]

const initial: Etat = {
  demandes: demandesInitiales,
  catalogue: catalogueInitial,
  journal: journalInitial,
}

const CLE = 'hudhud-admin-v1'

function lire(): Etat {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? '{}')
    return {
      ...initial,
      ...brut,
      catalogue: { ...catalogueInitial, ...(brut.catalogue ?? {}) },
    }
  } catch {
    return initial
  }
}

let etat = lire()
const abonnes = new Set<() => void>()

function ecrire(changement: Partial<Etat>) {
  etat = { ...etat, ...changement }
  try {
    localStorage.setItem(CLE, JSON.stringify(etat))
  } catch {
    // Stockage indisponible : les changements valent pour la session courante.
  }
  abonnes.forEach((f) => f())
}

function ajouterLog(categorie: CategorieJournal, message: string): EntreeJournal[] {
  const entree: EntreeJournal = {
    id: `j-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date: new Date().toISOString(),
    acteur: 'Admin Hud Hud',
    categorie,
    message,
  }
  return [entree, ...etat.journal]
}

export const useAdmin = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )

export const trouverTechnicien = (id?: string) => techniciens.find((t) => t.id === id)

export const affecterDemande = (code: string, technicienId: string) => {
  const tech = trouverTechnicien(technicienId)
  ecrire({
    demandes: etat.demandes.map((d) =>
      d.code === code
        ? { ...d, technicienId, statut: d.statut === 'nouvelle' ? 'affectee' : d.statut }
        : d,
    ),
    journal: ajouterLog(
      'affectation',
      `Dossier ${code} affecté à ${tech ? tech.nom : 'non assigné'}.`,
    ),
  })
}

export const changerStatutDemande = (code: string, statut: StatutDemande, montantConfirme?: number) => {
  ecrire({
    demandes: etat.demandes.map((d) =>
      d.code === code
        ? { ...d, statut, ...(montantConfirme !== undefined ? { montantConfirme } : {}) }
        : d,
    ),
    journal: ajouterLog(
      'statut',
      `Dossier ${code} passé à « ${statutsDemande[statut].nom} »${montantConfirme !== undefined ? ` (montant : ${montantConfirme} FCFA)` : ''}.`,
    ),
  })
}

export const ajusterProduit = (id: string, nom: string, changement: Partial<AjustementProduit>) => {
  const courant = etat.catalogue[id] ?? { stock: 0, prix: 0, actif: true }
  const suivant = { ...courant, ...changement }
  ecrire({
    catalogue: { ...etat.catalogue, [id]: suivant },
    journal: ajouterLog(
      'catalogue',
      `Produit « ${nom} » mis à jour (stock : ${suivant.stock}, prix : ${suivant.prix} FCFA, ${suivant.actif ? 'actif' : 'masqué'}).`,
    ),
  })
}

export const journaliserFacturation = (message: string) =>
  ecrire({ journal: ajouterLog('facturation', message) })
