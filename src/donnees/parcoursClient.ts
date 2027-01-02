// Migration 0047 : espace client V2.
// Installation d'un appareil déjà possédé (compatibilité vérifiée par Hud Hud), validation des travaux
// par le client (7 jours), fil à trois client + technicien + Hud Hud. Tout passe par le serveur.
import { appeler } from '../serveur'
import type { Compatibilite, DemandeClient, EtatFil, EtatValidation, TypeDossier } from './espaceClient'

export type ParcoursDossier = {
  type: TypeDossier
  equipement: string | null
  achat_hudhud: boolean
  compatibilite: {
    etat: Compatibilite
    motif: string | null
    le: string | null
    produit: { id: string; nom: string; prix: number } | null
  } | null
  validation: {
    etat: EtatValidation
    jusqu: string
    le: string | null
    reserve: string | null
    reponse: string | null
    reglee_le: string | null
  } | null
  fil: EtatFil
}

export type MessageFil = { auteur: 'client' | 'technicien' | 'equipe'; nom: string; texte: string; le: string }
export type FilClient = { etat: EtatFil; messages: MessageFil[] }
export type FilAdmin = FilClient & {
  propose_le: string | null
  propose_par: string | null
  reponse: 'accepte' | 'refuse' | null
  repondu_le: string | null
  ferme_le: string | null
}

export type CompatibiliteAVerifier = { code: string; equipement_id: string | null; photo: string | null; equipement: string | null; marque: string; modele: string; categorie: string; zone: string; creee_le: string }
export type ReserveClient = {
  code: string
  appareil: string
  zone: string
  texte: string
  le: string
  reponse: string | null
  reglee_le: string | null
  reglee_par: string | null
  technicien: string | null
}

export const typesDossier: Record<TypeDossier, string> = {
  installation: 'Installation',
  entretien: 'Entretien',
  intervention: 'Réparation',
}

