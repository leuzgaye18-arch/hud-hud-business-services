import {
  BatteryCharging,
  Cctv,
  ChevronLeft,
  ChevronRight,
  House,
  Laptop,
  LayoutGrid,
  type LucideIcon,
  Printer,
  Refrigerator,
  Tv,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { produits } from '../../donnees/produits'
import { rubriques } from '../../donnees/rubriques'
import styles from './boutique.module.css'

const icones: Record<string, LucideIcon> = {
  informatique: Laptop,
  electromenager: Refrigerator,
  'reseaux-securite': Cctv,
  domotique: House,
  bureautique: Printer,
  'image-son': Tv,
  energie: BatteryCharging,
}

/** Largeur de la liste déroulante, pour la garder entière dans la barre. */
const LARGEUR_LISTE = 300

/**
 * Barre des rubriques façon grande boutique en ligne : une icône par rubrique et défilement par flèches.
 * Sous la rubrique choisie, une liste verticale de ses sous-rubriques ; les produits ne s'affichent
 * dans la page qu'après le choix d'une sous-rubrique.
 * La liste s'ouvre au clic (au survol aussi avec une souris) et se ferme avec Échap ou un clic ailleurs.
 */
export function BarreCategories({ rubriqueActive }: { rubriqueActive?: string }) {
  const [ouvert, setOuvert] = useState<string | null>(null)
  const [gauche, setGauche] = useState(0)
  const [bords, setBords] = useState({ debut: true, fin: false })
  const zone = useRef<HTMLDivElement>(null)
  const liste = useRef<HTMLUListElement>(null)
  const { search } = useLocation()
  const souris = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches

  useEffect(() => setOuvert(null), [search])

  useEffect(() => {
    if (!ouvert) return
    const touche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(null)
    const dehors = (e: PointerEvent) => !zone.current?.contains(e.target as Node) && setOuvert(null)
    document.addEventListener('keydown', touche)
    document.addEventListener('pointerdown', dehors)
    return () => {
      document.removeEventListener('keydown', touche)
      document.removeEventListener('pointerdown', dehors)
    }
  }, [ouvert])

  const mesurer = () => {
    const l = liste.current
    if (l) setBords({ debut: l.scrollLeft < 4, fin: l.scrollLeft + l.clientWidth >= l.scrollWidth - 4 })
  }
  useEffect(() => {
    mesurer()
    addEventListener('resize', mesurer)
    return () => removeEventListener('resize', mesurer)
  }, [])

  const defiler = (sens: number) => liste.current?.scrollBy({ left: sens * 260, behavior: 'smooth' })

  /** Ouvre la liste d'une rubrique, alignée sur le bord gauche de son onglet sans dépasser de la barre. */
  const ouvrir = (id: string, onglet: HTMLElement) => {
    const cadre = zone.current?.getBoundingClientRect()
    if (cadre) {
      const x = onglet.getBoundingClientRect().left - cadre.left
      setGauche(Math.max(0, Math.min(x, cadre.width - Math.min(LARGEUR_LISTE, cadre.width))))
    }
    setOuvert(id)
  }
  const rubrique = rubriques.find((r) => r.id === ouvert)

  return (
    <div className={styles.categories} ref={zone} onMouseLeave={() => souris && setOuvert(null)}>
      <nav className={styles.barreCategories} aria-label="Rubriques de la boutique">
        <button type="button" className={styles.fleche} aria-label="Rubriques précédentes" disabled={bords.debut} onClick={() => defiler(-1)}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <ul
          ref={liste}
          onScroll={() => {
            mesurer()
            setOuvert(null)
          }}
        >
          <li>
            <Link to="/client/boutique" className={styles.categorie} aria-current={!rubriqueActive ? 'page' : undefined}>
              <LayoutGrid size={18} aria-hidden="true" />
              Tout
            </Link>
          </li>
          {rubriques.map((r) => {
            const Icone = icones[r.id] ?? LayoutGrid
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={styles.categorie}
                  aria-expanded={ouvert === r.id}
                  aria-controls="panneau-categories"
                  aria-current={rubriqueActive === r.id ? 'true' : undefined}
                  onClick={(e) => (ouvert === r.id ? setOuvert(null) : ouvrir(r.id, e.currentTarget))}
                  onMouseEnter={(e) => souris && ouvrir(r.id, e.currentTarget)}
                >
                  <Icone size={18} aria-hidden="true" />
                  {r.nom}
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" className={styles.fleche} aria-label="Rubriques suivantes" disabled={bords.fin} onClick={() => defiler(1)}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </nav>

      {rubrique && (
        <ul className={styles.listeSous} id="panneau-categories" style={{ left: gauche }} aria-label={rubrique.nom}>
          <li>
            <Link to={`/client/boutique?rub=${rubrique.id}`} className={styles.sousTout}>
              Tout « {rubrique.nom} »
            </Link>
          </li>
          {rubrique.sousRubriques.map((s) => {
            const nombre = produits.filter((p) => p.sousRubrique === s.id && p.prix > 0).length
            return (
              <li key={s.id}>
                <Link to={`/client/boutique?sous=${s.id}`}>
                  {s.nom}
                  <span>{nombre > 0 ? nombre : 'Bientôt'}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
