// Migration 0046 : espace prestataire externe.
// Difficultés signalées par le technicien, créneaux qu'il propose, rapport lu par le client après validation.
// Tout passe par les fonctions du serveur ; rien n'est inventé ici.
import { appeler } from '../serveur'

export type TypeDifficulte = 'client_absent' | 'acces_impossible' | 'piece_manquante' | 'securite' | 'autre'

export const typesDifficulte: Record<TypeDifficulte, string> = {
  client_absent: 'Client absent',
  acces_impossible: 'Accès impossible',
  piece_manquante: 'Pièce manquante',
  securite: 'Problème de sécurité',
  autre: 'Autre difficulté',
}

/** Vue du technicien (dans sa liste de missions). */
export type DifficulteMission = { id: string; type: TypeDifficulte; texte: string; le: string; reponse: string | null; regle_le: string | null }
/** Vue de l'équipe. */
export type DifficulteAdmin = DifficulteMission & { code: string; technicien: string | null; regle_par: string | null }

export type CreneauMission = { id: string; debut: string; choisi: boolean }
export type CreneauAdmin = CreneauMission & { propose_le: string; technicien: string | null; actuel: boolean }

/** Rapport lu par le client : seulement une fois validé par l'équipe. Ni difficultés, ni durée, ni technicien. */
export type RapportClient = {
  intervention_le: string
  valide_le: string | null
  travaux: string
  equipements: string
  materiel: string
  recommandations: string
  complement: string
  complementaire: boolean
  complementaire_texte: string
  pieces: { nom: string; quantite: number }[]
}

const messages: Record<string, string> = {
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
  mission_non_active: 'Cette mission n’est pas en cours : écrivez plutôt à Hud Hud dans la messagerie.',
  type_invalide: 'Choisissez le type de difficulté.',
  texte_invalide: 'Décrivez la difficulté (5 à 800 caractères).',
  trop_de_difficultes: 'Trois difficultés attendent déjà une réponse de Hud Hud pour cette mission.',
  etape_invalide: 'Les créneaux se proposent après avoir accepté la mission et avant de partir.',
  creneaux_invalides: 'Choisissez de 1 à 3 créneaux différents, entre dans une heure et dans 60 jours.',
  difficulte_introuvable: 'Difficulté introuvable.',
  deja_reglee: 'Cette difficulté est déjà réglée.',
  reponse_invalide: 'Écrivez une réponse (3 à 800 caractères).',
  creneau_introuvable: 'Créneau introuvable.',
  creneau_perime: 'Ce créneau n’est plus valable : la mission a changé.',
  creneau_passe: 'Ce créneau est déjà passé.',
  date_invalide: 'Date de rendez-vous invalide.',
  acces_refuse: 'Accès refusé.',
}

async function faire(action: () => Promise<unknown>) {
  try {
    await action()
    return ''
  } catch (e) {
    return messages[(e as { message?: string }).message ?? ''] ?? 'Action impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

export const signalerDifficulte = (code: string, type: TypeDifficulte, texte: string) =>
  faire(() => appeler('compte', 'prestataire_signaler_difficulte', { p_code: code, p_type: type, p_texte: texte.trim() }))

export const reglerDifficulte = (id: string, reponse: string) =>
  faire(() => appeler('admin', 'admin_regler_difficulte', { p_id: id, p_reponse: reponse.trim() }))

/** Dates au format du champ « date et heure » (heure de Dakar = UTC). */
export const proposerCreneaux = (code: string, creneaux: string[]) =>
  faire(() => appeler('compte', 'prestataire_proposer_creneaux', { p_code: code, p_creneaux: creneaux.map((c) => new Date(c).toISOString()) }))

export const choisirCreneau = (id: string) => faire(() => appeler('admin', 'admin_choisir_creneau', { p_id: id }))

/** Lignes du rapport validé, dans la forme de la carte « Rapport d'intervention validé » du suivi. */
export function lignesRapport(r: RapportClient): [string, string][] {
  const pieces = [...r.pieces.map((p) => `${p.quantite} × ${p.nom}`), ...(r.materiel ? [r.materiel] : [])]
  const lignes: [string, string][] = [
    ['Date d’intervention', new Date(r.intervention_le).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })],
    ['Diagnostic et travaux', r.travaux],
  ]
  if (r.equipements) lignes.push(['Équipements concernés', r.equipements])
  lignes.push(['Pièces utilisées', pieces.length ? pieces.join(', ') : 'Aucune pièce changée'])
  if (r.recommandations) lignes.push(['Recommandations', r.recommandations])
  if (r.complement) lignes.push(['Précision ajoutée', r.complement])
  if (r.complementaire)
    lignes.push(['Réparation complémentaire conseillée', `${r.complementaire_texte.replace(/[.\s]+$/, '')}. Hud Hud vous contacte pour vous proposer un devis.`])
  return lignes
}
