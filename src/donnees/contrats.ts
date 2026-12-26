import type { MoyenFrais } from './console'
import { jourIso } from './dates'

/** Contrats d'entretien des entreprises (migration 0024) : visites préventives et factures des échéances. */

export type Rythme = 'mensuel' | 'trimestriel' | 'annuel'
export type MoyenContrat = MoyenFrais | 'virement'
export type StatutVisite = 'a_planifier' | 'planifiee' | 'faite' | 'annulee'

export type VisiteContrat = {
  id: string
  /** Premier jour du mois (AAAA-MM-01). */
  mois: string
  rang: number
  prevueLe?: string
  prestataire?: string
  statut: StatutVisite
  compteRendu: string
  faiteLe?: string
  faitePar?: string
}

export type FactureContrat = {
  id: string
  numero: string
  /** Période couverte, fin comprise (AAAA-MM-JJ). */
  debut: string
  fin: string
  mois: 1 | 3 | 12
  montant: number
  emiseLe: string
  paiement?: { moyen: MoyenContrat; le: string }
}

export type Contrat = {
  id: string
  formule: string
  entreprise: string
  nom: string
  telephone: string
  statut: 'demande' | 'actif' | 'resilie'
  /** Date de la demande. */
  date: string
  debut?: string
  rythme: Rythme
  prixMensuel?: number
  visitesMois?: number
  referent?: string
  adresse: string
  note: string
  visites: VisiteContrat[]
  factures: FactureContrat[]
  /** Migration 0028 : renouvellement annuel décidé jusqu'à cette date, ou fin du contrat (non renouvelé). */
  renouveleJusquAu?: string
  finLe?: string
}

/**
 * Prochaine échéance annuelle (AAAA-MM-JJ) : la date de renouvellement décidée, sinon le prochain anniversaire du début.
 * Même calcul que echeance_contrat (0028).
 */
export function echeanceContrat(c: Pick<Contrat, 'debut' | 'renouveleJusquAu'>, aujourdhui = jourIsoLocal()) {
  if (!c.debut) return undefined
  if (c.renouveleJusquAu && c.renouveleJusquAu >= aujourdhui) return c.renouveleJusquAu
  const [a, m, j] = c.debut.split('-').map(Number)
  let annee = a + 1
  const date = (y: number) => {
    // 29 février : comme Postgres, le 28 les années non bissextiles.
    const jour = Math.min(j, new Date(y, m, 0).getDate())
    return `${y}-${String(m).padStart(2, '0')}-${String(jour).padStart(2, '0')}`
  }
  while (date(annee) < aujourdhui) annee++
  return date(annee)
}

const jourIsoLocal = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Jours restants avant l'échéance ; l'alerte de renouvellement apparaît à 30 jours. */
export const joursAvant = (iso: string, aujourdhui = jourIsoLocal()) =>
  Math.round((new Date(`${iso}T12:00:00`).getTime() - new Date(`${aujourdhui}T12:00:00`).getTime()) / 864e5)

/** Mêmes formules que la page Abonnements et que prix_formule / visites_formule (0024). */
export const formulesContrat: Record<string, { prix: number; visites: number; court: string }> = {
  'Essentiel Boutique & TPE': { prix: 45000, visites: 1, court: 'Essentiel' },
  'Entreprise PME & Réseau': { prix: 95000, visites: 2, court: 'PME & Réseau' },
  'Sérénité Multi-Sites': { prix: 185000, visites: 2, court: 'Sérénité' },
}

export const rythmes: Record<Rythme, { nom: string; mois: 1 | 3 | 12; detail: string }> = {
  mensuel: { nom: 'Mensuel', mois: 1, detail: 'une facture chaque mois' },
  trimestriel: { nom: 'Trimestriel', mois: 3, detail: 'une facture tous les 3 mois' },
  annuel: { nom: 'Annuel', mois: 12, detail: '12 mois pour le prix de 11' },
}

