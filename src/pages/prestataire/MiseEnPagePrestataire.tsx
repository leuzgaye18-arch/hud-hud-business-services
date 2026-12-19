import { ArrowRight, Menu, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import logoBlanc from '../../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../../assets/logo/horizontal-couleur.svg'
import { BasculeTheme } from '../../theme/BasculeTheme'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './prestataire.module.css'

const liens = [
  { libelle: 'Tableau de bord', vers: '/prestataire', exact: true },
  { libelle: 'Missions', vers: '/prestataire/missions' },
  { libelle: 'Disponibilités', vers: '/prestataire/disponibilites' },
  { libelle: 'Messagerie', vers: '/prestataire/messagerie' },
  { libelle: 'Candidature', vers: '/prestataire/candidature' },
]

export function MiseEnPagePrestataire() {
  const [ouvert, setOuvert] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOuvert(false), [pathname])

  return (
    <>
      <header className={styles.entete}>
        <div className={styles.barre}>
          <Link to="/prestataire" className={styles.marque}>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services" />
            <span className={styles.badgeEspace}>Prestataire</span>
          </Link>

          <nav className={styles.navigation} aria-label="Navigation prestataire">
            {liens.map(({ libelle, vers, exact }) => (
              <NavLink key={vers} to={vers} end={exact} className={styles.lien}>
                {libelle}
              </NavLink>
            ))}
          </nav>

          <div className={styles.controles}>
            <BasculeTheme />
            <button
              type="button"
              className={styles.boutonMenu}
              aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
              aria-expanded={ouvert}
              onClick={() => setOuvert(!ouvert)}
            >
              {ouvert ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {ouvert && (
          <nav className={styles.panneauMobile} aria-label="Menu mobile prestataire">
            {liens.map(({ libelle, vers, exact }) => (
              <NavLink key={vers} to={vers} end={exact} className={styles.lienMobile}>
                {libelle}
                <ArrowRight size={16} aria-hidden="true" />
              </NavLink>
            ))}
            <Link to="/" className={styles.lienMobile}>
              Changer d’espace
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </nav>
        )}
      </header>

      <main className={styles.contenu}>
        <Outlet />
      </main>
    </>
  )
}
