import type { Site } from '../components/CarteSite'

export const sites: Site[] = [
  {
    url: '/client',
    nom: 'Site Client',
    sousTitre: 'Site vitrine, boutique et portail client',
    description: 'Services, devis, boutique de matériel, suivi et factures.',
    action: 'Ouvrir le site client',
  },
  {
    url: '/prestataire',
    nom: 'Site Prestataire',
    sousTitre: 'Application de travail des prestataires',
    description: 'Candidature, missions, disponibilités et messagerie.',
    action: 'Ouvrir le site prestataire',
  },
]
