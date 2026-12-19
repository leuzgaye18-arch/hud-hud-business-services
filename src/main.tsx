import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Outlet, RouterProvider, ScrollRestoration } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/tokens.css'
import './styles/base.css'
import { Notifications } from './components/Notifications'
import { MiseEnPageClient } from './mise-en-page/MiseEnPageClient'
import { Accueil } from './pages/accueil/Accueil'
import { ChoixDuSite } from './pages/ChoixDuSite'
import { EnConstruction } from './pages/EnConstruction'
import { PageIntrouvable } from './pages/PageIntrouvable'

const Devis = lazy(() => import('./pages/devis/Devis').then((m) => ({ default: m.Devis })))
const EtapeAppareil = lazy(() => import('./pages/devis/EtapeAppareil').then((m) => ({ default: m.EtapeAppareil })))
const EtapePhoto = lazy(() => import('./pages/devis/EtapePhoto').then((m) => ({ default: m.EtapePhoto })))
const EtapeNumero = lazy(() => import('./pages/devis/EtapeNumero').then((m) => ({ default: m.EtapeNumero })))
const Confirmation = lazy(() => import('./pages/devis/Confirmation').then((m) => ({ default: m.Confirmation })))
const Materiel = lazy(() => import('./pages/boutique/Materiel').then((m) => ({ default: m.Materiel })))
const FicheProduit = lazy(() => import('./pages/boutique/FicheProduit').then((m) => ({ default: m.FicheProduit })))
const Panier = lazy(() => import('./pages/commande/Panier').then((m) => ({ default: m.Panier })))
const Livraison = lazy(() => import('./pages/commande/Livraison').then((m) => ({ default: m.Livraison })))
const Paiement = lazy(() => import('./pages/commande/Paiement').then((m) => ({ default: m.Paiement })))
const ConfirmationCommande = lazy(() =>
  import('./pages/commande/ConfirmationCommande').then((m) => ({ default: m.ConfirmationCommande })),
)
const Commandes = lazy(() => import('./pages/commande/Commandes').then((m) => ({ default: m.Commandes })))
const RecuCommande = lazy(() => import('./pages/commande/RecuCommande').then((m) => ({ default: m.RecuCommande })))
const FactureCommande = lazy(() => import('./pages/commande/FactureCommande').then((m) => ({ default: m.FactureCommande })))
const Suivi = lazy(() => import('./pages/suivi/Suivi').then((m) => ({ default: m.Suivi })))
const Abonnements = lazy(() => import('./pages/abonnements/Abonnements').then((m) => ({ default: m.Abonnements })))
const Espace = lazy(() => import('./pages/espace/Espace').then((m) => ({ default: m.Espace })))
const Zones = lazy(() => import('./pages/informations/Zones').then((m) => ({ default: m.Zones })))
const Confidentialite = lazy(() =>
  import('./pages/informations/Confidentialite').then((m) => ({ default: m.Confidentialite })),
)
const Garantie = lazy(() => import('./pages/informations/Garantie').then((m) => ({ default: m.Garantie })))
const Reclamations = lazy(() => import('./pages/informations/Reclamations').then((m) => ({ default: m.Reclamations })))
const Aide = lazy(() => import('./pages/informations/Aide').then((m) => ({ default: m.Aide })))
const MiseEnPagePrestataire = lazy(() =>
  import('./pages/prestataire/MiseEnPagePrestataire').then((m) => ({ default: m.MiseEnPagePrestataire })),
)
const AccueilPrestataire = lazy(() =>
  import('./pages/prestataire/AccueilPrestataire').then((m) => ({ default: m.AccueilPrestataire })),
)
const Missions = lazy(() => import('./pages/prestataire/Missions').then((m) => ({ default: m.Missions })))
const Disponibilites = lazy(() =>
  import('./pages/prestataire/Disponibilites').then((m) => ({ default: m.Disponibilites })),
)
const Messagerie = lazy(() => import('./pages/prestataire/Messagerie').then((m) => ({ default: m.Messagerie })))
const Candidature = lazy(() => import('./pages/prestataire/Candidature').then((m) => ({ default: m.Candidature })))

const charger = (element: ReactNode) => <Suspense fallback={null}>{element}</Suspense>

const routeur = createBrowserRouter([
  {
    element: (
      <Notifications>
        <ScrollRestoration />
        <Outlet />
      </Notifications>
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
            element: charger(<Devis />),
            children: [
              { index: true, element: charger(<EtapeAppareil />) },
              { path: 'photo', element: charger(<EtapePhoto />) },
              { path: 'numero', element: charger(<EtapeNumero />) },
              { path: 'confirmation', element: charger(<Confirmation />) },
            ],
          },
          { path: 'materiel', element: charger(<Materiel />) },
          { path: 'materiel/:id', element: charger(<FicheProduit />) },
          { path: 'panier', element: charger(<Panier />) },
          { path: 'commande/livraison', element: charger(<Livraison />) },
          { path: 'commande/paiement', element: charger(<Paiement />) },
          { path: 'commande/confirmation/:numero', element: charger(<ConfirmationCommande />) },
          { path: 'commandes', element: charger(<Commandes />) },
          { path: 'commandes/:numero/recu', element: charger(<RecuCommande />) },
          { path: 'commandes/:numero/facture', element: charger(<FactureCommande />) },
          { path: 'suivi', element: charger(<Suivi />) },
          { path: 'suivi/:code', element: charger(<Suivi />) },
          { path: 'abonnements', element: charger(<Abonnements />) },
          { path: 'espace', element: charger(<Espace />) },
          { path: 'zones', element: charger(<Zones />) },
          { path: 'confidentialite', element: charger(<Confidentialite />) },
          { path: 'garantie', element: charger(<Garantie />) },
          { path: 'reclamations', element: charger(<Reclamations />) },
          { path: 'aide', element: charger(<Aide />) },
          { path: '*', element: <PageIntrouvable /> },
        ],
      },
      {
        path: '/prestataire',
        element: charger(<MiseEnPagePrestataire />),
        children: [
          { index: true, element: charger(<AccueilPrestataire />) },
          { path: 'missions', element: charger(<Missions />) },
          { path: 'disponibilites', element: charger(<Disponibilites />) },
          { path: 'messagerie', element: charger(<Messagerie />) },
          { path: 'candidature', element: charger(<Candidature />) },
          { path: '*', element: <PageIntrouvable /> },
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
