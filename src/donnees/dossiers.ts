import cameras from '../assets/suivi/cameras.webp'
import type { Ton } from '../components/ui'
import type { OptionDevis, PointControle } from './restitution'

export type Dossier = {
  code: string
  statut: 'attente' | 'cours' | 'termine'
  badge: string
  /** Couleur du badge (statuts.ts). Absente : d'après le statut. */
  ton?: Ton
  /** Dossier annulé : plus d'étapes à venir. */
  annule?: boolean
  /** Migration 0041 : installation d'une commande de la boutique (numéro de la commande). */
  commande?: string
  lieu: string
  objet: string
  devis: string
  confirme?: string
  /** Dernière étape validée, de 1 à 4. */
  etape: 1 | 2 | 3 | 4
  resume: string
  journal: { date: string; etape: number; texte: string; photo?: string }[]
  rapport?: [string, string][]
  avis?: string
  /** Comment l'appareil arrive chez Hud Hud. Absent : technicien sur place. */
  mode?: 'livraison' | 'depot' | 'sur_place'
  /** Migration 0022 : reçu, une fois la réparation encaissée par l'équipe. */
  recu?: RecuDossier
  /** Migration 0023 : rendez-vous fixé par l'équipe (date ISO). */
  rdv?: string
  /** Garantie : dernier jour couvert (AAAA-MM-JJ), durée, encore valable aujourd'hui ou non. */
  garantie?: { jusquAu: string; mois: number; active: boolean }
  /** Ce dossier est lui-même un retour sous garantie. */
  retourGarantie?: boolean
  /** Code du retour sous garantie déjà ouvert sur ce dossier. */
  retourOuvert?: string
  /** Migration 0026 : code promo ou de parrainage et avoir déduits du montant confirmé. */
  remise?: RemiseDossier
  /** Migration 0027 : bon d'intervention signé par le client (date, nom), ou non signé. Jamais l'image. */
  signature?: SignatureDossier
  /** Migration 0028 : devis à accepter ou refuser en ligne (prix confirmé par l'équipe). */
  reponseDevis?: ReponseDevis
  /** Migration 0037 : 15 jours pour répondre ; ensuite le devis expire et ne peut plus être accepté. */
  devisValableJusqu?: string
  devisExpire?: boolean
  /** Migration 0029 : détail du prix confirmé (main-d'œuvre, pièces, déplacement). */
  lignes?: LigneDevis[]
  /** Migration 0030 : acompte demandé (sans date) ou reçu, fiche de dépôt (sans remarques internes), attente de pièce (sans la note). */
  acompte?: { montant: number; le?: string; moyen?: MoyenRecu }
  depot?: { le: string; etat: string; accessoires: string[] }
  attentePiece?: { depuis: string; arrivee?: string }
  /** Migration 0031 : options du devis (le client en choisit une), contrôle avant restitution, bon de restitution (sans l'image ni la raison). */
  devisOptions?: OptionDevis[]
  devisChoix?: number
  controle?: PointControle[]
  restitution?: { le: string; nom?: string | null; refus: boolean; accessoires: string[] }
  /** Migration 0032 : frais de diagnostic (dus seulement si le client refuse le devis) et inscription à la liste d'attente. */
  diagnostic?: { montant: number; du: boolean; regleLe?: string; offert: boolean }
  listeAttente?: { le: string; prevenu: boolean }
}

export type ReponseDevis = { montant: number; reponse: 'acceptee' | 'refusee' | null; le: string | null; rappel: boolean; lignes?: LigneDevis[] }

/** Migration 0029 : une ligne du devis détaillé. Le prix d'achat des pièces n'y figure jamais. */
export type TypeLigne = 'main_oeuvre' | 'piece' | 'deplacement' | 'autre'
export type LigneDevis = { type: TypeLigne; libelle: string; montant: number }
export const typesLigne: Record<TypeLigne, string> = {
  main_oeuvre: 'Main-d’œuvre',
  piece: 'Pièce',
  deplacement: 'Déplacement',
  autre: 'Autre',
}
export const totalLignes = (l: LigneDevis[]) => l.reduce((s, x) => s + x.montant, 0)

export type SignatureDossier = { le: string | null; nom: string | null; refus: boolean }

/** « Signé par Aïda Sow le mardi 3 novembre, 16 h 40 » ou « Non signé (client absent) ». */
export const phraseSignature = (s: SignatureDossier, date: (iso: string) => string) =>
  s.le ? `Signé${s.nom ? ` par ${s.nom}` : ''} le ${date(s.le)}` : 'Non signé : client absent ou refus de signer'

export type RemiseDossier = {
  code: string | null
  type: 'montant' | 'pourcent' | null
  valeur: number | null
  parrainage: boolean
  /** Avoir de parrainage (2 000 FCFA) gagné par le client et posé sur ce dossier. */
  avoir: number
  /** Migration 0029 : points de fidélité déduits (1 point = 1 FCFA). */
  fidelite?: number
  /** Total déduit, une fois le montant confirmé. */
  montant: number
}

