// Migration 0039 : contact direct entre le client et le technicien.
// Il faut l'autorisation du gérant sur le dossier (motif, durée, note 0045) ET l'accord du client :
// pour cette mission sur son suivi, ou d'avance dans ses paramètres (sauf refus pour la mission).
// Le technicien ne voit alors le numéro que pendant la mission.
import { useLecture } from './equipements'
import { useMagasin } from './magasin'
import { appeler, compteOuvert } from '../serveur'

export type ParametresClient = { contact_direct: boolean; contact_direct_le: string | null }
/** Côté administration : état du contact direct d'un dossier en cours. */
export type ContactDirect = { code: string; accord: boolean; par: string | null; le: string | null; ouvert: boolean }

export function useMesParametres() {
  const { session } = useMagasin()
  const reel = Boolean(session?.google) && compteOuvert()
  return { reel, ...useLecture<ParametresClient>('compte', 'mes_parametres', reel) }
}

export const enregistrerContactDirect = (accord: boolean) => appeler<null>('compte', 'enregistrer_contact_direct', { p_accord: accord })


