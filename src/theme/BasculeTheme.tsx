import { useState } from 'react'
import lune from '../assets/icones/lune.svg'
import soleil from '../assets/icones/soleil.svg'
import styles from './BasculeTheme.module.css'
import { ImageTheme } from './ImageTheme'

export function BasculeTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme)

  function basculer() {
    const suivant = theme === 'sombre' ? 'clair' : 'sombre'
    document.documentElement.dataset.theme = suivant
    try {
      localStorage.setItem('hudhud-theme', suivant)
    } catch {
      // Stockage indisponible : le choix vaut pour cette visite.
    }
    setTheme(suivant)
  }

  return (
    <button
      type="button"
      className={styles.bascule}
      onClick={basculer}
      aria-label={theme === 'sombre' ? 'Passer en mode clair' : 'Passer en mode sombre'}
    >
      <ImageTheme clair={lune} sombre={soleil} />
    </button>
  )
}
