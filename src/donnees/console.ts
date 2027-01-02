import { useSyncExternalStore } from 'react'
import aminata from '../assets/portraits/aminata.webp'
import cheikh from '../assets/portraits/cheikh.webp'
import ibrahima from '../assets/portraits/ibrahima.webp'
import moussa from '../assets/portraits/moussa.webp'
import type { Ton } from '../components/ui'
import { contact } from '../mise-en-page/contact'
import { zones } from '../mise-en-page/zones'
import { dateFr, jourIso } from './dates'
import { contratsMaquette, type Contrat } from './contrats'
import { ecrireHoraires, horairesOrigine } from './horaires'
import { piecesMaquette, type Piece, type PieceDossier } from './stock'
import { codesMaquette, type CodePromo, type ReductionDossier } from './promo'
import { depensesMaquette, type Depense } from './depenses'
import { equipeMaquette, type Membre, type RoleAdmin } from './equipe'
import { caissesMaquette, type Caisse } from './caisse'
import { congesMaquette, type Conge } from './conges'
import { reprisesMaquette, type Reprise } from './reprises'
import type { LigneDevis } from './dossiers'
import type { CompteClient } from './organisations'
import type { CreneauMission, DifficulteMission } from './missionExterne'
import type { AvisEquipe, PropositionPrix } from './droits'
import type { ContactDirect } from './contactDirect'
import { notesMaquette, type Acompte, type AttentePiece, type ClientMensuel, type Depot, type FactureMensuelle, type Inventaire, type NoteDossier } from './atelier'
import { objectifsMaquette, type Objectif } from './objectifs'
import type { OptionDevis, PointControle, RelanceImpaye, Restitution } from './restitution'
import type { AttentePieceClient, DiagnosticDossier, PieceRecuperee } from './diagnostic'
import type { BrouillonDevis, PropositionDevis, PropositionMission } from './devis'
import { commandesFournisseursMaquette, fournisseurDesPieces, fournisseursMaquette, type CommandeFournisseur, type Fournisseur } from './fournisseurs'

/**
 * Données de démonstration communes aux sites Prestataire et Administration, gardées dans ce navigateur :
 * une mission acceptée d'un côté se voit de l'autre. À remplacer par le serveur avec de vrais comptes.
 */

/* ---------- Types et libellés ---------- */

export const statutsDossier = {
  nouvelle: { nom: 'Nouvelle', filtre: 'Nouvelles', ton: 'info' },
  attente: { nom: 'En attente d’affectation', filtre: 'En attente', ton: 'attente' },
  sollicite: { nom: 'Prestataire sollicité', filtre: 'Sollicité', ton: 'attente' },
  acceptee: { nom: 'Mission acceptée', filtre: 'Acceptées', ton: 'info' },
  diagnostic: { nom: 'Diagnostic', filtre: 'Diagnostic', ton: 'info' },
  cours: { nom: 'En cours', filtre: 'En cours', ton: 'orange' },
  suspendue: { nom: 'Suspendue', filtre: 'Suspendues', ton: 'neutre' },
  terminee: { nom: 'Terminée', filtre: 'Terminées', ton: 'succes' },
  annulee: { nom: 'Annulée', filtre: 'Annulées', ton: 'neutre' },
} as const satisfies Record<string, { nom: string; filtre: string; ton: Ton }>

export type StatutDossier = keyof typeof statutsDossier

export const disponibilites = {
  disponible: { nom: 'Disponible', ton: 'succes' },
  occupe: { nom: 'Occupé', ton: 'attente' },
  intervention: { nom: 'En intervention', ton: 'orange' },
  indisponible: { nom: 'Indisponible', ton: 'neutre' },
  conge: { nom: 'En congé', ton: 'neutre' },
} as const satisfies Record<string, { nom: string; ton: Ton }>

export type Disponibilite = keyof typeof disponibilites

export const statutsPrestataire = {
  valide: { nom: 'Validé', ton: 'succes' },
  attente: { nom: 'En attente de validation', ton: 'attente' },
  refuse: { nom: 'Refusé', ton: 'erreur' },
  suspendu: { nom: 'Suspendu', ton: 'neutre' },
} as const satisfies Record<string, { nom: string; ton: Ton }>

export type StatutPrestataire = keyof typeof statutsPrestataire

export const statutsCommande = {
  aPreparer: { nom: 'À préparer', filtre: 'À préparer', ton: 'attente' },
  preparation: { nom: 'En préparation', filtre: 'En préparation', ton: 'info' },
  prete: { nom: 'Prête', filtre: 'Prêtes', ton: 'orange' },
  livree: { nom: 'Livrée', filtre: 'Livrées', ton: 'succes' },
  annulee: { nom: 'Annulée', filtre: 'Annulées', ton: 'neutre' },
} as const satisfies Record<string, { nom: string; filtre: string; ton: Ton }>

export type StatutCommande = keyof typeof statutsCommande

export type Evenement = { date: string; acteur: string; texte: string }

