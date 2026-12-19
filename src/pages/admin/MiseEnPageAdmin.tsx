import { Bell, FileCog, GitMerge, LayoutDashboard, ShieldCheck, UserCheck, Users, Wrench } from 'lucide-react'
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import portrait from '../../assets/portraits/admin.webp'
import { Console } from '../../components/Console'
import styles from '../../components/espaces.module.css'
import { ecrire, useConsole } from '../../donnees/console'
import { useAlertes } from './commun'

const liens = [
  { vers: '/admin', exact: true, icone: LayoutDashboard, nom: 'Tableau de bord' },
  { vers: '/admin/dossiers', icone: Wrench, nom: 'Supervision dossiers' },
  { vers: '/admin/affectations', icone: GitMerge, nom: 'Affectation missions' },
  { vers: '/admin/prestataires', icone: UserCheck, nom: 'Prestataires' },
  { vers: '/admin/catalogue', icone: ShieldCheck, nom: 'Catalogue services' },
  { vers: '/admin/clients', icone: Users, nom: 'Clients & factures' },
  { vers: '/admin/journal', icone: FileCog, nom: 'Contenu & Journal' },
]

/** Figma : cadre « Admin ». */
export function MiseEnPageAdmin() {
  const { pathname } = useLocation()
  const { adminConnecte } = useConsole()
  const { alertes, nonLues } = useAlertes()
  const publique = ['/admin/connexion', '/admin/verification'].includes(pathname)
  if (!adminConnecte && !publique) return <Navigate to="/admin/connexion" state={{ vers: pathname }} replace />

  return (
    <Console
      accueil={adminConnecte ? '/admin' : '/client'}
      pied={['Console d’administration Hud Hud · Accès restreint', 'Chaque action est enregistrée au journal d’audit']}
      menu={
        publique
          ? undefined
          : {
              marine: true,
              surtitre: 'Administration Centrale',
              titre: 'Hud Hud Administration',
              liens,
              alertes: (
                <div className={styles.alertesMenu}>
                  <p>
                    <span className={styles.groupe}>
                      <Bell size={14} aria-hidden="true" />
                      Alertes ({nonLues.length})
                    </span>
                    {nonLues.length > 0 && (
                      <button type="button" onClick={() => ecrire({ alertesLues: alertes.map((a) => a.id) })}>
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
              profil: { photo: portrait, nom: 'Super Administrateur', texte: 'Double authentification active' },
              onQuitter: () => ecrire({ adminConnecte: false }),
            }
      }
    >
      <Outlet />
    </Console>
  )
}