const messages: Record<string, string> = {
  connexion_requise: 'Connectez-vous pour continuer.',
  profil_requis: 'Complétez d’abord votre profil (numéro de téléphone).',
  equipement_introuvable: 'Cet équipement n’est plus dans votre parc.',
  infos_requises: 'Indiquez d’abord la marque ou le modèle de l’appareil, dans sa fiche.',
  photo_requise: 'Ajoutez d’abord une photo de l’appareil, dans sa fiche : Hud Hud vérifie avec elle qu’il peut être installé.',
  champs_invalides: 'Indiquez votre quartier (2 caractères au moins).',
  installation_deja_demandee: 'Une installation est déjà en cours pour cet appareil.',
  dossier_introuvable: 'Dossier introuvable.',
  compatibilite_deja_donnee: 'La réponse a déjà été donnée pour ce dossier.',
  motif_invalide: 'Expliquez pourquoi l’appareil ne peut pas être installé (5 à 500 caractères).',
  produit_inutile: 'Un article se propose seulement quand l’appareil ne peut pas être installé.',
  produit_introuvable: 'Cet article n’est plus en vente.',
  compatibilite_a_verifier: 'Vérifiez d’abord que l’appareil peut être installé.',
  validation_fermee: 'La réponse n’est plus possible pour ce dossier.',
  reserve_invalide: 'Décrivez ce qui ne va pas (5 à 800 caractères).',
  reserve_introuvable: 'Réserve introuvable.',
  deja_reglee: 'Cette réserve est déjà réglée.',
  reponse_invalide: 'Écrivez une réponse (3 à 800 caractères).',
  mission_non_active: 'La mission doit être en cours, avec un technicien.',
  reserve_gerant: 'Seul le gérant ouvre ou ferme une conversation à trois.',
  fil_non_propose: 'Cette conversation n’est plus proposée.',
  fil_ferme: 'La conversation est fermée.',
  texte_invalide: 'Écrivez un message (1 000 caractères au plus).',
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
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

/* ---------- Client ---------- */

/** Renvoie le code du dossier créé, ou un message d'erreur compréhensible. */
export async function demanderInstallation(equipement: string, v: { zone: string; adresse: string; creneau: string; note: string }) {
  try {
    const code = await appeler<string>('compte', 'demander_installation_equipement', {
      p_equipement: equipement,
      p_zone: v.zone.trim(),
      p_adresse: v.adresse.trim(),
      p_creneau: v.creneau.trim(),
      p_note: v.note.trim(),
    })
    return { code }
  } catch (e) {
    return { erreur: messages[(e as { message?: string }).message ?? ''] ?? 'La demande n’a pas pu être envoyée. Vérifiez votre connexion et réessayez.' }
  }
}

export const validerTravaux = (code: string, toutFonctionne: boolean, reserve = '') =>
  faire(() => appeler('public', 'valider_travaux', { p_code: code, p_tout_fonctionne: toutFonctionne, p_reserve: reserve.trim() }))

export const repondreFil = (code: string, accepte: boolean) => faire(() => appeler('public', 'repondre_fil', { p_code: code, p_accepte: accepte }))
export const ecrireFil = (code: string, texte: string) => faire(() => appeler('public', 'ecrire_fil', { p_code: code, p_texte: texte.trim() }))

/* ---------- Équipe ---------- */

export const donnerCompatibilite = (code: string, compatible: boolean, motif: string, produit: string | null) =>
  faire(() => appeler('admin', 'admin_compatibilite', { p_code: code, p_compatible: compatible, p_motif: motif.trim(), p_produit: produit || null }))

export const reglerReserve = (code: string, reponse: string) => faire(() => appeler('admin', 'admin_regler_reserve', { p_code: code, p_reponse: reponse.trim() }))
export const proposerFil = (code: string) => faire(() => appeler('admin', 'admin_proposer_fil', { p_code: code }))
export const fermerFil = (code: string) => faire(() => appeler('admin', 'admin_fermer_fil', { p_code: code }))
export const ecrireFilEquipe = (code: string, texte: string) => faire(() => appeler('admin', 'admin_ecrire_fil', { p_code: code, p_texte: texte.trim() }))

/* ---------- Technicien ---------- */

export const ecrireFilTechnicien = (code: string, texte: string) =>
  faire(() => appeler('compte', 'prestataire_ecrire_fil', { p_code: code, p_texte: texte.trim() }))

/**
 * Fil d'étapes d'un dossier, pour l'espace client : les étapes de son parcours et celle du moment.
 * `ici` vaut la longueur de la liste quand tout est fait.
 */
export function etapesDossier(d: DemandeClient): { etapes: string[]; ici: number } {
  const s = d.statut ?? ({ attente: 'recue', cours: 'en_cours', termine: 'terminee' } as const)[d.groupe]
  const fini = s === 'terminee'
  const fin = (n: number) => (fini ? (d.validation === 'attente' ? n - 1 : n) : -1)
  if (d.type === 'installation') {
    const verifie = d.compatibilite !== undefined && d.compatibilite !== null
    const etapes = verifie ? ['Déclarée', 'Compatible', 'Technicien', 'Pose', 'Rapport'] : ['Demandée', 'Validée', 'Technicien', 'Pose', 'Rapport']
    if (fini) return { etapes, ici: fin(5) }
    if (verifie && d.compatibilite === 'a_verifier') return { etapes, ici: 1 }
    if (s === 'recue') return { etapes, ici: verifie ? 2 : 1 }
    if (s === 'attente' || s === 'sollicite') return { etapes, ici: 2 }
    return { etapes, ici: 3 }
  }
  if (d.type === 'entretien') {
    const etapes = ['Demandé', 'Technicien', 'Visite', 'Rapport']
    if (fini) return { etapes, ici: fin(4) }
    return { etapes, ici: s === 'recue' || s === 'attente' || s === 'sollicite' ? 1 : 2 }
  }
  const etapes = ['Signalée', 'Diagnostic', 'Devis', 'Réparation', 'Rapport']
  if (fini) return { etapes, ici: fin(5) }
  if (d.devis?.etat === 'attente_client' || d.devis?.etat === 'preparation') return { etapes, ici: 2 }
  if (s === 'en_cours') return { etapes, ici: 3 }
  return { etapes, ici: s === 'affectee' || s === 'diagnostic' || s === 'suspendue' ? 1 : 0 }
}

export type Decision = { code: string; sorte: 'devis' | 'validation' | 'fil'; titre: string; objet: string; montant?: number; jusqu?: string }

/** Ce qui attend le client : un devis à accepter, des travaux à confirmer, une conversation proposée. */
export function decisionsAttendues(demandes: DemandeClient[]): Decision[] {
  const liste: Decision[] = []
  for (const d of demandes) {
    if (d.devis?.etat === 'attente_client')
      liste.push({ code: d.code, sorte: 'devis', titre: 'Décision attendue · devis', objet: d.objet, montant: d.devis.montant, jusqu: d.devis.jusqu })
    if (d.validation === 'attente') liste.push({ code: d.code, sorte: 'validation', titre: 'Travaux à confirmer', objet: d.objet })
    if (d.fil === 'propose') liste.push({ code: d.code, sorte: 'fil', titre: 'Conversation proposée avec le technicien', objet: d.objet })
  }
  // Le devis d'abord (il a une date limite), puis les travaux à confirmer, puis la conversation.
  const ordre = { devis: 0, validation: 1, fil: 2 }
  return liste.sort((x, y) => ordre[x.sorte] - ordre[y.sorte])
}
