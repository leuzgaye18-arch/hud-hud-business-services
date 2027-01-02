import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import styles from './MenuDeroulant.module.css'

type Option<V extends string> = { valeur: V; libelle: string }

/**
 * Menu déroulant à choix unique (tri, filtre). Accessible au clavier :
 * Entrée, Espace ou flèche bas ouvrent ; flèches, Début et Fin déplacent ; Échap ferme et rend le focus au bouton.
 */
export function MenuDeroulant<V extends string>({
  libelle,
  options,
  valeur,
  onChange,
}: {
  libelle: string
  options: Option<V>[]
  valeur: V
  onChange: (valeur: V) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [actif, setActif] = useState(0)
  const id = useId()
  const racine = useRef<HTMLDivElement>(null)
  const bouton = useRef<HTMLButtonElement>(null)
  const elements = useRef<(HTMLButtonElement | null)[]>([])
  const choisie = options.find((o) => o.valeur === valeur) ?? options[0]

  useEffect(() => {
    if (!ouvert) return
    const dehors = (e: PointerEvent) => !racine.current?.contains(e.target as Node) && setOuvert(false)
    document.addEventListener('pointerdown', dehors)
    return () => document.removeEventListener('pointerdown', dehors)
  }, [ouvert])

  useEffect(() => {
    if (ouvert) elements.current[actif]?.focus()
  }, [ouvert, actif])

  const ouvrir = () => {
    setActif(Math.max(0, options.findIndex((o) => o.valeur === valeur)))
    setOuvert(true)
  }
  const fermer = () => {
    setOuvert(false)
    bouton.current?.focus()
  }
  const choisir = (v: V) => {
    onChange(v)
    fermer()
  }

  const surBouton = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      ouvrir()
    }
  }
  const surMenu = (e: KeyboardEvent) => {
    const dernier = options.length - 1
    const suite: Record<string, number> = { ArrowDown: actif === dernier ? 0 : actif + 1, ArrowUp: actif === 0 ? dernier : actif - 1, Home: 0, End: dernier }
    if (e.key in suite) {
      e.preventDefault()
      setActif(suite[e.key])
    } else if (e.key === 'Escape') {
      e.preventDefault()
      fermer()
    } else if (e.key === 'Tab') setOuvert(false)
  }

  return (
    <div ref={racine} className={styles.menu}>
      <button
        ref={bouton}
        type="button"
        className={styles.bouton}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-controls={id}
        onClick={() => (ouvert ? setOuvert(false) : ouvrir())}
        onKeyDown={surBouton}
      >
        <span className={styles.libelle}>{libelle} :</span> {choisie.libelle}
        <ChevronDown size={16} aria-hidden="true" className={styles.chevron} />
      </button>
      {ouvert && (
        <div id={id} role="menu" aria-label={libelle} className={styles.liste} onKeyDown={surMenu}>
          {options.map((o, i) => (
            <button
              key={o.valeur}
              ref={(el) => {
                elements.current[i] = el
              }}
              type="button"
              role="menuitemradio"
              aria-checked={o.valeur === valeur}
              tabIndex={i === actif ? 0 : -1}
              className={styles.option}
              onClick={() => choisir(o.valeur)}
            >
              {o.libelle}
              {o.valeur === valeur && <Check size={16} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
