import {
  BarChart3,
  Bell,
  CalendarDays,
  Receipt,
  TicketPercent,
  Truck,
  UsersRound,
  Boxes,
  Building2,
  CloudOff,
  FileCog,
  GitMerge,
  HandCoins,
  LayoutDashboard,
  Package,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  Calculator,
  Recycle,
  ClipboardCheck,
  MonitorSmartphone,
  FileText,
  ClipboardPen,
  ExternalLink,
} from 'lucide-react'
import { useEffect } from 'react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import portrait from '../../assets/portraits/admin.webp'
import { Bouton } from '../../components/Bouton'
import { Chargement } from '../../components/Chargement'
import { Console } from '../../components/Console'
import styles from '../../components/espaces.module.css'
import { EtatVide } from '../../components/ui'
import { lireAlertes, quitter, useAdmin, verifierAcces } from '../../donnees/administration'
import { useNonLusAdmin } from '../../donnees/messagerie'
import { serveurActif } from '../../serveur'
import { useAlertes } from './commun'
import { pagesGerant, roles } from '../../donnees/equipe'

/** Page réservée au gérant : /admin/encaissements, /admin/codes… (et leurs sous-pages). */
const reserveeGerant = (chemin: string) => pagesGerant.includes(chemin.split('/')[2] ?? '')

const liens = [
  { vers: '/admin', exact: true, icone: LayoutDashboard, nom: 'Tableau de bord' },
  { vers: '/admin/dossiers', icone: Wrench, nom: 'Supervision dossiers' },
  { vers: '/admin/affectations', icone: GitMerge, nom: 'Affectation missions' },
  { vers: '/admin/devis', icone: FileText, nom: 'Devis' },
  { vers: '/admin/propositions', icone: ClipboardPen, nom: 'Propositions à valider' },
  { vers: '/admin/planning', icone: CalendarDays, nom: 'Planning de l’équipe' },
  { vers: '/admin/prestataires', icone: UserCheck, nom: 'Prestataires' },
  { vers: '/admin/catalogue', icone: ShieldCheck, nom: 'Catalogue services' },
  { vers: '/admin/materiels', icone: Package, nom: 'Boutique matériels' },
  { vers: '/admin/stock', icone: Boxes, nom: 'Stock de pièces' },
  { vers: '/admin/inventaire', icone: ClipboardCheck, nom: 'Inventaire du stock' },
  { vers: '/admin/fournisseurs', icone: Truck, nom: 'Fournisseurs' },
  { vers: '/admin/clients', icone: Users, nom: 'Clients & factures' },
  { vers: '/admin/equipements', icone: MonitorSmartphone, nom: 'Équipements clients' },
  { vers: '/admin/contrats', icone: Building2, nom: 'Contrats entreprises' },
  { vers: '/admin/encaissements', icone: Wallet, nom: 'Encaissements' },
  { vers: '/admin/caisse', icone: Calculator, nom: 'Caisse du jour' },
  { vers: '/admin/reprises', icone: Recycle, nom: 'Reprises' },
  { vers: '/admin/statistiques', icone: BarChart3, nom: 'Statistiques' },
  { vers: '/admin/paiements', icone: HandCoins, nom: 'Paiements prestataires' },
  { vers: '/admin/depenses', icone: Receipt, nom: 'Dépenses' },
  { vers: '/admin/codes', icone: TicketPercent, nom: 'Codes promo' },
  { vers: '/admin/avis', icone: Star, nom: 'Avis clients' },
  { vers: '/admin/journal', icone: FileCog, nom: 'Contenu & Journal' },
  { vers: '/admin/equipe', icone: UsersRound, nom: 'Équipe' },
]

