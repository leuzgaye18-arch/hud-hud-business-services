import { Encart } from '../../components/ui'

/** À retirer quand Orange Money et Wave seront réellement branchés. */
export function NoteDemo() {
  return (
    <Encart ton="attente" rond={false}>
      Version de démonstration : aucun montant n’est débité et cette commande n’est pas transmise à Hud Hud.
    </Encart>
  )
}
