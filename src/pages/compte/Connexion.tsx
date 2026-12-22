import { ArrowRight, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BoutonGoogle } from '../../components/BoutonGoogle'
import { CarteConnexion, classesConnexion, Ou, Renvoi } from '../../components/Connexion'
import { Case, Champ, Encart } from '../../components/ui'
import { compteDemo, connecter, trouverCompte } from '../../donnees/magasin'
import { NoteCompte, PageCompte } from './PageCompte'

/** Figma : « Client Connexion » (1325:170140) et l'erreur d'identifiants (1325:194744). */
export function Connexion() {
  const naviguer = useNavigate()
  const { state } = useLocation()
  const [erreur, setErreur] = useState('')

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const compte = trouverCompte(String(champs.get('contact')))
    if (!compte || !champs.get('secret')) {
      setErreur('Identifiant ou mot de passe incorrect. Réessayez ou utilisez « Mot de passe oublié ».')
      return
    }
    connecter(compte, champs.has('garder'))
    naviguer(state?.vers ?? '/client/espace', { replace: true })
  }

  return (
    <PageCompte>
      <CarteConnexion
        titre="Connexion client"
        intro="Entrez votre téléphone ou votre courriel pour retrouver vos dossiers, commandes et factures."
      >
        <BoutonGoogle role="client" />
        <form onSubmit={soumettre} onChange={() => setErreur('')} noValidate>
          {erreur && (
            <Encart ton="erreur" rond={false} role="alert">
              {erreur}
            </Encart>
          )}
          <Champ label="Téléphone ou courriel" name="contact" autoComplete="username" placeholder="+221 77 000 00 00" />
          <Champ
            label="Mot de passe"
            name="secret"
            type="password"
            icone={Lock}
            autoComplete="current-password"
            placeholder="••••••••••"
          />
          <div className={classesConnexion.ligne}>
            <Case name="garder">Rester connecté</Case>
            <Link to="/client/mot-de-passe-oublie">Mot de passe oublié ?</Link>
          </div>
          <Bouton type="submit" variante="marine" taille="large">
            Se connecter
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        </form>
        <NoteCompte>Compte d’essai : {compteDemo.contact}, avec n’importe quel mot de passe.</NoteCompte>
        <Ou />
        <Renvoi question="Pas encore de compte ?">
          <Link to="/client/inscription">Créer un compte</Link>
        </Renvoi>
      </CarteConnexion>
    </PageCompte>
  )
}
