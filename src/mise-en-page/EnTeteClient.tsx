import { Heart } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import bulle from '../assets/icones/bulle.svg'
import flecheGrise from '../assets/icones/fleche-grise-18.svg'
import flecheMarine from '../assets/icones/fleche-marine-16.svg'
import flecheOrange from '../assets/icones/fleche-orange-18.svg'
import menu from '../assets/icones/menu.svg'
import panierSombre from '../assets/icones/panier-sombre.svg'
import panier from '../assets/icones/panier.svg'
import logoBlanc from '../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../assets/logo/horizontal-couleur.svg'
import { Bouton } from '../components/Bouton'
import { useMagasin } from '../donnees/magasin'
import { useSite } from '../donnees/site'
import { BasculeTheme } from '../theme/BasculeTheme'
import { ImageTheme } from '../theme/ImageTheme'
import { contact } from './contact'
import styles from './EnTeteClient.module.css'

const liens = [
  { libelle: 'Services', vers: '/client', exact: true },
  { libelle: 'Suivi', vers: '/client/suivi' },
  { libelle: 'Boutiques', vers: '/client/boutique' },
  { libelle: 'Abonnements', vers: '/client/abonnements' },
  { libelle: 'Mon Espace', vers: '/client/espace' },
]

export function EnTeteClient() {
  useSite()
  const [ouvert, setOuvert] = useState(false)
  const { pathname } = useLocation()
  const magasin = useMagasin()
  const nombrePanier = magasin.panier.reduce((s, l) => s + l.qte, 0)
  const nombreFavoris = magasin.favoris.length

  // Le devis fait partie des services : le lien reste actif pendant le parcours.
  const actif = (vers: string, isActive: boolean) =>
    isActive || (vers === '/client' && pathname.startsWith('/client/devis'))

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
    <header className={`${styles.entete} hh-entete-collante`}>
      <div className={styles.barre}>
        <Link to="/client" className={styles.logo}>
          <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services" />
        </Link>

        <nav className={styles.navigation} aria-label="Navigation principale">
          {liens.map(({ libelle, vers, exact }) => (
            <NavLink key={vers} to={vers} end={exact} className={({ isActive }) => `${styles.lien} ${actif(vers, isActive) ? 'active' : ''}`}>
              {libelle}
            </NavLink>
          ))}
        </nav>

        <div className={styles.controles}>
          <BasculeTheme />
          <Link
            to="/client/favoris"
            className={styles.panier}
            aria-label={nombreFavoris > 0 ? `Favoris (${nombreFavoris})` : 'Favoris'}
          >
            <Heart size={18} aria-hidden="true" className={styles.coeur} />
            {nombreFavoris > 0 && (
              <span className={styles.compteurPanier} aria-hidden="true">
                {nombreFavoris > 99 ? '99+' : nombreFavoris}
              </span>
            )}
          </Link>
          <Link
            to="/client/panier"
            className={styles.panier}
            aria-label={nombrePanier > 0 ? `Panier (${nombrePanier} article${nombrePanier > 1 ? 's' : ''})` : 'Panier'}
          >
            <ImageTheme clair={panier} sombre={panierSombre} />
            {nombrePanier > 0 && (
              <span className={styles.compteurPanier} aria-hidden="true">
                {nombrePanier > 99 ? '99+' : nombrePanier}
              </span>
            )}
          </Link>
          <button
            type="button"
            className={styles.boutonMenu}
            aria-label={ouvert ? 'Fermer le menu' : 'Ouvrir le menu'}
            aria-expanded={ouvert}
            aria-controls="menu-mobile"
            onClick={() => setOuvert(!ouvert)}
          >
            <img src={menu} alt="" />
          </button>
        </div>

        <Bouton to="/client/devis" taille="petit" className={styles.devis}>
          Demander un devis
        </Bouton>
      </div>

      {ouvert && (
        <>
          <div className={styles.voile} onClick={() => setOuvert(false)} />
          <div className={styles.panneau} id="menu-mobile">
            <nav aria-label="Menu mobile">
              {[...liens, { libelle: 'Devenir prestataire', vers: '/prestataire/devenir' }].map((l) => (
                <NavLink
                  key={l.vers}
                  to={l.vers}
                  end={'exact' in l && l.exact}
                  className={({ isActive }) =>
                    `${styles.lienMobile} ${actif(l.vers, isActive) ? 'active' : ''}`
                  }
                  onClick={() => setOuvert(false)}
                >
                  {({ isActive }) => (
                    <>
                      {l.libelle}
                      <img src={actif(l.vers, isActive) ? flecheOrange : flecheGrise} alt="" />
                    </>
                  )}
                </NavLink>
              ))}
            </nav>
            <Bouton to="/client/devis" className={styles.action}>
              Demander un devis
              <img src={flecheMarine} alt="" />
            </Bouton>
            <a
              href={contact.whatsappLien}
              target="_blank"
              rel="noreferrer"
              className={styles.whatsapp}
            >
              <img src={bulle} alt="" />
              Écrire sur WhatsApp
            </a>
          </div>
        </>
      )}
    </header>
  )
}
