import { Outlet } from 'react-router-dom'
import { BoutonsFlottants } from './BoutonsFlottants'
import { EnTeteClient } from './EnTeteClient'
import { PiedDePage } from './PiedDePage'

export function MiseEnPageClient() {
  return (
    <>
      <EnTeteClient />
      <main>
        <Outlet />
      </main>
      <PiedDePage />
      <BoutonsFlottants />
    </>
  )
}
