import { Outlet } from 'react-router-dom'
import { BoutonsFlottants } from './BoutonsFlottants'
import { EnTeteClient } from './EnTeteClient'
import { PiedDePage } from './PiedDePage'
import styles from './MiseEnPageClient.module.css'

export function MiseEnPageClient() {
  return (
    <>
      <EnTeteClient />
      <main className={styles.contenu}>
        <Outlet />
      </main>
      <PiedDePage />
      <BoutonsFlottants />
    </>
  )
}