/** Figma : cadre « Admin ». */
export function MiseEnPageAdmin() {
  const { pathname, search } = useLocation()
  const dossierOuvert = pathname === '/admin/dossiers' ? new URLSearchParams(search).get('dossier') : null
  const { adminConnecte, acces, nomAdmin, role, propositionsDevis = [] } = useAdmin()
  const { alertes, nonLues } = useAlertes()
  const messagesNonLus = Object.values(useNonLusAdmin()).reduce((a, n) => a + n, 0)
  const publique = ['/admin/connexion', '/admin/verification'].includes(pathname)

  // Relit les demandes à l'ouverture, au retour sur l'onglet et chaque minute.
  useEffect(() => {
    if (!serveurActif) return
    const relire = () => void (document.visibilityState === 'visible' && verifierAcces())
    relire()
    const minute = setInterval(relire, 60_000)
    document.addEventListener('visibilitychange', relire)
    return () => {
      clearInterval(minute)
      document.removeEventListener('visibilitychange', relire)
    }
  }, [])

  if (acces === 'verification') return <Chargement />
  if (acces === 'panne')
    return (
      <EtatVide icone={CloudOff} titre="Serveur injoignable">
        Vérifiez votre connexion internet, puis réessayez.
        <br />
        <br />
        <Bouton onClick={() => void verifierAcces()}>Réessayer</Bouton>
      </EtatVide>
    )
  if (!adminConnecte && !publique) return <Navigate to="/admin/connexion" state={{ vers: pathname }} replace />
  const gerant = role !== 'secretaire'
  const ici = liens.find((l) => (l.exact ? pathname === l.vers : pathname.startsWith(l.vers)))

  return (
    <Console
      accueil={adminConnecte ? '/admin' : '/client'}
      pied={['Console d’administration Hud Hud · Accès restreint', 'Chaque action est enregistrée au journal d’audit']}
      reel={serveurActif}
      ariane={
        publique ? undefined : (
          <nav aria-label="Fil d’Ariane">
            <Link to="/admin">Administration</Link> /{' '}
            {dossierOuvert ? (
              <>
                <Link to="/admin/dossiers">{ici?.nom}</Link> / <b>{dossierOuvert}</b>
              </>
            ) : (
              <b>{ici?.nom ?? 'Console'}</b>
            )}
          </nav>
        )
      }
      outils={
        publique ? undefined : (
          <span className={styles.outilsAdmin}>
            <Link to="/client">
              <ExternalLink size={16} aria-hidden="true" />
              Le site Hud Hud
            </Link>
            <Link to="/admin" aria-label={`Alertes : ${nonLues.length} non lue${nonLues.length > 1 ? 's' : ''}`} className={styles.cloche}>
              <Bell size={18} aria-hidden="true" />
              {nonLues.length > 0 && <b>{nonLues.length}</b>}
            </Link>
          </span>
        )
      }
      menu={
        publique
          ? undefined
          : {
              marine: true,
              surtitre: 'Administration Centrale',
              titre: 'Hud Hud Administration',
              // Pastille « Prestataires » : leurs messages pas encore lus.
              liens: liens
                .filter((l) => gerant || !reserveeGerant(l.vers))
                .map((l) =>
                  l.vers === '/admin/prestataires'
                    ? { ...l, compteur: messagesNonLus }
                    : l.vers === '/admin/propositions'
                      ? { ...l, compteur: propositionsDevis.filter((p) => p.statut === 'attente').length }
                      : l,
                ),
              alertes: (
                <div className={styles.alertesMenu}>
                  <p>
                    <span className={styles.groupe}>
                      <Bell size={14} aria-hidden="true" />
                      Alertes ({nonLues.length})
                    </span>
                    {nonLues.length > 0 && (
                      <button type="button" onClick={() => lireAlertes(alertes.map((a) => a.id))}>
                        Tout lire
                      </button>
                    )}
                  </p>
                  {nonLues.slice(0, 2).map((a) => (
                    <Link key={a.id} to={a.vers}>
                      <b>{a.titre}</b>
                      {a.texte}
                    </Link>
                  ))}
                </div>
              ),
              profil: {
                photo: portrait,
                nom: nomAdmin || 'Super Administrateur',
                texte: `${roles[gerant ? 'gerant' : 'secretaire'].nom} · ${serveurActif ? 'session ouverte' : 'démonstration'}`,
              },
              onQuitter: () => void quitter(),
            }
      }
    >
      {!gerant && reserveeGerant(pathname) ? (
        <EtatVide icone={ShieldCheck} titre="Page réservée au gérant">
          Votre compte (secrétaire) n’a pas accès à l’argent de Hud Hud : encaissements, dépenses, statistiques, paiements des
          techniciens, codes promo et équipe.
          <br />
          <br />
          <Bouton to="/admin">Retour au tableau de bord</Bouton>
        </EtatVide>
      ) : (
        <Outlet />
      )}
    </Console>
  )
}
