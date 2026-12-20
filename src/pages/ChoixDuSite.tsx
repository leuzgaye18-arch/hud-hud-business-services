import { CarteSite } from '../components/CarteSite'
import styles from './ChoixDuSite.module.css'
import { sites } from './sites'

/**
 * Figma : « Départ Choix du site » (1454:108817), sans l’en-tête de prototype.
 * L’administration a sa propre adresse, /admin, et n’est pas annoncée au public.
 */
export function ChoixDuSite() {
  return (
    <main className={styles.page}>
      <h1 className="visuellement-cache">Hud Hud Business Services</h1>
      <ul className={styles.sites}>
        {sites.map((site) => (
          <li key={site.url}>
            <CarteSite {...site} />
          </li>
        ))}
      </ul>
    </main>
  )
}
