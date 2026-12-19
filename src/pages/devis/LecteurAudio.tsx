import { useEffect, useState } from 'react'
import fermer from '../../assets/icones/fermer.svg'
import infoSombre from '../../assets/icones/info-sombre.svg'
import info from '../../assets/icones/info.svg'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './LecteurAudio.module.css'

const duree = (s: number) => `0:${String(Math.min(59, Math.round(s))).padStart(2, '0')}`

/** Lit le résumé avec la voix française de l'appareil (la maquette ne fournit pas d'enregistrement). */
export function LecteurAudio({ texte, onFermer }: { texte: string; onFermer: () => void }) {
  const disponible = 'speechSynthesis' in window
  const [enLecture, setEnLecture] = useState(false)
  const [ecoule, setEcoule] = useState(0)
  const total = Math.ceil(texte.length / 13)

  useEffect(() => {
    if (!disponible) return
    const message = new SpeechSynthesisUtterance(texte)
    message.lang = 'fr-FR'
    message.onstart = () => setEnLecture(true)
    message.onend = message.onerror = () => setEnLecture(false)
    // Différé : évite une double lecture quand React monte le composant deux fois en développement.
    const depart = setTimeout(() => speechSynthesis.speak(message))
    return () => {
      clearTimeout(depart)
      message.onstart = message.onend = message.onerror = null
      speechSynthesis.cancel()
    }
  }, [texte, disponible])

  useEffect(() => {
    if (!enLecture) return
    const minuteur = setInterval(() => setEcoule((s) => Math.min(total, s + 0.25)), 250)
    return () => clearInterval(minuteur)
  }, [enLecture, total])

  return (
    <div className={styles.lecteur} role="region" aria-label="Lecteur audio">
      <span className={styles.pastille}>
        <ImageTheme clair={info} sombre={infoSombre} />
      </span>
      <div className={styles.texte}>
        <p className={styles.titre}>Lecteur audio · {enLecture ? 'en lecture' : 'arrêté'}</p>
        <p>
          {disponible
            ? `Résumé audio du service · ${duree(ecoule)} / ${duree(total)}`
            : 'Lecture audio indisponible sur ce navigateur'}
        </p>
        <span className={styles.progression}>
          <span style={{ width: `${Math.max(2, (ecoule / total) * 100)}%` }} />
        </span>
      </div>
      <button type="button" className={styles.fermer} aria-label="Fermer" onClick={onFermer}>
        <img src={fermer} alt="" />
      </button>
    </div>
  )
}
