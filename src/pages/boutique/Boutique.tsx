import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Champ, EnTetePage, Page } from '../../components/ui'
import { produits } from '../../donnees/produits'
import { rubriques, trouverSousRubrique } from '../../donnees/rubriques'
import { useSite } from '../../donnees/site'
import { BarreCategories } from './BarreCategories'
import { CarteProduit } from './CarteProduit'
import styles from './boutique.module.css'

const filtres = [
  ['tous', 'Tous'],
  ['neuf', 'Neuf'],
  ['reconditionne', 'Reconditionné'],
] as const

/** Sans sous-rubrique ni recherche, la boutique affiche les matériels par paquets (multiple de 3 colonnes). */
const PAR_PAGE = 12

const sansAccents = (texte: string) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Figma : « Boutiques ». Les filtres restent dans l'adresse (?rub=domotique, ?sous=alarmes&etat=neuf). */
export function Boutique() {
  useSite()
  const [parametres, setParametres] = useSearchParams()
  const [recherche, setRecherche] = useState('')
  const etat = parametres.get('etat') ?? 'tous'
  const sous = parametres.get('sous')
  const nomEtat = filtres.find(([v]) => v === etat)?.[1]
  const cible = trouverSousRubrique(sous ?? '')
  const rubrique = cible?.rubrique ?? rubriques.find((r) => r.id === parametres.get('rub'))
  const motRecherche = sansAccents(recherche.trim())
  const [limite, setLimite] = useState(PAR_PAGE)

  useEffect(() => setLimite(PAR_PAGE), [parametres])

  const visibles = produits
    .filter(
      (p) =>
        (etat === 'tous' || p.etat === nomEtat) &&
        (sous ? p.sousRubrique === sous : !rubrique || rubrique.sousRubriques.some((s) => s.id === p.sousRubrique)) &&
        (!motRecherche || sansAccents(`${p.nom} ${p.detail}`).includes(motRecherche)),
    )
    // Les emplacements « à venir » (sans prix) passent après les matériels en vente ; sort est stable.
    .sort((x, y) => Number(!x.prix) - Number(!y.prix))
  const affiches = sous || motRecherche ? visibles : visibles.slice(0, limite)

  const filtrer = (valeur: string) => {
    const suite = new URLSearchParams(parametres)
    if (valeur === 'tous') suite.delete('etat')
    else suite.set('etat', valeur)
    setParametres(suite, { replace: true, preventScrollReset: true })
  }

  return (
    <Page>
      <div className={styles.entete}>
        <EnTetePage titre={cible ? cible.sousRubrique.nom : rubrique ? rubrique.nom : 'Boutiques'} sousTitreLarge>
          {cible
            ? cible.rubrique.nom
            : rubrique
              ? rubrique.sousRubriques.map((s) => s.nom).join(' · ')
              : 'Équipements testés en atelier à Dakar avec facture conforme et garantie écrite de 3 à 12 mois.'}
        </EnTetePage>
        <Champ
          type="search"
          icone={Search}
          large
          label="Rechercher dans la boutique"
          masquerLabel
          placeholder="Rechercher un produit, une marque ou une catégorie"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
      </div>

      <BarreCategories rubriqueActive={rubrique?.id} />

      <div className={styles.barreFiltres}>
        <p>
          {visibles.length} produit{visibles.length > 1 ? 's' : ''}
          {motRecherche && <> pour « {recherche.trim()} »</>}
        </p>
        <div className={styles.onglets} role="group" aria-label="Filtrer par état">
          {filtres.map(([valeur, libelle]) => (
            <button key={valeur} type="button" aria-pressed={valeur === etat} onClick={() => filtrer(valeur)}>
              {libelle}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.produits}>
        {visibles.length === 0 && (
          <p className={styles.vide}>
            Aucun produit ne correspond pour l'instant. <Link to="/client/devis">Demander un devis</Link>
          </p>
        )}
        {affiches.map((p) => (
          <CarteProduit key={p.id} produit={p} />
        ))}
        {affiches.length < visibles.length && (
          <Bouton variante="contour" taille="large" className={styles.plus} onClick={() => setLimite((n) => n + PAR_PAGE)}>
            Voir plus de produits ({visibles.length - affiches.length} restants)
          </Bouton>
        )}
      </div>
    </Page>
  )
}
