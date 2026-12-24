import { ArrowRight, Briefcase, Calendar, History, Lock, MessageSquare } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BoutonGoogle } from '../../components/BoutonGoogle'
import { CarteConnexion, classesConnexion, Ou, PageConnexion, Renvoi } from '../../components/Connexion'
import { Champ, Encart } from '../../components/ui'
import { ecrire, useConsole } from '../../donnees/console'
import { contact } from '../../mise-en-page/contact'
import { serveurActif } from '../../serveur'

const points = [
  [Briefcase, 'Missions affectées par l’administration Hud Hud'],
  [Calendar, 'Disponibilités, horaires et zones couvertes'],
  [MessageSquare, 'Messagerie de coordination sécurisée'],
  [History, 'Historique des interventions et notes'],
] as const

/** Figma : « Prestataire Connexion » (1325:170337). */
export function ConnexionPrestataire() {
  const { prestataireConnecte } = useConsole()
  const { state } = useLocation()
  const [erreur, setErreur] = useState('')
  const [oubli, setOubli] = useState(false)
  if (prestataireConnecte) return <Navigate to={state?.vers ?? '/prestataire'} replace />

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    if (!String(champs.get('contact')).trim() || !champs.get('secret')) {
      setErreur('Saisissez votre identifiant et votre mot de passe.')
      return
    }
    ecrire({ prestataireConnecte: true, prestataireGoogle: '' })
  }

  return (
    <PageConnexion
      accueil="/client"
      site="Espace Prestataire"
      accroche="Gérez vos missions en toute simplicité"
      points={points}
      bas={`Besoin d’aide ? ${contact.telephone}`}
    >
      <CarteConnexion
        titre="Connexion prestataire"
        intro={
          serveurActif
            ? 'Connectez-vous avec votre compte Google. L’administration l’autorise une fois votre profil validé.'
            : 'Utilisez l’identifiant communiqué par l’administration après la validation de votre profil.'
        }
      >
        <BoutonGoogle role="prestataire" />
        {/* Identifiant et mot de passe : seulement en démonstration (compte fictif de Moussa Diop). */}
        {!serveurActif && (
          <>
            <form onSubmit={soumettre} onChange={() => setErreur('')} noValidate>
              {erreur && (
                <Encart ton="erreur" rond={false} role="alert">
                  {erreur}
                </Encart>
              )}
              <Champ label="Téléphone ou courriel" name="contact" autoComplete="username" placeholder="+221 77 000 00 00" />
              <Champ label="Mot de passe" name="secret" type="password" icone={Lock} autoComplete="off" placeholder="••••••••••" />
              <div className={classesConnexion.ligne}>
                <span>Accès réservé aux profils validés</span>
                <button type="button" className={classesConnexion.lien} onClick={() => setOubli(true)}>
                  Mot de passe oublié ?
                </button>
              </div>
              {oubli && (
                <Encart rond={false} role="status">
                  L’administration vous redonne un accès au {contact.telephone}.
                </Encart>
              )}
              <Bouton type="submit" variante="marine" taille="large">
                Se connecter
                <ArrowRight size={16} aria-hidden="true" />
              </Bouton>
            </form>
            <Encart ton="attente" rond={false}>
              Démonstration : n’importe quel identifiant ouvre le compte fictif de Moussa Diop. N’utilisez pas un vrai mot de passe.
            </Encart>
            <Ou />
          </>
        )}
        <Renvoi question="Pas encore prestataire ?">
          <Link to="/prestataire/candidature">Déposer une candidature</Link>
        </Renvoi>
      </CarteConnexion>
    </PageConnexion>
  )
}
