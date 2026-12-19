import { contact } from '../../mise-en-page/contact'
import type { Demande } from './Devis'

/**
 * Lien WhatsApp avec la demande déjà écrite. Un lien ne peut pas transporter de fichier :
 * le client joint lui-même sa photo dans la conversation.
 */
export function lienDemande({ appareil, zone, numero, detail }: Demande) {
  if (!appareil) return contact.whatsappLien
  const lignes = [
    'Bonjour Hud Hud, je souhaite un devis.',
    '',
    `Appareil : ${appareil.nom}`,
    `Service : ${appareil.service}`,
    `Zone : ${zone}`,
    `Téléphone : ${numero}`,
    ...(detail.trim() ? [`Détail : ${detail.trim()}`] : []),
    `Estimation affichée : ${appareil.fourchette.join(' – ')} FCFA`,
    '',
    'Je joins la photo à ce message.',
  ]
  return `${contact.whatsappLien}?text=${encodeURIComponent(lignes.join('\n'))}`
}