export type DossierConsole = {
  code: string
  client: string
  telephone: string
  service: string
  appareil: string
  zone: string
  adresse: string
  creneau: string
  description: string
  estimation: string
  /** Migration 0042 (espace du technicien) : sa part, et si le prix est confirmé ; jamais le prix du client. */
  maPart?: number
  prixConfirme?: boolean
  /** Migration 0041 : installation d'une commande de la boutique (numéro de la commande). */
  commande?: string
  tarif?: number
  /** Migration 0029 : prix découpé en lignes (main-d'œuvre, pièces, déplacement), et points de fidélité déduits. */
  lignes?: LigneDevis[]
  fidelite?: number
  /** Compte client lié (vraie demande), pour les points de fidélité. */
  compteId?: string
  /** Migration 0029 : depuis quand le dossier est à son étape (dossiers bloqués). */
  statutLe?: string
  /** Migration 0030 : fiche de dépôt à l'atelier (état, accessoires). */
  depot?: Depot
  /** Acompte demandé par le serveur (0 : aucun) ; la démonstration le calcule. Puis acompte reçu. */
  acompteDu?: number
  acompte?: Acompte
  /** En attente d'une pièce commandée (bon de commande du fournisseur en option). */
  attentePiece?: AttentePiece
  /** Réglé avec la facture mensuelle de l'entreprise (identifiant de la facture). */
  factureMensuelle?: string
  /** Espace du technicien : notes internes du dossier et acompte encore attendu. */
  notes?: NoteDossier[]
  acompteAttendu?: boolean
  /** Migration 0031 : options du devis (2 ou 3) et rang choisi par le client ; espace technicien : option choisie. */
  devisOptions?: OptionDevis[]
  devisChoix?: number
  optionChoisie?: string
  optionsEnAttente?: boolean
  /** Contrôle avant restitution coché par le technicien, et bon de restitution signé (dépôt, livraison). */
  controle?: PointControle[]
  restitution?: Restitution
  /** Migration 0032 : frais de diagnostic encaissés (ou offerts) après un devis refusé. */
  diagnostic?: DiagnosticDossier
  /** Espace du technicien : pièces récupérables qu'il a notées sur cette mission (comme mes_missions). */
  recuperees?: Pick<PieceRecuperee, 'id' | 'nom' | 'quantite' | 'note' | 'statut' | 'le'>[]
  /** Migration 0037 : date d'envoi du prix au client (15 jours pour répondre), brouillon du gérant pas encore envoyé ; espace technicien : ses propositions. */
  devisEnvoyeLe?: string
  devisBrouillon?: BrouillonDevis
  propositions?: PropositionMission[]
  /** Migration 0046 : détails du client pas encore (avant acceptation) ou plus (7 jours après la fin) transmis. */
  infosMasquees?: 'avant_acceptation' | 'mission_close'
  rapportControle?: 'valide' | 'a_completer'
  difficultes?: DifficulteMission[]
  creneauxProposes?: CreneauMission[]
  /** Migration 0028 : réponse du client au devis (en ligne). */
  reponseDevis?: { reponse: 'acceptee' | 'refusee'; le: string; motif: string; rappel: boolean; montant?: number }
  instructions?: string
  prestataire?: string
  /** Prestataire supprimé depuis (migration 0019) : son nom reste sur le dossier. */
  ancienPrestataire?: string
  statut: StatutDossier
  enRoute?: boolean
  arrivee?: string
  /** Comment l'appareil arrive chez Hud Hud (migration 0020). Absent : technicien sur place. */
  mode?: 'livraison' | 'depot' | 'sur_place'
  /** Heure d'arrivée de l'appareil à l'atelier (livraison ou dépôt). */
  priseEnCharge?: string
  /** Livraison (migration 0021) : livreur choisi par l'équipe. */
  livreur?: string
  /** Les 2 500 FCFA de la course aller, une fois encaissés. */
  fraisLivraison?: { moyen: MoyenFrais; le: string; iso?: string }
  /** Migration 0022 : paiement de la réparation, noté par l'équipe, et numéro du reçu client. */
  paiement?: { moyen: MoyenFrais; le: string; iso?: string }
  recu?: string
  /** Migration 0023 : part du technicien, fixée à l'encaissement (0025 : après déduction des pièces). */
  partPrestataire?: number
  /** Migration 0025 : pourcentage gardé à l'encaissement, pour recalculer la part si les pièces changent. */
  partTaux?: number
  /** Moment souhaité par le client au devis (jour AAAA-MM-JJ), et rendez-vous fixé par l'équipe (date ISO). */
  souhait?: { jour: string; moment?: 'matin' | 'apres_midi' }
  rdvLe?: string
  /** Garantie : démarre quand le dossier est terminé (jour AAAA-MM-JJ), durée en mois (0 : sans garantie). */
  garantie?: { debut: string; mois: number }
  /** Retour sous garantie : code du dossier d'origine. */
  retourDe?: string
  /** Migration 0024 : pièces du stock posées sur ce dossier. */
  pieces?: PieceDossier[]
  /** Migration 0026 : code promo ou de parrainage, et avoir du parrain déduit de cette réparation. */
  reduction?: ReductionDossier
  avoir?: number
  depart?: string
  taches: [string, boolean][]
  /** Migration 0046 : difficultés (internes), équipements, réparation complémentaire, date d'intervention. */
  rapport?: {
    travaux: string
    materiel: string
    duree: string
    observations: string
    valide: boolean
    difficultes?: string
    equipements?: string
    complementaire?: boolean
    complementaire_texte?: string
    intervention_le?: string
    complement?: string
  }
  rapportEnvoye?: boolean
  /** Date d'envoi du rapport (fin de mission), pour les objectifs des techniciens (migration 0028). */
  rapportLe?: string
  /** Migration 0027 : signature du client à la clôture, ou raison de son absence. L'image n'est lue qu'à la demande. */
  signature?: { le?: string; nom?: string; refus?: string; image?: string }
  telephoneAutorise?: boolean
  publicationBloquee?: boolean
  restitue?: boolean
  /** Seulement pour une vraie demande. */
  creeLe?: string
  /** Vraie demande : dernière action notée au journal (ou création), pour les relances. */
  activiteLe?: string
  photo?: string
  /** Migration 0022 : prénom affiché, accord du client pour la publication, publication par l'équipe. */
  avis?: { note: number; commentaire: string; prenom?: string; accord?: boolean; publie?: boolean }
  historique: Evenement[]
}

export type Prestataire = {
  id: string
  nom: string
  photo: string
  specialite: string
  services: string[]
  zone: string
  zones: string[]
  annees: number
  statut: StatutPrestataire
  dispo: Disponibilite
  telephone?: string
  adresse?: string
  competences: string
  appareils: string
  justificatifs: string
  terminees: number
  note: number
  volume: string
  /** Migration 0023 : pourcentage des réparations encaissées qui revient au technicien (70 par défaut). */
  part?: number
  /** Total de ses parts sur les réparations encaissées, et total déjà versé (FCFA). */
  gagne?: number
  recu?: number
  /** Espace du technicien : les versements qu'il a reçus. */
  versementsRecus?: { montant: number; moyen: MoyenFrais; le: string }[]
  /** Migration 0042 : avis et note de l'équipe sur la candidature (le gérant décide). */
  avisEquipe?: AvisEquipe
  noteEquipe?: string
  noteEquipePar?: string
  noteEquipeLe?: string
}

/** Versement fait à un technicien (migration 0023). */
export type Versement = { id: string; prestataire: string; montant: number; moyen: MoyenFrais; note: string; le: string }

export type Message = { prestataire: string; de: 'coordination' | 'prestataire'; code?: string; texte: string }

export type Service = { id: string; nom: string; wolof?: string; description: string; tarif: number; delai: string; garantie: string }

export type CommandeConsole = {
  numero: string
  facture: string
  client: string
  telephone: string
  adresse: string
  date: string
  lignes: [string, number][]
  paiement: string
  creneau: string
  statut: StatutCommande
  relance?: string
  /** Migration 0041 : dossier d'installation créé avec la commande. */
  installation?: string
}

export type Journal = { date: string; acteur: string; action: string; cible: string; details: string }

export type Reclamation = { id: string; titre: string; texte: string; reponse?: string; telephone?: string; date?: string }

export type Abonnement = {
  id: string
  formule: string
  entreprise: string
  nom: string
  telephone: string
  statut: 'demande' | 'actif' | 'resilie'
  date: string
}

/* ---------- Données de la maquette ---------- */

export const tachesDe = (appareil: string): [string, boolean][] => [
  [`Diagnostic : ${appareil.toLowerCase()}`, false],
  ['Intervention et tests', false],
  ['Explication au client', false],
]

const rdvDemain = `${jourIso(1)}T09:30:00`

