import { CarteSite } from '../components/CarteSite'
import styles from './ChoixDuSite.module.css'
import { sites } from './sites'

/** Figma : « Départ Choix du site » (1454:108817). */
export function ChoixDuSite() {
  return (
    <main className={styles.page}>
      <header className={styles.entete}>
        <p className={styles.etiquette}>PROTOTYPE · NAVIGATION DE TEST</p>
        <h1 className={styles.titre}>Trois sites indépendants</h1>
        <p className={styles.intro}>
          Chaque site a sa propre adresse, sa propre connexion et sa propre navigation. Choisissez
          le site à ouvrir.
        </p>
      </header>
      <ul className={styles.sites}>
        {sites.map((site) => (
          <li key={site.domaine}>
            <CarteSite {...site} />
          </li>
        ))}
      </ul>
    </main>
  )
}
