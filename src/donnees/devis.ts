/**
 * Migration 0037 : devis en six états (Figma page 03, « Phase 4 · Pilotage et devis »).
 * Le technicien envoie une proposition technique sans prix ; le gérant seul fixe le prix, prépare un brouillon
 * et l'envoie au client, qui a 15 jours pour répondre.
 */
import type { DossierConsole } from './console'
import { fcfa } from './format'

export const VALIDITE_DEVIS_JOURS = 15

export type EtatDevis = 'brouillon' | 'attente_hudhud' | 'attente_client' | 'accepte' | 'refuse' | 'expire'

/** Ordre des onglets de la page Devis (Figma). */
export const etatsDevis: Record<EtatDevis, { nom: string; pluriel: string; ton: 'neutre' | 'orange' | 'info' | 'succes' | 'erreur' }> = {
  brouillon: { nom: 'Brouillon', pluriel: 'Brouillons', ton: 'neutre' },
  attente_hudhud: { nom: 'En attente de Hud Hud', pluriel: 'En attente de Hud Hud', ton: 'orange' },
  attente_client: { nom: 'En attente du client', pluriel: 'En attente du client', ton: 'info' },
  accepte: { nom: 'Accepté', pluriel: 'Acceptés', ton: 'succes' },
  refuse: { nom: 'Refusé', pluriel: 'Refusés', ton: 'neutre' },
  expire: { nom: 'Expiré', pluriel: 'Expirés', ton: 'erreur' },
}

export type BrouillonDevis = { montant: number; note: string; par?: string; le?: string }

export type StatutProposition = 'attente' | 'correction' | 'validee' | 'refusee'

export const statutsProposition: Record<StatutProposition, string> = {
  attente: 'À l’étude chez Hud Hud',
  correction: 'Correction demandée',
  validee: 'Validée, devis envoyé',
  refusee: 'Refusée',
}

/** Proposition technique vue par l'équipe (sans prix : le technicien n'en donne jamais). */
export type PropositionDevis = {
  id: string
  code: string
  appareil: string
  par: string
  constat: string
  materiel: string
  statut: StatutProposition
  note: string
  le: string
  decidePar?: string
  decideLe?: string
}

/** Ce que le technicien voit de ses propositions (comme mes_missions). */
export type PropositionMission = Pick<PropositionDevis, 'id' | 'constat' | 'materiel' | 'statut' | 'note' | 'le' | 'decideLe'>

const ouvert = (d: Pick<DossierConsole, 'statut'>) => ['nouvelle', 'attente', 'sollicite', 'affectee', 'diagnostic', 'suspendue'].includes(d.statut)

export const valableJusqu = (envoyeLe: string) => new Date(new Date(envoyeLe).getTime() + VALIDITE_DEVIS_JOURS * 24 * 3600e3).toISOString()

/** Comme devis_expire (0037) : sans réponse 15 jours après l'envoi, tant que le travail n'a pas commencé. */
export const devisExpire = (d: DossierConsole, maintenant = Date.now()) =>
  d.tarif !== undefined && !d.reponseDevis && Boolean(d.devisEnvoyeLe) && ouvert(d) && maintenant > new Date(valableJusqu(d.devisEnvoyeLe!)).getTime()

/** Comme devis_etat (0037). Sans devis en cours : undefined. */
export function etatDevis(d: DossierConsole, propositions: Pick<PropositionDevis, 'code' | 'statut'>[] = []): EtatDevis | undefined {
  if (d.retourDe) return undefined
  if (propositions.some((p) => p.code === d.code && p.statut === 'attente')) return 'attente_hudhud'
  if (d.devisBrouillon) return 'brouillon'
  if (d.reponseDevis?.reponse === 'acceptee') return 'accepte'
  if (d.reponseDevis?.reponse === 'refusee') return 'refuse'
  if (devisExpire(d)) return 'expire'
  if (d.tarif !== undefined && d.devisEnvoyeLe && ouvert(d)) return 'attente_client'
  return undefined
}

/** Message prêt pour relancer un client dont le devis a expiré (WhatsApp, envoyé par le gérant). */
export const texteRelanceDevis = (d: Pick<DossierConsole, 'code' | 'client' | 'appareil' | 'tarif'>) =>
  `Bonjour${d.client && !d.client.startsWith('Nom non') ? ` ${d.client.split(' ')[0]}` : ''}, c’est Hud Hud Business Services. ` +
  `Le devis de votre ${d.appareil.toLowerCase()} (dossier ${d.code}${d.tarif ? `, ${fcfa(d.tarif)}` : ''}) n’est plus valable depuis 15 jours. ` +
  'Souhaitez-vous toujours la réparation ? Répondez à ce message et nous vous renvoyons un prix à jour.'

export const messagesDevis: Record<string, string> = {
  reserve_gerant: 'Seul le gérant fixe et envoie les prix.',
  mission_introuvable: 'Cette mission ne vous est plus confiée. Rechargez la page.',
  mission_close: 'La mission est terminée : la proposition n’est plus possible.',
  constat_requis: 'Décrivez ce que vous avez constaté (5 caractères au moins).',
  proposition_introuvable: 'Cette proposition n’existe plus. Rechargez la page.',
  proposition_deja_traitee: 'Cette proposition a déjà été traitée. Rechargez la page.',
  montant_requis: 'Saisissez le prix à envoyer au client, en FCFA.',
  note_requise: 'Écrivez au technicien ce qu’il doit corriger.',
  decision_inconnue: 'Action inconnue. Rechargez la page.',
  dossier_introuvable: 'Ce dossier n’existe plus. Rechargez la page.',
  devis_clos: 'Ce dossier est terminé ou annulé : le devis ne peut plus changer.',
  pas_de_brouillon: 'Aucun brouillon à envoyer. Préparez d’abord le prix.',
  devis_expire: 'Ce devis a expiré. Contactez-nous pour recevoir un prix à jour.',
}
