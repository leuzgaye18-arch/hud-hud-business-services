import {
  AirVent,
  Apple,
  Building,
  Cctv,
  CreditCard,
  House,
  Laptop,
  Lightbulb,
  Microwave,
  Monitor,
  Printer,
  Receipt,
  Refrigerator,
  ScanLine,
  ShieldCheck,
  Smartphone,
  Store,
  Tablet,
  Terminal,
  Video,
  WashingMachine,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import camera from '../../assets/devis/camera.jpg'
import domotique from '../../assets/devis/domotique.jpg'
import electromenager from '../../assets/devis/electromenager.jpg'
import imprimante from '../../assets/devis/imprimante.jpg'
import ordinateurPortable from '../../assets/devis/ordinateur-portable.jpg'
import reseau from '../../assets/devis/reseau.jpg'
import telephone from '../../assets/devis/telephone.jpg'
import maintenance from '../../assets/photos/maintenance-tpe.webp'
import { contact } from '../../mise-en-page/contact'
import { appareils } from './appareils'
import { souhaitFr, type Moment } from '../../donnees/dates'
import { PANNE_NETTOYAGE_CLIM, phraseDeplacement, phraseForfaitClim } from '../../donnees/deplacement'

/**
 * Demande de devis en 3 étapes :
 * 1. le service ;
 * 2. sur une seule page, le modèle (et pour l'ordinateur le format), les problèmes (facultatifs), puis la photo (obligatoire) ;
 * 3. la zone et le numéro.
 * Chaque service n'affiche que ses propres modèles et problèmes.
 */

export type Modele = { id: string; nom: string; detail: string; icone: LucideIcon }
export type Format = { id: string; nom: string; appareil: string }
/** modeles / formats : le problème ne concerne que ceux-là (ex. Face ID pour l'iPhone). Absent : tous. */
export type Panne = { id: string; nom: string; modeles?: string[]; formats?: string[] }

export type ServiceDevis = {
  id: string
  carte: string
  detail: string
  photo: string
  aPartirDe: string
  /** Nom tel qu'il suit « la photo de votre… ». */
  dansPhrase: string
  /** Appareil enregistré côté serveur. Pour l'ordinateur, c'est le format qui le désigne. */
  appareil?: string
  questionModele: string
  modeles: Modele[]
  questionFormat?: string
  formats?: Format[]
  questionPanne: string
  pannes: Panne[]
  /** Migration 0034 : modèles trop gros pour le livreur, technicien sur place choisi par défaut. */
  surPlacePour?: string[]
  /** Appareil qu'on peut apporter à l'atelier : le client choisit livreur, dépôt ou technicien sur place. */
  transportable?: boolean
  /** Migration 0033 : précision propre au service sous un mode (ex. électroménager : gros appareils sur place). */
  detailsModes?: Partial<Record<ModeRemise, string>>
}

export const services: ServiceDevis[] = [
  {
    id: 'ordinateur',
    transportable: true,
    carte: 'Ordinateur',
    detail: 'MacBook, PC Windows ou Linux, portable ou de bureau',
    photo: ordinateurPortable,
    aPartirDe: '14 000',
    dansPhrase: 'ordinateur',
    questionModele: 'Quel est votre ordinateur ?',
    modeles: [
      { id: 'macbook', nom: 'MacBook / Mac', detail: 'MacBook Air, MacBook Pro, iMac', icone: Apple },
      { id: 'windows', nom: 'Windows', detail: 'HP, Dell, Lenovo, Asus, Acer…', icone: Laptop },
      { id: 'linux', nom: 'Linux', detail: 'Ubuntu, Debian, Mint…', icone: Terminal },
    ],
    questionFormat: 'Portable ou de bureau ?',
    formats: [
      { id: 'portable', nom: 'Portable', appareil: 'ordinateur-portable' },
      { id: 'bureau', nom: 'De bureau', appareil: 'ordinateur-de-bureau' },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'ecran', nom: 'Écran cassé, noir ou avec des lignes' },
      { id: 'allumage', nom: 'Ne s’allume plus' },
      { id: 'batterie', nom: 'Batterie qui ne tient plus la charge', formats: ['portable'] },
      { id: 'charge', nom: 'Ne charge plus (chargeur ou connecteur)', formats: ['portable'] },
      { id: 'clavier', nom: 'Clavier ou pavé tactile', formats: ['portable'] },
      { id: 'charnieres', nom: 'Charnières ou coque cassées', formats: ['portable'] },
      { id: 'alimentation', nom: 'Alimentation ou coupures', formats: ['bureau'] },
      { id: 'lent', nom: 'Lent, plante ou surchauffe' },
      { id: 'systeme', nom: 'Virus ou système à réinstaller' },
      { id: 'liquide', nom: 'Liquide renversé dessus' },
      { id: 'evolution', nom: 'Passage au SSD ou ajout de mémoire' },
      { id: 'ports', nom: 'Wi-Fi, son ou ports USB' },
      { id: 'logiciels', nom: 'Installation de logiciels' },
      { id: 'donnees', nom: 'Récupération de données' },
    ],
  },
  {
    id: 'telephone-tablette',
    transportable: true,
    carte: 'Téléphone / Tablette',
    detail: 'iPhone, Android ou tablette : écran, batterie, charge',
    photo: telephone,
    aPartirDe: '10 000',
    dansPhrase: 'téléphone',
    appareil: 'telephone-tablette',
    questionModele: 'Quel est votre appareil ?',
    modeles: [
      { id: 'iphone', nom: 'iPhone', detail: 'Tous les modèles Apple', icone: Apple },
      { id: 'android', nom: 'Android', detail: 'Samsung, Tecno, Infinix, Xiaomi…', icone: Smartphone },
      { id: 'tablette', nom: 'Tablette', detail: 'iPad, Samsung Galaxy Tab…', icone: Tablet },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'ecran', nom: 'Écran cassé ou tactile qui ne répond plus' },
      { id: 'batterie', nom: 'Batterie : se décharge vite ou gonflée' },
      { id: 'dos', nom: 'Dos (vitre arrière) fissuré', modeles: ['iphone', 'android'] },
      { id: 'charge', nom: 'Ne charge plus (connecteur de charge)' },
      { id: 'allumage', nom: 'Ne s’allume plus' },
      { id: 'eau', nom: 'Tombé dans l’eau (oxydation)' },
      { id: 'camera', nom: 'Caméra floue ou qui ne fonctionne plus' },
      { id: 'son', nom: 'Son, micro ou haut-parleur' },
      { id: 'boutons', nom: 'Boutons (marche, volume)' },
      { id: 'faceid', nom: 'Face ID ou Touch ID', modeles: ['iphone'] },
      { id: 'empreinte', nom: 'Lecteur d’empreinte', modeles: ['android'] },
      { id: 'reseau', nom: 'Réseau, Wi-Fi ou Bluetooth' },
      { id: 'logiciel', nom: 'Lent, bloqué, mise à jour ou virus' },
      { id: 'donnees', nom: 'Récupération de photos et données' },
    ],
  },
  {
    id: 'reseau-wifi',
    carte: 'Réseau & Wi-Fi',
    detail: 'Routeur, câblage RJ45, couverture Wi-Fi',
    photo: reseau,
    aPartirDe: '25 000',
    dansPhrase: 'installation réseau',
    appareil: 'reseau-wifi',
    questionModele: 'Pour quel lieu ?',
    modeles: [
      { id: 'domicile', nom: 'Domicile', detail: 'Maison ou appartement', icone: House },
      { id: 'bureau', nom: 'Bureau / PME', detail: 'Plusieurs postes et utilisateurs', icone: Building },
      { id: 'commerce', nom: 'Commerce / hôtel', detail: 'Boutique, restaurant, Wi-Fi clients', icone: Store },
    ],
    questionPanne: 'Quel est votre besoin ?',
    pannes: [
      { id: 'internet', nom: 'Plus d’Internet' },
      { id: 'faible', nom: 'Wi-Fi faible ou zones sans signal' },
      { id: 'routeur', nom: 'Installer ou configurer un routeur' },
      { id: 'repeteur', nom: 'Répéteurs ou Wi-Fi maillé' },
      { id: 'cablage', nom: 'Câblage RJ45 et prises réseau' },
      { id: 'partage', nom: 'Partage d’imprimante ou de fichiers' },
      { id: 'invites', nom: 'Wi-Fi séparé pour les clients', modeles: ['bureau', 'commerce'] },
      { id: 'securite', nom: 'Sécuriser le réseau (mots de passe)' },
      { id: 'fibre', nom: 'Box fibre ou 4G de l’opérateur' },
    ],
  },
  {
    id: 'camera',
    carte: 'Caméras de surveillance',
    detail: 'Caméra IP, enregistreur, accès sur le téléphone',
    photo: camera,
    aPartirDe: '35 000',
    dansPhrase: 'installation (ou du lieu à équiper)',
    appareil: 'camera',
    questionModele: 'Quel type d’installation ?',
    modeles: [
      { id: 'ip', nom: 'Caméras Wi-Fi / IP', detail: 'Vues sur le téléphone', icone: Video },
      { id: 'kit', nom: 'Kit avec enregistreur', detail: 'DVR ou NVR, caméras filaires', icone: Cctv },
      { id: 'nouvelle', nom: 'Pas encore équipé', detail: 'Nouvelle installation', icone: ShieldCheck },
    ],
    questionPanne: 'Quel est votre besoin ?',
    pannes: [
      { id: 'installation', nom: 'Installer des caméras', modeles: ['nouvelle'] },
      { id: 'conseil', nom: 'Conseil : combien de caméras et où', modeles: ['nouvelle'] },
      { id: 'image', nom: 'Une caméra ne s’affiche plus', modeles: ['ip', 'kit'] },
      { id: 'mobile', nom: 'Plus d’accès sur le téléphone', modeles: ['ip', 'kit'] },
      { id: 'enregistrement', nom: 'N’enregistre plus ou disque plein', modeles: ['ip', 'kit'] },
      { id: 'nuit', nom: 'Image floue ou vision de nuit', modeles: ['ip', 'kit'] },
      { id: 'ajout', nom: 'Ajouter des caméras', modeles: ['ip', 'kit'] },
      { id: 'deplacement', nom: 'Déplacer des caméras', modeles: ['ip', 'kit'] },
      { id: 'motdepasse', nom: 'Mot de passe oublié', modeles: ['ip', 'kit'] },
    ],
  },
  {
    id: 'domotique-onduleur',
    carte: 'Domotique & sécurité',
    detail: 'Onduleur, alarme, contrôle d’accès, maison connectée',
    photo: domotique,
    aPartirDe: '30 000',
    dansPhrase: 'équipement',
    appareil: 'domotique-onduleur',
    questionModele: 'Quel équipement ?',
    modeles: [
      { id: 'onduleur', nom: 'Onduleur', detail: 'Protection contre les coupures', icone: Zap },
      { id: 'alarme', nom: 'Alarme / contrôle d’accès', detail: 'Alarme, badge, digicode', icone: ShieldCheck },
      { id: 'maison', nom: 'Maison connectée', detail: 'Prises, ampoules, interphone', icone: Lightbulb },
    ],
    questionPanne: 'Quel est votre besoin ?',
    pannes: [
      { id: 'onduleur-installation', nom: 'Installer un onduleur', modeles: ['onduleur'] },
      { id: 'onduleur-bip', nom: 'Bipe ou ne tient plus (batteries)', modeles: ['onduleur'] },
      { id: 'onduleur-allumage', nom: 'Ne s’allume plus', modeles: ['onduleur'] },
      { id: 'alarme-installation', nom: 'Installer une alarme', modeles: ['alarme'] },
      { id: 'alarme-declenche', nom: 'Se déclenche sans raison', modeles: ['alarme'] },
      { id: 'alarme-active', nom: 'Ne s’active plus', modeles: ['alarme'] },
      { id: 'acces', nom: 'Badge, digicode ou serrure électrique', modeles: ['alarme'] },
      { id: 'prises', nom: 'Prises ou ampoules connectées', modeles: ['maison'] },
      { id: 'interphone', nom: 'Interphone ou visiophone', modeles: ['maison'] },
      { id: 'application', nom: 'Application ou programmation', modeles: ['maison', 'alarme'] },
    ],
  },
  {
    id: 'maintenance-tpe',
    transportable: true,
    carte: 'Maintenance informatique & TPE',
    detail: 'Terminal de paiement, parc d’ordinateurs, imprimantes et caisse',
    photo: maintenance,
    aPartirDe: '15 000',
    dansPhrase: 'équipement',
    appareil: 'maintenance-tpe',
    questionModele: 'Quel équipement ?',
    modeles: [
      { id: 'tpe', nom: 'Terminal de paiement', detail: 'TPE fixe ou mobile', icone: CreditCard },
      { id: 'parc', nom: 'Parc d’ordinateurs', detail: 'Postes de bureau, serveur', icone: Monitor },
      { id: 'caisse', nom: 'Imprimantes / caisse', detail: 'Imprimante, caisse, douchette', icone: Printer },
    ],
    questionPanne: 'Quel est votre besoin ?',
    pannes: [
      { id: 'tpe-bloque', nom: 'Terminal bloqué ou en erreur', modeles: ['tpe'] },
      { id: 'tpe-connexion', nom: 'Ne se connecte plus (SIM, Wi-Fi, réseau)', modeles: ['tpe'] },
      { id: 'tpe-ticket', nom: 'N’imprime plus les tickets', modeles: ['tpe'] },
      { id: 'tpe-batterie', nom: 'Batterie ou chargeur', modeles: ['tpe'] },
      { id: 'preventive', nom: 'Visite préventive', modeles: ['parc', 'tpe'] },
      { id: 'postes', nom: 'Installation de nouveaux postes', modeles: ['parc'] },
      { id: 'mises-a-jour', nom: 'Mises à jour et antivirus', modeles: ['parc'] },
      { id: 'sauvegarde', nom: 'Sauvegarde des données', modeles: ['parc'] },
      { id: 'imprimante', nom: 'Imprimante en panne ou bourrage', modeles: ['caisse'] },
      { id: 'logiciel-caisse', nom: 'Logiciel de caisse', modeles: ['caisse'] },
      { id: 'peripheriques', nom: 'Tiroir-caisse ou douchette', modeles: ['caisse'] },
      { id: 'contrat', nom: 'Contrat d’entretien' },
    ],
  },
  // Migration 0033 : réparation d'imprimantes.
  {
    id: 'imprimante',
    transportable: true,
    carte: 'Imprimante',
    detail: 'Jet d’encre, laser, multifonction ou imprimante de tickets',
    photo: imprimante,
    aPartirDe: '10 000',
    dansPhrase: 'imprimante',
    appareil: 'imprimante',
    questionModele: 'Quelle imprimante ?',
    modeles: [
      { id: 'jet', nom: 'Jet d’encre / réservoir', detail: 'Epson EcoTank, HP, Canon…', icone: Printer },
      { id: 'laser', nom: 'Laser / multifonction', detail: 'HP LaserJet, Brother, Canon…', icone: ScanLine },
      { id: 'tickets', nom: 'Imprimante de tickets', detail: 'Caisse, TPE, étiquettes', icone: Receipt },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'imprime-plus', nom: 'N’imprime plus ou pages blanches' },
      { id: 'bourrage', nom: 'Bourrage ou n’attrape plus le papier' },
      { id: 'qualite', nom: 'Traces, bandes ou couleurs manquantes', modeles: ['jet', 'laser'] },
      { id: 'tete', nom: 'Tête d’impression bouchée', modeles: ['jet'] },
      { id: 'cartouche', nom: 'Cartouche ou réservoir non reconnu', modeles: ['jet'] },
      { id: 'toner', nom: 'Toner, tambour ou recharge', modeles: ['laser'] },
      { id: 'erreur', nom: 'Voyants qui clignotent ou message d’erreur' },
      { id: 'scanner', nom: 'Le scanner ou la copie ne marche plus', modeles: ['jet', 'laser'] },
      { id: 'wifi', nom: 'Wi-Fi, réseau ou installation sur l’ordinateur' },
      { id: 'tickets-pales', nom: 'Tickets pâles ou ne coupe plus', modeles: ['tickets'] },
      { id: 'allumage', nom: 'Ne s’allume plus' },
      { id: 'entretien', nom: 'Entretien et nettoyage complet' },
    ],
  },
  // Migration 0033 : réparation d'électroménagers.
  {
    id: 'electromenager',
    transportable: true,
    carte: 'Électroménager',
    detail: 'Réfrigérateur, lave-linge, climatiseur, micro-ondes…',
    photo: electromenager,
    aPartirDe: '15 000',
    dansPhrase: 'appareil',
    appareil: 'electromenager',
    surPlacePour: ['froid', 'lavage', 'clim'],
    detailsModes: {
      livraison: '2 500 FCFA · petits appareils (micro-ondes, mixeur…), retour offert',
      sur_place: 'Gros appareils (frigo, lave-linge, clim) · déplacement 5 000 FCFA',
    },
    questionModele: 'Quel appareil ?',
    modeles: [
      { id: 'froid', nom: 'Réfrigérateur / congélateur', detail: 'Frigo, congélateur, fontaine', icone: Refrigerator },
      { id: 'lavage', nom: 'Lave-linge / lave-vaisselle', detail: 'Machine à laver, sèche-linge', icone: WashingMachine },
      { id: 'clim', nom: 'Climatiseur / ventilateur', detail: 'Split, climatiseur mobile', icone: AirVent },
      { id: 'cuisine', nom: 'Cuisson & petit électroménager', detail: 'Four, micro-ondes, plaque, mixeur…', icone: Microwave },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'allumage', nom: 'Ne s’allume plus' },
      { id: 'froid', nom: 'Ne refroidit plus', modeles: ['froid', 'clim'] },
      { id: 'gaz', nom: 'Recharge de gaz', modeles: ['froid', 'clim'] },
      { id: 'chauffe', nom: 'Ne chauffe plus', modeles: ['cuisine', 'lavage'] },
      { id: 'fuite', nom: 'Fuite d’eau', modeles: ['froid', 'lavage', 'clim'] },
      { id: 'vidange', nom: 'Ne vidange ou n’essore plus', modeles: ['lavage'] },
      { id: 'tambour', nom: 'Tambour bloqué ou porte qui ne s’ouvre plus', modeles: ['lavage'] },
      { id: 'bruit', nom: 'Bruit anormal ou vibrations' },
      { id: 'joint', nom: 'Porte, joint ou poignée', modeles: ['froid', 'cuisine'] },
      { id: 'erreur', nom: 'Code d’erreur affiché' },
      { id: 'courant', nom: 'Fait sauter le courant' },
      { id: 'installation', nom: 'Installation ou déplacement', modeles: ['clim', 'lavage'] },
      { id: 'nettoyage_clim', nom: PANNE_NETTOYAGE_CLIM, modeles: ['clim'] },
      { id: 'entretien', nom: 'Entretien et nettoyage', modeles: ['froid'] },
    ],
  },
]

