import { ArrowLeft, ArrowRight, MapPin, ShoppingCart, Store, Wrench } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, EnTetePage, EtapesCommande, EtatVide, Liste, Page, PastilleIcone, Zone } from '../../components/ui'
import { articlesDuPanier, creneaux, libelles, modifierLivraison, useMagasin, type Mode } from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import { zones } from '../../mise-en-page/zones'
import { lireNumero } from '../devis/telephone'
import styles from './commande.module.css'
import { Recapitulatif } from './Recapitulatif'

const modes: { id: Mode; detail: string; icone: typeof MapPin }[] = [
  { id: 'domicile', detail: 'Sous 24 h à 48 h à Dakar et sa région.', icone: MapPin },
  { id: 'retrait', detail: `Retrait gratuit à la boutique (${contact.adresse}).`, icone: Store },
  { id: 'installation', detail: 'Un technicien livre et configure le matériel sur site.', icone: Wrench },
]

type Erreurs = Partial<Record<'nom' | 'telephone' | 'adresse', string>>

/** Étape 2/4 du tunnel de commande : Livraison. */
export function Livraison() {
  const { panier, livraison } = useMagasin()
  const naviguer = useNavigate()
  const [erreurs, setErreurs] = useState<Erreurs>({})
  const articles = articlesDuPanier(panier)
  const retrait = livraison.mode === 'retrait'

  function continuer(e: FormEvent) {
    e.preventDefault()
    const next: Erreurs = {}
    if (livraison.nom.trim().length < 2) next.nom = 'Saisissez votre nom complet.'
    const tel = lireNumero(livraison.telephone)
    if ('erreur' in tel) next.telephone = tel.erreur
    if (!retrait && livraison.adresse.trim().length < 4)
      next.adresse = 'Précisez votre adresse ou un point de repère.'

    if (Object.keys(next).length > 0) {
      setErreurs(next)
      return
    }
    if ('numero' in tel) modifierLivraison({ telephone: tel.numero })
    naviguer('/client/commande/paiement')
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Matériel', vers: '/client/materiel' },
          { libelle: 'Panier', vers: '/client/panier' },
          { libelle: 'Livraison' },
        ]}
        titre="Mode de réception"
      >
        Choisissez la livraison, le retrait en boutique ou l’installation sur site.
      </EnTetePage>

      <EtapesCommande courante={2} />

      {articles.length === 0 ? (
        <Carte>
          <EtatVide
            icone={ShoppingCart}
            titre="Votre panier est vide"
            action={
              <Bouton variante="primaire" taille="large" to="/client/materiel">
                Parcourir le matériel
              </Bouton>
            }
          >
            Ajoutez au moins un article avant de renseigner la livraison.
          </EtatVide>
        </Carte>
      ) : (
        <form className={styles.colonnes} onSubmit={continuer} noValidate>
          <div className={styles.principal}>
            <Carte titre="1. Choisir le mode de réception">
              <div className={styles.options}>
                {modes.map(({ id, detail, icone: Icone }) => (
                  <label key={id} className={styles.option}>
                    <input
                      type="radio"
                      name="mode"
                      value={id}
                      checked={livraison.mode === id}
                      onChange={() => {
                        modifierLivraison({ mode: id })
                        setErreurs((err) => ({ ...err, adresse: undefined }))
                      }}
                    />
                    <PastilleIcone icone={Icone} ton="orange" />
                    <span>
                      <b>{libelles[id].nom}</b>
                      {detail}
                    </span>
                    <strong>{libelles[id].frais}</strong>
                  </label>
                ))}
              </div>
            </Carte>

            <Carte titre="2. Vos coordonnées">
              <div className={styles.grille}>
                <Champ
                  label="Nom complet"
                  placeholder="Ex. Awa Mbaye"
                  autoComplete="name"
                  value={livraison.nom}
                  erreur={erreurs.nom}
                  onChange={(e) => {
                    modifierLivraison({ nom: e.target.value })
                    setErreurs((err) => ({ ...err, nom: undefined }))
                  }}
                />
                <Champ
                  label="Téléphone (WhatsApp)"
                  placeholder="+221 77 410 33 90"
                  type="tel"
                  autoComplete="tel"
                  value={livraison.telephone}
                  erreur={erreurs.telephone}
                  onChange={(e) => {
                    modifierLivraison({ telephone: e.target.value })
                    setErreurs((err) => ({ ...err, telephone: undefined }))
                  }}
                />
              </div>

              {!retrait && (
                <>
                  <div className={styles.grille}>
                    <Liste
                      label="Zone de livraison"
                      value={livraison.zone}
                      onChange={(e) => modifierLivraison({ zone: e.target.value })}
                    >
                      {zones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </Liste>
                    <Champ
                      label="Adresse / point de repère"
                      placeholder="Ex. Rue 12 × Avenue Bourguiba"
                      autoComplete="street-address"
                      value={livraison.adresse}
                      erreur={erreurs.adresse}
                      onChange={(e) => {
                        modifierLivraison({ adresse: e.target.value })
                        setErreurs((err) => ({ ...err, adresse: undefined }))
                      }}
                    />
                  </div>
                  <Zone
                    label="Instructions complémentaires (optionnel)"
                    placeholder="Étage, horaire préféré, contact sur place…"
                    value={livraison.note}
                    onChange={(e) => modifierLivraison({ note: e.target.value })}
                  />
                </>
              )}
            </Carte>

            <Carte titre={retrait ? '3. Créneau de retrait souhaité' : '3. Créneau de livraison souhaité'}>
              <fieldset className={styles.creneaux}>
                <legend className="visuellement-cache">Choisir un créneau horaire</legend>
                {creneaux.map((c) => (
                  <label key={c} className={styles.option}>
                    <input
                      type="radio"
                      name="creneau"
                      value={c}
                      checked={livraison.creneau === c}
                      onChange={() => modifierLivraison({ creneau: c })}
                    />
                    <span>
                      <b>{c}</b>
                    </span>
                  </label>
                ))}
              </fieldset>
            </Carte>

            <div className={styles.suite}>
              <Link to="/client/panier" className={styles.retour}>
                <ArrowLeft size={16} aria-hidden="true" />
                Retour au panier
              </Link>
              <Bouton type="submit" taille="large">
                Passer au paiement
                <ArrowRight size={16} aria-hidden="true" />
              </Bouton>
            </div>
          </div>

          <Recapitulatif articles={articles} mode={livraison.mode} />
        </form>
      )}
    </Page>
  )
}
