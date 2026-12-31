import { Bell, Briefcase, Calendar, FileText, History, LayoutDashboard, MessageSquare, RefreshCw, UserPlus, WifiOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Chargement } from '../../components/Chargement'
import { Console } from '../../components/Console'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { ecrire, estActive } from '../../donnees/console'
import {
  envoyerRapportsEnAttente,
  oublierMissions,
  oublierRapport,
  rechargerMissions,
  useRapportsEnAttente,
  type RapportEnAttente,
} from '../../donnees/espacePrestataire'
import { useNonLusPrestataire } from '../../donnees/messagerie'
import { envoyerPhotosEnAttente } from '../../donnees/photosEnAttente'
import { contact } from '../../mise-en-page/contact'
import { deconnecterCompte, serveurActif } from '../../serveur'
import { useMoi } from './moi'
import { useNonLuesTechnicien } from './PropositionMission'

const publiques = ['/prestataire/connexion', '/prestataire/google', '/prestataire/devenir', '/prestataire/candidature']

/** Figma : cadre « Prestataire ». La connexion et la candidature s'ouvrent sans compte. */
export function MiseEnPagePrestataire() {
  const { pathname } = useLocation()
  const { prestataireConnecte, moi, missions, reel } = useMoi()
  const publique = publiques.some((p) => pathname.startsWith(p))
  const actif = Boolean(reel)
  // Pastille « 4. Messagerie » : messages de la coordination pas encore lus.
  const notifications = useNonLuesTechnicien()
  const nonLus = useNonLusPrestataire(reel?.etat === 'pret' && !pathname.startsWith('/prestataire/messagerie'))

  // Vraies missions : relues à l'ouverture, à chaque écran et au retour sur l'application.
  useEffect(() => {
    if (actif) void rechargerMissions()
  }, [actif, pathname])
  useEffect(() => {
    if (!actif) return
    const relire = () => document.visibilityState === 'visible' && void rechargerMissions()
    document.addEventListener('visibilitychange', relire)
    return () => document.removeEventListener('visibilitychange', relire)
  }, [actif])
  // Migration 0028 : les rapports gardés sans réseau repartent seuls au retour du réseau.
  const enAttente = useRapportsEnAttente()
  useEffect(() => {
    if (!actif) return
    // Migration 0029 : les photos gardées partent aussi, même sans rapport en attente.
    const renvoyer = () => void envoyerPhotosEnAttente().then(() => envoyerRapportsEnAttente(), () => envoyerRapportsEnAttente())
    renvoyer()
    window.addEventListener('online', renvoyer)
    return () => window.removeEventListener('online', renvoyer)
  }, [actif])

  const quitter = () => {
    ecrire({ prestataireConnecte: false, prestataireGoogle: '' })
    oublierMissions()
    void deconnecterCompte()
  }
  if (!prestataireConnecte && !publique)
    return <Navigate to="/prestataire/connexion" state={{ vers: pathname }} replace />

  const avecMenu = prestataireConnecte && !['/prestataire/connexion', '/prestataire/google'].some((p) => pathname.startsWith(p))
  return (
    <Console
      accueil={prestataireConnecte ? '/prestataire' : '/client'}
      reel={serveurActif || Boolean(reel)}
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
                { vers: '/prestataire/notifications', icone: Bell, nom: 'Notifications', texte: 'Envoyées par Hud Hud', compteur: notifications },
                { vers: '/prestataire/propositions', icone: FileText, nom: 'Mes propositions', texte: 'Sans prix, validées par Hud Hud' },
                { vers: '/prestataire/disponibilites', icone: Calendar, nom: '3. Disponibilités', texte: 'Statut, horaires & zones' },
                {
                  vers: '/prestataire/messagerie',
                  icone: MessageSquare,
                  nom: '4. Messagerie Coordination',
                  texte: 'Contacter l’administration',
                  compteur: nonLus,
                },
                { vers: '/prestataire/historique', icone: History, nom: '5. Historique', texte: 'Missions clôturées & notes' },
                { vers: '/prestataire/candidature', icone: UserPlus, nom: 'Nouvelle candidature', texte: 'Déposer un profil (5 étapes)' },
              ],
              profil: {
                photo: moi.photo,
                nom: moi.nom,
                texte: moi.statut === 'suspendu' ? 'Prestataire suspendu' : 'Prestataire validé',
              },
              onQuitter: quitter,
            }
          : undefined
      }
    >
      {actif && enAttente.length > 0 && <RapportsEnAttente liste={enAttente} />}
      {!reel || publique || reel.etat === 'pret' ? (
        <Outlet />
      ) : reel.etat === 'chargement' ? (
        <Chargement />
      ) : (
        <PageConsole>
          <h1 className="visuellement-cache">Espace prestataire</h1>
          <Encart ton={reel.etat === 'ferme' ? 'attente' : 'erreur'} rond={false} role="alert">
            {reel.etat === 'ferme'
              ? 'Votre accès à l’espace prestataire n’est plus ouvert. Contactez la coordination Hud Hud.'
              : 'Vos missions n’ont pas pu être chargées. Vérifiez votre connexion.'}
          </Encart>
          <div>
            {reel.etat === 'erreur' ? (
              <Bouton onClick={() => void rechargerMissions()}>Réessayer</Bouton>
            ) : (
              <Bouton variante="contour" to="/prestataire/connexion" onClick={quitter}>
                Se déconnecter
              </Bouton>
            )}
          </div>
        </PageConsole>
      )}
    </Console>
  )
}

/** Bandeau des rapports gardés sur le téléphone en attendant le réseau. */
function RapportsEnAttente({ liste }: { liste: RapportEnAttente[] }) {
  const [essai, setEssai] = useState(false)
  const bloques = liste.filter((r) => r.erreur)
  const attente = liste.length - bloques.length
  const reessayer = async () => {
    setEssai(true)
    await envoyerRapportsEnAttente()
    setEssai(false)
  }
  return (
    <div className={`${styles.envoi} ${styles.bandeauReseau}`} role="status">
      {attente > 0 && (
        <Encart ton="attente" rond={false}>
          <WifiOff size={16} aria-hidden="true" /> En attente de réseau : {attente} rapport{attente > 1 ? 's' : ''} gardé{attente > 1 ? 's' : ''} sur ce
          téléphone ({liste.filter((r) => !r.erreur).map((r) => r.code).join(', ')}). Envoi automatique dès le retour du réseau.
        </Encart>
      )}
      {bloques.map((r) => (
        <Encart key={r.code} ton="erreur" rond={false}>
          Rapport {r.code} non envoyé : {r.erreur}{' '}
          <Bouton variante="contour" taille="petit" onClick={() => oublierRapport(r.code)}>
            Le refaire depuis la mission
          </Bouton>
        </Encart>
      ))}
      {attente > 0 && (
        <div>
          <Bouton variante="contour" disabled={essai} onClick={() => void reessayer()}>
            <RefreshCw size={14} aria-hidden="true" /> {essai ? 'Envoi…' : 'Réessayer'}
          </Bouton>
        </div>
      )}
    </div>
  )
}