/** Ce que l'étape 2 et l'envoi lisent de la demande. */
type Choix = {
  service?: string
  modele?: string
  format?: string
  pannes: string[]
  autrePanne: string
  photo?: File
  detail: string
  mode?: ModeRemise
}

export const serviceDe = (id?: string) => services.find((s) => s.id === id)

/** Appareil enregistré côté serveur, une fois le format connu pour l'ordinateur. */
export function appareilDe(d: Pick<Choix, 'service' | 'format'>) {
  const s = serviceDe(d.service)
  const id = s?.formats ? s.formats.find((f) => f.id === d.format)?.appareil : s?.appareil
  return appareils.find((a) => a.id === id)
}

export const pannesPour = (service: string | undefined, modele: string | undefined, format: string | undefined) =>
  serviceDe(service)?.pannes.filter(
    (p) =>
      (!p.modeles || (modele !== undefined && p.modeles.includes(modele))) &&
      (!p.formats || (format !== undefined && p.formats.includes(format))),
  ) ?? []

/** Modèle choisi, et le format quand le service en demande un. */
export const modeleComplet = (d: Choix) => {
  const s = serviceDe(d.service)
  return Boolean(s && d.modele && (!s.formats || d.format))
}

/** Étape 2 terminée : modèle (et format) choisis, photo ajoutée. Les problèmes restent facultatifs. */
export const etape2Complete = (d: Choix) => modeleComplet(d) && Boolean(d.photo)

