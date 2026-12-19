import camera from '../../assets/devis/camera.jpg'
import domotique from '../../assets/devis/domotique.jpg'
import ordinateurBureau from '../../assets/devis/ordinateur-bureau.jpg'
import ordinateurPortable from '../../assets/devis/ordinateur-portable.jpg'
import reseau from '../../assets/devis/reseau.jpg'
import telephone from '../../assets/devis/telephone.jpg'

export type Appareil = {
  id: string
  photo: string
  carte: string
  nom: string
  /** Nom tel qu'il suit « l’image de votre… ». */
  dansPhrase: string
  detail: string
  aPartirDe: string
  service: string
  fourchette: [string, string]
}

export const appareils: Appareil[] = [
  {
    id: 'ordinateur-portable',
    photo: ordinateurPortable,
    carte: 'Ordinateur portable',
    nom: 'Ordinateur portable',
    dansPhrase: 'ordinateur portable',
    detail: 'Ordinateur portable, écran, batterie, disque SSD',
    aPartirDe: '15 000',
    service: 'Réparation informatique',
    fourchette: ['22 000', '30 000'],
  },
  {
    id: 'telephone-tablette',
    photo: telephone,
    carte: 'Téléphone / Tablette',
    nom: 'Téléphone / Tablette',
    dansPhrase: 'téléphone / tablette',
    detail: 'Écran cassé, batterie, connecteur de charge',
    aPartirDe: '10 000',
    service: 'Réparation de téléphones',
    fourchette: ['12 000', '18 000'],
  },
  {
    id: 'ordinateur-de-bureau',
    photo: ordinateurBureau,
    carte: 'Ordinateur de bureau / Serveur',
    nom: 'Ordinateur de bureau',
    dansPhrase: 'ordinateur de bureau',
    detail: 'Unité centrale, lenteur, poste de travail PME',
    aPartirDe: '12 000',
    service: 'Réparation informatique',
    fourchette: ['14 000', '20 000'],
  },
  {
    id: 'reseau-wifi',
    photo: reseau,
    carte: 'Réseau & Wi-Fi',
    nom: 'Réseau & Wi-Fi',
    dansPhrase: 'réseau & Wi-Fi',
    detail: 'Routeur, câblage RJ45, couverture Wi-Fi pro',
    aPartirDe: '25 000',
    service: 'Réseau et Wi-Fi',
    fourchette: ['27 000', '33 000'],
  },
  {
    id: 'camera',
    photo: camera,
    carte: 'Caméra de surveillance',
    nom: 'Caméra de surveillance',
    dansPhrase: 'caméra de surveillance',
    detail: 'Caméra IP, enregistreur NVR, accès mobile',
    aPartirDe: '35 000',
    service: 'Vidéosurveillance',
    fourchette: ['37 000', '43 000'],
  },
  {
    id: 'domotique-onduleur',
    photo: domotique,
    carte: 'Domotique & Onduleur',
    nom: 'Domotique & Onduleur',
    dansPhrase: 'domotique & onduleur',
    detail: 'Contrôle d’accès, alarme, onduleur anti-coupure',
    aPartirDe: '30 000',
    service: 'Domotique et sécurité',
    fourchette: ['32 000', '38 000'],
  },
]
