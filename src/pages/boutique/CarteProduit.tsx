import { ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { fcfa } from '../../donnees/format'
import { ajouter } from '../../donnees/magasin'
import type { Produit } from '../../donnees/produits'
import { BoutonFavori } from './BoutonFavori'
import styles from './boutique.module.css'

/** Carte d'un matériel : boutique et page « Mes favoris ». */
export function CarteProduit({ produit: p }: { produit: Produit }) {
  const notifier = useNotifier()
  const disponible = p.stock > 0
  // Migration 0029 : un matériel au prix connu mais sans stock est « Épuisé » ; sa fiche reste visible.
  const epuise = !disponible && p.prix > 0
  const contenu = (
    <>
      {p.photos[0] ? (
        <img src={p.photos[0]} alt="" loading="lazy" />
      ) : (
        <div className={styles.sansPhoto} aria-hidden="true">Photo à venir</div>
      )}
      <div className={styles.texte}>
        <p>
          {disponible ? `${p.etat} · Garantie ${p.garantie} · ${p.stock} en stock` : epuise ? `${p.etat} · Épuisé` : `${p.etat} · Bientôt disponible`}
        </p>
        <h2>{p.nom}</h2>
        <p>{p.detail}</p>
      </div>
    </>
  )

  return (
    <article className={styles.produit}>
      {disponible || epuise ? <Link to={`/client/boutique/${p.id}`}>{contenu}</Link> : <div>{contenu}</div>}
      {p.prix > 0 && <BoutonFavori produit={p} />}
      <div className={styles.achat}>
        {disponible ? (
          <>
            <strong>{fcfa(p.prix)}</strong>
            <Bouton
              variante="marine"
              taille="large"
              aria-label={`Ajouter au panier : ${p.nomCourt}`}
              onClick={() => {
                ajouter(p.id)
                notifier('Ajouté au panier', p.nomCourt)
              }}
            >
              <ShoppingCart size={14} aria-hidden="true" />
              Ajouter au panier
            </Bouton>
          </>
        ) : epuise ? (
          <>
            <strong>{fcfa(p.prix)}</strong>
            <span className={styles.epuise}>Épuisé</span>
          </>
        ) : (
          <>
            <strong>Prix à venir</strong>
            <Link to="/client/devis">Demander un devis</Link>
          </>
        )}
      </div>
    </article>
  )
}
