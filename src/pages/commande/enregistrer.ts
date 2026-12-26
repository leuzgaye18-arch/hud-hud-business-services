import { passerCommande, type Livraison, type Moyen } from '../../donnees/magasin'
import type { ApercuCode } from '../../donnees/promo'
import { creerCommandeServeur, serveurActif } from '../../serveur'

/** Seul le paiement à la remise est réel : Orange Money et Wave ne sont pas encore branchés. */
export const transmise = (moyen: Moyen) => serveurActif && moyen === 'remise'

/**
 * Enregistre la commande. Un paiement mobile simulé reste dans ce navigateur :
 * l'envoyer ferait croire à Hud Hud qu'une commande est payée et retirerait le stock.
 */
export async function enregistrerCommande(
  moyen: Moyen,
  livraison: Livraison,
  panier: { id: string; qte: number }[],
  reference?: string,
  code?: ApercuCode,
) {
  if (!transmise(moyen)) return passerCommande(moyen, reference)
  return passerCommande(moyen, undefined, await creerCommandeServeur(livraison, moyen, panier, code?.code))
}