/** Libellés lisibles pour le récapitulatif, le message WhatsApp et la demande. */
export function libelles(d: Choix) {
  const s = serviceDe(d.service)
  const nomModele = s?.modeles.find((m) => m.id === d.modele)?.nom
  const nomFormat = s?.formats?.find((f) => f.id === d.format)?.nom
  const modele = nomModele && nomFormat ? `${nomModele} · ${nomFormat.toLowerCase()}` : nomModele
  const pannes = d.pannes.map((id) => s?.pannes.find((p) => p.id === id)?.nom).filter((n): n is string => Boolean(n))
  if (d.autrePanne.trim()) pannes.push(`Autre : ${d.autrePanne.trim()}`)
  return { service: s?.carte, modele, pannes }
}

export const SANS_PANNE = 'Problème à préciser par le technicien'

/** Migration 0034 : forfait de nettoyage de clim (déplacement compris), sinon frais de déplacement sur place. */
export function phraseFrais(d: Choix & { zone?: string }) {
  if (d.pannes.includes('nettoyage_clim')) return phraseForfaitClim
  return modeDe(d) === 'sur_place' ? phraseDeplacement(d.zone) : undefined
}

/**
 * Texte envoyé avec la demande (colonne detail, 1 000 caractères au plus) :
 * modèle et problèmes en tête, puis la précision libre du client.
 */
