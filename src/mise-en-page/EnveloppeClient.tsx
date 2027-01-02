import {
  Bell,
  ExternalLink,
  FileText,
  FolderOpen,
  Home,
  LifeBuoy,
  LogOut,
  MonitorCheck,
  MoreHorizontal,
  Package,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  User,
  Wrench,
  X,
  LayoutGrid,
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
  /** Groupe de la barre latérale (le tableau de bord n'en a pas). */
  groupe?: string
}

/**
 * Espace client V2 (note 0047) : les 11 rubriques demandées, en 4 groupes.
 * Téléphone : Accueil, Interventions, Mon parc et Boutique dans la barre basse ; le reste dans « Plus ».
 */
export const liensEspace: Lien[] = [
  { vers: '/client/espace', nom: 'Tableau de bord', court: 'Accueil', icone: Home, exact: true },
  { vers: '/client/boutique', nom: 'Boutique', court: 'Boutique', icone: ShoppingBag, groupe: 'Acheter' },
  { vers: '/client/commandes', nom: 'Mes commandes', icone: Package, aussi: ['/client/factures'], groupe: 'Acheter' },
  { vers: '/client/espace/devis', nom: 'Mes devis', icone: FileText, groupe: 'Faire intervenir' },
  { vers: '/client/espace/installations', nom: 'Mes installations', icone: MonitorCheck, groupe: 'Faire intervenir' },
  {
    vers: '/client/espace/interventions',
    nom: 'Mes interventions',
    court: 'Interventions',
    icone: Wrench,
    aussi: ['/client/espace/demandes', '/client/carnet'],
    groupe: 'Faire intervenir',
  },
  { vers: '/client/parc', nom: 'Mon parc d’équipements', court: 'Mon parc', icone: LayoutGrid, groupe: 'Mon matériel' },
  { vers: '/client/espace/garanties', nom: 'Mes garanties', icone: ShieldCheck, groupe: 'Mon matériel' },
  { vers: '/client/espace/abonnements', nom: 'Mes abonnements', icone: Repeat, groupe: 'Mon matériel' },
  { vers: '/client/espace/documents', nom: 'Mes documents', icone: FolderOpen, groupe: 'Papiers et aide' },
  { vers: '/client/espace/assistance', nom: 'Assistance', icone: LifeBuoy, aussi: ['/client/espace/messages'], groupe: 'Papiers et aide' },
]

/** Rubriques groupées, dans l'ordre de la barre latérale. */
function groupes(liens: Lien[]) {
  const sortie: { groupe?: string; liens: Lien[] }[] = []
  for (const l of liens) {
    const dernier = sortie.at(-1)
    if (dernier && dernier.groupe === l.groupe) dernier.liens.push(l)
    else sortie.push({ groupe: l.groupe, liens: [l] })
  }
  return sortie
}

function Groupes({ liens, chemin }: { liens: Lien[]; chemin: string }) {
  return groupes(liens).map((g) => (
    <div key={g.groupe ?? 'accueil'} className={styles.groupe} role="group" aria-label={g.groupe}>
      {g.groupe && (
        <p className={styles.nomGroupe} aria-hidden="true">
          {g.groupe}
        </p>
      )}
      {g.liens.map((l) => (
        <Entree key={l.vers} lien={l} chemin={chemin} />
      ))}
    </div>
  ))
}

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
  // Maquette V2 : « Mon espace / rubrique » à gauche de l’en-tête, sur ordinateur.
  const rubrique = liensEspace.find((l) => !l.exact && allume(pathname, l))

  return (
    <div className={styles.cadre}>
      <aside className={styles.laterale}>
        <Link to="/client/espace" className={styles.logo}>
          <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services, accueil de mon espace" />
        </Link>
        <nav aria-label="Mon espace client" className={styles.liens}>
          <Groupes liens={liensEspace} chemin={pathname} />
        </nav>
        <div className={styles.ressort} />
        <Link to="/client/espace/assistance" className={styles.aide}>
          <b>Besoin d’aide ?</b>
          <span>Écrivez à Hud Hud</span>
        </Link>
      </aside>

      <div className={styles.principal}>
        <header className={`${styles.entete} hh-entete-collante`}>
          <Link to="/client/espace" className={styles.logoMobile}>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services, accueil de mon espace" />
          </Link>
          <nav className={styles.ariane} aria-label="Fil d’Ariane">
            {rubrique ? (
              <>
                <Link to="/client/espace">Mon espace</Link>
                <span aria-hidden="true">/</span>
                <span aria-current="page">{rubrique.nom}</span>
              </>
            ) : (
              <span aria-current="page">Mon espace</span>
            )}
          </nav>
          <span className={styles.ressortLigne} />
          <Link to="/client" className={styles.site}>
            <ExternalLink size={16} aria-hidden="true" />
            Le site Hud Hud
          </Link>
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

        <main className={styles.contenu} data-experience="espace">{children}</main>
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
              <Groupes liens={autres} chemin={pathname} />
              <div className={styles.groupe} role="group" aria-label="Mon compte">
                <p className={styles.nomGroupe} aria-hidden="true">
                  Mon compte
                </p>
                <Link to="/client/espace/notifications" aria-current={pathname.startsWith('/client/espace/notifications') ? 'page' : undefined}>
                  <Bell size={20} aria-hidden="true" />
                  <span>Notifications</span>
                </Link>
                <Link to="/client/espace/profil" aria-current={pathname.startsWith('/client/espace/profil') ? 'page' : undefined}>
                  <User size={20} aria-hidden="true" />
                  <span>Mon profil</span>
                </Link>
              </div>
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
