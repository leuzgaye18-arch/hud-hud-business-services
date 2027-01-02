import './donnees/site'
import './application'
import { lazy, StrictMode, Suspense, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Referencement } from './mise-en-page/Referencement'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration, useParams } from 'react-router-dom'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource-variable/plus-jakarta-sans'
import './styles/tokens.css'
import './styles/base.css'
import './styles/etats.css'
import { Chargement } from './components/Chargement'
import { Notifications } from './components/Notifications'
import { Experience } from './experience/Experience'
import { MiseEnPageClient } from './mise-en-page/MiseEnPageClient'
import { Accueil } from './pages/accueil/Accueil'
import { ChoixDuSite } from './pages/ChoixDuSite'
import { EnConstruction } from './pages/EnConstruction'
import { PageIntrouvable } from './pages/PageIntrouvable'
import { remplacerProduits } from './donnees/produits'
import { chargerBoutique } from './serveur'

const Devis = lazy(() => import('./pages/devis/Devis').then((m) => ({ default: m.Devis })))
const EtapeAppareil = lazy(() => import('./pages/devis/EtapeAppareil').then((m) => ({ default: m.EtapeAppareil })))
const EtapePanne = lazy(() => import('./pages/devis/EtapePanne').then((m) => ({ default: m.EtapePanne })))
const EtapeNumero = lazy(() => import('./pages/devis/EtapeNumero').then((m) => ({ default: m.EtapeNumero })))
const Confirmation = lazy(() => import('./pages/devis/Confirmation').then((m) => ({ default: m.Confirmation })))
const Boutique = lazy(() => import('./pages/boutique/Boutique').then((m) => ({ default: m.Boutique })))
const Favoris = lazy(() => import('./pages/boutique/Favoris').then((m) => ({ default: m.Favoris })))
const FicheProduit = lazy(() => import('./pages/boutique/FicheProduit').then((m) => ({ default: m.FicheProduit })))
const Panier = lazy(() => import('./pages/commande/Panier').then((m) => ({ default: m.Panier })))
const Livraison = lazy(() => import('./pages/commande/Livraison').then((m) => ({ default: m.Livraison })))
const Paiement = lazy(() => import('./pages/commande/Paiement').then((m) => ({ default: m.Paiement })))
const ConfirmationCommande = lazy(() =>
  import('./pages/commande/ConfirmationCommande').then((m) => ({ default: m.ConfirmationCommande })),
)
const Commandes = lazy(() => import('./pages/commande/Commandes').then((m) => ({ default: m.Commandes })))
const RecuCommande = lazy(() => import('./pages/commande/RecuCommande').then((m) => ({ default: m.RecuCommande })))
const PaiementMobile = lazy(() => import('./pages/commande/PaiementMobile').then((m) => ({ default: m.PaiementMobile })))
const DetailCommande = lazy(() => import('./pages/commande/DetailCommande').then((m) => ({ default: m.DetailCommande })))
const Factures = lazy(() => import('./pages/commande/Commandes').then((m) => ({ default: m.Factures })))
const FactureCommande = lazy(() => import('./pages/commande/Facture').then((m) => ({ default: m.FactureCommande })))
const FactureDossier = lazy(() => import('./pages/commande/Facture').then((m) => ({ default: m.FactureDossier })))
const FactureContratClient = lazy(() => import('./pages/commande/Facture').then((m) => ({ default: m.FactureContratClient })))
const RecuIntervention = lazy(() => import('./pages/commande/Facture').then((m) => ({ default: m.RecuIntervention })))
const Connexion = lazy(() => import('./pages/compte/Connexion').then((m) => ({ default: m.Connexion })))
const Inscription = lazy(() => import('./pages/compte/Inscription').then((m) => ({ default: m.Inscription })))
const MotDePasseOublie = lazy(() => import('./pages/compte/Inscription').then((m) => ({ default: m.MotDePasseOublie })))
const RetourGoogle = lazy(() => import('./pages/compte/RetourGoogle').then((m) => ({ default: m.RetourGoogle })))
const VerificationCode = lazy(() => import('./pages/compte/VerificationCode').then((m) => ({ default: m.VerificationCode })))
const Suivi = lazy(() => import('./pages/suivi/Suivi').then((m) => ({ default: m.Suivi })))
const Abonnements = lazy(() => import('./pages/abonnements/Abonnements').then((m) => ({ default: m.Abonnements })))
const Espace = lazy(() => import('./pages/espace/Espace').then((m) => ({ default: m.Espace })))
const DevisEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.DevisEspace })))
const InstallationsEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.InstallationsEspace })))
const InterventionsEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.InterventionsEspace })))
const GarantiesEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.GarantiesEspace })))
const AbonnementsEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.AbonnementsEspace })))
const DocumentsEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.DocumentsEspace })))
const AssistanceEspace = lazy(() => import('./pages/espace/Rubriques').then((m) => ({ default: m.AssistanceEspace })))
const NotificationsEspace = lazy(() => import('./pages/espace/Espace').then((m) => ({ default: m.NotificationsEspace })))
const ProfilEspace = lazy(() => import('./pages/espace/Espace').then((m) => ({ default: m.ProfilEspace })))
const ParametresEspace = lazy(() => import('./pages/espace/Parametres').then((m) => ({ default: m.ParametresEspace })))
const OrganisationsEspace = lazy(() => import('./pages/espace/Organisations').then((m) => ({ default: m.OrganisationsEspace })))
const Carnet = lazy(() => import('./pages/espace/Carnet').then((m) => ({ default: m.Carnet })))
const Parc = lazy(() => import('./pages/parc/Parc').then((m) => ({ default: m.Parc })))
const Passeport = lazy(() => import('./pages/parc/Passeport').then((m) => ({ default: m.Passeport })))
const FichePublique = lazy(() => import('./pages/parc/FichePublique').then((m) => ({ default: m.FichePublique })))
const Equipements = lazy(() => import('./pages/admin/Equipements').then((m) => ({ default: m.Equipements })))
const Reprise = lazy(() => import('./pages/reprise/Reprise').then((m) => ({ default: m.Reprise })))
const SuiviReprise = lazy(() => import('./pages/reprise/Reprise').then((m) => ({ default: m.SuiviReprise })))
const PageLegale = lazy(() => import('./pages/informations/PageLegale').then((m) => ({ default: m.PageLegale })))
const Aide = lazy(() => import('./pages/informations/Aide').then((m) => ({ default: m.Aide })))
const MiseEnPagePrestataire = lazy(() => import('./pages/prestataire/MiseEnPagePrestataire').then((m) => ({ default: m.MiseEnPagePrestataire })))
const ConnexionPrestataire = lazy(() => import('./pages/prestataire/ConnexionPrestataire').then((m) => ({ default: m.ConnexionPrestataire })))
const TableauDeBord = lazy(() => import('./pages/prestataire/TableauDeBord').then((m) => ({ default: m.TableauDeBord })))
const Missions = lazy(() => import('./pages/prestataire/Missions').then((m) => ({ default: m.Missions })))
const ListeMissions = lazy(() => import('./pages/prestataire/Missions').then((m) => ({ default: m.ListeMissions })))
const MissionEnCours = lazy(() => import('./pages/prestataire/MissionEnCours').then((m) => ({ default: m.MissionEnCours })))
const Rapport = lazy(() => import('./pages/prestataire/MissionEnCours').then((m) => ({ default: m.Rapport })))
const MissionTerminee = lazy(() => import('./pages/prestataire/MissionEnCours').then((m) => ({ default: m.MissionTerminee })))
const Disponibilites = lazy(() => import('./pages/prestataire/Disponibilites').then((m) => ({ default: m.Disponibilites })))
const Messagerie = lazy(() => import('./pages/prestataire/Messagerie').then((m) => ({ default: m.Messagerie })))
const Historique = lazy(() => import('./pages/prestataire/Historique').then((m) => ({ default: m.Historique })))
const Candidature = lazy(() => import('./pages/prestataire/Candidature').then((m) => ({ default: m.Candidature })))
const DevenirPrestataire = lazy(() => import('./pages/prestataire/Candidature').then((m) => ({ default: m.DevenirPrestataire })))
const CandidatureEnvoyee = lazy(() => import('./pages/prestataire/Candidature').then((m) => ({ default: m.CandidatureEnvoyee })))
const MiseEnPageAdmin = lazy(() => import('./pages/admin/MiseEnPageAdmin').then((m) => ({ default: m.MiseEnPageAdmin })))
const ConnexionAdmin = lazy(() => import('./pages/admin/ConnexionAdmin').then((m) => ({ default: m.ConnexionAdmin })))
const VerificationAdmin = lazy(() => import('./pages/admin/ConnexionAdmin').then((m) => ({ default: m.VerificationAdmin })))
const TableauDeBordAdmin = lazy(() => import('./pages/admin/TableauDeBordAdmin').then((m) => ({ default: m.TableauDeBordAdmin })))
const Dossiers = lazy(() => import('./pages/admin/Dossiers').then((m) => ({ default: m.Dossiers })))
const DetailMissionAdmin = lazy(() => import('./pages/admin/Dossiers').then((m) => ({ default: m.DetailMissionAdmin })))
const Affectations = lazy(() => import('./pages/admin/Affectations').then((m) => ({ default: m.Affectations })))
const Prestataires = lazy(() => import('./pages/admin/Prestataires').then((m) => ({ default: m.Prestataires })))
const Catalogue = lazy(() => import('./pages/admin/Catalogue').then((m) => ({ default: m.Catalogue })))
const Materiels = lazy(() => import('./pages/admin/Materiels').then((m) => ({ default: m.Materiels })))
const Clients = lazy(() => import('./pages/admin/Clients').then((m) => ({ default: m.Clients })))
const CommandesAdmin = lazy(() => import('./pages/admin/CommandesAdmin').then((m) => ({ default: m.CommandesAdmin })))
const DetailCommandeAdmin = lazy(() => import('./pages/admin/CommandesAdmin').then((m) => ({ default: m.DetailCommandeAdmin })))
const DetailFactureAdmin = lazy(() => import('./pages/admin/CommandesAdmin').then((m) => ({ default: m.DetailFactureAdmin })))
const Encaissements = lazy(() => import('./pages/admin/Encaissements').then((m) => ({ default: m.Encaissements })))
const Stock = lazy(() => import('./pages/admin/Stock').then((m) => ({ default: m.Stock })))
const Contrats = lazy(() => import('./pages/admin/Contrats').then((m) => ({ default: m.Contrats })))
const FactureContratAdmin = lazy(() => import('./pages/admin/Contrats').then((m) => ({ default: m.FactureContratAdmin })))
const Statistiques = lazy(() => import('./pages/admin/Statistiques').then((m) => ({ default: m.Statistiques })))
const Planning = lazy(() => import('./pages/admin/Planning').then((m) => ({ default: m.Planning })))
const CodesPromo = lazy(() => import('./pages/admin/CodesPromo').then((m) => ({ default: m.CodesPromo })))
const Depenses = lazy(() => import('./pages/admin/Depenses').then((m) => ({ default: m.Depenses })))
const Caisse = lazy(() => import('./pages/admin/Caisse').then((m) => ({ default: m.Caisse })))
const Reprises = lazy(() => import('./pages/admin/Reprises').then((m) => ({ default: m.Reprises })))
const Fournisseurs = lazy(() => import('./pages/admin/Fournisseurs').then((m) => ({ default: m.Fournisseurs })))
const FicheDepot = lazy(() => import('./pages/admin/FicheDepot').then((m) => ({ default: m.FicheDepot })))
const Inventaire = lazy(() => import('./pages/admin/Inventaire').then((m) => ({ default: m.Inventaire })))
const FicheClient = lazy(() => import('./pages/admin/FicheClient').then((m) => ({ default: m.FicheClient })))
const FactureMensuelleAdmin = lazy(() => import('./pages/admin/FicheClient').then((m) => ({ default: m.FactureMensuelleAdmin })))
const PagePropositionTechnique = lazy(() => import('./pages/prestataire/PropositionMission').then((m) => ({ default: m.PagePropositionTechnique })))
const MesPropositions = lazy(() => import('./pages/prestataire/PropositionMission').then((m) => ({ default: m.MesPropositions })))
const NotificationsTechnicien = lazy(() => import('./pages/prestataire/PropositionMission').then((m) => ({ default: m.NotificationsTechnicien })))
const DevisAdmin = lazy(() => import('./pages/admin/Devis').then((m) => ({ default: m.Devis })))
const Propositions = lazy(() => import('./pages/admin/Devis').then((m) => ({ default: m.Propositions })))
const Equipe = lazy(() => import('./pages/admin/Equipe').then((m) => ({ default: m.Equipe })))
const PaiementsPrestataires = lazy(() =>
  import('./pages/admin/PaiementsPrestataires').then((m) => ({ default: m.PaiementsPrestataires })),
)
const AvisClients = lazy(() => import('./pages/admin/AvisClients').then((m) => ({ default: m.AvisClients })))
const Contenu = lazy(() => import('./pages/admin/Contenu').then((m) => ({ default: m.Contenu })))

