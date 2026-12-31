/** Migration 0026 : membres de l'administration et leur rôle. */

export type RoleAdmin = 'gerant' | 'secretaire'

export type Membre = { id: string; nom: string; courriel: string; role: RoleAdmin; ajouteLe: string }

export const roles: Record<RoleAdmin, { nom: string; texte: string }> = {
  gerant: { nom: 'Gérant', texte: 'Tout voir et tout faire, y compris l’argent et l’équipe.' },
  secretaire: {
    nom: 'Secrétaire',
    texte: 'Dossiers, clients, planning, stock, contrats et messages, sans les encaissements, dépenses, statistiques ni paiements des techniciens.',
  },
}

/** Pages réservées au gérant (la base refuse aussi ces données et actions à une secrétaire). */
export const pagesGerant = ['encaissements', 'statistiques', 'paiements', 'depenses', 'codes', 'equipe', 'fournisseurs', 'caisse', 'reprises', 'factures-mensuelles', 'devis', 'propositions']

export const messagesEquipe: Record<string, string> = {
  reserve_gerant: 'Action réservée au gérant.',
  compte_introuvable:
    'Aucun compte avec ce courriel. Créez-le d’abord dans Supabase (Authentication → Add user), puis ajoutez-le ici.',
  role_invalide: 'Choisissez un rôle.',
  nom_invalide: 'Indiquez le nom du membre (2 caractères au moins).',
  dernier_gerant: 'Il doit rester au moins un gérant.',
  pas_soi_meme: 'Vous ne pouvez pas vous retirer vous-même.',
  membre_introuvable: 'Ce membre n’existe plus.',
}

export const equipeMaquette: Membre[] = [
  { id: 'moi', nom: 'Administration Hud Hud', courriel: 'admin@hudhud-services.sn', role: 'gerant', ajouteLe: '2026-01-05T09:00:00' },
  { id: 'm2', nom: 'Khady Fall', courriel: 'khady@hudhud-services.sn', role: 'secretaire', ajouteLe: '2026-09-01T09:00:00' },
]
