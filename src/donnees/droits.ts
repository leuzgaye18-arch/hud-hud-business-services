/**
 * Migration 0042 (audit V2, lot D) : droits de l'équipe.
 * Prix du catalogue : la secrétaire propose, le gérant valide. Techniciens : la secrétaire prépare, le gérant décide.
 */

export type PropositionPrix = {
  id: string
  genre: 'produit' | 'service'
  /** Produit ou service concerné ; vide pour un service pas encore créé. */
  cible?: string
  nom: string
  /** Prix actuel ; absent pour un nouveau produit ou service. */
  ancien?: number
  nouveau: number
  proposePar: string
  proposeLe: string
  statut: 'en_attente' | 'acceptee' | 'refusee'
  decidePar?: string
  decideLe?: string
  motif: string
}

export type AvisEquipe = 'favorable' | 'a_revoir' | 'defavorable'

export const avisEquipe: Record<AvisEquipe, { nom: string; ton: 'succes' | 'attente' | 'erreur' }> = {
  favorable: { nom: 'Avis favorable', ton: 'succes' },
  a_revoir: { nom: 'À revoir', ton: 'attente' },
  defavorable: { nom: 'Avis défavorable', ton: 'erreur' },
}

export const messagesDroits: Record<string, string> = {
  reserve_gerant: 'Réservé au gérant.',
  prix_a_valider: 'Ce matériel attend la validation de son prix par le gérant : il ne peut pas encore être mis en vente.',
  service_existe: 'Un service porte déjà ce nom.',
  deja_decidee: 'Cette proposition a déjà été traitée.',
  proposition_introuvable: 'Cette proposition n’existe plus.',
  avis_invalide: 'Choisissez un avis dans la liste.',
}
