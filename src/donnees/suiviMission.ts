// Migration 0045 : espace administrateur central.
// Contact direct par mission, demande de précisions au client, contrôle du rapport (sans blocage)
// et fiche complète du technicien. Tout passe par les fonctions du serveur ; rien n'est inventé ici.
import { useCallback, useEffect, useState } from 'react'
import { appeler, deposerJustificatif, effacerJustificatif } from '../serveur'

type Qui = 'compte' | 'admin' | 'public'

/** Lecture avec paramètres, relue après chaque action. `null` tant que rien n'est lu, `erreur` si la lecture échoue. */
export function useAppel<T>(qui: Qui, nom: string, args: Record<string, unknown>, actif = true) {
  const cle = JSON.stringify(args)
  const [donnees, setDonnees] = useState<T | null>(null)
  const [erreur, setErreur] = useState(false)
  const relire = useCallback(async () => {
    try {
      setDonnees(await appeler<T>(qui, nom, JSON.parse(cle) as Record<string, unknown>))
      setErreur(false)
    } catch {
      setErreur(true)
    }
  }, [qui, nom, cle])
  useEffect(() => {
    if (actif) void relire()
  }, [actif, relire])
  return { donnees, erreur, relire }
}

const messages: Record<string, string> = {
  dossier_introuvable: 'Dossier introuvable.',
  dossier_clos: 'Ce dossier est terminé ou annulé.',
  technicien_absent: 'Affectez d’abord un technicien à ce dossier.',
  motif_requis: 'Écrivez le motif de la demande (5 caractères au moins).',
  duree_invalide: 'Choisissez une durée entre 1 heure et 30 jours.',
  contact_non_demande: 'Cette demande de contact n’est plus ouverte.',
  question_invalide: 'Écrivez une question de 5 à 500 caractères.',
  trop_de_questions: 'Cinq questions attendent déjà une réponse du client.',
  question_introuvable: 'Question introuvable.',
  deja_repondu: 'Vous avez déjà répondu à cette question.',
  reponse_invalide: 'Écrivez votre réponse (1 000 caractères au plus).',
  rapport_absent: 'Le technicien n’a pas encore envoyé son rapport.',
  note_requise: 'Dites au technicien ce qu’il doit compléter (5 caractères au moins).',
  decision_invalide: 'Décision inconnue.',
  rien_a_completer: 'Ce rapport n’est plus à compléter.',
  texte_invalide: 'Le texte est trop court ou trop long.',
  mission_introuvable: 'Mission introuvable.',
  technicien_introuvable: 'Technicien introuvable.',
  fichier_introuvable: 'Le fichier n’a pas été reçu. Réessayez.',
  fichier_refuse: 'Fichier refusé : PDF, JPEG ou PNG de 5 Mo au plus.',
  trop_de_documents: 'Vingt justificatifs au plus par technicien.',
  document_introuvable: 'Document introuvable.',
  telephone_invalide: 'Numéro sénégalais attendu (ex. 77 123 45 67).',
  technicien_existant: 'Un technicien avec ce numéro existe déjà.',
  reserve_gerant: 'Réservé au gérant.',
  acces_refuse: 'Accès refusé.',
}

