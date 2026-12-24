import { ArrowRight, Briefcase, Calendar, Clock, History, MessageSquare, Phone, RefreshCw } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { CarteConnexion, classesConnexion, PageConnexion } from '../../components/Connexion'
import { Champ, Encart } from '../../components/ui'
import { ecrire } from '../../donnees/console'
import { oublierEspace } from '../../donnees/espaceClient'
import { oublierMissions } from '../../donnees/espacePrestataire'
import { connecter } from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import { deconnecterCompte, enregistrerProfil, lireProfil, terminerGoogle, type Profil, type Role } from '../../serveur'
import { EXEMPLE_NUMERO, lireNumero } from '../devis/telephone'

const pointsClient = [
  [Briefcase, 'Suivi de vos dossiers en temps réel'],
  [Calendar, 'Commandes de matériel et abonnements TPE'],
  [MessageSquare, 'Factures et garanties écrites au même endroit'],
  [History, 'Historique de vos interventions'],
] as const

const pointsPrestataire = [
  [Briefcase, 'Missions affectées par l’administration Hud Hud'],
  [Calendar, 'Disponibilités, horaires et zones couvertes'],
  [MessageSquare, 'Messagerie de coordination sécurisée'],
  [History, 'Historique des interventions et notes'],
] as const

type Etape =
  | { quoi: 'chargement' }
  | { quoi: 'erreur' }
  | { quoi: 'telephone'; nom: string; courriel: string; telephone: string }
  | { quoi: 'attente'; profil: Profil }
  | { quoi: 'entree'; vers: string }

const lisible = (t: string) => t.replace(/^\+221(..)(...)(..)(..)$/, '+221 $1 $2 $3 $4')

// Le code de Google ne sert qu'une fois : le double rendu de développement ne doit pas le rejouer.
const retours = new Map<string, ReturnType<typeof terminerGoogle>>()