const dossiersMaquette: DossierConsole[] = [
  {
    // Démo de la migration 0030 : déposé à l'atelier (fiche de dépôt), devis de 85 000 FCFA, acompte attendu.
    code: 'HH-2026-0043',
    client: 'Fatou Ndiaye',
    telephone: '+221 70 455 12 08',
    service: 'Réparation informatique',
    appareil: 'Ordinateur portable',
    zone: 'Liberté 6 - Sicap',
    adresse: '',
    creneau: 'Dépôt à l’atelier',
    mode: 'depot',
    priseEnCharge: '10 h 15',
    description: 'L’ordinateur ne démarre plus après une chute d’eau sur le clavier.',
    estimation: '22 000 FCFA – 30 000 FCFA',
    tarif: 85000,
    lignes: [
      { type: 'piece', libelle: 'Carte mère compatible', montant: 65000 },
      { type: 'main_oeuvre', libelle: 'Remplacement et tests', montant: 20000 },
    ],
    depot: {
      etat: 'Traces d’oxydation sous le clavier, coque rayée sur le capot, écran intact.',
      accessoires: ['Chargeur', 'Housse ou sacoche'],
      remarques: 'Données importantes : la cliente demande une sauvegarde avant toute intervention.',
      le: new Date(Date.now() - 28 * 3600e3).toISOString(),
      par: 'Khady Fall',
    },
    prestataire: 'moussa',
    statut: 'diagnostic',
    statutLe: new Date(Date.now() - 20 * 3600e3).toISOString(),
    taches: tachesDe('Ordinateur portable'),
    historique: [
      { date: '01/12/2026 10:15:00', acteur: 'Administration Hud Hud', texte: 'Appareil déposé à l’atelier. Fiche de dépôt remplie.' },
      { date: '01/12/2026 16:40:00', acteur: 'Moussa Diop', texte: 'Diagnostic : carte mère oxydée, remplacement nécessaire.' },
    ],
  },
  {
    code: 'HH-2026-0044',
    client: 'Mariama Sow',
    telephone: '+221 76 305 71 22',
    service: 'Réparation de téléphones',
    appareil: 'Smartphone',
    zone: 'Mermoz - Sacré-Cœur',
    adresse: '',
    creneau: 'Dépôt à l’atelier',
    mode: 'depot',
    priseEnCharge: '09 h 40',
    description: 'Écran cassé après une chute, le tactile ne répond plus en bas.',
    estimation: '25 000 FCFA – 70 000 FCFA',
    tarif: 32000,
    // Démo de la migration 0037 : devis envoyé il y a 2 jours, en attente du client.
    devisEnvoyeLe: new Date(Date.now() - 2 * 24 * 3600e3).toISOString(),
    devisOptions: [
      { libelle: 'Écran compatible', montant: 32000 },
      { libelle: 'Écran d’origine', montant: 58000 },
      { libelle: 'Écran d’origine + batterie neuve', montant: 74000 },
    ],
    prestataire: 'moussa',
    statut: 'diagnostic',
    statutLe: new Date(Date.now() - 6 * 3600e3).toISOString(),
    taches: tachesDe('Smartphone'),
    historique: [
      { date: '02/12/2026 09:40:00', acteur: 'Administration Hud Hud', texte: 'Appareil déposé à l’atelier.' },
      { date: '02/12/2026 11:10:00', acteur: 'Administration Hud Hud', texte: 'Devis à 3 choix envoyé à la cliente.' },
    ],
  },
  {
    code: 'HH-2026-0034',
    client: 'Awa Mbaye',
    telephone: '+221 77 410 33 90',
    service: 'Réparation informatique',
    appareil: 'Ordinateur portable',
    zone: 'Plateau',
    adresse: '',
    creneau: 'Dépôt à l’atelier',
    mode: 'depot',
    priseEnCharge: '15 h 20',
    description: 'Clavier qui ne répond plus sur plusieurs touches.',
    estimation: '20 000 FCFA – 30 000 FCFA',
    tarif: 25000,
    depot: {
      etat: 'Clavier abîmé, écran et coque en bon état.',
      accessoires: ['Chargeur'],
      le: new Date(Date.now() - 16 * 24 * 3600e3).toISOString(),
      par: 'Khady Fall',
    },
    prestataire: 'moussa',
    statut: 'terminee',
    statutLe: new Date(Date.now() - 12 * 24 * 3600e3).toISOString(),
    rapportEnvoye: true,
    controle: [
      { point: 'Allumage et démarrage', etat: 'ok', note: '' },
      { point: 'Clavier et pavé tactile', etat: 'ok', note: '' },
      { point: 'Charge de la batterie', etat: 'ok', note: '' },
      { point: 'Données du client présentes', etat: 'nv', note: 'Session protégée par mot de passe' },
    ],
    taches: tachesDe('Ordinateur portable').map(([t]): [string, boolean] => [t, true]),
    historique: [
      { date: '11/12/2026 15:20:00', acteur: 'Administration Hud Hud', texte: 'Appareil déposé à l’atelier.' },
      { date: '15/12/2026 17:05:00', acteur: 'Moussa Diop', texte: 'Clavier remplacé, contrôle avant restitution fait.' },
    ],
  },
  {
    code: 'HH-2026-0041',
    client: 'Awa Mbaye',
    telephone: '+221 77 410 33 90',
    service: 'Réparation informatique',
    appareil: 'Ordinateur portable',
    zone: 'Plateau',
    adresse: 'Immeuble Fayçal, 3e étage',
    creneau: 'Créneau à confirmer',
    mode: 'livraison',
    souhait: { jour: jourIso(1), moment: 'matin' },
    description:
      'L’ordinateur portable ne s’allume plus après une coupure de courant. Voyant de charge clignote.',
    estimation: '22 000 FCFA – 30 000 FCFA',
    // Démo de la migration 0037 : prix préparé par le gérant, pas encore envoyé.
    devisBrouillon: { montant: 27000, note: 'Carte d’alimentation à remplacer', par: 'Administration Hud Hud', le: new Date(Date.now() - 3600e3).toISOString() },
    statut: 'attente',
    // Démo de la migration 0029 : en attente d’un technicien depuis 6 h, signalé comme bloqué.
    statutLe: new Date(Date.now() - 6 * 3600e3).toISOString(),
    taches: tachesDe('Ordinateur portable'),
    historique: [
      {
        date: '02/12/2026 08:15:00',
        acteur: 'Awa Mbaye (Client)',
        texte: 'Demande de prise en charge enregistrée avec photo de l’appareil.',
      },
    ],
  },
  {
    code: 'HH-2026-0040',
    client: 'Ousmane Faye',
    telephone: '+221 77 892 14 55',
    service: 'Caméras de surveillance',
    appareil: 'Caméra IP / NVR',
    zone: 'Almadies - Ngor',
    adresse: 'Pharmacie Océan Almadies',
    creneau: 'Demain · 10h – 12h',
    description: 'Installation de caméras de surveillance avec accès sécurisé sur téléphone.',
    estimation: '37 000 FCFA – 50 000 FCFA',
    tarif: 45000,
    lignes: [{ type: 'main_oeuvre', libelle: 'Pose et paramétrage', montant: 12500 }, { type: 'piece', libelle: 'Caméra IP extérieure', montant: 22500 }, { type: 'piece', libelle: 'Câbles et fixations', montant: 5000 }, { type: 'deplacement', libelle: 'Déplacement Almadies', montant: 5000 }],
    prestataire: 'aminata',
    statut: 'cours',
    arrivee: '09 h 10',
    attentePiece: { depuis: new Date(Date.now() - 30 * 3600e3).toISOString(), note: 'Connecteurs RJ45 pour la deuxième caméra', commande: 'cf2' },
    taches: tachesDe('Caméra IP / NVR'),
    historique: [
      { date: '01/12/2026 09:30:00', acteur: 'Ousmane Faye (Client)', texte: 'Demande d’installation vidéosurveillance reçue.' },
      { date: '01/12/2026 11:00:00', acteur: 'Aminata Ndiaye', texte: 'Repérage technique sur site validé.' },
      { date: '02/12/2026 09:40:00', acteur: 'Aminata Ndiaye', texte: 'Pose des caméras et paramétrage du flux sécurisé en cours.' },
    ],
  },
  {
    code: 'HH-2026-0039',
    client: 'Mariama Sow',
    telephone: '+221 76 305 71 22',
    service: 'Réparation informatique',
    appareil: 'Ordinateur portable',
    zone: 'Mermoz - Sacré-Cœur',
    adresse: 'Sacré-Cœur 3, Villa 42',
    creneau: dateFr(rdvDemain),
    rdvLe: rdvDemain,
    description: 'Ordinateur extrêmement lent, ventilation bruyante et redémarrages aléatoires.',
    estimation: '17 000 FCFA – 23 000 FCFA',
    tarif: 20000,
    // Démo de la migration 0037 : devis envoyé il y a 17 jours, sans réponse : expiré.
    devisEnvoyeLe: new Date(Date.now() - 17 * 24 * 3600e3).toISOString(),
    instructions: 'Prévoir pâte thermique haute conductivité et contrôle de santé du disque dur.',
    prestataire: 'moussa',
    statut: 'sollicite',
    telephoneAutorise: true,
    taches: [
      ['Diagnostic de l’ordinateur', false],
      ['Remplacement de la pâte thermique', false],
      ['Nettoyage du ventilateur', false],
      ['Contrôle de santé du disque dur', false],
      ['Explication au client', false],
    ],
    historique: [
      { date: '01/12/2026 17:20:00', acteur: 'Mariama Sow (Client)', texte: 'Demande reçue par WhatsApp.' },
      { date: '02/12/2026 07:50:00', acteur: 'Administration Hud Hud', texte: 'Mission transmise au prestataire Moussa Diop.' },
    ],
  },
  {
    code: 'HH-2026-0036',
    client: 'Awa Mbaye',
    telephone: '+221 77 410 33 90',
    service: 'Réparation de téléphones',
    appareil: 'Téléphone',
    zone: 'Plateau',
    adresse: 'Immeuble Fayçal, 3e étage',
    creneau: 'Après-midi · 15h – 17h',
    description: 'Écran fissuré, dalle tactile endommagée.',
    estimation: '11 000 FCFA – 16 000 FCFA',
    tarif: 28000,
    prestataire: 'cheikh',
    statut: 'terminee',
    restitue: true,
    paiement: { moyen: 'wave', le: '27 novembre 2026 · 16:50', iso: '2026-11-27T16:50:00' },
    recu: 'REC-2026-0001',
    partPrestataire: 19600,
    garantie: { debut: '2026-11-27', mois: 3 },
    avis: {
      note: 5,
      commentaire: 'Suivi clair étape par étape sans avoir à appeler qui que ce soit. Très professionnel.',
      prenom: 'Awa',
      accord: true,
      publie: true,
    },
    rapportEnvoye: true,
    arrivee: '15 h 05',
    depart: '16 h 45',
    taches: tachesDe('Téléphone').map(([t]) => [t, true]),
    historique: [
      { date: '26/11/2026 10:00:00', acteur: 'Awa Mbaye (Client)', texte: 'Dossier créé et pris en charge par Hud Hud.' },
      { date: '27/11/2026 16:45:00', acteur: 'Cheikh Tidiane Fall', texte: 'Intervention terminée et validée. Garantie 3 mois activée.' },
    ],
  },
]