/** « Code BIENVENUE · avoir de parrainage » : ce qui a été déduit, en clair. */
export function libelleRemise(r: RemiseDossier) {
  const morceaux = [
    r.code && (r.parrainage ? `Parrainage ${r.code}` : `Code ${r.code}${r.type === 'pourcent' ? ` (${r.valeur} %)` : ''}`),
    r.avoir > 0 && 'Avoir de parrainage',
    (r.fidelite ?? 0) > 0 && 'Points de fidélité',
  ].filter(Boolean)
  return morceaux.join(' + ')
}

export type MoyenRecu = 'especes' | 'wave' | 'orange_money'
export type RecuDossier = {
  numero: string
  le: string
  moyen: MoyenRecu
  montant: number
  fraisLivraison?: { montant: number; moyen: MoyenRecu; le: string }
}
export const moyensRecu: Record<MoyenRecu, string> = { especes: 'Espèces', wave: 'Wave', orange_money: 'Orange Money' }

const recue = {
  statut: 'attente' as const,
  objet: 'Réparation informatique · Ordinateur portable',
  devis: '22 000 – 30 000 FCFA',
  etape: 1 as const,
  resume: 'Plateau · Estimation 22 000 FCFA – 30 000 FCFA',
  journal: [
    {
      date: 'À réception de la demande',
      etape: 1,
      texte: 'Demande reçue par Hud Hud. Analyse et prise de contact à venir.',
    },
  ],
}

