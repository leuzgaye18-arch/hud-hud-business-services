/**
 * Migration 0032 : frais de diagnostic, liste d'attente des pièces, pièces récupérées sur les appareils.
 * Mêmes règles que le serveur (frais_diagnostic, diagnostic_du, admin_attente_client, admin_decider_recuperee).
 */

import { deplacementDevis } from './deplacement'

/* ---------- Frais de diagnostic ---------- */

export const DIAGNOSTIC_ORDINATEUR = 5000
export const DIAGNOSTIC_AUTRE = 2000

/** 5 000 FCFA pour un ordinateur (portable ou de bureau), 2 000 FCFA pour tout le reste. */
export const fraisDiagnostic = (appareil: string) => (/ordinateur/i.test(appareil) ? DIAGNOSTIC_ORDINATEUR : DIAGNOSTIC_AUTRE)

export type MoyenDiagnostic = 'especes' | 'wave' | 'orange_money' | 'offert'
export const moyensDiagnostic: Record<MoyenDiagnostic, string> = { especes: 'Espèces', wave: 'Wave', orange_money: 'Orange Money', offert: 'Offert' }

/** Côté administration : encaissement noté (ou frais offerts). */
export type DiagnosticDossier = { moyen: MoyenDiagnostic; montant: number; le: string; par?: string }

/** Migration 0034 : le diagnostic, plus le déplacement du devis (toujours dû). */
export const fraisRefus = (d: { appareil: string; lignes?: { type: string; montant: number }[] }) =>
  fraisDiagnostic(d.appareil) + deplacementDevis(d.lignes)

/** Dû quand le client a refusé : dossier annulé après un prix confirmé, jamais pour un retour sous garantie. */
export function diagnosticDu(d: {
  statut: string
  tarif?: number
  retourDe?: string
  appareil: string
  lignes?: { type: string; montant: number }[]
  diagnostic?: DiagnosticDossier
}) {
  return d.statut === 'annulee' && d.tarif !== undefined && !d.retourDe ? (d.diagnostic?.montant ?? fraisRefus(d)) : 0
}

/** « Frais de diagnostic » ou « Diagnostic et déplacement » selon le devis. */
export const nomFraisRefus = (lignes?: { type: string; montant: number }[]) =>
  deplacementDevis(lignes) > 0 ? 'Diagnostic et déplacement' : 'Frais de diagnostic'

/** Dû et pas encore réglé (ni offert). */
export const diagnosticAEncaisser = (d: Parameters<typeof diagnosticDu>[0]) => diagnosticDu(d) > 0 && !d.diagnostic

/** Phrase pour le client : « Diagnostic : 5 000 FCFA, compris dans la réparation si vous l'acceptez. » */
export const phraseDiagnostic = (montant: number, fcfa: (n: number) => string) =>
  `Diagnostic : ${fcfa(montant)}, compris dans le prix de la réparation si vous l’acceptez. Si vous refusez le devis, seul le diagnostic est à régler.`

export const messagesDiagnostic: Record<string, string> = {
  diagnostic_non_du: 'Le diagnostic n’est dû que si le client a refusé le devis (dossier annulé après un prix).',
  moyen_invalide: 'Choisissez un moyen de paiement.',
  reserve_gerant: 'Réservé au gérant.',
}

/* ---------- Liste d'attente des pièces ---------- */

export type AttentePieceClient = {
  id: string
  /** Pièce du stock attendue (inscription par l'équipe). */
  piece?: string
  pieceNom?: string
  /** Dossier lié (inscription depuis le suivi, ou par l'équipe). */
  code?: string
  nom: string
  telephone: string
  note: string
  par: string
  le: string
  /** La pièce est là : client à prévenir. */
  disponibleLe?: string
  prevenuLe?: string
  prevenuPar?: string
}

/** Message WhatsApp prêt à envoyer quand la pièce est arrivée. */
export const messageArrivee = (a: Pick<AttentePieceClient, 'nom' | 'pieceNom' | 'code'>) =>
  `Bonjour${a.nom ? ` ${a.nom}` : ''}, c’est Hud Hud Business Services. Bonne nouvelle : ${
    a.pieceNom ? `la pièce « ${a.pieceNom} »` : 'la pièce que vous attendiez'
  } est arrivée${a.code ? ` pour votre dossier ${a.code}` : ''}. ${
    a.code ? 'Nous reprenons la réparation et vous tenons au courant.' : 'Passez à l’atelier ou répondez à ce message pour la réserver.'
  } Merci de votre patience !`

export const messagesAttenteClient: Record<string, string> = {
  attente_client_invalide: 'Indiquez le nom du client (2 caractères au moins) et un numéro sénégalais valide.',
  piece_introuvable: 'Cette pièce n’est plus dans le stock. Rechargez la page.',
  dossier_introuvable: 'Aucun dossier ne porte ce numéro.',
  deja_inscrit: 'Ce dossier est déjà sur la liste d’attente.',
  attente_pleine: 'La liste d’attente de cette pièce est pleine (50 clients).',
  attente_introuvable: 'Cette inscription n’existe plus. Rechargez la page.',
  pas_en_attente: 'Votre dossier n’attend plus de pièce.',
  piece_deja_arrivee: 'La pièce est déjà arrivée : la réparation reprend.',
}

/* ---------- Pièces récupérées ---------- */

export type StatutRecuperee = 'proposee' | 'acceptee' | 'refusee'
export const statutsRecuperee: Record<StatutRecuperee, string> = { proposee: 'À valider par le gérant', acceptee: 'Entrée en stock', refusee: 'Refusée' }

export type PieceRecuperee = {
  id: string
  code: string
  appareil?: string
  nom: string
  quantite: number
  note: string
  par: string
  role: 'technicien' | 'equipe'
  le: string
  statut: StatutRecuperee
  /** Pièce du stock qui l'a reçue. */
  piece?: string
  decidePar?: string
  decideLe?: string
  noteDecision?: string
}

/** Nom de la pièce créée dans le stock quand le gérant n'en choisit pas une existante. */
export const nomOccasion = (nom: string) => `${nom.trim()} (occasion)`

export const messagesRecuperee: Record<string, string> = {
  recuperee_invalide: 'Indiquez le nom de la pièce (2 à 80 caractères) et une quantité de 1 à 20.',
  trop_de_pieces: 'Ce dossier compte déjà 20 pièces récupérées.',
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
  recuperee_introuvable: 'Cette pièce a déjà été décidée par le gérant ou n’existe plus.',
  recuperee_decidee: 'Le gérant a déjà décidé pour cette pièce.',
  piece_introuvable: 'Cette pièce n’est plus dans le stock. Rechargez la page.',
  piece_invalide: 'Vérifiez le prix de vente.',
  reserve_gerant: 'Seul le gérant valide l’entrée en stock.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}