dossiersMaquette.push({
  code: 'HH-2026-0031',
  client: 'Khady Diallo',
  telephone: '+221 78 220 41 07',
  service: 'Réparation informatique',
  appareil: 'Ordinateur portable',
  zone: 'Mermoz - Sacré-Cœur',
  adresse: 'Mermoz Pyrotechnie, Villa 12',
  creneau: 'Matin · 09h – 12h',
  description: 'Clavier qui ne répond plus et batterie qui ne tient plus la charge.',
  estimation: '17 000 FCFA – 23 000 FCFA',
  tarif: 22000,
  prestataire: 'moussa',
  statut: 'terminee',
  restitue: true,
  paiement: { moyen: 'especes', le: '20 novembre 2026 · 12:10', iso: '2026-11-20T12:10:00' },
  recu: 'REC-2026-0000',
  partPrestataire: 15400,
  pieces: [{ piece: 'pc5', nom: 'Pâte thermique', quantite: 1, prixAchat: 2500, par: 'Moussa Diop' }],
  garantie: { debut: '2026-11-20', mois: 3 },
  rapportEnvoye: true,
  arrivee: '09 h 20',
  depart: '11 h 40',
  taches: tachesDe('Ordinateur portable').map(([t]) => [t, true]),
  historique: [
    { date: '19/11/2026 18:05:00', acteur: 'Khady Diallo (Client)', texte: 'Demande reçue depuis le site.' },
    { date: '20/11/2026 11:40:00', acteur: 'Moussa Diop', texte: 'Intervention terminée : clavier et batterie remplacés.' },
  ],
})

/** Migration 0030 : réparation du mois dernier pour une entreprise à facture mensuelle, pas encore réglée. */
const moisDernier = (() => {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  d.setDate(18)
  d.setHours(11, 0, 0, 0)
  return d.toISOString()
})()
dossiersMaquette.push({
  code: 'HH-2026-0035',
  client: 'Ousmane Faye',
  telephone: '+221 77 892 14 55',
  service: 'Maintenance informatique',
  appareil: 'Ordinateur de bureau',
  zone: 'Almadies - Ngor',
  adresse: 'Pharmacie Océan Almadies',
  creneau: 'Matin · 09h – 12h',
  description: 'Poste de caisse lent, nettoyage et mise à jour.',
  estimation: '14 000 FCFA – 20 000 FCFA',
  tarif: 18000,
  prestataire: 'moussa',
  statut: 'terminee',
  statutLe: moisDernier,
  restitue: true,
  garantie: { debut: moisDernier.slice(0, 10), mois: 3 },
  rapportEnvoye: true,
  rapportLe: moisDernier,
  taches: [],
  historique: [{ date: '—', acteur: 'Moussa Diop', texte: 'Maintenance du poste de caisse terminée.' }],
})

/** Migration 0028 : intervention d'il y a un peu plus de six mois, pour montrer le rappel d'entretien. */
const finEntretien = (() => {
  const d = new Date()
  d.setMonth(d.getMonth() - 6)
  d.setDate(d.getDate() - 3)
  d.setHours(15, 30, 0, 0)
  return d.toISOString()
})()
// Migration 0032 : devis refusé puis dossier annulé, le diagnostic de l'ordinateur reste à encaisser.
dossiersMaquette.push({
  code: 'HH-2026-0031',
  client: 'Pape Diouf',
  telephone: '+221 77 640 18 27',
  service: 'Réparation informatique',
  appareil: 'Ordinateur portable',
  zone: 'Liberté 6 - Sicap',
  adresse: '',
  creneau: 'Dépôt à l’atelier',
  mode: 'depot',
  priseEnCharge: '10 h 05',
  description: 'Ne s’allume plus après un orage.',
  estimation: '22 000 FCFA – 30 000 FCFA',
  tarif: 95000,
  reponseDevis: { reponse: 'refusee', le: new Date(Date.now() - 3 * 24 * 3600e3).toISOString(), motif: 'Trop cher, je préfère en racheter un', rappel: false },
  prestataire: 'moussa',
  statut: 'annulee',
  statutLe: new Date(Date.now() - 2 * 24 * 3600e3).toISOString(),
  taches: [],
  historique: [
    { date: '20/12/2026 10:05:00', acteur: 'Administration Hud Hud', texte: 'Appareil déposé à l’atelier.' },
    { date: '21/12/2026 16:30:00', acteur: 'Moussa Diop', texte: 'Carte mère grillée : devis à 95 000 FCFA.' },
    { date: '24/12/2026 09:15:00', acteur: 'Administration Hud Hud', texte: 'Devis refusé par le client, dossier annulé.' },
  ],
})

