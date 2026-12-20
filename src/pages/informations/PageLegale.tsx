import { NavLink } from 'react-router-dom'
import { Carte, EnTetePage, Page } from '../../components/ui'
import { useSite } from '../../donnees/site'
import { lirePages, type ClePage } from './articles'
import styles from './informations.module.css'

/** Figma : « Légal » (1325:172475 à 172535). Menu à gauche, articles à droite. */
export function PageLegale({ page }: { page: ClePage }) {
  useSite()
  const pagesLegales = lirePages()
  const { rubrique, titre, articles } = pagesLegales[page]
  const menu: ClePage[] =
    rubrique === 'Informations légales' ? ['conditions', 'confidentialite', 'garantie'] : ['zones', 'reclamations', 'garantie']
  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: rubrique }, { libelle: titre }]} titre={titre}>
        Dernière mise à jour : 5 décembre 2026
      </EnTetePage>
      <div className={styles.legal}>
        <nav className={styles.menu} aria-label={rubrique}>
          {menu.map((cle) => (
            <NavLink key={cle} to={`/client/${cle}`}>
              {pagesLegales[cle].titre}
            </NavLink>
          ))}
          <NavLink to="/client/aide">FAQ et contact</NavLink>
        </nav>
        <Carte className={styles.articles}>
          {articles.map(([nom, texte], i) => (
            <section key={nom}>
              <h2>{page === 'zones' ? nom : `Article ${i + 1} : ${nom}`}</h2>
              <p>{texte}</p>
            </section>
          ))}
        </Carte>
      </div>
    </Page>
  )
}
