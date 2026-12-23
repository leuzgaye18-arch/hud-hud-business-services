import { useState } from 'react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Liste, Zone } from '../../components/ui'
import { lienWhatsappVers } from '../../donnees/administration'
import type { ModeleMessage } from '../../donnees/messagesWhatsapp'
import { serveurActif } from '../../serveur'
import styles from './MessageWhatsapp.module.css'

/**
 * Message WhatsApp prêt à envoyer au client. Le modèle de l'étape actuelle est proposé d'abord ;
 * le texte reste modifiable, puis WhatsApp s'ouvre avec ce texte (il suffit d'appuyer sur « Envoyer »).
 */
export function MessageWhatsapp(props: { telephone: string; modeles: ModeleMessage[]; conseille: string }) {
  // Changer d'étape remet le modèle conseillé.
  return <Contenu key={props.conseille} {...props} />
}

function Contenu({ telephone, modeles, conseille }: { telephone: string; modeles: ModeleMessage[]; conseille: string }) {
  const notifier = useNotifier()
  const [choix, setChoix] = useState(conseille)
  const [texte, setTexte] = useState(() => modeles.find((m) => m.id === conseille)?.texte ?? '')
  const choisir = (id: string) => {
    setChoix(id)
    setTexte(modeles.find((m) => m.id === id)?.texte ?? '')
  }
  return (
    <Carte titre="Message WhatsApp au client">
      <div className={styles.corps}>
        <Liste label="Message" value={choix} onChange={(e) => choisir(e.target.value)}>
          {modeles.map((m) => (
            <option key={m.id} value={m.id}>
              {m.titre}
              {m.id === conseille ? ' (étape actuelle)' : ''}
            </option>
          ))}
        </Liste>
        <Zone label="Texte (modifiable)" rows={9} value={texte} onChange={(e) => setTexte(e.target.value)} />
        {serveurActif ? (
          <BoutonExterne href={lienWhatsappVers(telephone, texte)}>Ouvrir dans WhatsApp</BoutonExterne>
        ) : (
          <Bouton
            variante="succes"
            taille="large"
            onClick={() => notifier('Démonstration', `Numéro fictif ${telephone} : aucun message n’est envoyé.`, 'info')}
          >
            Ouvrir dans WhatsApp
          </Bouton>
        )}
        <p className={styles.aide}>WhatsApp s’ouvre avec ce texte déjà écrit : vérifiez-le, puis appuyez sur « Envoyer ».</p>
      </div>
    </Carte>
  )
}
