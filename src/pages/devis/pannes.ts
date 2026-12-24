import {
  Apple,
  Building,
  Cctv,
  Cpu,
  House,
  Laptop,
  Lightbulb,
  Monitor,
  Server,
  ShieldCheck,
  Smartphone,
  Store,
  Tablet,
  Video,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * Étape « Modèle et panne » de la demande de devis : pour chaque type d'appareil,
 * les modèles possibles puis les pannes (ou besoins) courants. Le client peut cocher plusieurs pannes,
 * ou décrire un autre problème. La fourchette de prix reste celle du type d'appareil.
 */

export type Modele = { id: string; nom: string; detail: string; icone: LucideIcon }
/** modeles : la panne ne concerne que ces modèles (ex. Face ID pour l'iPhone). Absent : tous. */
export type Panne = { id: string; nom: string; modeles?: string[] }

export type Diagnostic = {
  questionModele: string
  modeles: Modele[]
  questionPanne: string
  pannes: Panne[]
}

export const diagnostics: Record<string, Diagnostic> = {
  'telephone-tablette': {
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
  'ordinateur-portable': {
    questionModele: 'Quel est votre ordinateur portable ?',
    modeles: [
      { id: 'windows', nom: 'PC Windows', detail: 'HP, Dell, Lenovo, Asus, Acer…', icone: Laptop },
      { id: 'macbook', nom: 'MacBook', detail: 'MacBook Air, MacBook Pro', icone: Apple },
      { id: 'gamer', nom: 'PC portable gamer', detail: 'Asus ROG, MSI, Legion…', icone: Cpu },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'ecran', nom: 'Écran cassé, noir ou avec des lignes' },
      { id: 'batterie', nom: 'Batterie qui ne tient plus la charge' },
      { id: 'charge', nom: 'Ne charge plus (chargeur ou connecteur)' },
      { id: 'allumage', nom: 'Ne s’allume plus' },
      { id: 'clavier', nom: 'Clavier ou pavé tactile' },
      { id: 'lent', nom: 'Lent, surchauffe ou ventilateur bruyant' },
      { id: 'systeme', nom: 'Virus, Windows ou macOS à réinstaller' },
      { id: 'liquide', nom: 'Liquide renversé dessus' },
      { id: 'charnieres', nom: 'Charnières ou coque cassées' },
      { id: 'ssd', nom: 'Passage au SSD ou ajout de mémoire' },
      { id: 'ports', nom: 'Wi-Fi, son ou ports USB' },
      { id: 'donnees', nom: 'Récupération de données' },
    ],
  },
  'ordinateur-de-bureau': {
    questionModele: 'Quel est votre poste ?',
    modeles: [
      { id: 'tour', nom: 'PC tour', detail: 'Unité centrale avec écran séparé', icone: Monitor },
      { id: 'tout-en-un', nom: 'Tout-en-un', detail: 'iMac, HP All-in-One…', icone: Monitor },
      { id: 'serveur', nom: 'Serveur ou parc PME', detail: 'Serveur, plusieurs postes', icone: Server },
    ],
    questionPanne: 'Quel est le problème ?',
    pannes: [
      { id: 'demarrage', nom: 'Ne démarre plus' },
      { id: 'affichage', nom: 'Pas d’affichage à l’écran' },
      { id: 'lent', nom: 'Lent, plante ou écran bleu' },
      { id: 'bruit', nom: 'Surchauffe ou bruit anormal' },
      { id: 'systeme', nom: 'Virus ou système à réinstaller' },
      { id: 'alimentation', nom: 'Alimentation ou coupures' },
      { id: 'evolution', nom: 'Ajout de mémoire, SSD ou carte graphique' },
      { id: 'logiciels', nom: 'Installation de logiciels' },
      { id: 'sauvegarde', nom: 'Sauvegarde automatique des données', modeles: ['serveur'] },
      { id: 'postes', nom: 'Installation de nouveaux postes', modeles: ['serveur'] },
      { id: 'donnees', nom: 'Récupération de données' },
    ],
  },
  'reseau-wifi': {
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
  camera: {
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
  'domotique-onduleur': {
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
}

export const diagnosticDe = (appareil?: string) => (appareil ? diagnostics[appareil] : undefined)

export const pannesPour = (appareil: string | undefined, modele: string | undefined) =>
  diagnosticDe(appareil)?.pannes.filter((p) => !p.modeles || (modele && p.modeles.includes(modele))) ?? []

/** « iPhone » et « Écran cassé…, Batterie… » pour le récapitulatif, le message et la demande. */
export function libellesDiagnostic(appareil: string | undefined, modele?: string, pannes: string[] = [], autre = '') {
  const d = diagnosticDe(appareil)
  const nomModele = d?.modeles.find((m) => m.id === modele)?.nom
  const noms = pannes.map((id) => d?.pannes.find((p) => p.id === id)?.nom).filter((n): n is string => Boolean(n))
  if (autre.trim()) noms.push(`Autre : ${autre.trim()}`)
  return { modele: nomModele, pannes: noms }
}

type Choix = { appareil?: { id: string }; modele?: string; pannes: string[]; autrePanne: string; detail: string }

/** Modèle choisi, et au moins une panne cochée ou décrite. */
export const diagnosticComplet = (d: Choix) =>
  !diagnosticDe(d.appareil?.id) || (Boolean(d.modele) && (d.pannes.length > 0 || d.autrePanne.trim().length > 0))

/**
 * Texte envoyé avec la demande (colonne detail, 1 000 caractères au plus) :
 * modèle et pannes en tête, puis la précision libre du client.
 */
export function detailComplet(d: Choix) {
  const { modele, pannes } = libellesDiagnostic(d.appareil?.id, d.modele, d.pannes, d.autrePanne)
  const lignes = [
    ...(modele ? [`Modèle : ${modele}`] : []),
    ...(pannes.length ? [`Panne : ${pannes.join(' ; ')}`] : []),
    ...(d.detail.trim() ? [d.detail.trim()] : []),
  ]
  return lignes.join('\n').slice(0, 1000)
}
