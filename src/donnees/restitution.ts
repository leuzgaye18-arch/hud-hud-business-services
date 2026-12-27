import type { LigneDevis } from './dossiers'

/**
 * Migration 0031 : devis à plusieurs choix, contrôle avant restitution, bon de restitution signé, relance des impayés.
 * Types, règles et messages communs à l'administration, à l'espace technicien et au suivi du client.
 */

/* ---------- Devis à plusieurs choix ---------- */

export type OptionDevis = { libelle: string; montant: number; lignes?: LigneDevis[] }
export const MAX_OPTIONS = 3

export const messagesOptions: Record<string, string> = {
  options_invalides: 'Proposez 2 ou 3 options, chacune avec un nom (2 à 60 caractères) et un prix.',
  devis_clos: 'Ce dossier est terminé, annulé, payé ou sous garantie : le devis ne change plus.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

export const messagesChoix: Record<string, string> = {
  choix_requis: 'Choisissez d’abord une des options proposées.',
  choix_invalide: 'Cette option n’existe pas. Rechargez la page.',
  devis_deja_repondu: 'Vous avez déjà répondu à ce devis.',
  devis_clos: 'Ce dossier est terminé ou annulé.',
  pas_d_options: 'Ce devis n’a pas d’options à choisir.',
  dossier_introuvable: 'Dossier introuvable.',
}

/** Options proposées, mais le client n'a pas encore choisi : le prix n'est pas encore connu. */
export const optionsEnAttente = (d: { devisOptions?: OptionDevis[]; devisChoix?: number }) => Boolean(d.devisOptions?.length) && !d.devisChoix

/* ---------- Contrôle avant restitution ---------- */

export type PointControle = { point: string; etat: 'ok' | 'nv'; note: string }

/** Liste proposée au technicien selon l'appareil (3 à 12 points). */
export function controlesPour(appareil: string): string[] {
  const a = appareil.toLowerCase()
  if (/t[ée]l[ée]phone|iphone|smartphone|samsung|tablette|ipad/.test(a))
    return ['Allumage et démarrage', 'Écran et tactile', 'Son et micro', 'Charge de la batterie', 'Appareil photo', 'Réseau et Wi-Fi', 'Données du client présentes']
  if (/ordinateur|pc|portable|macbook|laptop/.test(a))
    return ['Allumage et démarrage', 'Écran', 'Clavier et pavé tactile', 'Charge de la batterie', 'Son', 'Wi-Fi et ports USB', 'Données du client présentes']
  if (/cam[ée]ra|nvr|vid[ée]o/.test(a)) return ['Image de chaque caméra', 'Enregistrement', 'Vision de nuit', 'Accès à distance sur le téléphone du client']
  if (/r[ée]seau|wi-?fi|routeur|switch/.test(a)) return ['Connexion Internet', 'Couverture Wi-Fi dans les pièces', 'Mot de passe remis au client', 'Équipements branchés et testés']
  if (/imprimante/.test(a)) return ['Allumage', 'Impression d’essai', 'Connexion à l’ordinateur', 'Niveau d’encre ou de toner']
  if (/frigo|r[ée]frig|cong[ée]lateur|clim|machine|lave|four|t[ée]l[ée]vis|tv/.test(a))
    return ['Mise en marche', 'Fonction principale testée', 'Bruit et vibrations normaux', 'Branchements et sécurité']
  return ['Mise en marche', 'Fonction principale testée', 'Aspect extérieur vérifié', 'Accessoires du client présents']
}

export const messagesControle: Record<string, string> = {
  controle_requis: 'Cochez la liste de contrôle avant de terminer la mission.',
  controle_invalide: 'La liste de contrôle compte de 3 à 12 points, chacun « vérifié » ou « non vérifiable ».',
  controle_raison: 'Pour chaque point non vérifiable, écrivez pourquoi (3 caractères au moins).',
}

/* ---------- Bon de restitution ---------- */

export type Restitution = { le: string; nom?: string; refus?: string; accessoires: string[]; par?: string; image?: string }

/** Bon de restitution signé obligatoire pour les appareils confiés à l'atelier (dépôt ou livraison). */
export const bonRestitutionRequis = (d: { mode?: string }) => d.mode === 'depot' || d.mode === 'livraison'

export const messagesRestitution: Record<string, string> = {
  restitution_requise: 'Faites d’abord signer le bon de restitution au client (ou notez son refus).',
  signature_requise: 'Faites signer le client, ou cochez « Le client refuse de signer » et écrivez la raison (5 caractères au moins).',
  signature_invalide: 'La signature n’a pas pu être lue. Effacez-la et faites signer de nouveau.',
  deja_restitue: 'Cet appareil est déjà rendu au client.',
  pas_termine: 'Le dossier doit être terminé (ou annulé) avant de rendre l’appareil.',
  restitution_invalide: 'Liste des accessoires invalide.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

/* ---------- Relance des impayés (gérant) ---------- */

export const JOURS_IMPAYE = 7
export type RelanceImpaye = { cle: string; le: string; par: string; fois: number }

export const messagesRelance: Record<string, string> = {
  relance_invalide: 'Cet impayé est déjà réglé.',
  reserve_gerant: 'Réservé au gérant.',
}
