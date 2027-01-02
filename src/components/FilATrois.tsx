import { Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { MessageFil } from '../donnees/parcoursClient'
import { Bouton } from './Bouton'
import { Encart, Zone } from './ui'
import styles from './FilATrois.module.css'

const heure = (iso: string) =>
  new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * Note 0047 · conversation à trois (client, technicien, Hud Hud) d'une mission.
 * Le même fil pour les trois espaces : `moi` dit quels messages sont à droite.
 * Aucun numéro de téléphone n'y circule : Hud Hud reste dans la conversation.
 */
export function FilATrois({
  messages,
  moi,
  ouvert,
  ecrire,
  vide = 'Aucun message pour l’instant.',
}: {
  messages: MessageFil[]
  moi: MessageFil['auteur']
  ouvert: boolean
  ecrire: (texte: string) => Promise<string>
  vide?: string
}) {
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!texte.trim()) return setErreur('Écrivez un message.')
    setEnvoi(true)
    const probleme = await ecrire(texte)
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    setTexte('')
    setErreur('')
  }

  return (
    <div className={styles.fil}>
      {messages.length ? (
        <ol className={styles.messages} aria-live="polite">
          {messages.map((m, i) => (
            <li key={`${m.le}-${i}`} data-auteur={m.auteur} data-moi={m.auteur === moi || undefined}>
              <p className={styles.qui}>
                <b>{m.nom}</b> · <time dateTime={m.le}>{heure(m.le)}</time>
              </p>
              <p>{m.texte}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className={styles.vide}>{vide}</p>
      )}
      {ouvert ? (
        <form className={styles.ecrire} onSubmit={envoyer} noValidate>
          <Zone label="Votre message" masquerLabel placeholder="Votre message…" value={texte} maxLength={1000} onChange={(e) => setTexte(e.target.value)} erreur={erreur} />
          <Bouton type="submit" variante="marine" chargement={envoi}>
            <Send size={16} aria-hidden="true" /> Envoyer
          </Bouton>
        </form>
      ) : (
        <Encart ton="info" rond={false}>
          La conversation est fermée. Pour toute question, écrivez à Hud Hud.
        </Encart>
      )}
    </div>
  )
}
