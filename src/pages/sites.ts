import type { Site } from '../components/CarteSite'

export const sites: Site[] = [
  {
    domaine: 'hudhud.sn',
    url: '/client',
    nom: 'Site Client',
    sousTitre: 'Site vitrine, boutique et portail client',
    description: 'Services, devis, boutique de matériel, suivi et factures.',
    action: 'Ouvrir le site client',
  },
  {
    domaine: 'prestataires.hudhud.sn',
    url: '/prestataire',
    nom: 'Site Prestataire',
    sousTitre: 'Application de travail des prestataires',
    description: 'Candidature, missions, disponibilités et messagerie.',
    action: 'Ouvrir le site prestataire',
  },
  {
    domaine: 'admin.hudhud.sn',
    url: '/admin',
    nom: 'Site Administration',
    sousTitre: 'Console d’administration',
    description: 'Supervision, affectation, catalogue, facturation et journal.',
    action: 'Ouvrir la console',
  },
]
