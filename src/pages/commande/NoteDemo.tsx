import { Encart } from '../../components/ui'
import { serveurActif } from '../../serveur'
import styles from './commande.module.css'

/** À retirer quand Orange Money et Wave seront réellement branchés. */
export function NoteDemo() {
  return (
    <Encart ton="attente" rond={false}>
      <strong className={styles.titreDemo}>Paiement de démonstration</strong>
      Aucun montant n’est débité et cette commande n’est pas transmise à Hud Hud.
      {serveurActif && ' Pour commander réellement, choisissez le paiement à la livraison ou en boutique.'}
    </Encart>
  )
}
