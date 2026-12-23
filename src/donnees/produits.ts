import elitebook from '../assets/boutique/elitebook.webp'
import kitVideo from '../assets/boutique/kit-video.webp'
import latitude from '../assets/boutique/latitude.webp'
import onduleur from '../assets/boutique/onduleur.webp'
import routeur from '../assets/boutique/routeur.webp'
import ssd from '../assets/boutique/ssd.webp'
import { catalogue } from './catalogue'

export type Produit = {
  id: string
  etat: 'Neuf' | 'Reconditionné'
  sousRubrique: string
  /** Nom complet dans le catalogue, nom court dans le panier et la commande. */
  nom: string
  nomCourt: string
  detail: string
  detailCourt: string
  garantie: string
  stock: number
  prix: number
  photos: string[]
  qualite?: string
  caracteristiques: [string, string][]
  /** Description longue de l'onglet « Description » ; paragraphes séparés par une ligne vide. */
  description?: string
}

/** Figma : « Client Boutiques » et « Client Fiche produit ». Sert de secours quand Supabase ne répond pas. */
const produitsDeSecours: Produit[] = [
  {
    id: 'dell-latitude-7420',
    sousRubrique: 'ordinateurs-portables',
    etat: 'Reconditionné',
    nom: 'Dell Latitude 7420 Reconditionné Qualité A',
    nomCourt: 'Dell Latitude 7420 Reconditionné',
    detail: 'Intel Core i7 11e gén · 16 Go RAM · 512 Go SSD NVMe · Écran 14" FHD',
    detailCourt: 'Intel Core i7 11e gén · 16 Go RAM · 512 Go SSD NVMe',
    garantie: '6 mois Hud Hud',
    stock: 7,
    prix: 265000,
    photos: [latitude, elitebook],
    qualite: 'Qualité A',
    caracteristiques: [
      ['Processeur', 'Intel Core i7 11e génération'],
      ['Mémoire', '16 Go RAM'],
      ['Stockage', '512 Go SSD NVMe'],
    ],
  },
  {
    id: 'kit-videosurveillance',
    sousRubrique: 'kits-videosurveillance',
    etat: 'Neuf',
    nom: 'Kit Vidéosurveillance IP 4 Caméras + NVR 2 To',
    nomCourt: 'Kit Vidéosurveillance IP 4 Caméras',
    detail: '4MP vision nocturne 30m · Accès mobile chiffré · Disque 2 To inclus',
    detailCourt: '4MP vision nocturne 30m · Disque 2 To inclus',
    garantie: '12 mois constructeur',
    stock: 5,
    prix: 185000,
    photos: [kitVideo],
    caracteristiques: [
      ['Caméras', '4 caméras IP 4MP'],
      ['Vision nocturne', '30 m'],
      ['Enregistreur', 'NVR, disque 2 To inclus'],
      ['Accès', 'Mobile, chiffré'],
    ],
  },
  {
    id: 'hp-elitebook-840',
    sousRubrique: 'ordinateurs-portables',
    etat: 'Reconditionné',
    nom: 'HP EliteBook 840 G8 Reconditionné Entreprise',
    nomCourt: 'HP EliteBook 840 G8 Reconditionné',
    detail: 'Intel Core i5 11e gén · 16 Go RAM · 256 Go SSD · Clavier rétroéclairé',
    detailCourt: 'Intel Core i5 11e gén · 16 Go RAM · 256 Go SSD',
    garantie: '6 mois Hud Hud',
    stock: 4,
    prix: 240000,
    photos: [elitebook],
    qualite: 'Entreprise',
    caracteristiques: [
      ['Processeur', 'Intel Core i5 11e génération'],
      ['Mémoire', '16 Go RAM'],
      ['Stockage', '256 Go SSD'],
      ['Clavier', 'Rétroéclairé'],
    ],
  },
  {
    id: 'routeur-wifi-6',
    sousRubrique: 'box-routeurs',
    etat: 'Neuf',
    nom: 'Routeur Wi-Fi 6 Entreprise Double Bande AX3000',
    nomCourt: 'Routeur Wi-Fi 6 Entreprise AX3000',
    detail: '4 ports Gigabit · VPN intégré · Couverture jusqu’à 180 m²',
    detailCourt: '4 ports Gigabit · VPN intégré',
    garantie: '12 mois',
    stock: 12,
    prix: 68000,
    photos: [routeur],
    caracteristiques: [
      ['Norme', 'Wi-Fi 6, double bande AX3000'],
      ['Ports', '4 ports Gigabit'],
      ['Sécurité', 'VPN intégré'],
      ['Couverture', 'Jusqu’à 180 m²'],
    ],
  },
  {
    id: 'onduleur-1200va',
    sousRubrique: 'accessoires-informatiques',
    etat: 'Neuf',
    nom: 'Onduleur interactif 1200VA anti-coupures',
    nomCourt: 'Onduleur interactif 1200VA',
    detail: 'Régulateur AVR intégré · 4 prises protégées · Autonomie 25 min PME',
    detailCourt: 'AVR intégré · 4 prises protégées',
    garantie: '12 mois',
    stock: 9,
    prix: 75000,
    photos: [onduleur],
    caracteristiques: [
      ['Puissance', '1200 VA'],
      ['Régulateur', 'AVR intégré'],
      ['Prises', '4 prises protégées'],
      ['Autonomie', '25 min'],
    ],
  },
  {
    id: 'ssd-nvme-512',
    sousRubrique: 'accessoires-informatiques',
    etat: 'Neuf',
    nom: 'Forfait mise à niveau SSD NVMe 512 Go + pose atelier',
    nomCourt: 'Forfait SSD NVMe 512 Go + pose',
    detail: 'Lecture 3500 Mo/s · Clonage système & sauvegarde inclus',
    detailCourt: 'Lecture 3500 Mo/s · Clonage inclus',
    garantie: '12 mois',
    stock: 15,
    prix: 42000,
    photos: [ssd],
    caracteristiques: [
      ['Capacité', '512 Go NVMe'],
      ['Lecture', '3500 Mo/s'],
      ['Inclus', 'Clonage système, sauvegarde et pose en atelier'],
    ],
  },
  {
    id: 'a-venir-telephones',
    etat: 'Neuf',
    sousRubrique: 'telephones',
    nom: 'Téléphones & accessoires — article à venir',
    nomCourt: 'Téléphones & accessoires — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-ordinateurs-bureau',
    etat: 'Neuf',
    sousRubrique: 'ordinateurs-bureau',
    nom: 'Ordinateurs de bureau — article à venir',
    nomCourt: 'Ordinateurs de bureau — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-petit-electromenager',
    etat: 'Neuf',
    sousRubrique: 'petit-electromenager',
    nom: 'Petit électroménager — article à venir',
    nomCourt: 'Petit électroménager — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-gros-electromenager',
    etat: 'Neuf',
    sousRubrique: 'gros-electromenager',
    nom: 'Gros électroménager — article à venir',
    nomCourt: 'Gros électroménager — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-accessoires-electromenager',
    etat: 'Neuf',
    sousRubrique: 'accessoires-electromenager',
    nom: 'Accessoires électroménager — article à venir',
    nomCourt: 'Accessoires électroménager — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-switches-cablage',
    etat: 'Neuf',
    sousRubrique: 'switches-cablage',
    nom: 'Switches, câblage & accessoires réseau — article à venir',
    nomCourt: 'Switches, câblage & accessoires réseau — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-alarmes',
    etat: 'Neuf',
    sousRubrique: 'alarmes',
    nom: "Alarmes, contrôle d'accès & accessoires sécurité — article à venir",
    nomCourt: "Alarmes, contrôle d'accès & accessoires sécurité — à venir",
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-ampoules-prises',
    etat: 'Neuf',
    sousRubrique: 'ampoules-prises',
    nom: 'Ampoules & prises connectées — article à venir',
    nomCourt: 'Ampoules & prises connectées — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-thermostats-capteurs',
    etat: 'Neuf',
    sousRubrique: 'thermostats-capteurs',
    nom: 'Thermostats & capteurs — article à venir',
    nomCourt: 'Thermostats & capteurs — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-assistants-vocaux',
    etat: 'Neuf',
    sousRubrique: 'assistants-vocaux',
    nom: 'Assistants vocaux — article à venir',
    nomCourt: 'Assistants vocaux — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
  {
    id: 'a-venir-accessoires-domotique',
    etat: 'Neuf',
    sousRubrique: 'accessoires-domotique',
    nom: 'Accessoires domotique — article à venir',
    nomCourt: 'Accessoires domotique — à venir',
    detail: 'Fiche à compléter',
    detailCourt: 'Fiche à compléter',
    garantie: 'À définir',
    stock: 0,
    prix: 0,
    photos: [],
    caracteristiques: [],
  },
]

/** Les emplacements « à venir » disparaissent des sous-rubriques qui ont désormais des matériels. */
const remplies = new Set(catalogue.map((p) => p.sousRubrique))
const listeDeSecours = [
  ...produitsDeSecours.filter((p) => !p.id.startsWith('a-venir-')),
  ...catalogue,
  ...produitsDeSecours.filter((p) => p.id.startsWith('a-venir-') && !remplies.has(p.sousRubrique)),
]

export const trouverProduit = (id: string) => produits.find((p) => p.id === id)

/** Matériels affichés : ceux de Supabase une fois chargés (voir chargerBoutique), sinon la liste de secours. */
export let produits: Produit[] = listeDeSecours

export const remplacerProduits = (liste: Produit[]) => {
  produits = liste
}

/** Photos du code, pour les matériels d'origine tant qu'aucune photo n'est ajoutée dans l'administration. */
export const photosDeSecours: Record<string, string[]> = Object.fromEntries(produitsDeSecours.map((p) => [p.id, p.photos]))