/** Rend '' si tout va bien, sinon un message simple pour l'écran. */
async function faire(action: () => Promise<unknown>) {
  try {
    await action()
    return ''
  } catch (e) {
    const code = (e as { message?: string }).message ?? ''
    return messages[code] ?? 'Action impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/* ---------- 1. Contact direct par mission ---------- */

export type ContactAdmin = {
  preference: boolean
  technicien: boolean
  demande: boolean
  par: string | null
  le: string | null
  motif: string | null
  jusqu: string | null
  pour: string | null
  autre_technicien: boolean
  expire: boolean
  reponse: 'accepte' | 'refuse' | null
  repondu_le: string | null
  ouvert: boolean
}

export type ContactClient = {
  etat: 'demande' | 'accepte' | 'refuse' | 'expire' | 'termine'
  general: boolean
  motif: string | null
  jusqu: string | null
  repondu_le: string | null
}

export const demanderContact = (code: string, motif: string, heures: number) =>
  faire(() => appeler('admin', 'admin_contact_direct', { p_code: code, p_autoriser: true, p_motif: motif.trim(), p_heures: heures }))

export const retirerContact = (code: string) =>
  faire(() => appeler('admin', 'admin_contact_direct', { p_code: code, p_autoriser: false, p_motif: '', p_heures: 48 }))

export const repondreContact = (code: string, accepte: boolean) =>
  faire(() => appeler('public', 'repondre_contact_direct', { p_code: code, p_accepte: accepte }))

/* ---------- 2. Précisions ---------- */

export type Precision = { id: string; question: string; par?: string; pose_le: string; reponse: string | null; repondu_le: string | null }

export const demanderPrecision = (code: string, question: string) =>
  faire(() => appeler('admin', 'admin_demander_precision', { p_code: code, p_question: question.trim() }))

export const repondrePrecision = (code: string, id: string, reponse: string) =>
  faire(() => appeler('public', 'repondre_precision', { p_code: code, p_id: id, p_reponse: reponse.trim() }))

/* ---------- 3. Contrôle du rapport ---------- */

export type RapportAControler = {
  code: string
  rapport_le: string
  etat: 'a_controler' | 'a_completer'
  complete_le: string | null
  technicien: string | null
  /** Migration 0046 : réparation complémentaire conseillée, difficultés notées dans le rapport. */
  complementaire?: boolean
  difficultes?: boolean
}
export type RapportACompleter = { code: string; note: string | null; le: string }

export const controlerRapport = (code: string, decision: 'valide' | 'a_completer', note = '') =>
  faire(() => appeler('admin', 'admin_controler_rapport', { p_code: code, p_decision: decision, p_note: note.trim() }))

export const completerRapport = (code: string, texte: string) =>
  faire(() => appeler('compte', 'prestataire_completer_rapport', { p_code: code, p_texte: texte.trim() }))

/* ---------- 4. Fiche technicien ---------- */

export type MissionFiche = {
  code: string
  statut: string
  service: string | null
  appareil: string | null
  zone: string
  creee_le: string
  rapport_le: string | null
  rapport_controle: 'valide' | 'a_completer' | null
  note: number | null
  commentaire: string | null
}
export type TypeJustificatif = 'identite' | 'diplome' | 'attestation' | 'assurance' | 'autre'
export type Justificatif = { id: string; type: TypeJustificatif; nom: string; chemin: string; par: string; le: string }
export type Observation = { id: string; texte: string; par: string; le: string }
export type FicheTechnicien = {
  missions: MissionFiche[]
  bilan: { total: number; terminees: number; en_cours: number; avis: number; moyenne: number | null; rapports_a_completer: number }
  documents: Justificatif[]
  observations: Observation[]
}

export const typesJustificatif: Record<TypeJustificatif, string> = {
  identite: 'Pièce d’identité',
  diplome: 'Diplôme ou formation',
  attestation: 'Attestation ou référence',
  assurance: 'Assurance',
  autre: 'Autre document',
}

export const ajouterJustificatif = (prestataire: string, type: TypeJustificatif, fichier: File) =>
  faire(async () => {
    const chemin = await deposerJustificatif(prestataire, fichier)
    try {
      await appeler('admin', 'admin_ajouter_document_prestataire', { p_prestataire: prestataire, p_type: type, p_nom: fichier.name.slice(0, 120), p_chemin: chemin })
    } catch (e) {
      await effacerJustificatif(chemin)
      throw e
    }
  })

export const retirerJustificatif = (id: string) =>
  faire(async () => {
    const chemin = await appeler<string>('admin', 'admin_retirer_document_prestataire', { p_id: id })
    // Un échec ici laisse seulement un fichier privé orphelin, jamais lisible hors de l'équipe.
    await effacerJustificatif(chemin).catch(() => undefined)
  })

export const observerTechnicien = (prestataire: string, texte: string) =>
  faire(() => appeler('admin', 'admin_observer_prestataire', { p_prestataire: prestataire, p_texte: texte.trim() }))

export type NouveauTechnicien = { nom: string; telephone: string; experience: string; specialites: string[]; zones: string[]; presentation: string }

export const creerTechnicien = (v: NouveauTechnicien) =>
  faire(() =>
    appeler('admin', 'admin_creer_prestataire', {
      p_nom: v.nom.trim(),
      p_telephone: v.telephone,
      p_experience: v.experience.trim(),
      p_specialites: v.specialites,
      p_zones: v.zones,
      p_presentation: v.presentation.trim(),
    }),
  )
