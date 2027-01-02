import { LogOut, Menu, X, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import logoBlanc from '../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../assets/logo/horizontal-couleur.svg'
import { BasculeTheme } from '../theme/BasculeTheme'
import { ImageTheme } from '../theme/ImageTheme'
import { Bouton } from './Bouton'
import { Portrait } from './espaces'
import { InstallerApplication } from './InstallerApplication'
import styles from './Console.module.css'

export type LienConsole = { vers: string; icone: LucideIcon; nom: string; texte?: string; compteur?: number; exact?: boolean }

type Props = {
  accueil: string
  pied: [string, string]
  /** Vrai quand les données viennent du serveur. */
  reel?: boolean
  /** Maquette V2 (administration) : fil d’Ariane et raccourcis dans la barre du haut, sur ordinateur. */
  ariane?: ReactNode
  outils?: ReactNode
  menu?: {
    marine?: boolean
    surtitre: string
    titre: string
    liens: LienConsole[]
    alertes?: ReactNode
    profil: { photo: string; nom: string; texte: string }
    onQuitter: () => void
  }
  children: ReactNode
}

/** Figma : cadre des sites Prestataire et Administration. Barre latérale sur ordinateur, menu plein écran sur mobile. */
export function Console({ accueil, pied, reel, ariane, outils, menu, children }: Props) {
  const [ouvert, setOuvert] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => setOuvert(false), [pathname])

  useEffect(() => {
    if (!ouvert) return
    const surTouche = (e: KeyboardEvent) => e.key === 'Escape' && setOuvert(false)
    const bureau = matchMedia('(min-width: 1104px)')
    const surBureau = () => bureau.matches && setOuvert(false)
    document.addEventListener('keydown', surTouche)
    bureau.addEventListener('change', surBureau)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', surTouche)
      bureau.removeEventListener('change', surBureau)
      document.body.style.overflow = ''
    }
  }, [ouvert])

  return (
    <div className={styles.cadre}>
      <header className={`${styles.barre} hh-entete-collante`}>
        <Link to={accueil} className={styles.logo}>
          <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services" />
        </Link>
        {ariane && <div className={styles.ariane}>{ariane}</div>}
        <p className={styles.demo}>
          {reel ? 'Données réelles' : 'Démonstration'}
          <span className={styles.demoSuite}>{reel ? ' · accès réservé' : ' · données fictives'}</span>
        </p>
        {outils}
        <BasculeTheme />
        {menu && (
          <button
            type="button"
            className={styles.boutonMenu}
            aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={ouvert}
            aria-controls="menu-console"
            onClick={() => setOuvert(!ouvert)}
          >
            {ouvert ? <X size={20} /> : <Menu size={20} />}
          </button>
        )}
      </header>

      <div className={menu ? styles.corps : undefined}>
        {menu && (
          <aside id="menu-console" className={`${styles.menu} ${menu.marine ? styles.marine : ''} ${ouvert ? styles.ouvert : ''}`}>
            {menu.marine && (
              <Link to={accueil} className={styles.logoMenu}>
                <img src={logoBlanc} alt="Hud Hud Business Services" />
              </Link>
            )}
            <div>
              <p className={styles.surtitre}>{menu.surtitre}</p>
              <p className={styles.titre}>{menu.titre}</p>
            </div>
            <nav aria-label={menu.titre}>
              {menu.liens.map(({ vers, icone: Icone, nom, texte, compteur, exact }) => (
                <NavLink key={vers} to={vers} end={exact} onClick={() => setOuvert(false)}>
                  <span className={styles.icone} aria-hidden="true">
                    <Icone size={menu.marine ? 16 : 14} />
                  </span>
                  <span className={styles.nom}>
                    <b>{nom}</b>
                    {texte && <span>{texte}</span>}
                  </span>
                  {Boolean(compteur) && (
                    <span className={styles.compteur}>
                      {compteur}
                      <span className="visuellement-cache"> en cours</span>
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
            {menu.alertes}
            <div className={styles.profil}>
              <p>
                <Portrait photo={menu.profil.photo} nom={menu.profil.nom} />
                <span>
                  <b>{menu.profil.nom}</b>
                  {menu.profil.texte}
                </span>
              </p>
              {menu.marine ? (
                <button type="button" className={styles.quitter} aria-label="Se déconnecter" title="Se déconnecter" onClick={menu.onQuitter}>
                  <LogOut size={18} aria-hidden="true" />
                </button>
              ) : (
                <Bouton variante="marine" taille="large" onClick={menu.onQuitter}>
                  Se déconnecter
                </Bouton>
              )}
            </div>
          </aside>
        )}
        <main className={styles.contenu}>{children}</main>
      </div>

      <footer className={styles.pied}>
        <span>{pied[0]}</span>
        <InstallerApplication className={styles.installer} />
        <b>{pied[1]}</b>
      </footer>
    </div>
  )
}
