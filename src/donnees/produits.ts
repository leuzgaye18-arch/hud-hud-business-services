import elitebook from '../assets/boutique/elitebook.webp'
import kitVideo from '../assets/boutique/kit-video.webp'
import latitude from '../assets/boutique/latitude.webp'
import onduleur from '../assets/boutique/onduleur.webp'
import routeur from '../assets/boutique/routeur.webp'
import ssd from '../assets/boutique/ssd.webp'

export type Produit = {
  id: string
  etat: 'Neuf' | 'Reconditionné'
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
}

/** Figma : « Client Matériel » et « Client Fiche produit ». */
export const produits: Produit[] = [
  {
    id: 'dell-latitude-7420',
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
]

export const trouverProduit = (id: string) => produits.find((p) => p.id === id)