/** Dossiers de démonstration de la maquette « Suivi et avis ». */
export const dossiers: Dossier[] = [
  {
    code: 'HH-2026-0044',
    statut: 'cours',
    badge: 'Diagnostic en cours',
    lieu: 'Médina · Dépôt à l’atelier',
    objet: 'Réparation téléphone · Smartphone',
    devis: '25 000 FCFA – 80 000 FCFA',
    confirme: '32 000 FCFA',
    mode: 'depot',
    reponseDevis: { montant: 32000, reponse: null, le: null, rappel: false },
    // Migration 0037 : devis envoyé il y a 2 jours, valable 15 jours.
    devisValableJusqu: new Date(Date.now() + 13 * 24 * 3600e3).toISOString(),
    devisOptions: [
      { libelle: 'Écran compatible', montant: 32000 },
      { libelle: 'Écran d’origine', montant: 58000 },
      { libelle: 'Écran d’origine + batterie neuve', montant: 74000 },
    ],
    depot: { le: '2026-12-24T11:05:00Z', etat: 'Écran cassé, tactile ne répond plus, s’allume.', accessoires: ['Coque'] },
    diagnostic: { montant: 2000, du: false, offert: false },
    etape: 2,
    resume: 'Médina · 3 options de devis à choisir',
    journal: [
      { date: '24/12/2026 11:05:00', etape: 1, texte: 'Smartphone déposé à l’atelier : fiche de dépôt remise au client.' },
      { date: '26/12/2026 15:20:00', etape: 2, texte: 'Diagnostic terminé : 3 options de réparation proposées, à choisir ci-dessous.' },
    ],
  },
  {
    code: 'HH-2026-0043',
    statut: 'cours',
    badge: 'Diagnostic en cours',
    lieu: 'Parcelles Assainies · Dépôt à l’atelier',
    objet: 'Réparation informatique · Ordinateur portable',
    devis: '60 000 FCFA – 95 000 FCFA',
    confirme: '85 000 FCFA',
    mode: 'depot',
    reponseDevis: { montant: 85000, reponse: 'acceptee', le: '2026-12-21T10:15:00Z', rappel: false },
    lignes: [{ type: 'piece', libelle: 'Écran 15,6 pouces', montant: 62000 }, { type: 'main_oeuvre', libelle: 'Remplacement de l’écran et tests', montant: 23000 }],
    acompte: { montant: 25500 },
    depot: { le: '2026-12-20T16:40:00Z', etat: 'Écran fissuré en bas à gauche, coque rayée, s’allume.', accessoires: ['Chargeur', 'Housse ou sacoche'] },
    diagnostic: { montant: 5000, du: false, offert: false },
    attentePiece: { depuis: '2026-12-22T09:00:00Z' },
    etape: 2,
    resume: 'Parcelles Assainies · Montant confirmé 85 000 FCFA',
    journal: [
      { date: '20/12/2026 16:40:00', etape: 1, texte: 'Ordinateur déposé à l’atelier : fiche de dépôt remise au client.' },
      { date: '21/12/2026 09:30:00', etape: 2, texte: 'Diagnostic : écran à remplacer. Devis envoyé au client.' },
    ],
  },
  { ...recue, code: 'HH-2026-0042', badge: 'Demande reçue', lieu: 'Plateau · Créneau à confirmer' },
  { ...recue, code: 'HH-2026-0041', badge: 'Recherche d’un technicien', lieu: 'Plateau · Créneau à confirmer' },
  {
    code: 'HH-2026-0040',
    statut: 'cours',
    badge: 'Intervention en cours',
    lieu: 'Almadies - Ngor · Créneau : Demain · 10h – 12h',
    objet: 'Caméras de surveillance · Caméra IP / NVR',
    devis: '37 000 FCFA – 50 000 FCFA',
    confirme: '45 000 FCFA',
    reponseDevis: { montant: 45000, reponse: null, le: null, rappel: false },
    lignes: [{ type: 'main_oeuvre', libelle: 'Pose et paramétrage', montant: 12500 }, { type: 'piece', libelle: 'Caméra IP extérieure', montant: 22500 }, { type: 'piece', libelle: 'Câbles et fixations', montant: 5000 }, { type: 'deplacement', libelle: 'Déplacement Almadies', montant: 5000 }],
    remise: { code: 'BIENVENUE', type: 'montant', valeur: 3000, parrainage: false, avoir: 0, montant: 3000 },
    etape: 3,
    resume: 'Almadies - Ngor · Montant confirmé 45 000 FCFA',
    journal: [
      { date: '01/12/2026 09:30:00', etape: 1, texte: 'Demande d’installation vidéosurveillance reçue par Hud Hud.' },
      {
        date: '01/12/2026 11:00:00',
        etape: 2,
        texte: 'Repérage technique sur site validé : passage des gaines et vérification NVR effectués.',
      },
      {
        date: '02/12/2026 09:40:00',
        etape: 3,
        texte: 'Pose des caméras et paramétrage du flux sécurisé en cours.',
        photo: cameras,
      },
    ],
  },
  {
    // Migration 0037 : devis resté sans réponse plus de 15 jours.
    code: 'HH-2026-0039',
    statut: 'attente',
    badge: 'Technicien affecté',
    lieu: 'Mermoz - Sacré-Cœur · Créneau à confirmer',
    objet: 'Réparation informatique · Ordinateur portable',
    devis: '17 000 FCFA – 23 000 FCFA',
    confirme: '20 000 FCFA',
    reponseDevis: { montant: 20000, reponse: null, le: null, rappel: false },
    devisValableJusqu: new Date(Date.now() - 2 * 24 * 3600e3).toISOString(),
    devisExpire: true,
    etape: 2,
    resume: 'Mermoz - Sacré-Cœur · Devis expiré',
    journal: [{ date: '10/12/2026 10:00:00', etape: 1, texte: 'Demande reçue : ordinateur lent et bruyant.' }],
  },
  {
    code: 'HH-2026-0036',
    statut: 'termine',
    badge: 'Terminée',
    lieu: 'Plateau · Créneau : Après-midi · 15h – 17h',
    objet: 'Réparation de téléphones · Téléphone',
    devis: '11 000 FCFA – 16 000 FCFA',
    confirme: '28 000 FCFA',
    etape: 4,
    resume: 'Plateau · Estimation 11 000 FCFA – 16 000 FCFA',
    journal: [
      { date: '26/11/2026 10:00:00', etape: 1, texte: 'Dossier créé et pris en charge par Hud Hud.' },
      {
        date: '26/11/2026 14:20:00',
        etape: 2,
        texte: 'Diagnostic confirmé : dalle tactile endommagée, carte mère intacte.',
      },
      {
        date: '27/11/2026 11:30:00',
        etape: 3,
        texte: 'Remplacement de l’écran complet par une pièce d’origine et tests capteurs.',
      },
      { date: '27/11/2026 16:45:00', etape: 4, texte: 'Intervention terminée et validée. Garantie 3 mois activée.' },
    ],
    rapport: [
      ['Diagnostic', 'Châssis légèrement redressé, dalle OLED fissurée, batterie à 91% de capacité.'],
      [
        'Opérations effectuées',
        'Remplacement bloc écran complet, pose joint d’étanchéité neuf, réglage reconnaissance faciale et luminosité.',
      ],
      ['Pièces utilisées', 'Bloc écran OLED certifié + kit adhésif châssis'],
      ['Recommandations', 'Poser un verre trempé et éviter l’exposition directe à l’humidité.'],
    ],
    avis: '« Suivi clair étape par étape sans avoir à appeler qui que ce soit. Très professionnel. »',
    recu: { numero: 'REC-2026-0001', le: '2026-11-27T16:50:00', moyen: 'wave', montant: 28000 },
    signature: { le: '2026-11-27T16:45:00', nom: 'Awa Mbaye', refus: false },
    garantie: { jusquAu: '2027-02-27', mois: 3, active: true },
  },
]