dossiersMaquette.push({
  code: 'HH-2026-0008',
  client: 'Ousmane Ba',
  telephone: '+221 77 301 22 18',
  service: 'Réparation téléphone',
  appareil: 'Samsung Galaxy A15',
  zone: 'Plateau',
  adresse: 'Rue Carnot, immeuble Kébé',
  creneau: 'Après-midi · 14h – 17h',
  description: 'Écran fissuré.',
  estimation: '20 000 FCFA – 30 000 FCFA',
  tarif: 27000,
  prestataire: 'moussa',
  statut: 'terminee',
  restitue: true,
  paiement: { moyen: 'wave', le: 'il y a six mois', iso: finEntretien },
  partPrestataire: 7700,
  garantie: { debut: finEntretien.slice(0, 10), mois: 3 },
  rapportEnvoye: true,
  rapportLe: finEntretien,
  taches: [],
  historique: [{ date: '—', acteur: 'Moussa Diop', texte: 'Écran remplacé, intervention terminée.' }],
})

const prestatairesMaquette: Prestataire[] = [
  {
    id: 'moussa',
    nom: 'Moussa Diop',
    photo: moussa,
    specialite: 'Réparation informatique',
    services: ['Réparation informatique', 'Maintenance informatique'],
    zone: 'Mermoz - Sacré-Cœur',
    zones: ['Mermoz - Sacré-Cœur', 'Plateau', 'Almadies - Ngor', 'Liberté 6 - Sicap', 'Ouakam'],
    annees: 7,
    statut: 'valide',
    dispo: 'disponible',
    telephone: '+221 77 312 45 10',
    adresse: 'Cité Keur Gorgui, Lot 18',
    competences:
      'Réparation informatique (Micro-soudure carte mère, Ordinateurs portables professionnels, Récupération données, Mise à niveau SSD et mémoire vive)',
    appareils: 'Appareils : Ordinateur portable, Ordinateur de bureau, Imprimante',
    justificatifs: 'Certif. : Diplôme Ingénierie Maintenance Matérielle ESP Dakar',
    terminees: 64,
    note: 4.9,
    volume: '1 420 000 FCFA',
    part: 70,
  },
  {
    id: 'aminata',
    nom: 'Aminata Ndiaye',
    photo: aminata,
    specialite: 'Caméras de surveillance',
    services: ['Caméras de surveillance', 'Domotique et sécurité numérique'],
    zone: 'Almadies - Ngor',
    zones: ['Almadies - Ngor', 'Plateau', 'Ouakam', 'Yoff'],
    annees: 6,
    statut: 'valide',
    dispo: 'intervention',
    competences: 'Caméras de surveillance (Pose de caméras IP, enregistreurs NVR, accès distant sécurisé)',
    appareils: 'Appareils : Caméra IP / NVR, Contrôle d’accès',
    justificatifs: 'Justificatifs vérifiés par l’administration.',
    terminees: 49,
    note: 4.8,
    volume: '1 680 000 FCFA',
    part: 65,
  },
  {
    id: 'cheikh',
    nom: 'Cheikh Tidiane Fall',
    photo: cheikh,
    specialite: 'Réparation de téléphones',
    services: ['Réparation de téléphones', 'Réparation informatique'],
    zone: 'Parcelles Assainies',
    zones: ['Parcelles Assainies', 'Pikine', 'Guédiawaye', 'Yoff'],
    annees: 5,
    statut: 'valide',
    dispo: 'disponible',
    competences: 'Réparation de téléphones (Écrans, batteries, connecteurs de charge, récupération de données)',
    appareils: 'Appareils : Téléphone, Tablette, Ordinateur portable',
    justificatifs: 'Justificatifs vérifiés par l’administration.',
    terminees: 52,
    note: 4.7,
    volume: '920 000 FCFA',
    part: 70,
  },
  {
    id: 'ibrahima',
    nom: 'Ibrahima Sarr',
    photo: ibrahima,
    specialite: 'Installation et configuration réseau',
    services: ['Installation et configuration réseau'],
    zone: 'Plateau',
    zones: ['Plateau'],
    annees: 4,
    statut: 'attente',
    dispo: 'disponible',
    competences: 'Installation et configuration réseau · 4 ans d’expérience',
    appareils: 'Réseau et Wi-Fi',
    justificatifs: 'Justificatifs à examiner avant validation.',
    terminees: 0,
    note: 0,
    volume: '0 FCFA',
  },
]

const servicesMaquette: Service[] = [
  ['Réparation informatique', 'Diagnostic complet, remplacement écran, batterie, SSD, carte mère et désoxydation d’ordinateurs portables et de bureau.', 15000, '24h – 48h', '3 mois pièces & main-d’œuvre'],
  ['Réparation de téléphones', 'Remplacement d’écran certifié, connecteur de charge, batterie et récupération de données mobiles.', 10000, '2h – 24h', '3 mois'],
  ['Installation et configuration réseau', 'Câblage RJ45 structuré, Wi-Fi professionnel multi-étages, routeurs, VPN et brassage baie.', 25000, '1 – 2 jours', '6 mois'],
  ['Maintenance informatique', 'Nettoyage interne, optimisation système, sauvegarde sécurisée et protection antivirus PME.', 12000, 'Sous 24h', '1 mois'],
  ['Caméras de surveillance', 'Pose de caméras IP HD vision nocturne, enregistreur NVR et accès sécurisé sur téléphone.', 35000, '1 jour', '12 mois matériel & pose'],
  ['Domotique et sécurité numérique', 'Contrôle d’accès biométrique, alarmes connectées, onduleurs et sécurisation des accès réseau.', 30000, '1 – 3 jours', '12 mois'],
  ['Maintenance préventive TPE', 'Visites planifiées mensuelles, contrôle matériel et assistance prioritaire pour commerces et PME.', 45000, 'Sous 4h', 'Contrat continu'],
].map(([nom, description, tarif, delai, garantie], i) => ({ id: `s${i}`, nom, description, tarif, delai, garantie }) as Service)

