import { Outlet, useLocation } from 'react-router-dom'
import { useMagasin } from '../donnees/magasin'
import { BoutonsFlottants } from './BoutonsFlottants'
import { EnTeteClient } from './EnTeteClient'
import { dansEspace, EnveloppeClient } from './EnveloppeClient'
import { PiedDePage } from './PiedDePage'
import styles from './MiseEnPageClient.module.css'

export function MiseEnPageClient() {
  const { pathname } = useLocation()
  const { session } = useMagasin()
  // Compte ouvert : l'espace client a sa propre enveloppe (barre latérale, barre basse sur téléphone).
  if (session && dansEspace(pathname))
    return (
      <EnveloppeClient>
        <Outlet />
      </EnveloppeClient>
    )
  return (
    <>
      <EnTeteClient />
      <main className={styles.contenu} data-experience="site">
        <Outlet />
      </main>
      <PiedDePage />
      <BoutonsFlottants />
    </>
  )
}
