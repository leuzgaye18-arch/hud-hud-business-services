import { ArrowRight, Clock } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { CarteConnexion, classesConnexion, CodeSixChiffres, Renvoi } from '../../components/Connexion'
import { Encart } from '../../components/ui'
import { CODE_DEMO, useCode } from '../../components/useCode'
import { connecter, creerCompte } from '../../donnees/magasin'
import { PageCompte, type Verification } from './PageCompte'

/** Figma : « Client Vérification OTP » : envoi, code envoyé, incorrect, expiré, validé (1325:172806 à 172998). */
export function VerificationCode() {
  const demande = useLocation().state as Verification | null
  const naviguer = useNavigate()
  const otp = useCode()
  const [envoi, setEnvoi] = useState(true)
  const [valide, setValide] = useState(false)

  useEffect(() => {
    if (!envoi) return
    const t = setTimeout(() => setEnvoi(false), 1200)
    return () => clearTimeout(t)
  }, [envoi])

  if (!demande) return <Navigate to="/client/connexion" replace />
  const { nom, contact, nouveau } = demande
  const courriel = contact.includes('@')
  const vers = courriel ? `par e-mail à ${contact}` : `par SMS au ${contact}`
  const changer = nouveau ? '/client/inscription' : '/client/mot-de-passe-oublie'

  const renvoyer = () => {
    otp.renvoyer()
    setEnvoi(true)
  }

  function verifier(e: FormEvent) {
    e.preventDefault()
    if (!otp.verifier()) return
    if (nouveau) creerCompte({ nom, contact })
    setValide(true)
  }

  if (valide)
    return (
      <PageCompte>
        <CarteConnexion
          titre={courriel ? 'Courriel vérifié' : 'Numéro vérifié'}
          intro={`Merci ${nom.split(' ')[0]}, votre identité est confirmée. Vous accédez à votre espace.`}
        >
          <Encart ton="succes" rond={false} role="status">
            <b>Vérification réussie</b>
            <br />
            Votre accès de démonstration est prêt.
          </Encart>
          <Bouton
            variante="marine"
            taille="large"
            onClick={() => {
              connecter({ nom, contact })
              naviguer('/client/espace', { replace: true })
            }}
          >
            Accéder à mon espace
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        </CarteConnexion>
      </PageCompte>
    )

  if (envoi)
    return (
      <PageCompte>
        <CarteConnexion titre="Envoi du code" intro={`Nous envoyons un code à 6 chiffres ${vers}.`}>
          <CodeSixChiffres valeur="" onChange={() => {}} disabled />
          <p className={classesConnexion.attente} role="status">
            <Clock size={14} aria-hidden="true" />
            Patientez quelques secondes
          </p>
          <Bouton variante="marine" taille="large" disabled>
            Envoi en cours
          </Bouton>
          <Renvoi question={courriel ? 'Courriel incorrect ?' : 'Numéro incorrect ?'}>
            <Link to={changer}>{courriel ? 'Changer de courriel' : 'Changer de numéro'}</Link>
          </Renvoi>
        </CarteConnexion>
      </PageCompte>
    )

  if (otp.expire)
    return (
      <PageCompte>
        <CarteConnexion titre="Code expiré" intro="Pour votre sécurité, un code n’est valable que 5 minutes.">
          <Encart ton="attente" rond={false} role="alert">
            Le code envoyé à {otp.heureEnvoi} a expiré.
          </Encart>
          <Bouton variante="marine" taille="large" onClick={renvoyer}>
            Recevoir un nouveau code
          </Bouton>
        </CarteConnexion>
      </PageCompte>
    )

  return (
    <PageCompte>
      <CarteConnexion
        titre={otp.erreur ? 'Code incorrect' : 'Vérification du code'}
        intro={
          otp.erreur
            ? `Le code saisi ne correspond pas à celui envoyé ${courriel ? 'à' : 'au'} ${contact}.`
            : `Code envoyé ${vers}. Saisissez les 6 chiffres.`
        }
      >
        <form onSubmit={verifier} noValidate>
          <CodeSixChiffres valeur={otp.code} onChange={otp.saisir} erreur={otp.erreur} disabled={otp.bloque} />
          {otp.reste > 0 && (
            <p className={classesConnexion.attente}>
              <Clock size={14} aria-hidden="true" />
              Renvoyer le code dans {otp.compteur}
            </p>
          )}
          <Bouton type="submit" variante="marine" taille="large" disabled={otp.bloque}>
            Valider le code
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        </form>
        <Encart ton="attente" rond={false}>
          Démonstration : aucun message n’est envoyé. Le code est {CODE_DEMO}.
        </Encart>
        {(otp.reste === 0 || otp.bloque) && (
          <Renvoi question="Code non reçu ?">
            <button type="button" onClick={renvoyer}>
              Renvoyer le code
            </button>
          </Renvoi>
        )}
      </CarteConnexion>
    </PageCompte>
  )
}