const commandesMaquette: CommandeConsole[] = [
  {
    numero: 'HH-CMD-2026-0094',
    facture: 'FAC-2026-0131',
    client: 'Ousmane Sow',
    telephone: '+221 77 612 40 18',
    adresse: 'Parcelles Assainies - Unité 15',
    date: '2026-12-07T16:10:00',
    lignes: [
      ['1 × Routeur Wi-Fi 6 AX3000', 68000],
      ['1 × Point d’accès Wi-Fi 6 plafonnier', 52000],
      ['Livraison à domicile', 4000],
    ],
    paiement: 'À la livraison',
    creneau: 'après-midi 14 h – 17 h',
    statut: 'aPreparer',
  },
  {
    numero: 'HH-CMD-2026-0087',
    facture: 'FAC-2026-0087',
    client: 'Awa Mbaye',
    telephone: '+221 77 410 33 90',
    adresse: 'Plateau',
    date: '2026-12-05T14:30:00',
    lignes: [
      ['1 × Dell Latitude 7420 Reconditionné', 265000],
      ['1 × Routeur Wi-Fi 6 AX3000', 68000],
      ['1 × Onduleur interactif 1200VA', 75000],
      ['Livraison à domicile', 2500],
    ],
    paiement: 'Orange Money',
    creneau: 'matin 9 h – 12 h',
    statut: 'preparation',
  },
  {
    numero: 'HH-CMD-2026-0118',
    facture: 'FAC-2026-0118',
    client: 'Awa Mbaye',
    telephone: '+221 77 410 33 90',
    adresse: 'Pikine-Icotaf Texaco (retrait)',
    date: '2026-11-28T10:15:00',
    lignes: [['1 × Dell Latitude 7420 Reconditionné', 265000]],
    paiement: 'Wave',
    creneau: 'matin 9 h – 12 h',
    statut: 'livree',
  },
  {
    numero: 'HH-CMD-2026-0062',
    facture: 'FAC-2026-0062',
    client: 'Fatou Sarr',
    telephone: '+221 77 500 00 62',
    adresse: 'Ouakam',
    date: '2026-11-12T16:40:00',
    lignes: [
      ['1 × Onduleur interactif 1200VA', 75000],
      ['Livraison à domicile', 2500],
    ],
    paiement: 'Orange Money',
    creneau: 'matin 9 h – 12 h',
    statut: 'annulee',
  },
]

const journalMaquette: Journal[] = [
  {
    date: '02/12/2026 09:40:00',
    acteur: 'Aminata Ndiaye',
    action: 'MISE À JOUR INTERVENTION',
    cible: 'HH-2026-0040',
    details: 'Passage au statut En cours + ajout photo matériel et pièces utilisées.',
  },
  {
    date: '02/12/2026 08:15:00',
    acteur: 'Awa Mbaye',
    action: 'NOUVELLE DEMANDE',
    cible: 'HH-2026-0041',
    details: 'Demande de devis créée pour Ordinateur portable (Plateau).',
  },
  {
    date: '02/12/2026 07:50:00',
    acteur: 'Administration Hud Hud',
    action: 'AFFECTATION MISSION',
    cible: 'HH-2026-0039',
    details: 'Mission transmise au prestataire Moussa Diop.',
  },
]

export const contenuInitial = {
  slogan: 'La tech, en toute confiance.',
  whatsapp: '+221778898442',
  telephone: contact.telephone,
  courriel: contact.courriel,
  adresse: contact.adresse,
  promotion: 'Diagnostic atelier offert dès 25 000 FCFA de réparation',
  bandeau: 'Diagnostic transparent en FCFA avant intervention · Garantie écrite jusqu’à 12 mois sur Dakar & Banlieue',
  zones: zones.join(', '),
  horaires: ecrireHoraires(horairesOrigine),
}

const jours = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam']

const initial = {
  prestataireConnecte: false,
  /** Nom du prestataire connecté avec Google (vraies missions) ; vide pour le compte de démonstration. */
  prestataireGoogle: '',
  adminConnecte: false,
  alertesLues: [] as string[],
  dossiers: dossiersMaquette,
  prestataires: prestatairesMaquette,
  messages: [
    {
      prestataire: 'moussa',
      de: 'coordination',
      code: 'HH-2026-0039',
      texte:
        'Bonjour Moussa, nouvelle mission affectée sur Sacré-Cœur 3 (HH-2026-0039). Merci de confirmer votre acceptation.',
    },
  ] as Message[],
  services: servicesMaquette,
  commandes: commandesMaquette,
  reclamations: [
    {
      id: 'r1',
      titre: 'Confirmation du créneau horaire (Mariama Sow)',
      texte: 'Je souhaite être confirmée avant le passage du technicien demain matin.',
    },
  ] as Reclamation[],
  journal: journalMaquette,
  versements: [
    { id: 'v1', prestataire: 'cheikh', montant: 10000, moyen: 'wave', note: 'Acompte sur HH-2026-0036', le: '2026-11-28T10:00:00' },
  ] as Versement[],
  /** Migration 0024 : stock de l'atelier et contrats d'entretien. */
  pieces: piecesMaquette.map((p) => ({ ...p, fournisseur: fournisseurDesPieces[p.id] })) as Piece[],
  contrats: contratsMaquette() as Contrat[],
  /** Migration 0026 : rôle du compte connecté, équipe, codes promo et dépenses (ces trois-là : gérant seulement). */
  role: 'gerant' as RoleAdmin,
  moiAdmin: 'moi',
  equipe: equipeMaquette as Membre[],
  codes: codesMaquette as CodePromo[],
  depenses: depensesMaquette() as Depense[],
  /** Migration 0027 : rappels de la veille déjà faits (clés), fournisseurs et bons de commande (gérant). */
  rappels: [] as string[],
  fournisseurs: fournisseursMaquette as Fournisseur[],
  commandesFournisseurs: commandesFournisseursMaquette() as CommandeFournisseur[],
  /** Migration 0028 : clôtures de caisse et objectifs des techniciens (gérant). */
  caisses: caissesMaquette() as Caisse[],
  objectifs: objectifsMaquette() as Objectif[],
  /** Migration 0029 : reprises (gérant), congés (équipe), points de fidélité par compte (gérant). */
  reprises: reprisesMaquette() as Reprise[],
  conges: congesMaquette() as Conge[],
  fidelite: { 'compte-demo': 1250 } as Record<string, number>,
  /** Migration 0030 : notes internes, inventaires, entreprises à facture mensuelle et leurs factures (gérant). */
  notes: notesMaquette() as NoteDossier[],
  inventaires: [] as Inventaire[],
  clientsMensuels: [{ telephone: '+221 77 892 14 55', entreprise: 'Pharmacie Océan Almadies', actif: true }] as ClientMensuel[],
  facturesMensuelles: [] as FactureMensuelle[],
  /** Migration 0031 : relances des impayés (gérant). */
  relancesImpayes: [] as RelanceImpaye[],
  /** Migration 0032 : liste d'attente des pièces et pièces récupérées sur les appareils. */
  attentesPieces: [
    { id: 'at1', piece: 'pc2', pieceNom: 'Écran Samsung A15', nom: 'Mame Diarra', telephone: '+221 76 220 41 90', note: 'Écran cassé, passe à l’atelier', par: 'Khady Fall', le: new Date(Date.now() - 5 * 24 * 3600e3).toISOString(), disponibleLe: new Date(Date.now() - 3600e3).toISOString() },
    { id: 'at2', piece: 'pc5', pieceNom: 'Pâte thermique', nom: 'Serigne Mbaye', telephone: '+221 70 455 12 08', note: '', par: 'Administration Hud Hud', le: new Date(Date.now() - 2 * 24 * 3600e3).toISOString() },
  ] as AttentePieceClient[],
  piecesRecuperees: [
    { id: 'rc1', code: 'HH-2026-0031', appareil: 'Ordinateur portable', nom: 'Barrette mémoire 8 Go', quantite: 1, note: 'Testée, fonctionne', par: 'Moussa Diop', role: 'technicien', le: new Date(Date.now() - 24 * 3600e3).toISOString(), statut: 'proposee' },
    { id: 'rc2', code: 'HH-2026-0031', appareil: 'Ordinateur portable', nom: 'Disque SSD 256 Go', quantite: 1, note: 'Données effacées', par: 'Moussa Diop', role: 'technicien', le: new Date(Date.now() - 24 * 3600e3).toISOString(), statut: 'proposee' },
  ] as PieceRecuperee[],
  /** Migration 0037 : propositions techniques des techniciens (sans prix), validées par le gérant. */
  propositionsDevis: [
    { id: 'pd1', code: 'HH-2026-0043', appareil: 'Ordinateur portable', par: 'Moussa Diop', constat: 'Carte mère oxydée près du connecteur de charge. Nettoyage et remplacement du connecteur nécessaires.', materiel: 'Connecteur de charge DC, pâte thermique', statut: 'attente', note: '', le: new Date(Date.now() - 3 * 3600e3).toISOString() },
  ] as PropositionDevis[],
  /** Migration 0038 : comptes clients qui ont déclaré une organisation ou des adresses. */
  comptesClients: [
    {
      telephone: '+221 77 892 14 55',
      nom: 'Awa Ndiaye',
      type_client: 'entreprise',
      organisations: [{ id: 'org1', nom: 'Pharmacie Océan Almadies', activite: 'Pharmacie' }],
      adresses: [
        { id: 'adr1', libelle: 'Pharmacie', zone: 'Almadies - Ngor', repere: 'Route des Almadies, face à la station', organisation: 'org1', principale: true },
        { id: 'adr2', libelle: 'Maison', zone: 'Ouakam', repere: 'Cité Avion, villa 14', organisation: null, principale: false },
      ],
    },
  ] as CompteClient[],
  /** Migration 0039 : contact direct des dossiers en cours (accord du client, autorisation du gérant). */
  contactsDirects: [] as ContactDirect[],
  /** Migration 0042 : prix proposés par la secrétaire, validés par le gérant. */
  propositionsPrix: [] as PropositionPrix[],
  contenu: contenuInitial,
  horaires: jours.map((jour) => ({ jour, actif: true, heures: jour === 'Sam' ? '09:30 - 15:00' : '08:30 - 18:30' })),
}

