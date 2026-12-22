import { Briefcase, Calendar, History, LayoutDashboard, MessageSquare, UserPlus } from 'lucide-react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Console } from '../../components/Console'
import { ecrire, estActive } from '../../donnees/console'
import { contact } from '../../mise-en-page/contact'
import { deconnecterCompte } from '../../serveur'
import { useMoi } from './moi'

const publiques = ['/prestataire/connexion', '/prestataire/google', '/prestataire/devenir', '/prestataire/candidature']

/** Figma : cadre « Prestataire ». La connexion et la candidature s'ouvrent sans compte. */
export function MiseEnPagePrestataire() {
  const { pathname } = useLocation()
  const { prestataireConnecte, moi, missions } = useMoi()
  const publique = publiques.some((p) => pathname.startsWith(p))
  if (!prestataireConnecte && !publique)
    return <Navigate to="/prestataire/connexion" state={{ vers: pathname }} replace />

  const avecMenu = prestataireConnecte && !['/prestataire/connexion', '/prestataire/google'].some((p) => pathname.startsWith(p))
  return (
    <Console
      accueil={prestataireConnecte ? '/prestataire' : '/client'}
      pied={['Hud Hud Prestataires · Espace de travail terrain', `Support prestataires : ${contact.whatsapp}`]}
      menu={
        avecMenu
          ? {
              surtitre: 'Espace Prestataire',
              titre: 'Hud Hud Prestataires',
              liens: [
                { vers: '/prestataire', exact: true, icone: LayoutDashboard, nom: '1. Tableau de bord', texte: 'Vue d’ensemble & étapes' },
                {
                  vers: '/prestataire/missions',
                  icone: Briefcase,
                  nom: '2. Mes missions',
                  texte: 'Accepter & exécuter',
                  compteur: missions.filter(estActive).length,
                },
                { vers: '/prestataire/disponibilites', icone: Calendar, nom: '3. Disponibilités', texte: 'Statut, horaires & zones' },
                { vers: '/prestataire/messagerie', icone: MessageSquare, nom: '4. Messagerie Coordination', texte: 'Contacter l’administration' },
                { vers: '/prestataire/historique', icone: History, nom: '5. Historique', texte: 'Missions clôturées & notes' },
                { vers: '/prestataire/candidature', icone: UserPlus, nom: 'Nouvelle candidature', texte: 'Déposer un profil (5 étapes)' },
              ],
              profil: {
                photo: moi.photo,
                nom: moi.nom,
                texte: moi.statut === 'suspendu' ? 'Prestataire suspendu' : 'Prestataire validé',
              },
              onQuitter: () => {
                ecrire({ prestataireConnecte: false })
                void deconnecterCompte()
              },
            }
          : undefined
      }
    >
      <Outlet />
    </Console>
  )
}