export function detailComplet(d: Choix) {
  const { modele, pannes } = libelles(d)
  const lignes = [
    ...(modele ? [`Modèle : ${modele}`] : []),
    `Panne : ${pannes.length ? pannes.join(' ; ') : SANS_PANNE}`,
    `Remise : ${modesRemise[modeDe(d)].court}`,
    ...(d.detail.trim() ? [d.detail.trim()] : []),
  ]
  return lignes.join('\n').slice(0, 1000)
}

/* ---------- Comment l'appareil arrive chez Hud Hud ---------- */

/** livraison : un livreur le récupère ; depot : le client l'apporte à l'atelier ; sur_place : le technicien se déplace. */
export type ModeRemise = 'livraison' | 'depot' | 'sur_place'

/** Récupération par livreur, payée par le client. Le retour à domicile est offert. */
export const FRAIS_RECUPERATION = '2 500 FCFA'
export const ATELIER = contact.adresse.split(',')[0]

export const modesRemise: Record<ModeRemise, { nom: string; detail: string; court: string }> = {
  livraison: {
    nom: 'Un livreur passe le récupérer',
    detail: `${FRAIS_RECUPERATION} · retour chez vous offert`,
    court: `Livreur (${FRAIS_RECUPERATION}, retour offert)`,
  },
  depot: { nom: 'Je le dépose à l’atelier', detail: `Gratuit · ${ATELIER}`, court: `Dépôt à l’atelier (${ATELIER})` },
  sur_place: { nom: 'Un technicien vient sur place', detail: 'Déplacement 5 000 FCFA · entreprises et gros appareils', court: 'Technicien sur place' },
}

