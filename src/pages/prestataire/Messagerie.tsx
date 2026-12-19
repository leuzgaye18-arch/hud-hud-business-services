import { Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, EnTetePage, Page } from '../../components/ui'
import { envoyerMessage, usePrestataire } from '../../donnees/prestataire'
import styles from './prestataire.module.css'

const modelesRapides = [
  'Je suis en route vers le client.',
  'Diagnostic terminé, en attente de validation.',
  'Intervention terminée avec succès.',
]

/** Messagerie interne avec la coordination Hud Hud (locale en démo). */
export function Messagerie() {
  const { messages } = usePrestataire()
  const [texte, setTexte] = useState('')

  function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!texte.trim()) return
    envoyerMessage(texte)
    setTexte('')
  }

  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Prestataire', vers: '/prestataire' },
          { libelle: 'Messagerie' },
        ]}
        titre="Messagerie coordination"
      >
        Échangez directement avec la coordination Hud Hud au sujet de vos missions en cours.
      </EnTetePage>

      <Carte titre="Fil : Coordination Hud Hud">
        <div className={styles.fil} role="log" aria-live="polite">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`${styles.bulle} ${m.auteur === 'prestataire' ? styles.bulleMoi : ''}`}
            >
              <strong>{m.nom}</strong>
              <p>{m.texte}</p>
              <small>{m.date}</small>
            </div>
          ))}
        </div>

        <div className={styles.puces}>
          {modelesRapides.map((m) => (
            <button key={m} type="button" className={styles.puce} onClick={() => setTexte(m)}>
              {m}
            </button>
          ))}
        </div>

        <form className={styles.envoi} onSubmit={envoyer}>
          <Champ
            label="Votre message"
            masquerLabel
            placeholder="Écrire un message à la coordination…"
            value={texte}
            onChange={(e) => setTexte(e.target.value)}
          />
          <Bouton type="submit" variante="primaire" taille="large">
            <Send size={16} aria-hidden="true" />
            Envoyer
          </Bouton>
        </form>
      </Carte>
    </Page>
  )
}