const charger = (element: ReactNode) => <Suspense fallback={<Chargement />}>{element}</Suspense>

/** Anciennes adresses /client/materiel/… : redirigées vers la fiche de la boutique. */
function AncienneFiche() {
  const { id = '' } = useParams()
  return <Navigate to={`/client/boutique/${id}`} replace />
}

const routeur = createBrowserRouter([
  {
    element: (
      <Notifications>
        <ScrollRestoration />
        <Experience />
        <Referencement />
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
              { path: 'panne', element: charger(<EtapePanne />) },
              { path: 'photo', element: <Navigate to="/client/devis/panne" replace /> },
              { path: 'numero', element: charger(<EtapeNumero />) },
              { path: 'confirmation', element: charger(<Confirmation />) },
            ],
          },
          { path: 'boutique', element: charger(<Boutique />) },
          { path: 'favoris', element: charger(<Favoris />) },
          { path: 'boutique/:id', element: charger(<FicheProduit />) },
          { path: 'materiel', element: <Navigate to="/client/boutique" replace /> },
          { path: 'materiel/:id', element: <AncienneFiche /> },
          { path: 'panier', element: charger(<Panier />) },
          { path: 'commande/livraison', element: charger(<Livraison />) },
          { path: 'commande/paiement', element: charger(<Paiement />) },
          { path: 'commande/paiement/:moyen', element: charger(<PaiementMobile />) },
          { path: 'commande/confirmation/:numero', element: charger(<ConfirmationCommande />) },
          { path: 'commandes', element: charger(<Commandes />) },
          { path: 'commandes/:numero', element: charger(<DetailCommande />) },
          { path: 'commandes/:numero/recu', element: charger(<RecuCommande />) },
          { path: 'commandes/:numero/facture', element: charger(<FactureCommande />) },
          { path: 'factures', element: charger(<Factures />) },
          { path: 'factures/FAC-2026-0102', element: charger(<FactureDossier />) },
          { path: 'factures/contrat/:numero', element: charger(<FactureContratClient />) },
          { path: 'connexion', element: charger(<Connexion />) },
          { path: 'inscription', element: charger(<Inscription />) },
          { path: 'mot-de-passe-oublie', element: charger(<MotDePasseOublie />) },
          { path: 'verification', element: charger(<VerificationCode />) },
          { path: 'google', element: charger(<RetourGoogle />) },
          { path: 'suivi', element: charger(<Suivi />) },
          { path: 'suivi/:code', element: charger(<Suivi />) },
          { path: 'recu/:code', element: charger(<RecuIntervention />) },
          { path: 'abonnements', element: charger(<Abonnements />) },
          { path: 'espace', element: charger(<Espace />) },
          // Note 0047 : 11 rubriques. Les anciennes adresses mènent aux nouvelles.
          { path: 'espace/devis', element: charger(<DevisEspace />) },
          { path: 'espace/installations', element: charger(<InstallationsEspace />) },
          { path: 'espace/interventions', element: charger(<InterventionsEspace />) },
          { path: 'espace/demandes', element: <Navigate to="/client/espace/interventions" replace /> },
          { path: 'espace/garanties', element: charger(<GarantiesEspace />) },
          { path: 'espace/abonnements', element: charger(<AbonnementsEspace />) },
          { path: 'espace/documents', element: charger(<DocumentsEspace />) },
          { path: 'espace/assistance', element: charger(<AssistanceEspace />) },
          { path: 'espace/messages', element: <Navigate to="/client/espace/assistance" replace /> },
          { path: 'espace/notifications', element: charger(<NotificationsEspace />) },
          { path: 'espace/profil', element: charger(<ProfilEspace />) },
          { path: 'espace/profil/organisations', element: charger(<OrganisationsEspace />) },
          { path: 'espace/profil/parametres', element: charger(<ParametresEspace />) },
          { path: 'carnet', element: charger(<Carnet />) },
          { path: 'parc', element: charger(<Parc />) },
          { path: 'parc/:id', element: charger(<Passeport />) },
          { path: 'e/:jeton', element: charger(<FichePublique />) },
          { path: 'reprise', element: charger(<Reprise />) },
          { path: 'reprise/:code', element: charger(<SuiviReprise />) },
          ...(['conditions', 'confidentialite', 'garantie', 'zones', 'reclamations'] as const).map((page) => ({
            path: page,
            element: charger(<PageLegale key={page} page={page} />),
          })),
          { path: 'aide', element: charger(<Aide />) },
          { path: '*', element: <PageIntrouvable /> },
        ],
      },
      {
        path: '/prestataire',
        element: charger(<MiseEnPagePrestataire />),
        children: [
          { index: true, element: charger(<TableauDeBord />) },
          { path: 'connexion', element: charger(<ConnexionPrestataire />) },
          { path: 'google', element: charger(<RetourGoogle />) },
          { path: 'missions', element: charger(<Missions />) },
          { path: 'missions/liste', element: charger(<ListeMissions />) },
          { path: 'missions/:code', element: charger(<MissionEnCours />) },
          { path: 'missions/:code/rapport', element: charger(<Rapport />) },
          { path: 'missions/:code/terminee', element: charger(<MissionTerminee />) },
          { path: 'missions/:code/proposition', element: charger(<PagePropositionTechnique />) },
          { path: 'propositions', element: charger(<MesPropositions />) },
          { path: 'notifications', element: charger(<NotificationsTechnicien />) },
          { path: 'disponibilites', element: charger(<Disponibilites />) },
          { path: 'messagerie', element: charger(<Messagerie />) },
          { path: 'historique', element: charger(<Historique />) },
          { path: 'devenir', element: charger(<DevenirPrestataire />) },
          { path: 'candidature', element: charger(<Candidature />) },
          { path: 'candidature/envoyee', element: charger(<CandidatureEnvoyee />) },
          { path: '*', element: <PageIntrouvable /> },
        ],
      },
      {
        path: '/admin',
        element: charger(<MiseEnPageAdmin />),
        children: [
          { index: true, element: charger(<TableauDeBordAdmin />) },
          { path: 'connexion', element: charger(<ConnexionAdmin />) },
          { path: 'verification', element: charger(<VerificationAdmin />) },
          { path: 'dossiers', element: charger(<Dossiers />) },
          { path: 'missions/:code', element: charger(<DetailMissionAdmin />) },
          { path: 'affectations', element: charger(<Affectations />) },
          { path: 'prestataires', element: charger(<Prestataires />) },
          { path: 'catalogue', element: charger(<Catalogue />) },
          { path: 'materiels', element: charger(<Materiels />) },
          { path: 'clients', element: charger(<Clients />) },
          { path: 'equipements', element: charger(<Equipements />) },
          { path: 'clients/:telephone', element: charger(<FicheClient />) },
          { path: 'factures-mensuelles/:numero', element: charger(<FactureMensuelleAdmin />) },
          { path: 'depot/:code', element: charger(<FicheDepot />) },
          { path: 'inventaire', element: charger(<Inventaire />) },
          { path: 'commandes', element: charger(<CommandesAdmin />) },
          { path: 'commandes/:numero', element: charger(<DetailCommandeAdmin />) },
          { path: 'factures/:numero', element: charger(<DetailFactureAdmin />) },
          { path: 'encaissements', element: charger(<Encaissements />) },
          { path: 'paiements', element: charger(<PaiementsPrestataires />) },
          { path: 'stock', element: charger(<Stock />) },
          { path: 'contrats', element: charger(<Contrats />) },
          { path: 'contrats/facture/:numero', element: charger(<FactureContratAdmin />) },
          { path: 'statistiques', element: charger(<Statistiques />) },
          { path: 'planning', element: charger(<Planning />) },
          { path: 'codes', element: charger(<CodesPromo />) },
          { path: 'depenses', element: charger(<Depenses />) },
          { path: 'fournisseurs', element: charger(<Fournisseurs />) },
          { path: 'caisse', element: charger(<Caisse />) },
          { path: 'reprises', element: charger(<Reprises />) },
          { path: 'devis', element: charger(<DevisAdmin />) },
          { path: 'propositions', element: charger(<Propositions />) },
          { path: 'equipe', element: charger(<Equipe />) },
          { path: 'avis', element: charger(<AvisClients />) },
          { path: 'journal', element: charger(<Contenu />) },
          { path: 'facturation', element: <Navigate to="/admin/clients" replace /> },
          { path: '*', element: <PageIntrouvable /> },
        ],
      },
      { path: '*', element: <EnConstruction /> },
    ],
  },
])

// Matériels publiés depuis l'administration. Sans réponse de Supabase, la liste de secours du code reste affichée.
// On attend la boutique au plus 2 secondes ; plus tard, elle remplace la liste de secours pour les pages suivantes.
const boutique = chargerBoutique()
  .then((materiels) => {
    if (materiels) remplacerProduits(materiels)
  })
  .catch(() => undefined)
await Promise.race([boutique, new Promise((fini) => setTimeout(fini, 2000))])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={routeur} />
  </StrictMode>,
)
