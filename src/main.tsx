import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, ScrollRestoration, Outlet } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/tokens.css'
import './styles/base.css'
import { MiseEnPageClient } from './mise-en-page/MiseEnPageClient'
import { Accueil } from './pages/accueil/Accueil'
import { ChoixDuSite } from './pages/ChoixDuSite'
import { Confirmation } from './pages/devis/Confirmation'
import { Devis } from './pages/devis/Devis'
import { EtapeAppareil } from './pages/devis/EtapeAppareil'
import { EtapeNumero } from './pages/devis/EtapeNumero'
import { EtapePhoto } from './pages/devis/EtapePhoto'
import { EnConstruction } from './pages/EnConstruction'

const routeur = createBrowserRouter([
  {
    element: (
      <>
        <ScrollRestoration />
        <Outlet />
      </>
    ),
    children: [
      { path: '/', element: <ChoixDuSite /> },
      {
        path: '/client',
        element: <MiseEnPageClient />,
        children: [
          { index: true, element: <Accueil /> },
          {
            path: 'devis',
            element: <Devis />,
            children: [
              { index: true, element: <EtapeAppareil /> },
              { path: 'photo', element: <EtapePhoto /> },
              { path: 'numero', element: <EtapeNumero /> },
              { path: 'confirmation', element: <Confirmation /> },
            ],
          },
          { path: '*', element: <EnConstruction /> },
        ],
      },
      { path: '*', element: <EnConstruction /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={routeur} />
  </StrictMode>,
)
