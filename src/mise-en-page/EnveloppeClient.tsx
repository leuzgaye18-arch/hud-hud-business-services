import {
  Bell,
  ExternalLink,
  Home,
  LogOut,
  MessageSquare,
  Monitor,
  MoreHorizontal,
  Receipt,
  ShieldCheck,
  User,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import logoBlanc from '../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../assets/logo/horizontal-couleur.svg'
import { oublierEspace } from '../donnees/espaceClient'
import { connecter, useMagasin } from '../donnees/magasin'
import { deconnecterCompte } from '../serveur'
import { BasculeTheme } from '../theme/BasculeTheme'
import { ImageTheme } from '../theme/ImageTheme'
import { BoutonsFlottants } from './BoutonsFlottants'
import styles from './EnveloppeClient.module.css'

type Lien = {
  vers: string
  nom: string
  /** Nom court de la barre basse du téléphone. */
  court?: string
  icone: LucideIcon
  /** Autres adresses qui allument ce lien. */
  aussi?: string[]
  exact?: boolean
}

/** Figma : « HH / Espace client / Barre latérale » (1983:26658), mêmes entrées dans le même ordre. */
export const liensEspace: Lien[] = [
  { vers: '/client/espace', nom: 'Accueil', court: 'Accueil', icone: Home, exact: true },
  { vers: '/client/parc', nom: 'Mes équipements', court: 'Équipements', icone: Monitor, aussi: ['/client/carnet'] },
  { vers: '/client/espace/demandes', nom: 'Demandes', court: 'Demandes', icone: Wrench },
  { vers: '/client/commandes', nom: 'Commandes et factures', icone: Receipt, aussi: ['/client/factures'] },
  { vers: '/client/espace/garanties', nom: 'Garanties et abonnements', icone: ShieldCheck },
  { vers: '/client/espace/messages', nom: 'Messages', court: 'Messages', icone: MessageSquare },
  { vers: '/client/espace/notifications', nom: 'Notifications', icone: Bell },
  { vers: '/client/espace/profil', nom: 'Mon profil', icone: User },
]

/** Adresses de l'espace client : elles s'ouvrent dans l'enveloppe quand un compte est ouvert. */
export function dansEspace(chemin: string) {
  if (/^\/client\/commandes\/[^/]+\/(recu|facture)$/.test(chemin)) return false
  return (
    /^\/client\/(espace|parc|carnet)(\/|$)/.test(chemin) ||
    /^\/client\/commandes(\/[^/]+)?\/?$/.test(chemin) ||
    /^\/client\/factures\/?$/.test(chemin)
  )
}

const allume = (chemin: string, l: Lien) =>
  [l.vers, ...(l.aussi ?? [])].some((v) => (l.exact && v === l.vers ? chemin === v || chemin === `${v}/` : chemin === v || chemin.startsWith(`${v}/`)))

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0]!.toUpperCase())
    .join('') || '?'

function Entree({ lien, chemin, court }: { lien: Lien; chemin: string; court?: boolean }) {
  const Icone = lien.icone
  const actif = allume(chemin, lien)
  return (
    <Link to={lien.vers} aria-current={actif ? 'page' : undefined}>
      <Icone size={20} aria-hidden="true" />
      <span>{court ? lien.court : lien.nom}</span>
    </Link>
  )
}

/**
 * Figma : « HH / Enveloppe / Espace client » (1981:5845).
 * Ordinateur : barre latérale. Téléphone : en-tête (1983:26710) et barre basse (1983:26745) avec « Plus ».
 * Couleurs et polices : celles du premier site, clair et sombre.
 */
export function EnveloppeClient({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const naviguer = useNavigate()
  const { session } = useMagasin()
  const [plus, setPlus] = useState(false)
  const feuille = useRef<HTMLDivElement>(null)
  const nom = session?.nom ?? ''

  useEffect(() => setPlus(false), [pathname])
  useEffect(() => {
    if (!plus) return
    const surTouche = (e: KeyboardEvent) => e.key === 'Escape' && setPlus(false)
    document.addEventListener('keydown', surTouche)
    feuille.current?.querySelector<HTMLElement>('a, button')?.focus()
    return () => document.removeEventListener('keydown', surTouche)
  }, [plus])

  function quitter() {
    connecter(null)
    oublierEspace()
    void deconnecterCompte()
    naviguer('/client/connexion')
  }

  const basse = liensEspace.filter((l) => l.court)
  const autres = liensEspace.filter((l) => !l.court)
  const plusActif = autres.some((l) => allume(pathname, l))

  return (
    <div className={styles.cadre}>
      <aside className={styles.laterale}>
        <Link to="/client/espace" className={styles.logo}>
          <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services, accueil de mon espace" />
        </Link>
        <nav aria-label="Mon espace client" className={styles.liens}>
          {liensEspace.map((l) => (
            <Entree key={l.vers} lien={l} chemin={pathname} />
          ))}
        </nav>
        <div className={styles.ressort} />
        <Link to="/client/espace/messages" className={styles.aide}>
          <b>Besoin d’aide ?</b>
          <span>Écrivez à Hud Hud</span>
        </Link>
      </aside>

      <div className={styles.principal}>
        <header className={styles.entete}>
          <Link to="/client/espace" className={styles.logoMobile}>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services, accueil de mon espace" />
          </Link>
          <Link to="/client" className={styles.site}>
            <ExternalLink size={16} aria-hidden="true" />
            Le site Hud Hud
          </Link>
          <span className={styles.ressortLigne} />
          <BasculeTheme />
          <Link
            to="/client/espace/notifications"
            className={styles.rond}
            aria-label="Notifications"
            aria-current={pathname.startsWith('/client/espace/notifications') ? 'page' : undefined}
          >
            <Bell size={20} aria-hidden="true" />
          </Link>
          <Link
            to="/client/espace/profil"
            className={`${styles.rond} ${styles.avatar}`}
            aria-label={`Mon profil${nom ? ` : ${nom}` : ''}`}
            aria-current={pathname.startsWith('/client/espace/profil') ? 'page' : undefined}
          >
            {initiales(nom)}
          </Link>
        </header>

        <main className={styles.contenu}>{children}</main>
      </div>

      <nav aria-label="Mon espace client, raccourcis" className={styles.basse}>
        {basse.map((l) => (
          <Entree key={l.vers} lien={l} chemin={pathname} court />
        ))}
        <button
          type="button"
          aria-expanded={plus}
          aria-controls="espace-plus"
          aria-current={plusActif ? 'page' : undefined}
          onClick={() => setPlus(!plus)}
        >
          {plus ? <X size={20} aria-hidden="true" /> : <MoreHorizontal size={20} aria-hidden="true" />}
          <span>Plus</span>
        </button>
      </nav>

      <BoutonsFlottants />

      {plus && (
        <>
          <div className={styles.voile} onClick={() => setPlus(false)} aria-hidden="true" />
          <div id="espace-plus" ref={feuille} className={styles.feuille} role="dialog" aria-modal="true" aria-label="Plus de rubriques">
            <nav aria-label="Autres rubriques">
              {autres.map((l) => (
                <Entree key={l.vers} lien={l} chemin={pathname} />
              ))}
              <Link to="/client">
                <ExternalLink size={20} aria-hidden="true" />
                <span>Le site Hud Hud</span>
              </Link>
              <button type="button" onClick={quitter}>
                <LogOut size={20} aria-hidden="true" />
                <span>Se déconnecter</span>
              </button>
            </nav>
          </div>
        </>
      )}
    </div>
  )
}