export const moyensContrat: Record<MoyenContrat, string> = {
  especes: 'Espèces',
  wave: 'Wave',
  orange_money: 'Orange Money',
  virement: 'Virement',
}

export const statutsVisite: Record<StatutVisite, { nom: string; ton: 'attente' | 'info' | 'succes' | 'neutre' }> = {
  a_planifier: { nom: 'À planifier', ton: 'attente' },
  planifiee: { nom: 'Planifiée', ton: 'info' },
  faite: { nom: 'Faite', ton: 'succes' },
  annulee: { nom: 'Annulée', ton: 'neutre' },
}

export const prixDe = (c: Pick<Contrat, 'prixMensuel' | 'formule'>) => c.prixMensuel ?? formulesContrat[c.formule]?.prix ?? 0
export const visitesDe = (c: Pick<Contrat, 'visitesMois' | 'formule'>) => c.visitesMois ?? formulesContrat[c.formule]?.visites ?? 1

/** Montant d'une échéance : à l'année, onze mois payés pour douze. */
export const montantEcheance = (prixMensuel: number, rythme: Rythme) => prixMensuel * (rythme === 'annuel' ? 11 : rythmes[rythme].mois)

/** Facture non réglée dix jours après le début de sa période. */
export const factureEnRetard = (f: Pick<FactureContrat, 'paiement' | 'debut'>, aujourdhui = jourIso()) => !f.paiement && jourIso(10, new Date(`${f.debut}T12:00:00`)) < aujourdhui

/** AAAA-MM-JJ + n mois, avec le même arrondi que PostgreSQL (31 janvier + 1 mois : 28 ou 29 février). */
export function plusMois(iso: string, n: number) {
  const [a, m, j] = iso.split('-').map(Number)
  const dernier = new Date(a, m - 1 + n + 1, 0).getDate()
  return jourIso(0, new Date(a, m - 1 + n, Math.min(j, dernier)))
}

const moisNoms = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** « janvier 2027 » */
export const moisFr = (iso: string) => `${moisNoms[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`

/** « 1er janv. 2027 – 31 mars 2027 » en toutes lettres. */
export const periodeFr = (f: Pick<FactureContrat, 'debut' | 'fin' | 'mois'>) =>
  f.mois === 1 ? moisFr(f.debut) : `${jourFr(f.debut)} au ${jourFr(f.fin)}`

const jourFr = (iso: string) => {
  const j = Number(iso.slice(8, 10))
  return `${j === 1 ? '1er' : j} ${moisNoms[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`
}

const debutMois = (iso: string) => `${iso.slice(0, 7)}-01`

/**
 * Démonstration : même travail que preparer_contrats (0024). Visites du mois en cours et du suivant,
 * factures de chaque échéance commencée.
 */
