import { useSyncExternalStore } from 'react'
import { trouverProduit } from './produits'
import { reductionSur, type ApercuCode } from './promo'

/**
 * Données de démonstration du client, gardées dans ce navigateur.
 * À remplacer par le serveur quand les comptes et les paiements seront branchés.
 */
export type Mode = 'domicile' | 'retrait' | 'installation'
export type Moyen = 'Orange Money' | 'Wave' | 'remise'
export type Statut = 'preparation' | 'livraison' | 'livree' | 'annulee'

export type Livraison = {
  mode: Mode
  nom: string
  telephone: string
  zone: string
  adresse: string
  creneau: string
  note: string
}

export type Article = { nom: string; detail: string; prix: number; qte: number; photo?: string }

export type Commande = {
  numero: string
  facture: string
  recu: string
  date: string
  articles: Article[]
  livraison: Livraison
  moyen: Moyen
  reference?: string
  statut: Statut
  /** Vrai seulement si Hud Hud a reçu la commande sur le serveur. */
  transmise?: boolean
  /** Migration 0026 : code promo appliqué au sous-total. */
  remise?: { code: string; montant: number }
  /** Migration 0041 : code du dossier d'installation (commande avec installation). */
  installation?: string
}

/** Compte local de démonstration : aucun mot de passe n'est enregistré. */
export type Session = { nom: string; contact: string; /** Compte Google réel (sinon démonstration). */ google?: boolean }

type Etat = {
  panier: { id: string; qte: number }[]
  livraison: Livraison
  commandes: Commande[]
  session: (Session & { courte?: boolean }) | null
  comptes: Session[]
  avis: Record<string, number>
  /** Identifiants des matériels mis en favoris, du plus récent au plus ancien. */
  favoris: string[]
  /** Migration 0026 : code promo accepté pour le panier en cours. */
  codePromo?: ApercuCode
}

export const FRAIS_LIVRAISON = 2500
export const creneaux = ['Matin · 9 h – 12 h', 'Après-midi · 14 h – 17 h', 'Soirée · 17 h – 19 h']

const livraisonVide: Livraison = {
  mode: 'domicile',
  nom: '',
  telephone: '',
  zone: 'Plateau',
  adresse: '',
  creneau: creneaux[0],
  note: '',
}

const awa: Livraison = { ...livraisonVide, nom: 'Awa Mbaye', telephone: '+221 77 410 33 90' }

const article = (id: string, qte = 1): Article => {
  const p = trouverProduit(id)!
  return { nom: p.nomCourt, detail: `${p.detailCourt}${p.etat === 'Neuf' ? ' · Neuf' : ''}`, prix: p.prix, qte, photo: p.photos[0] }
}

/** Commandes de la maquette « Mes commandes ». */
const commandesMaquette: Commande[] = [
  {
    numero: 'HH-CMD-2026-0087',
    facture: 'FAC-2026-0087',
    recu: 'RC-2026-0087',
    date: '2026-12-05T14:30:00',
    articles: [article('dell-latitude-7420'), article('routeur-wifi-6'), article('onduleur-1200va')],
    livraison: awa,
    moyen: 'Orange Money',
    reference: 'OM-20261205-4471',
    statut: 'preparation',
  },
  {
    numero: 'HH-CMD-2026-0118',
    facture: 'FAC-2026-0118',
    recu: 'RC-2026-0118',
    date: '2026-11-28T10:15:00',
    articles: [article('dell-latitude-7420')],
    livraison: { ...awa, mode: 'retrait' },
    moyen: 'Wave',
    reference: 'WV-20261128-7310',
    statut: 'livree',
  },
  {
    numero: 'HH-CMD-2026-0062',
    facture: 'FAC-2026-0062',
    recu: 'RC-2026-0062',
    date: '2026-11-12T16:40:00',
    articles: [article('onduleur-1200va')],
    livraison: awa,
    moyen: 'remise',
    statut: 'annulee',
  },
]

/** Numéros des commandes d'exemple : un compte Google ne les voit pas. */
export const numerosMaquette = new Set(commandesMaquette.map((c) => c.numero))

const initial: Etat = { panier: [], livraison: livraisonVide, commandes: commandesMaquette, session: null, comptes: [], avis: {}, favoris: [] }

const CLE = 'hudhud-client-v1'
const CLE_COURTE = 'hudhud-session'

function lire(): Etat {
  try {
    const lu: Etat = { ...initial, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }
    return lu.session?.courte && !sessionStorage.getItem(CLE_COURTE) ? { ...lu, session: null } : lu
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
    // Stockage indisponible : les données valent pour cette visite.
  }
  abonnes.forEach((f) => f())
}

export const useMagasin = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )

export const ajouter = (id: string, qte = 1) => {
  const ligne = etat.panier.find((l) => l.id === id)
  changerQuantite(id, (ligne?.qte ?? 0) + qte)
}

export const changerQuantite = (id: string, qte: number) => {
  const max = trouverProduit(id)?.stock ?? 1
  const n = Math.min(max, Math.max(1, qte))
  const present = etat.panier.some((l) => l.id === id)
  ecrire({
    panier: present ? etat.panier.map((l) => (l.id === id ? { id, qte: n } : l)) : [...etat.panier, { id, qte: n }],
  })
}

export const appliquerCodePanier = (codePromo?: ApercuCode) => ecrire({ codePromo })