/** Retour de Google : le téléphone est exigé avant d'entrer, pour le client comme pour le prestataire. */
export function RetourGoogle() {
  const [params] = useSearchParams()
  const role: Role = useLocation().pathname.startsWith('/prestataire') ? 'prestataire' : 'client'
  const code = params.get('code')
  const [etape, setEtape] = useState<Etape>({ quoi: 'chargement' })
  const [erreurs, setErreurs] = useState<{ nom?: string; telephone?: string; envoi?: string }>({})
  const [envoi, setEnvoi] = useState(false)
  /** Résultat du bouton « Vérifier mon accès » sur l'écran d'attente. */
  const [verification, setVerification] = useState<{ ton: 'attente' | 'erreur'; texte: string; expiree?: boolean } | null>(null)

  function entrer(profil: Profil) {
    if (role === 'client') {
      oublierEspace()
      connecter({ nom: profil.nom, contact: lisible(profil.telephone), google: true })
      return setEtape({ quoi: 'entree', vers: '/client/espace' })
    }
    if (!profil.acces_prestataire) return setEtape({ quoi: 'attente', profil })
    oublierMissions()
    ecrire({ prestataireConnecte: true, prestataireGoogle: profil.prestataire ?? profil.nom })
    setEtape({ quoi: 'entree', vers: '/prestataire' })
  }

  /** Relit l'accord de l'administration sans repasser par Google. */
  async function verifierAcces(discret = false) {
    if (!discret) setEnvoi(true)
    try {
      const profil = await lireProfil()
      if (!profil) {
        setVerification({ ton: 'erreur', texte: 'Votre session a expiré. Reconnectez-vous avec Google.', expiree: true })
        return
      }
      if (profil.acces_prestataire) return entrer(profil)
      const maintenant = new Date()
      const h = `${String(maintenant.getHours()).padStart(2, '0')} h ${String(maintenant.getMinutes()).padStart(2, '0')}`
      if (!discret)
        setVerification({
          ton: 'attente',
          texte: `Vérifié à ${h} : votre accès n’est pas encore ouvert. Réessayez après l’accord de l’administration.`,
        })
    } catch {
      if (!discret) setVerification({ ton: 'erreur', texte: 'Vérification impossible pour le moment. Vérifiez votre connexion et réessayez.' })
    } finally {
      setEnvoi(false)
    }
  }

  // En attente : nouvelle vérification, sans message, quand le prestataire revient sur l'application.
  const enAttente = etape.quoi === 'attente'
  useEffect(() => {
    if (!enAttente) return
    const relire = () => document.visibilityState === 'visible' && void verifierAcces(true)
    document.addEventListener('visibilitychange', relire)
    return () => document.removeEventListener('visibilitychange', relire)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enAttente])

  useEffect(() => {
    let vivant = true
    const cle = code ?? ''
    if (!retours.has(cle)) retours.set(cle, terminerGoogle(code))
    void (async () => {
      try {
        const compte = await retours.get(cle)!
        if (!vivant) return
        if (!compte) return setEtape({ quoi: 'erreur' })
        const profil = await lireProfil()
        if (!vivant) return
        // Tout profil ouvre l'espace client ; côté prestataire, un simple client complète d'abord son profil.
        if (profil && (role === 'client' || profil.role === 'prestataire' || profil.acces_prestataire)) entrer(profil)
        else
          setEtape({ quoi: 'telephone', nom: profil?.nom || compte.nom, courriel: compte.courriel, telephone: profil?.telephone ?? '' })
      } catch {
        if (vivant) setEtape({ quoi: 'erreur' })
      }
    })()
    return () => {
      vivant = false
    }
    // entrer ne change pas d'un rendu à l'autre pour un même rôle.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, role])

  async function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const nom = String(champs.get('nom') ?? '').trim()
    const lu = lireNumero(String(champs.get('telephone') ?? ''))
    const trouvees = {
      nom: nom.length < 2 ? 'Indiquez votre prénom et votre nom.' : undefined,
      telephone: 'erreur' in lu ? lu.erreur : undefined,
    }
    setErreurs(trouvees)
    if (trouvees.nom || 'erreur' in lu) {
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${trouvees.nom ? 'nom' : 'telephone'}"]`)?.focus()
      return
    }
    setEnvoi(true)
    try {
      entrer(await enregistrerProfil(role, nom, lu.numero))
    } catch {
      setErreurs({ envoi: 'Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.' })
    } finally {
      setEnvoi(false)
    }
  }

  async function changerDeCompte() {
    await deconnecterCompte()
    setEtape({ quoi: 'entree', vers: role === 'client' ? '/client/connexion' : '/prestataire/connexion' })
  }

  if (etape.quoi === 'entree') return <Navigate to={etape.vers} replace />

  const prestataire = role === 'prestataire'
  return (
    <PageConnexion
      accueil="/client"
      site={prestataire ? 'Espace Prestataire' : 'Espace Client'}
      accroche={prestataire ? 'Gérez vos missions en toute simplicité' : 'Suivez vos demandes en toute simplicité'}
      points={prestataire ? pointsPrestataire : pointsClient}
      bas={`Besoin d’aide ? ${contact.telephone}`}
    >
      {etape.quoi === 'chargement' && (
        <CarteConnexion titre="Connexion avec Google" intro="Vérification de votre compte en cours…">
          <span role="status" className="visuellement-cache">
            Chargement
          </span>
        </CarteConnexion>
      )}

      {etape.quoi === 'erreur' && (
        <CarteConnexion titre="Connexion interrompue" intro="Google n’a pas confirmé votre compte. Vous n’avez rien perdu : recommencez.">
          <Bouton to={prestataire ? '/prestataire/connexion' : '/client/connexion'} variante="marine" taille="large">
            Revenir à la connexion
          </Bouton>
        </CarteConnexion>
      )}

      {etape.quoi === 'telephone' && (
        <CarteConnexion
          titre="Dernière étape : votre téléphone"
          intro={
            prestataire
              ? 'L’administration vous joint à ce numéro pour vos missions. Il servira aussi à relier votre compte à votre profil prestataire.'
              : 'Nous vous joignons à ce numéro pour vos interventions et vos livraisons. Vos dossiers et commandes y sont rattachés.'
          }
        >
          <form onSubmit={soumettre} onChange={() => setErreurs({})} noValidate>
            {erreurs.envoi && (
              <Encart ton="erreur" rond={false} role="alert">
                {erreurs.envoi}
              </Encart>
            )}
            {etape.courriel && (
              <p>
                Compte Google : <b>{etape.courriel}</b>
              </p>
            )}
            <Champ
              label="Nom complet"
              name="nom"
              autoComplete="name"
              defaultValue={etape.nom}
              placeholder="Prénom et nom"
              erreur={erreurs.nom}
            />
            <Champ
              label="Téléphone (obligatoire)"
              name="telephone"
              type="tel"
              inputMode="tel"
              icone={Phone}
              autoComplete="tel"
              defaultValue={lisible(etape.telephone)}
              placeholder={EXEMPLE_NUMERO}
              required
              erreur={erreurs.telephone}
            />
            <Bouton type="submit" variante="marine" taille="large" chargement={envoi}>
              {envoi ? 'Enregistrement…' : 'Continuer'}
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
          </form>
          <p>
            <button type="button" className={classesConnexion.lien} onClick={changerDeCompte}>
              Utiliser un autre compte
            </button>
          </p>
        </CarteConnexion>
      )}

      {etape.quoi === 'attente' && (
        <CarteConnexion
          titre="Compte enregistré"
          intro={`Merci ${etape.profil.nom}. L’administration doit relier ce compte à votre profil prestataire validé avant l’ouverture de votre espace.`}
        >
          <Encart ton="attente" rond={false} role="status">
            <Clock size={16} aria-hidden="true" /> Numéro enregistré : {lisible(etape.profil.telephone)}. Vous serez prévenu à ce numéro.
          </Encart>
          <p>
            Ce n’est pas le numéro de votre candidature ?{' '}
            <button
              type="button"
              className={classesConnexion.lien}
              onClick={() =>
                setEtape({
                  quoi: 'telephone',
                  nom: etape.profil.nom,
                  courriel: etape.profil.courriel,
                  telephone: etape.profil.telephone,
                })
              }
            >
              Modifier mon numéro
            </button>
          </p>
          {verification && (
            <Encart ton={verification.ton} rond={false} role="alert">
              {verification.texte}
            </Encart>
          )}
          {verification?.expiree ? (
            <Bouton to="/prestataire/connexion" variante="marine" taille="large" onClick={() => void deconnecterCompte()}>
              Se reconnecter
            </Bouton>
          ) : (
            <Bouton variante="marine" taille="large" chargement={envoi} onClick={() => void verifierAcces()}>
              <RefreshCw size={16} aria-hidden="true" />
              Vérifier mon accès
            </Bouton>
          )}
          <Bouton to="/prestataire/candidature" variante="contour" taille="large">
            Pas encore de candidature ? Déposer mon profil
          </Bouton>
          <p>
            Toujours en attente ? Appelez le {contact.telephone}.{' '}
            <Link to="/client" className={classesConnexion.lien} onClick={() => void deconnecterCompte()}>
              Revenir au site
            </Link>
          </p>
        </CarteConnexion>
      )}
    </PageConnexion>
  )
}
