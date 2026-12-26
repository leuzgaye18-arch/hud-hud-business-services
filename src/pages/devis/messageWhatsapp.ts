import { contact } from '../../mise-en-page/contact'
import type { Demande } from './Devis'
import { appareilDe, libelles, modeDe, modesRemise, SANS_PANNE, souhaitDe } from './services'

/**
 * Lien WhatsApp avec la demande déjà écrite. Un lien ne peut pas transporter de fichier :
 * le client joint lui-même sa photo dans la conversation.
 */
export function lienDemande(demande: Demande) {
  const appareil = appareilDe(demande)
  if (!appareil) return contact.whatsappLien
  const { service, modele, pannes } = libelles(demande)
  const lignes = [
    'Bonjour Hud Hud, je souhaite un devis.',
    '',
    `Service : ${service}`,
    ...(modele ? [`Modèle : ${modele}`] : []),
    `Problème : ${pannes.length ? pannes.join(' ; ') : SANS_PANNE}`,
    `Remise : ${modesRemise[modeDe(demande)].court}`,
    ...(souhaitDe(demande) ? [`Moment souhaité : ${souhaitDe(demande)}`] : []),
    `Zone : ${demande.zone}`,
    `Téléphone : ${demande.numero}`,
    ...(demande.detail.trim() ? [`Détail : ${demande.detail.trim()}`] : []),
    ...(demande.codePromo ? [`Code promo : ${demande.codePromo.code}`] : []),
    `Estimation affichée : ${appareil.fourchette.join(' – ')} FCFA`,
    '',
    'Je joins la photo de la panne à ce message.',
  ]
  return `${contact.whatsappLien}?text=${encodeURIComponent(lignes.join('\n'))}`
}
