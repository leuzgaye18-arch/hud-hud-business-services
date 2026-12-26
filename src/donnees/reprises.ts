import type { MoyenFrais } from './console'

/** Migration 0029 : reprise d'appareils (rachat en argent). */
export const typesReprise = {
  telephone: 'Téléphone',
  ordinateur: 'Ordinateur',
  tablette: 'Tablette',
  console: 'Console de jeux',
  autre: 'Autre appareil',
} as const
export type TypeReprise = keyof typeof typesReprise

export const etatsReprise = {
  tres_bon: 'Très bon état (comme neuf)',
  bon: 'Bon état (petites traces)',
  use: 'Usé (rayures, batterie faible)',
  en_panne: 'En panne ou écran cassé',
} as const
export type EtatReprise = keyof typeof etatsReprise

export type StatutReprise = 'recue' | 'offre' | 'acceptee' | 'refusee' | 'rachetee' | 'annulee'
export const statutsReprise: Record<StatutReprise, { nom: string; ton: 'attente' | 'info' | 'succes' | 'erreur' | 'neutre' | 'orange' }> = {
  recue: { nom: 'À estimer', ton: 'attente' },
  offre: { nom: 'Offre envoyée', ton: 'info' },
  acceptee: { nom: 'Offre acceptée · à payer', ton: 'orange' },
  refusee: { nom: 'Offre refusée', ton: 'erreur' },
  rachetee: { nom: 'Racheté', ton: 'succes' },
  annulee: { nom: 'Annulée', ton: 'neutre' },
}

export type Reprise = {
  id: string
  code: string
  type: TypeReprise
  modele: string
  etat: EtatReprise
  detail: string
  photo: string
  nom: string
  telephone: string
  statut: StatutReprise
  offre?: number
  noteOffre: string
  offreLe?: string
  reponseLe?: string
  payeMoyen?: MoyenFrais
  payeLe?: string
  creeLe: string
}

/** Ce que voit le client sur la page de suivi de sa reprise (ni nom ni téléphone). */
export type RepriseSuivie = Pick<Reprise, 'code' | 'type' | 'modele' | 'etat' | 'statut' | 'offre' | 'offreLe' | 'reponseLe' | 'payeLe' | 'creeLe'> & {
  noteOffre?: string
}

export const messagesReprise: Record<string, string> = {
  reprise_invalide: 'Vérifiez le type d’appareil, le modèle, l’état, votre nom et votre numéro.',
  photo_introuvable: 'La photo n’a pas été reçue. Choisissez-la de nouveau.',
  trop_de_reprises: 'Trois propositions par jour au plus pour un même numéro. Réessayez demain.',
  reprise_introuvable: 'Aucune reprise avec ce code. Vérifiez-le.',
  reponse_impossible: 'Cette offre a déjà reçu une réponse ou a changé. La page vient d’être mise à jour.',
  reprise_close: 'Cette reprise est close.',
  reprise_non_acceptee: 'Le client n’a pas encore accepté l’offre.',
  offre_invalide: 'L’offre doit être comprise entre 1 000 et 5 000 000 FCFA.',
  moyen_invalide: 'Choisissez un moyen de paiement.',
  reserve_gerant: 'Réservé au gérant.',
}

export const repriseDepuisServeur = (r: {
  id: string
  code: string
  type_appareil: TypeReprise
  modele: string
  etat: EtatReprise
  detail: string
  photo: string
  nom: string
  telephone: string
  statut: StatutReprise
  offre: number | null
  note_offre: string
  offre_le: string | null
  reponse_le: string | null
  paye_moyen: MoyenFrais | null
  paye_le: string | null
  cree_le: string
}): Reprise => ({
  id: r.id,
  code: r.code,
  type: r.type_appareil,
  modele: r.modele,
  etat: r.etat,
  detail: r.detail,
  photo: r.photo,
  nom: r.nom,
  telephone: r.telephone.replace(/^\+221(\d\d)(\d{3})(\d\d)(\d\d)$/, '+221 $1 $2 $3 $4'),
  statut: r.statut,
  offre: r.offre ?? undefined,
  noteOffre: r.note_offre,
  offreLe: r.offre_le ?? undefined,
  reponseLe: r.reponse_le ?? undefined,
  payeMoyen: r.paye_moyen ?? undefined,
  payeLe: r.paye_le ?? undefined,
  creeLe: r.cree_le,
})

export const reprisesMaquette = (): Reprise[] => {
  const il = (jours: number) => new Date(Date.now() - jours * 864e5).toISOString()
  return [
    {
      id: 'rp-demo-3',
      code: 'RP-2026-0004-E5F6',
      type: 'telephone',
      modele: 'iPhone 12 · 128 Go',
      etat: 'tres_bon',
      detail: 'Aucune rayure, boîte d’origine.',
      photo: '',
      nom: 'Client de démonstration',
      telephone: '+221 77 410 33 90',
      statut: 'offre',
      offre: 145000,
      noteOffre: 'Offre valable 7 jours, paiement immédiat au dépôt.',
      offreLe: il(0.5),
      creeLe: il(1),
    },
    {
      id: 'rp-demo-1',
      code: 'RP-2026-0003-A1B2',
      type: 'telephone',
      modele: 'Samsung Galaxy S21 128 Go',
      etat: 'bon',
      detail: 'Petite rayure au dos, batterie correcte. Chargeur fourni.',
      photo: '',
      nom: 'Ibrahima Sarr',
      telephone: '+221 77 410 22 33',
      statut: 'recue',
      noteOffre: '',
      creeLe: il(0.2),
    },
    {
      id: 'rp-demo-2',
      code: 'RP-2026-0002-C3D4',
      type: 'ordinateur',
      modele: 'HP EliteBook 840 G5',
      etat: 'use',
      detail: 'Clavier usé, fonctionne bien.',
      photo: '',
      nom: 'Mariama Ba',
      telephone: '+221 76 220 18 90',
      statut: 'acceptee',
      offre: 95000,
      noteOffre: 'Batterie à remplacer.',
      offreLe: il(2),
      reponseLe: il(1),
      creeLe: il(3),
    },
  ]
}
