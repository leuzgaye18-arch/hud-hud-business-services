import { ArrowRight, Clock, FileCheck, Lock, ShieldCheck, User } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { CarteConnexion, classesConnexion, CodeSixChiffres, PageConnexion, Renvoi } from '../../components/Connexion'
import styles from '../../components/espaces.module.css'
import { Champ, Encart } from '../../components/ui'
import { CODE_DEMO, useCode } from '../../components/useCode'
import { connecterAdmin, useAdmin } from '../../donnees/administration'
import { ecrire } from '../../donnees/console'
import { contact } from '../../mise-en-page/contact'
import { serveurActif } from '../../serveur'

const points = [
  [ShieldCheck, 'Accès réservé au personnel autorisé'],
  [FileCheck, 'Journal d’activité et traçabilité de chaque action'],
  [User, 'Validation des prestataires et affectation des missions'],
] as const

/** Figma : « Admin Connexion » (1325:171594). */
export function ConnexionAdmin() {
  const { adminConnecte } = useAdmin()
  const { state } = useLocation()
  const naviguer = useNavigate()
  const [erreur, setErreur] = useState('')
  const [oubli, setOubli] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  if (adminConnecte) return <Navigate to={state?.vers ?? '/admin'} replace />

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const courriel = String(champs.get('courriel')).trim()
    const secret = String(champs.get('secret'))
    if (!/^\S+@\S+$/.test(courriel) || !secret) {
      setErreur('Saisissez votre courriel professionnel et votre mot de passe.')
      return
    }
    if (serveurActif) {
      setEnvoi(true)
      setErreur(await connecterAdmin(courriel, secret))
      setEnvoi(false)
      return
    }
    naviguer('/admin/verification', { state: { verifier: true, vers: state?.vers } })
  }

  return (
    <PageConnexion
      accueil="/client"
      site="Administration Centrale"
      accroche="Pilotez Hud Hud en toute sécurité"
      points={points}
      bas={serveurActif ? 'Accès restreint · Chaque action est enregistrée' : 'Accès restreint · Toute connexion est enregistrée'}
    >
      <CarteConnexion
        titre="Connexion administrateur"
        intro={
          serveurActif
            ? 'Saisissez le courriel et le mot de passe de votre compte Hud Hud.'
            : 'Saisissez vos identifiants. Un code de vérification vous sera ensuite demandé.'
        }
      >
        <form onSubmit={soumettre} onChange={() => setErreur('')} noValidate>
          {erreur && (
            <Encart ton="erreur" rond={false} role="alert">
              {erreur}
            </Encart>
          )}
          <Champ label="Courriel professionnel" name="courriel" type="email" autoComplete="username" placeholder="admin@hudhud-services.sn" />
          <Champ label="Mot de passe" name="secret" type="password" icone={Lock} autoComplete={serveurActif ? 'current-password' : 'off'} placeholder="••••••••••••" />
          <div className={classesConnexion.ligne}>
            <span>Accès protégé</span>
            <button type="button" className={classesConnexion.lien} onClick={() => setOubli(true)}>
              Mot de passe oublié ?
            </button>
          </div>
          {oubli && (
            <Encart rond={false} role="status">
              Demandez un nouvel accès au responsable Hud Hud : {contact.telephone}.
            </Encart>
          )}
          <Bouton type="submit" taille="large" chargement={envoi}>
            {envoi ? 'Connexion en cours…' : serveurActif ? 'Se connecter' : 'Continuer'}
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        </form>
        {!serveurActif && (
          <Encart ton="attente" rond={false}>
            Démonstration : n’importe quel courriel et mot de passe conviennent, et toutes les données sont fictives. N’utilisez
            pas un vrai mot de passe.
          </Encart>
        )}
      </CarteConnexion>
    </PageConnexion>
  )
}

/** Figma : « Admin Vérification en deux étapes » (1325:171629). */
export function VerificationAdmin() {
  const { adminConnecte } = useAdmin()
  const { state } = useLocation()
  const otp = useCode()
  if (adminConnecte) return <Navigate to={state?.vers ?? '/admin'} replace />
  if (serveurActif || !state?.verifier) return <Navigate to="/admin/connexion" replace />

  function verifier(e: FormEvent) {
    e.preventDefault()
    if (!otp.expire && otp.verifier()) ecrire({ adminConnecte: true })
  }

  return (
    <div className={styles.centre}>
      <div className={styles.verification}>
        <CarteConnexion
          titre="Vérification en deux étapes"
          intro="Entrez le code à 6 chiffres envoyé par SMS au numéro se terminant par 90."
        >
          <form onSubmit={verifier} noValidate>
            <CodeSixChiffres
              valeur={otp.code}
              onChange={otp.saisir}
              erreur={otp.expire ? 'Ce code a expiré. Demandez un nouveau code.' : otp.erreur}
              disabled={otp.bloque || otp.expire}
            />
            {otp.reste > 0 && !otp.bloque ? (
              <p className={classesConnexion.attente}>
                <Clock size={14} aria-hidden="true" />
                Renvoyer le code dans {otp.compteur}
              </p>
            ) : (
              <Renvoi question="Code non reçu ?">
                <button type="button" onClick={otp.renvoyer}>
                  Renvoyer le code
                </button>
              </Renvoi>
            )}
            <Bouton type="submit" variante="marine" taille="large" disabled={otp.bloque || otp.expire}>
              Vérifier et accéder
            </Bouton>
          </form>
          <Encart ton="attente" rond={false}>
            Démonstration : aucun SMS n’est envoyé. Le code est {CODE_DEMO}.
          </Encart>
          <Link to="/admin/connexion" className={styles.moyen}>
            Retour à la connexion
          </Link>
        </CarteConnexion>
      </div>
    </div>
  )
}
