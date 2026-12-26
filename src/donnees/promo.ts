import { fcfa } from './format'

/** Migration 0026 : codes promo créés par le gérant, et parrainage (codes AMI-XXXXXX des clients). */

export type CibleCode = 'boutique' | 'reparations' | 'tous'
export type TypeCode = 'montant' | 'pourcent'

export type CodePromo = {
  id: string
  code: string
  type: TypeCode
  valeur: number
  cible: CibleCode
  fin?: string
  max?: number
  utilisations: number
  actif: boolean
  note: string
}

/** Code posé sur un dossier de réparation (promo ou parrainage). */
export type ReductionDossier = { code: string; type: TypeCode; valeur: number; parrainage: boolean }

/** Ce que le client voit avant d'envoyer. */
export type ApercuCode = { code: string; type: TypeCode; valeur: number; parrainage: boolean }

export const PARRAINAGE = 2000

export const ciblesCode: Record<CibleCode, string> = {
  tous: 'Boutique et réparations',
  boutique: 'Boutique seulement',
  reparations: 'Réparations seulement',
}

export const valeurCode = (c: { type: TypeCode; valeur: number }) => (c.type === 'pourcent' ? `${c.valeur} %` : fcfa(c.valeur))

/** Remise en FCFA sur une base, jamais plus que la base. */
export const reductionSur = (base: number, c?: { type: TypeCode; valeur: number }) =>
  !c ? 0 : Math.min(base, c.type === 'pourcent' ? Math.round((base * c.valeur) / 100) : c.valeur)

/** Remise totale d'un dossier : code + avoir du parrain + points de fidélité (0029), comme public.remise_dossier. */
export const reductionDe = (d: { tarif?: number; reduction?: ReductionDossier; avoir?: number; fidelite?: number }) =>
  Math.min(d.tarif ?? 0, reductionSur(d.tarif ?? 0, d.reduction) + (d.avoir ?? 0) + (d.fidelite ?? 0))

/** Montant réellement payé par le client pour la réparation. */
export const netDe = (d: { tarif?: number; reduction?: ReductionDossier; avoir?: number; fidelite?: number }) => (d.tarif ?? 0) - reductionDe(d)

/** Migration 0029 : 1 % de ce que le client paie, en points (1 point = 1 FCFA de remise plus tard). */
export const pointsGagnes = (paye: number) => Math.floor(paye / 100)

export const messagesCode: Record<string, string> = {
  code_invalide: 'Ce code n’existe pas. Vérifiez l’orthographe.',
  code_expire: 'Ce code a expiré.',
  code_epuise: 'Ce code a déjà été utilisé le nombre de fois prévu.',
  code_boutique: 'Ce code ne vaut que pour la boutique.',
  code_reparations: 'Ce code ne vaut que pour les réparations.',
  parrainage_soi_meme: 'Vous ne pouvez pas utiliser votre propre code de parrainage.',
  parrainage_deja_client: 'Le code de parrainage est réservé à une première demande : ce numéro est déjà client.',
  code_existe: 'Ce code existe déjà. Choisissez-en un autre.',
  code_introuvable: 'Ce code n’existe plus.',
}

/** Démonstration : même vérification que public.code_applicable. */
export function verifierCodeDemo(
  codes: CodePromo[],
  saisi: string,
  cible: 'boutique' | 'reparations',
  telephone = '',
  dejaClient = false,
): ApercuCode | string | null {
  const code = saisi.trim().toUpperCase()
  if (!code) return null
  if (code.startsWith('AMI-')) {
    if (code !== CODE_DEMO) return 'code_invalide'
    if (cible !== 'reparations') return 'code_reparations'
    if (telephone.replace(/\D/g, '').endsWith('771234567')) return 'parrainage_soi_meme'
    if (dejaClient) return 'parrainage_deja_client'
    return { code, type: 'montant', valeur: PARRAINAGE, parrainage: true }
  }
  const c = codes.find((x) => x.code === code)
  if (!c || !c.actif) return 'code_invalide'
  if (c.fin && c.fin < new Date().toISOString().slice(0, 10)) return 'code_expire'
  if (c.max !== undefined && c.utilisations >= c.max) return 'code_epuise'
  if (c.cible !== 'tous' && c.cible !== cible) return c.cible === 'boutique' ? 'code_boutique' : 'code_reparations'
  return { code, type: c.type, valeur: c.valeur, parrainage: false }
}

/** Code de parrainage du compte de démonstration (Awa Ndiaye). */
export const CODE_DEMO = 'AMI-DEMO24'

export const codesMaquette: CodePromo[] = [
  { id: 'cp1', code: 'BIENVENUE', type: 'montant', valeur: 3000, cible: 'reparations', utilisations: 4, actif: true, note: 'Flyers du quartier' },
  { id: 'cp2', code: 'TABASKI10', type: 'pourcent', valeur: 10, cible: 'boutique', fin: '2027-06-30', max: 50, utilisations: 12, actif: true, note: '' },
]