export type EtatConsole = typeof initial

/* ---------- Magasin ---------- */

const CLE = 'hudhud-console-v1'

/** Vrai site (Supabase réglé) : le compte de démonstration du prestataire n'existe pas. */
const enLigne = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)

function lire(): EtatConsole {
  try {
    const lu: EtatConsole = { ...initial, ...JSON.parse(localStorage.getItem(CLE) ?? '{}') }
    // Une ancienne session de démonstration (Moussa Diop, sans compte Google) est fermée sur le vrai site.
    return enLigne && lu.prestataireConnecte && !lu.prestataireGoogle ? { ...lu, prestataireConnecte: false } : lu
  } catch {
    return initial
  }
}

let etat = lire()
const abonnes = new Set<() => void>()

/** Comme pieces_attentes_disponibles et demandes_attentes_disponibles (0032) : pièce de retour, inscrits à prévenir. */
function attentesDisponibles(avant: EtatConsole, apres: EtatConsole): AttentePieceClient[] | undefined {
  const liste = apres.attentesPieces ?? []
  if (!liste.some((a) => !a.disponibleLe && !a.prevenuLe)) return undefined
  const maintenant = new Date().toISOString()
  let change = false
  const suite = liste.map((a) => {
    if (a.disponibleLe || a.prevenuLe) return a
    const p = a.piece && apres.pieces.find((x) => x.id === a.piece)
    const q = a.piece && avant.pieces.find((x) => x.id === a.piece)
    const d = a.code && apres.dossiers.find((x) => x.code === a.code)
    const revenue = p && p.quantite > 0 && p.quantite > (q ? q.quantite : 0)
    const arrivee = !a.piece && d && d.attentePiece?.arrivee
    if (!revenue && !arrivee) return a
    change = true
    return { ...a, disponibleLe: maintenant }
  })
  return change ? suite : undefined
}

export function ecrire(changement: Partial<EtatConsole>) {
  const avant = etat
  etat = { ...etat, ...changement }
  if (changement.pieces || changement.dossiers) {
    const attentes = attentesDisponibles(avant, etat)
    if (attentes) etat = { ...etat, attentesPieces: attentes }
  }
  try {
    localStorage.setItem(CLE, JSON.stringify(etat))
  } catch {
    // Stockage indisponible : les changements valent pour cette visite.
  }
  abonnes.forEach((f) => f())
}

export const etatConsole = () => etat

export const useConsole = () =>
  useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )

const deux = (n: number) => String(n).padStart(2, '0')

const horodatage = () => {
  const d = new Date()
  return `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()} ${deux(d.getHours())}:${deux(d.getMinutes())}:${deux(d.getSeconds())}`
}

export const heure = () => `${deux(new Date().getHours())} h ${deux(new Date().getMinutes())}`

const ADMIN = 'Administration Hud Hud'

export const journaliser = (action: string, cible: string, details: string, acteur = ADMIN) =>
  ecrire({ journal: [{ date: horodatage(), acteur, action, cible, details }, ...etat.journal] })

/** Change un dossier et garde la trace de l'action dans son historique. */
export type MoyenFrais = 'especes' | 'wave' | 'orange_money'
export const moyensFrais: Record<MoyenFrais, string> = { especes: 'Espèces', wave: 'Wave', orange_money: 'Orange Money' }

/** Appareil réparé à l'atelier (livraison ou dépôt), et non chez le client. */
export const aLAtelier = (d: Pick<DossierConsole, 'mode'>) => d.mode === 'livraison' || d.mode === 'depot'
export const remiseDe = (d: Pick<DossierConsole, 'mode'>) =>
  d.mode === 'livraison'
    ? 'À l’atelier · apporté par un livreur'
    : d.mode === 'depot'
      ? 'À l’atelier · déposé par le client'
      : 'Intervention sur place'

export function majDossier(code: string, changement: Partial<DossierConsole>, texte?: string, acteur = ADMIN) {
  ecrire({
    dossiers: etat.dossiers.map((d) =>
      d.code === code
        ? {
            ...d,
            // Comme le serveur (0023) : la garantie démarre quand le dossier passe « Terminée ».
            ...(changement.statut === 'terminee' &&
              d.statut !== 'terminee' &&
              !d.garantie &&
              !d.retourDe && { garantie: { debut: jourIso(0), mois: moisGarantie(d.service, etat.services) } }),
            ...changement,
            // Comme le serveur (0028) : un nouveau prix est un nouveau devis, la réponse précédente s'efface.
            ...(changement.tarif !== undefined && changement.tarif !== d.tarif && { reponseDevis: undefined }),
            // Comme le serveur (0037) : chaque nouveau prix de l'équipe est un envoi (15 jours), le brouillon s'efface. Le choix d'une option n'en est pas un.
            ...(changement.tarif !== undefined && changement.tarif !== d.tarif && !('devisChoix' in changement && changement.devisChoix) && { devisEnvoyeLe: new Date().toISOString(), devisBrouillon: undefined }),
            // Comme le serveur (0029) : un prix changé sans les lignes efface les lignes ; un nouveau statut repart à zéro.
            ...(changement.tarif !== undefined && changement.tarif !== d.tarif && !changement.lignes && { lignes: undefined }),
            ...(changement.statut && changement.statut !== d.statut && { statutLe: new Date().toISOString() }),
            ...(changement.statut === 'annulee' && !d.paiement && { fidelite: undefined }),
            historique: texte ? [...d.historique, { date: horodatage(), acteur, texte }] : d.historique,
          }
        : d,
    ),
  })
  if (texte) journaliser('MISE À JOUR INTERVENTION', code, texte, acteur)
}