/** Précision affichée sous un mode : celle du service si elle existe, sinon la générale. */
export const detailMode = (service: string | undefined, m: ModeRemise) => serviceDe(service)?.detailsModes?.[m] ?? modesRemise[m].detail

/** Modes proposés pour ce service : les installations se font toujours sur place. */
export const modesPour = (service?: string): ModeRemise[] =>
  serviceDe(service)?.transportable ? ['livraison', 'depot', 'sur_place'] : ['sur_place']

/** « demain le matin » : moment souhaité au devis, ou vide (rien choisi, ou dépôt à l'atelier). */
export function souhaitDe(d: Pick<Choix, 'service' | 'mode'> & { jour?: string; moment?: Moment }) {
  return d.jour && modeDe(d) !== 'depot' ? souhaitFr({ jour: d.jour, moment: d.moment }) : ''
}

/** Mode retenu : le choix du client s'il est possible, sinon le premier proposé (livreur, ou sur place). */
export function modeDe(d: Pick<Choix, 'service' | 'mode'> & { modele?: string; pannes?: string[] }): ModeRemise {
  const possibles = modesPour(d.service)
  // Migration 0034 : le nettoyage de clim se fait toujours chez le client.
  if (d.pannes?.includes('nettoyage_clim')) return 'sur_place'
  if (d.mode && possibles.includes(d.mode)) return d.mode
  // Gros appareil (frigo, lave-linge, clim) : technicien sur place proposé d'abord.
  return d.modele && serviceDe(d.service)?.surPlacePour?.includes(d.modele) ? 'sur_place' : possibles[0]
}
