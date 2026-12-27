import type { MoyenFrais } from './console'

/**
 * Migration 0030 : fiche de dépôt, acompte, facture mensuelle des entreprises, attente de pièce, notes internes, inventaire.
 * Types, règles et messages communs à l'administration, à l'espace technicien et au suivi du client.
 */

/* ---------- Fiche de dépôt ---------- */

export type Depot = { etat: string; accessoires: string[]; remarques?: string; le: string; par?: string }

/** Accessoires proposés d'un clic sur la fiche ; d'autres s'écrivent à la main. */
export const accessoiresCourants = ['Chargeur', 'Câble', 'Housse ou sacoche', 'Batterie', 'Carte SIM', 'Carte mémoire', 'Souris', 'Boîte d’origine']

export const messagesDepot: Record<string, string> = {
  depot_invalide: 'Décrivez l’état de l’appareil (2 caractères au moins) ; 12 accessoires au plus, de 60 caractères chacun.',
  depot_clos: 'Ce dossier est annulé ou l’appareil est déjà rendu au client.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

/* ---------- Acompte ---------- */

/** Devis à partir duquel un acompte est demandé, et part demandée. */
export const SEUIL_ACOMPTE = 50_000
export const TAUX_ACOMPTE = 30

/** Même règle que acompte_du (0030) : 30 % arrondis à la centaine supérieure, sauf garantie et facture mensuelle. */
export const acompteCalcule = (tarif: number | undefined, retour: boolean, mensuel: boolean) =>
  tarif && tarif >= SEUIL_ACOMPTE && !retour && !mensuel ? Math.ceil((tarif * TAUX_ACOMPTE) / 100 / 100) * 100 : 0

export type Acompte = { montant: number; moyen: MoyenFrais; le: string }

/** Acompte demandé pour ce dossier : celui du serveur, ou calculé en démonstration (entreprises à facture mensuelle exclues). */
export const acompteDuDossier = (
  d: { tarif?: number; retourDe?: string; telephone: string; acompteDu?: number; devisOptions?: unknown[]; devisChoix?: number },
  mensuels: ClientMensuel[],
  serveur: boolean,
) =>
  serveur
    ? (d.acompteDu ?? 0)
    : // Migration 0031 : pas d'acompte tant que le client n'a pas choisi son option.
      d.devisOptions?.length && !d.devisChoix
      ? 0
      : acompteCalcule(d.tarif, Boolean(d.retourDe), mensuels.some((c) => c.actif && c.telephone === d.telephone))

/** Acompte demandé mais pas encore reçu : la réparation attend. */
export const acompteEnAttente = (d: { statut: string; acompte?: Acompte }, du: number) =>
  du > 0 && !d.acompte && !['cours', 'terminee', 'annulee'].includes(d.statut)

export const messagesAcompte: Record<string, string> = {
  acompte_requis: 'L’acompte demandé (30 % du devis) n’est pas encore reçu : la réparation ne peut pas commencer.',
  acompte_inutile: 'Pas d’acompte pour ce dossier : devis sous 50 000 FCFA, garantie ou entreprise à facture mensuelle.',
  dossier_paye: 'La réparation est déjà payée : l’acompte ne change plus.',
  dossier_annule: 'Ce dossier est annulé.',
  moyen_invalide: 'Choisissez le moyen de paiement.',
  reserve_gerant: 'Réservé au gérant.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

/* ---------- Facture mensuelle des entreprises ---------- */

export type ClientMensuel = { telephone: string; entreprise: string; actif: boolean }

export type FactureMensuelle = {
  id: string
  numero: string
  telephone: string
  entreprise: string
  /** Premier jour du mois facturé (AAAA-MM-JJ). */
  mois: string
  montant: number
  emiseLe: string
  paiement?: { moyen: MoyenFrais; le: string }
  dossiers: string[]
}

export const nomMoisFacture = (mois: string) => new Date(`${mois.slice(0, 7)}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

export const messagesFactureMensuelle: Record<string, string> = {
  client_invalide: 'Numéro de téléphone sénégalais invalide.',
  entreprise_requise: 'Indiquez le nom de l’entreprise (2 caractères au moins).',
  facture_mensuelle: 'Ce dossier est réglé avec la facture mensuelle de l’entreprise (Clients & factures).',
  facture_introuvable: 'Cette facture n’existe plus.',
  facture_vide: 'Cette facture ne contient plus aucun dossier.',
  moyen_invalide: 'Choisissez le moyen de paiement.',
  reserve_gerant: 'Réservé au gérant.',
}

/* ---------- Attente de pièce ---------- */

export type AttentePiece = { depuis: string; arrivee?: string; note: string; commande?: string }

export const messagesAttente: Record<string, string> = {
  attente_invalide: 'La note fait 200 caractères au plus.',
  commande_invalide: 'Ce bon de commande n’existe plus ou il est annulé.',
  dossier_clos: 'Ce dossier est terminé ou annulé.',
  pas_en_attente: 'Ce dossier n’est pas en attente de pièce.',
  reserve_gerant: 'Seul le gérant relie un bon de commande.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

/* ---------- Notes internes ---------- */

export type RoleNote = 'gerant' | 'secretaire' | 'technicien'
export type NoteDossier = { id: string; code: string; auteur: string; role: RoleNote; texte: string; le: string; moi?: boolean }
export const rolesNote: Record<RoleNote, string> = { gerant: 'Gérant', secretaire: 'Secrétaire', technicien: 'Technicien' }

export const messagesNote: Record<string, string> = {
  note_invalide: 'Écrivez une note de 2 à 1 000 caractères.',
  trop_de_notes: 'Ce dossier a déjà 200 notes.',
  note_introuvable: 'Cette note a déjà été retirée.',
  reserve_gerant: 'Vous ne pouvez retirer que vos propres notes.',
  mission_introuvable: 'Ce dossier ne vous est plus confié.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

export const notesMaquette = (): NoteDossier[] => [
  {
    id: 'n1',
    code: 'HH-2026-0043',
    auteur: 'Khady Fall',
    role: 'secretaire',
    texte: 'La cliente préfère être appelée après 18 h. Mot de passe de session donné à l’oral, pas noté.',
    le: new Date(Date.now() - 26 * 3600e3).toISOString(),
  },
  {
    id: 'n2',
    code: 'HH-2026-0043',
    auteur: 'Moussa Diop',
    role: 'technicien',
    texte: 'Carte mère à remplacer : la pièce n’est pas en stock, à commander chez le fournisseur.',
    le: new Date(Date.now() - 20 * 3600e3).toISOString(),
  },
]

/* ---------- Inventaire ---------- */

export type LigneInventaire = { type: 'piece' | 'produit'; id: string; nom: string; attendu: number; compte: number }
export type Inventaire = {
  id: string
  statut: 'a_valider' | 'valide' | 'refuse'
  lignes: LigneInventaire[]
  ecarts: number
  note: string
  comptePar: string
  compteLe: string
  decidePar?: string
  decideLe?: string
  noteDecision?: string
}

export const statutsInventaire = {
  a_valider: { nom: 'À valider par le gérant', ton: 'attente' },
  valide: { nom: 'Validé, stock corrigé', ton: 'succes' },
  refuse: { nom: 'Refusé', ton: 'neutre' },
} as const

export const messagesInventaire: Record<string, string> = {
  inventaire_en_cours: 'Un comptage attend déjà la validation du gérant. Faites-le valider ou retirez-le d’abord.',
  inventaire_invalide: 'Chaque quantité comptée va de 0 à 100 000.',
  article_introuvable: 'Un article compté n’existe plus. Rechargez la page.',
  inventaire_introuvable: 'Ce comptage n’existe plus.',
  inventaire_clos: 'Ce comptage est déjà validé ou refusé.',
  reserve_gerant: 'Seul le gérant valide un inventaire ou retire le comptage d’une autre personne.',
}
