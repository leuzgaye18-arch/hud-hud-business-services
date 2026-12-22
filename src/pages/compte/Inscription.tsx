import { ArrowRight, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BoutonGoogle } from '../../components/BoutonGoogle'
import { CarteConnexion, Ou, Renvoi } from '../../components/Connexion'
import { Champ } from '../../components/ui'
import { trouverCompte } from '../../donnees/magasin'
import { lireContact, NoteCompte, PageCompte, type Verification } from './PageCompte'

type Erreurs = { nom?: string; contact?: string; secret?: string }

/** Figma : « Client Créer un compte » (1325:170188) et « Client Mot de passe oublié » (1325:170236). */
function FormulaireCompte({ oubli = false }: { oubli?: boolean }) {
  const naviguer = useNavigate()
  const [erreurs, setErreurs] = useState<Erreurs>({})

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const lu = lireContact(String(champs.get('contact')))
    const nom = String(champs.get('nom') ?? '').trim()
    const compte = 'contact' in lu ? trouverCompte(lu.contact) : undefined
    const trouvees: Erreurs = {
      nom: !oubli && nom.length < 2 ? 'Indiquez votre prénom et votre nom.' : undefined,
      contact:
        'erreur' in lu
          ? lu.erreur
          : oubli && !compte
            ? 'Aucun compte avec ce contact dans ce navigateur.'
            : !oubli && compte
              ? 'Un compte existe déjà avec ce contact. Connectez-vous.'
              : undefined,
      secret: String(champs.get('secret')).length < 8 ? 'Choisissez au moins 8 caractères.' : undefined,
    }
    setErreurs(trouvees)
    const premiere = (['nom', 'contact', 'secret'] as const).find((c) => trouvees[c])
    if (premiere || 'erreur' in lu) {
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${premiere}"]`)?.focus()
      return
    }
    const suite: Verification = { nom: compte?.nom ?? nom, contact: lu.contact, nouveau: !oubli }
    naviguer('/client/verification', { state: suite })
  }

  return (
    <PageCompte>
      <CarteConnexion
        titre={oubli ? 'Mot de passe oublié' : 'Créer votre compte client'}
        intro={
          oubli
            ? 'Indiquez votre téléphone ou votre courriel : nous vous envoyons un code pour choisir un nouveau mot de passe.'
            : 'Quelques informations suffisent pour suivre vos dossiers et passer commande.'
        }
      >
        {!oubli && <BoutonGoogle role="client" />}
        <form onSubmit={soumettre} noValidate>
          {!oubli && (
            <Champ label="Nom complet" name="nom" autoComplete="name" placeholder="Prénom et nom" erreur={erreurs.nom} />
          )}
          <Champ
            label="Téléphone ou courriel"
            name="contact"
            autoComplete="username"
            placeholder="+221 77 000 00 00"
            erreur={erreurs.contact}
          />
          <Champ
            label={oubli ? 'Nouveau mot de passe' : 'Mot de passe'}
            name="secret"
            type="password"
            icone={Lock}
            autoComplete="new-password"
            placeholder="••••••••••"
            erreur={erreurs.secret}
          />
          <Bouton type="submit" variante="marine" taille="large">
            {oubli ? 'Envoyer le code' : 'Créer mon compte'}
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        </form>
        <NoteCompte />
        <Ou />
        <Renvoi question={oubli ? 'Vous vous souvenez ?' : 'Déjà client ?'}>
          <Link to="/client/connexion">{oubli ? 'Retour à la connexion' : 'Se connecter'}</Link>
        </Renvoi>
      </CarteConnexion>
    </PageCompte>
  )
}

export const Inscription = () => <FormulaireCompte />
export const MotDePasseOublie = () => <FormulaireCompte oubli />
