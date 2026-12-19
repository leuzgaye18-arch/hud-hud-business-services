import { ArrowLeft, ArrowRight, ShoppingCart } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart, EnTetePage, EtapesCommande, EtatVide, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import {
  articlesDuPanier,
  changerQuantite,
  modifierLivraison,
  retirer,
  useMagasin,
} from '../../donnees/magasin'
import { trouverProduit } from '../../donnees/produits'
import { Quantite } from '../boutique/Quantite'
import styles from './commande.module.css'
import { Recapitulatif } from './Recapitulatif'

/** Étape 1/4 du tunnel de commande : Panier. */
export function Panier() {
  const { panier, livraison } = useMagasin()
  const notifier = useNotifier()
  const naviguer = useNavigate()
  const [codePromo, setCodePromo] = useState('')
  const [infoPromo, setInfoPromo] = useState<string | null>(null)

  const lignes = panier
    .map((l) => ({ ...l, produit: trouverProduit(l.id) }))
    .filter((l): l is { id: string; qte: number; produit: NonNullable<typeof l.produit> } => Boolean(l.produit))
  const articles = articlesDuPanier(panier)
  const installation = livraison.mode === 'installation'

  function appliquerPromo(e: FormEvent) {
    e.preventDefault()
    if (!codePromo.trim()) {
      setInfoPromo('Saisissez un code promotionnel avant de valider.')
      return
    }
    setInfoPromo('Les codes promotionnels ne sont pas encore actifs en démonstration.')
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Matériel', vers: '/client/materiel' },
          { libelle: 'Panier' },
        ]}
        titre="Votre panier"
      >
        Vérifiez vos équipements avant de choisir la livraison et le moyen de paiement.
      </EnTetePage>

      <EtapesCommande courante={1} />

      {lignes.length === 0 ? (
        <Carte>
          <EtatVide
            icone={ShoppingCart}
            titre="Votre panier est vide"
            action={
              <Bouton variante="primaire" taille="large" to="/client/materiel">
                Parcourir le matériel
                <ArrowRight size={16} aria-hidden="true" />
              </Bouton>
            }
          >
            Ajoutez un équipement neuf ou reconditionné garanti pour lancer votre commande.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.colonnes}>
          <div className={styles.principal}>
            <Carte>
              {lignes.map(({ id, qte, produit }) => (
                <article key={id} className={styles.article}>
                  <img src={produit.photos[0]} alt={produit.nomCourt} />
                  <div className={styles.articleTexte}>
                    <h2>
                      <Link to={`/client/materiel/${id}`}>{produit.nomCourt}</Link>
                    </h2>
                    <p>
                      {produit.etat} · Garantie {produit.garantie}
                    </p>
                    <p>{produit.detailCourt}</p>
                  </div>
                  <strong>{fcfa(produit.prix * qte)}</strong>
                  <div className={styles.articleActions}>
                    <Quantite
                      valeur={qte}
                      max={produit.stock}
                      nom={produit.nomCourt}
                      onChange={(n) => changerQuantite(id, n)}
                    />
                    <button
                      type="button"
                      className={styles.retirer}
                      onClick={() => {
                        retirer(id)
                        notifier('Retiré du panier', produit.nomCourt, 'info')
                      }}
                    >
                      Retirer
                    </button>
                  </div>
                </article>
              ))}
            </Carte>

            <Carte>
              <form className={styles.promo} onSubmit={appliquerPromo}>
                <Champ
                  label="Code promotionnel (optionnel)"
                  placeholder="Ex. HUDHUD10"
                  value={codePromo}
                  onChange={(e) => {
                    setCodePromo(e.target.value)
                    setInfoPromo(null)
                  }}
                />
                <Bouton type="submit" variante="contour" taille="large">
                  Appliquer
                </Bouton>
              </form>
              {infoPromo && <Encart ton="info">{infoPromo}</Encart>}
            </Carte>

            <Link to="/client/materiel" className={styles.retour}>
              <ArrowLeft size={16} aria-hidden="true" />
              Continuer mes achats
            </Link>
          </div>

          <Recapitulatif articles={articles} mode={livraison.mode} compact>
            <label className={styles.installation}>
              <input
                type="checkbox"
                checked={installation}
                onChange={(e) => modifierLivraison({ mode: e.target.checked ? 'installation' : 'domicile' })}
              />
              <span>Souhaiter la livraison avec installation sur site (tarif confirmé par la coordination)</span>
            </label>
            <Bouton taille="large" onClick={() => naviguer('/client/commande/livraison')}>
              Passer à la livraison
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
          </Recapitulatif>
        </div>
      )}
    </Page>
  )
}