export function preparerContrats(contrats: Contrat[], aujourdhui = jourIso()): Contrat[] {
  const mois = debutMois(aujourdhui)
  const suivant = plusMois(mois, 1)
  const numeros = new Map<string, number>()
  for (const c of contrats)
    for (const f of c.factures) {
      const annee = f.numero.slice(4, 8)
      numeros.set(annee, Math.max(numeros.get(annee) ?? 0, Number(f.numero.slice(9))))
    }

  return contrats.map((c) => {
    if (c.statut !== 'actif' || !c.debut) {
      const visites = c.visites.map((v) =>
        v.mois >= mois && (v.statut === 'a_planifier' || v.statut === 'planifiee') ? { ...v, statut: 'annulee' as const } : v,
      )
      return { ...c, visites }
    }
    const nb = visitesDe(c)
    let visites = [...c.visites]
    for (let m = debutMois(c.debut) > mois ? debutMois(c.debut) : mois; m <= suivant; m = plusMois(m, 1)) {
      for (let rang = 1; rang <= nb; rang++)
        if (!visites.some((v) => v.mois === m && v.rang === rang))
          visites.push({ id: `vi-${c.id}-${m}-${rang}`, mois: m, rang, prestataire: c.referent, statut: 'a_planifier', compteRendu: '' })
      visites = visites.filter((v) => !(v.mois === m && v.statut === 'a_planifier' && v.rang > nb))
    }
    visites.sort((a, b) => b.mois.localeCompare(a.mois) || a.rang - b.rang)

    const factures = [...c.factures]
    const duree = rythmes[c.rythme].mois
    const derniere = factures.reduce<string | undefined>((max, f) => (!max || f.fin > max ? f.fin : max), undefined)
    let debut = derniere ? jourIso(1, new Date(`${derniere}T12:00:00`)) : c.debut
    if (debut < c.debut) debut = c.debut
    for (let tours = 0; debut <= aujourdhui && tours < 60; tours++) {
      const annee = debut.slice(0, 4)
      const n = (numeros.get(annee) ?? 0) + 1
      numeros.set(annee, n)
      const suite = plusMois(debut, duree)
      factures.push({
        id: `fc-${c.id}-${debut}`,
        numero: `CTR-${annee}-${String(n).padStart(4, '0')}`,
        debut,
        fin: jourIso(-1, new Date(`${suite}T12:00:00`)),
        mois: duree,
        montant: montantEcheance(prixDe(c), c.rythme),
        emiseLe: new Date().toISOString(),
      })
      debut = suite
    }
    factures.sort((a, b) => b.debut.localeCompare(a.debut))
    return { ...c, visites, factures }
  })
}

/** Démonstration : un contrat actif depuis deux mois et une demande à traiter. */
export const contratsMaquette = (): Contrat[] => {
  const debut = plusMois(debutMois(jourIso()), -2)
  const base: Contrat[] = [
    {
      id: 'ct1',
      formule: 'Entreprise PME & Réseau',
      entreprise: 'Clinique Les Palmiers',
      nom: 'Dr Mame Diarra Fall',
      telephone: '+221 77 455 12 08',
      statut: 'actif',
      date: `${plusMois(debut, -1)}T10:00:00`,
      debut,
      rythme: 'mensuel',
      prixMensuel: 95000,
      visitesMois: 2,
      referent: 'moussa',
      adresse: 'Sacré-Cœur 3, villa 112',
      note: 'Demander M. Ba à l’accueil. 12 postes et 4 caméras.',
      visites: [
        { id: 'vi-ct1-a', mois: debut, rang: 1, prevueLe: `${debut.slice(0, 8)}06T09:00:00`, prestataire: 'moussa', statut: 'faite', compteRendu: 'Sauvegardes vérifiées, antivirus à jour sur 12 postes, onduleur de la réception testé.', faiteLe: `${debut.slice(0, 8)}06T11:30:00`, faitePar: 'Moussa Diop' },
        { id: 'vi-ct1-b', mois: debut, rang: 2, prevueLe: `${debut.slice(0, 8)}20T09:00:00`, prestataire: 'moussa', statut: 'faite', compteRendu: 'Contrôle réseau et caméras : un câble remplacé au 1er étage.', faiteLe: `${debut.slice(0, 8)}20T10:45:00`, faitePar: 'Moussa Diop' },
      ],
      factures: [],
    },
    {
      id: 'ct2',
      formule: 'Essentiel Boutique & TPE',
      entreprise: 'Pharmacie Ndiaye Mermoz',
      nom: 'Awa Ndiaye',
      telephone: '+221 76 220 41 17',
      statut: 'demande',
      date: `${jourIso(-2)}T16:20:00`,
      rythme: 'mensuel',
      adresse: '',
      note: '',
      visites: [],
      factures: [],
    },
  ]
  const prepare = preparerContrats(base)
  // Les échéances passées du contrat d'exemple sont réglées, sauf la plus récente.
  return prepare.map((c) => ({
    ...c,
    factures: c.factures.map((f, i) => (i === 0 ? f : { ...f, paiement: { moyen: 'virement' as const, le: `${f.debut}T10:00:00` } })),
  }))
}