/* ---------- Rendez-vous, parts, garanties (migration 0023) ---------- */

export { dateFr, souhaitFr, momentsSouhait, finGarantie, garantieActive, estDemain } from './dates'
export const aujourdhuiIso = () => jourIso(0)

/** Durée lue dans le texte du catalogue (« 3 mois », « 12 mois matériel & pose », « 1 an »), 3 mois à défaut. */
export function moisGarantie(service: string, services: Pick<Service, 'nom' | 'garantie'>[]) {
  const s =
    services.find((x) => x.nom === service) ??
    services.find((x) => (service.includes('Réseau') && /réseau/i.test(x.nom)) || (service.includes('Vidéo') && /caméra/i.test(x.nom)))
  const m = s?.garantie.match(/(\d+)\s*mois/i)
  if (m) return Math.min(Number(m[1]), 60)
  const a = s?.garantie.match(/(\d+)\s*an/i)
  return a ? Math.min(Number(a[1]) * 12, 60) : 3
}

/** Démonstration : part calculée comme le serveur, sur le prix payé moins les pièces (prix d'achat). */
export const partCalculee = (tarif: number, pourcent = 70, pieces = 0) => Math.round((Math.max(tarif - pieces, 0) * pourcent) / 100)

/** Démonstration : numéro du prochain reçu d'intervention. */
export function prochainRecu() {
  const annee = new Date().getFullYear()
  const n = etat.dossiers.filter((d) => d.recu?.startsWith(`REC-${annee}-`)).length + 1
  return `REC-${annee}-${String(n).padStart(4, '0')}`
}

export const majPrestataire = (id: string, changement: Partial<Prestataire>) =>
  ecrire({ prestataires: etat.prestataires.map((p) => (p.id === id ? { ...p, ...changement } : p)) })

export function deciderPrestataire(p: Prestataire, statut: StatutPrestataire, motif = '') {
  majPrestataire(p.id, {
    statut,
    dispo: statut === 'suspendu' || statut === 'refuse' ? 'indisponible' : 'disponible',
  })
  journaliser(
    'DÉCISION PRESTATAIRE',
    p.nom,
    `Nouveau statut : ${statutsPrestataire[statut].nom}.${motif ? ` Motif : ${motif}` : ''}`,
  )
}

export const envoyerMessage = (message: Message) => ecrire({ messages: [...etat.messages, message] })

export function affecter(d: DossierConsole, p: Prestataire, instructions: string, tarif?: number) {
  majDossier(
    d.code,
    { prestataire: p.id, statut: 'sollicite', enRoute: false, instructions: instructions || d.instructions, tarif: tarif ?? d.tarif },
    `Mission transmise au prestataire ${p.nom}.`,
  )
  envoyerMessage({
    prestataire: p.id,
    de: 'coordination',
    code: d.code,
    texte: `Bonjour ${p.nom.split(' ')[0]}, nouvelle mission affectée sur ${d.zone} (${d.code}). Merci de confirmer votre acceptation.`,
  })
}

export const estActive = (d: DossierConsole) => ['sollicite', 'acceptee', 'diagnostic', 'cours'].includes(d.statut)

/** Pertinence d'un prestataire : spécialité 38, zone couverte 20, disponibilité 42. */
export function pertinence(d: DossierConsole, p: Prestataire, dossiers: DossierConsole[]) {
  const exacte = p.services.includes(d.service)
  const couvre = p.zones.includes(d.zone)
  const score = (exacte ? 38 : 0) + (couvre ? 20 : 0) + (p.dispo === 'disponible' ? 42 : p.dispo === 'intervention' ? 22 : 0)
  const raisons = [
    exacte && 'Spécialité exacte',
    couvre && `Couvre ${d.zone}`,
    p.dispo === 'disponible' ? 'Disponible immédiatement' : disponibilites[p.dispo].nom,
  ].filter(Boolean)
  const charge = dossiers.filter((x) => x.prestataire === p.id && estActive(x)).length
  return { score, raisons: raisons.join(' · '), charge }
}

/** Zones proposées aux prestataires : celles du site, plus Grand Dakar (Figma). */
export const zonesPrestataire = [...zones.slice(0, 6), 'Grand Dakar', ...zones.slice(6)]

export const experience = (p: Prestataire) => (p.annees ? `${p.annees} ans d’expérience` : 'Expérience à préciser')

/** Copie locale de la candidature, pour la voir dans l'administration de démonstration. */
export function ajouterCandidat(c: { nom: string; telephone: string; competences: string[]; zones: string[]; appareils: string[] }) {
  const nouveau: Prestataire = {
    id: `c${Date.now()}`,
    nom: c.nom,
    photo: '',
    specialite: c.competences[0],
    services: c.competences,
    zone: c.zones[0],
    zones: c.zones,
    annees: 0,
    statut: 'attente',
    dispo: 'disponible',
    telephone: c.telephone,
    competences: c.competences.join(', '),
    appareils: `Appareils : ${c.appareils.join(', ')}`,
    justificatifs: 'Justificatifs à examiner avant validation.',
    terminees: 0,
    note: 0,
    volume: '0 FCFA',
  }
  ecrire({ prestataires: [...etat.prestataires, nouveau] })
  journaliser('NOUVELLE CANDIDATURE', c.nom, `Candidature déposée : ${nouveau.competences}.`, c.nom)
}

export const totalCommande = (c: CommandeConsole) => c.lignes.reduce((s, [, prix]) => s + prix, 0)

export const majCommande = (numero: string, changement: Partial<CommandeConsole>) =>
  ecrire({ commandes: etat.commandes.map((c) => (c.numero === numero ? { ...c, ...changement } : c)) })

/** Démonstration de la suppression définitive d'un prestataire (mêmes règles que la migration 0019). */
export function supprimerPrestataire(p: Prestataire) {
  const ouvertes = etat.dossiers.filter((d) => d.prestataire === p.id && !['terminee', 'annulee'].includes(d.statut))
  if (ouvertes.length)
    return `${p.nom} a encore une mission ouverte. Réaffectez-la ou annulez-la dans Supervision dossiers, puis recommencez.`
  const passes = etat.dossiers.filter((d) => d.prestataire === p.id).length
  ecrire({
    prestataires: etat.prestataires.filter((x) => x.id !== p.id),
    dossiers: etat.dossiers.map((d) => (d.prestataire === p.id ? { ...d, prestataire: undefined, ancienPrestataire: p.nom } : d)),
    messages: etat.messages.filter((m) => m.prestataire !== p.id),
  })
  journaliser(
    'PRESTATAIRE SUPPRIMÉ',
    p.nom,
    passes ? `Fiche supprimée définitivement. ${passes} dossier(s) passé(s) gardent son nom.` : 'Fiche supprimée définitivement.',
  )
  return ''
}
