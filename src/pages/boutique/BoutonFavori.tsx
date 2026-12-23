import { Heart } from 'lucide-react'
import { useNotifier } from '../../components/Notifications'
import { basculerFavori, useMagasin } from '../../donnees/magasin'
import type { Produit } from '../../donnees/produits'
import styles from './boutique.module.css'

/** Cœur « Ajouter aux favoris » : sur les cartes de la boutique (posé sur la photo) et sur la fiche produit. */
export function BoutonFavori({ produit, avecTexte = false }: { produit: Produit; avecTexte?: boolean }) {
  const notifier = useNotifier()
  const actif = useMagasin().favoris.includes(produit.id)

  return (
    <button
      type="button"
      className={`${avecTexte ? styles.favoriTexte : styles.favori} ${actif ? styles.favoriActif : ''}`}
      aria-pressed={actif}
      aria-label={avecTexte ? undefined : `${actif ? 'Retirer des favoris' : 'Ajouter aux favoris'} : ${produit.nomCourt}`}
      onClick={() => {
        const ajoute = basculerFavori(produit.id)
        notifier(ajoute ? 'Ajouté aux favoris' : 'Retiré des favoris', produit.nomCourt)
      }}
    >
      <Heart size={avecTexte ? 16 : 18} aria-hidden="true" fill={actif ? 'currentColor' : 'none'} />
      {avecTexte && (actif ? 'Dans vos favoris' : 'Ajouter aux favoris')}
    </button>
  )
}