/** Remise du code sur le sous-total des articles (jamais sur la livraison). */
export const remisePanier = (articles: Article[], code?: ApercuCode) => (code && !code.parrainage ? reductionSur(sousTotal(articles), code) : 0)

export const retirer = (id: string) => ecrire({ panier: etat.panier.filter((l) => l.id !== id) })

/** Ajoute le matériel aux favoris, ou l'en retire s'il y est déjà. Renvoie vrai s'il vient d'être ajouté. */
export function basculerFavori(id: string) {
  const present = etat.favoris.includes(id)
  ecrire({ favoris: present ? etat.favoris.filter((f) => f !== id) : [id, ...etat.favoris] })
  return !present
}

export const modifierLivraison = (l: Partial<Livraison>) => ecrire({ livraison: { ...etat.livraison, ...l } })

export const compteDemo: Session = { nom: 'Awa Mbaye', contact: '+221 77 410 33 90' }

/** Sans « Rester connecté », la session s'arrête à la fermeture de l'onglet. */
export function connecter(session: Session | null, garder = true) {
  if (session && !garder) sessionStorage.setItem(CLE_COURTE, '1')
  ecrire({ session: session && { ...session, courte: !garder } })
}

const memeContact = (a: string, b: string) => a.replace(/\s/g, '').toLowerCase() === b.replace(/\s/g, '').toLowerCase()

export const trouverCompte = (contact: string) =>
  [...etat.comptes, compteDemo].find((c) => memeContact(c.contact, contact))

export const creerCompte = (compte: Session) =>
  ecrire({ comptes: [...etat.comptes.filter((c) => !memeContact(c.contact, compte.contact)), compte] })

export const noter = (code: string, note: number) => ecrire({ avis: { ...etat.avis, [code]: note } })

export const annulerCommande = (numero: string) =>
  ecrire({ commandes: etat.commandes.map((c) => (c.numero === numero ? { ...c, statut: 'annulee' as const } : c)) })

export const changerStatutCommande = (numero: string, statut: Statut) =>
  ecrire({ commandes: etat.commandes.map((c) => (c.numero === numero ? { ...c, statut } : c)) })

export const articlesDuPanier = (panier: Etat['panier']) =>
  panier.filter((l) => trouverProduit(l.id)).map((l) => article(l.id, l.qte))

export function passerCommande(
  moyen: Moyen,
  reference?: string,
  identifiants?: { numero: string; facture: string; recu: string; remise?: number; installation?: string },
): Commande {
  const articles = articlesDuPanier(etat.panier)
  const montant = identifiants ? (identifiants.remise ?? 0) : remisePanier(articles, etat.codePromo)
  const suite = Math.max(...etat.commandes.map((c) => Number(c.numero.slice(-4)))) + 1
  const maintenant = new Date()
  const suffixe = `${maintenant.getFullYear()}-${String(suite).padStart(4, '0')}`
  const commande: Commande = {
    numero: identifiants?.numero ?? `HH-CMD-${suffixe}`,
    facture: identifiants?.facture ?? `FAC-${suffixe}`,
    recu: identifiants?.recu ?? `RC-${suffixe}`,
    date: maintenant.toISOString(),
    articles,
    livraison: etat.livraison,
    moyen,
    reference,
    statut: 'preparation',
    transmise: Boolean(identifiants),
    ...(identifiants?.installation && { installation: identifiants.installation }),
    ...(montant > 0 && etat.codePromo && { remise: { code: etat.codePromo.code, montant } }),
  }
  ecrire({ commandes: [commande, ...etat.commandes], panier: [], codePromo: undefined })
  return commande
}

/* ---------- Libellés et totaux selon le mode de réception ---------- */

export const sousTotal = (articles: Article[]) => articles.reduce((s, a) => s + a.prix * a.qte, 0)
export const fraisDe = (mode: Mode) => (mode === 'domicile' ? FRAIS_LIVRAISON : 0)
export const totalDe = (articles: Article[], mode: Mode, remise = 0) => sousTotal(articles) - remise + fraisDe(mode)
/** Total d'une commande passée, remise déduite. */
export const totalCommandeClient = (c: Pick<Commande, 'articles' | 'livraison' | 'remise'>) =>
  totalDe(c.articles, c.livraison.mode, c.remise?.montant)

export const libelles = {
  domicile: { nom: 'Livraison à domicile', frais: '2 500 FCFA', total: 'Total TTC' },
  retrait: { nom: 'Retrait en boutique', frais: 'Gratuit', total: 'Total TTC' },
  installation: { nom: 'Livraison et installation', frais: 'À confirmer', total: 'Total hors installation' },
} satisfies Record<Mode, { nom: string; frais: string; total: string }>

/** « Plateau » ou l'adresse de la boutique. */
export const lieuDe = (l: Livraison) => (l.mode === 'retrait' ? 'Pikine-Icotaf Texaco' : l.zone)

export const nomMoyen = (c: Pick<Commande, 'moyen' | 'livraison'>) =>
  c.moyen === 'remise' ? (c.livraison.mode === 'retrait' ? 'En boutique' : 'À la livraison') : c.moyen

export const statuts = {
  preparation: { nom: 'En préparation', ton: 'attente' },
  livraison: { nom: 'En livraison', ton: 'info' },
  livree: { nom: 'Livrée', ton: 'succes' },
  annulee: { nom: 'Annulée', ton: 'neutre' },
} as const satisfies Record<Statut, { nom: string; ton: string }>
