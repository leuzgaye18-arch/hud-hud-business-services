import { Heart } from 'lucide-react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { EnTetePage, Page } from '../../components/ui'
import { ajouter, useMagasin } from '../../donnees/magasin'
import { trouverProduit } from '../../donnees/produits'
import { useSite } from '../../donnees/site'
import { CarteProduit } from './CarteProduit'
import styles from './boutique.module.css'

/** Matériels mis de côté avec le cœur. Gardés dans ce navigateur, comme le panier. */
export function Favoris() {
  useSite()
  const notifier = useNotifier()
  const liste = useMagasin()
    .favoris.map(trouverProduit)
    .filter((p) => p !== undefined)
  const enStock = liste.filter((p) => p.stock > 0 && p.prix > 0)

  return (
    <Page>
      <div className={styles.entete}>
        <EnTetePage titre="Mes favoris" sousTitreLarge>
          {liste.length === 0
            ? 'Touchez le cœur d’un produit pour le retrouver ici.'
            : `${liste.length} produit${liste.length > 1 ? 's' : ''} mis de côté sur cet appareil.`}
        </EnTetePage>
      </div>

      {liste.length === 0 ? (
        <div className={styles.favorisVides}>
          <Heart size={40} aria-hidden="true" />
          <p>Vous n’avez encore aucun favori.</p>
          <Bouton to="/client/boutique" taille="large">
            Parcourir la boutique
          </Bouton>
        </div>
      ) : (
        <>
          {enStock.length > 1 && (
            <div className={styles.barreFiltres}>
              <p>{enStock.length} produits disponibles</p>
              <Bouton
                variante="contour"
                taille="large"
                onClick={() => {
                  enStock.forEach((p) => ajouter(p.id))
                  notifier('Ajoutés au panier', `${enStock.length} produits`)
                }}
              >
                Tout ajouter au panier
              </Bouton>
            </div>
          )}
          <div className={styles.produits}>
            {liste.map((p) => (
              <CarteProduit key={p.id} produit={p} />
            ))}
          </div>
        </>
      )}
    </Page>
  )
}
