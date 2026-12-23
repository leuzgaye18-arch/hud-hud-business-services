import { ArrowLeft, ArrowRight, MessageCircle, ShoppingCart } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Carte, Champ, EnTetePage, EtapesCommande, EtatVide, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { articlesDuPanier, changerQuantite, modifierLivraison, retirer, sousTotal, useMagasin } from '../../donnees/magasin'
import { trouverProduit } from '../../donnees/produits'
import { contact } from '../../mise-en-page/contact'
import { Quantite } from '../boutique/Quantite'
import styles from './commande.module.css'

/** Figma : « Client Panier » (1325:170011, mobile 1325:198665). */
export function Panier() {
  const { panier, livraison } = useMagasin()
  const [promo, setPromo] = useState('')
  const [erreurPromo, setErreurPromo] = useState('')
  const articles = articlesDuPanier(panier)
  const nombre = panier.reduce((s, l) => s + l.qte, 0)
  const total = sousTotal(articles)
  const message = [
    'Bonjour Hud Hud, je souhaite commander :',
    ...articles.map((a) => `- ${a.qte} × ${a.nom} : ${fcfa(a.prix * a.qte)}`),
    `Total : ${fcfa(total)}`,
  ].join('\n')

  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Boutiques', vers: '/client/boutique' }, { libelle: 'Panier' }]} titre="Votre panier">
        {nombre > 0
          ? `${nombre} article${nombre > 1 ? 's' : ''}. Vérifiez vos produits avant de choisir la livraison ou le retrait.`
          : 'Aucun article pour le moment.'}
      </EnTetePage>
      <EtapesCommande courante={1} />

      {nombre === 0 ? (
        <EtatVide
          icone={ShoppingCart}
          titre="Votre panier est vide"
          action={
            <Bouton variante="marine" to="/client/boutique">
              Voir la boutique
            </Bouton>
          }
        >
          Ajoutez un équipement neuf ou reconditionné pour générer votre commande.
        </EtatVide>
      ) : (
        <div className={styles.colonnes}>
          <div className={styles.principal}>
            {panier.map(({ id, qte }) => {
              const p = trouverProduit(id)!
              return (
                <Carte key={id} className={styles.article}>
                  <img src={p.photos[0]} alt="" />
                  <div className={styles.articleTexte}>
                    <h2>
                      <Link to={`/client/boutique/${id}`}>{p.nomCourt}</Link>
                    </h2>
                    <p>
                      {p.detailCourt}
                      {p.etat === 'Neuf' && ' · Neuf'}
                    </p>
                  </div>
                  <div className={styles.articleActions}>
                    <Quantite valeur={qte} max={p.stock} nom={p.nomCourt} onChange={(n) => changerQuantite(id, n)} />
                    <button type="button" className={styles.retirer} aria-label={`Retirer ${p.nomCourt}`} onClick={() => retirer(id)}>
                      Retirer
                    </button>
                  </div>
                  <strong>{fcfa(p.prix * qte)}</strong>
                </Carte>
              )
            })}
            <Carte>
              <form
                className={styles.promo}
                onSubmit={(e) => {
                  e.preventDefault()
                  setErreurPromo(promo.trim() ? 'Ce code promo n’est pas valable.' : 'Saisissez un code promo.')
                }}
              >
                <Champ
                  label="Code promo"
                  placeholder="Saisissez votre code"
                  value={promo}
                  erreur={erreurPromo}
                  onChange={(e) => {
                    setPromo(e.target.value)
                    setErreurPromo('')
                  }}
                />
                <Bouton type="submit" variante="contour" taille="large">
                  Appliquer
                </Bouton>
              </form>
            </Carte>
            <Link to="/client/boutique" className={styles.retour}>
              <ArrowLeft size={16} aria-hidden="true" />
              Continuer mes achats
            </Link>
          </div>

          <aside className={`${styles.recap} ${styles.recapPanier}`}>
            <h2>Récapitulatif</h2>
            <ul className={styles.compact}>
              <li>
                <span>
                  Sous-total ({nombre} article{nombre > 1 && 's'})
                </span>
                <b>{fcfa(total)}</b>
              </li>
              <li>
                <span>Livraison</span>
                <span>Calculée à l’étape suivante</span>
              </li>
            </ul>
            <label className={styles.installation}>
              <input
                type="checkbox"
                checked={livraison.mode === 'installation'}
                onChange={(e) => modifierLivraison({ mode: e.target.checked ? 'installation' : 'domicile' })}
              />
              Ajouter l’installation par un technicien Hud Hud (tarif confirmé avant intervention)
            </label>
            <p className={styles.total}>
              Total TTC <strong>{fcfa(total)}</strong>
            </p>
            <Bouton taille="large" to="/client/commande/livraison">
              Passer à la livraison
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
            <BoutonExterne href={`${contact.whatsappLien}?text=${encodeURIComponent(message)}`}>
              <MessageCircle size={16} aria-hidden="true" />
              Commander par WhatsApp
            </BoutonExterne>
            <ul className={styles.garanties}>
              <li>✓ Garantie écrite sur chaque produit</li>
              <li>✓ Paiement à la livraison ou en boutique possible</li>
              <li>✓ Assistance WhatsApp 7 j/7</li>
            </ul>
          </aside>
        </div>
      )}
    </Page>
  )
}
