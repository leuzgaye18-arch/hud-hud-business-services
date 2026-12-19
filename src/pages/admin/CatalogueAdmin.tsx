import { Edit3, Eye, EyeOff, Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, EnTetePage, Modale, Page } from '../../components/ui'
import { ajusterProduit, useAdmin } from '../../donnees/admin'
import { fcfa } from '../../donnees/format'
import { produits, type Produit } from '../../donnees/produits'
import styles from './admin.module.css'

/** Gestion du catalogue et des stocks boutique (ajustements locaux de démonstration). */
export function CatalogueAdmin() {
  const { catalogue } = useAdmin()
  const notifier = useNotifier()
  const [edition, setEdition] = useState<Produit | null>(null)
  const [prixEdit, setPrixEdit] = useState('')
  const [stockEdit, setStockEdit] = useState('')

  function ouvrirEdition(p: Produit) {
    const info = catalogue[p.id] ?? { stock: p.stock, prix: p.prix, actif: true }
    setEdition(p)
    setPrixEdit(String(info.prix))
    setStockEdit(String(info.stock))
  }

  function enregistrer() {
    if (!edition) return
    const prix = Math.max(0, Number(prixEdit.replace(/\D/g, '')) || edition.prix)
    const stock = Math.max(0, Number(stockEdit.replace(/\D/g, '')) || 0)
    ajusterProduit(edition.id, edition.nomCourt, { prix, stock })
    notifier('Produit mis à jour', edition.nomCourt)
    setEdition(null)
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Admin', vers: '/admin' },
          { libelle: 'Catalogue' },
        ]}
        titre="Catalogue & stocks"
      >
        Ajustez les quantités en stock, les prix et la visibilité des équipements de la boutique.
      </EnTetePage>

      <div className={styles.liste}>
        {produits.map((p) => {
          const info = catalogue[p.id] ?? { stock: p.stock, prix: p.prix, actif: true }
          return (
            <Carte key={p.id}>
              <div className={styles.produit}>
                <img src={p.photos[0]} alt="" />
                <div>
                  <div className={styles.titreLigne}>
                    <h2>{p.nomCourt}</h2>
                    <Badge ton={info.actif ? 'succes' : 'neutre'}>
                      {info.actif ? 'En ligne' : 'Masqué'}
                    </Badge>
                    {info.stock <= 3 && <Badge ton="attente">Stock bas</Badge>}
                  </div>
                  <p className={styles.meta}>
                    <span>{p.etat}</span>
                    <span>Garantie {p.garantie}</span>
                    <strong>{fcfa(info.prix)}</strong>
                  </p>
                </div>

                <div className={styles.actions}>
                  <div className={styles.stockActions} role="group" aria-label={`Stock de ${p.nomCourt}`}>
                    <button
                      type="button"
                      aria-label="Retirer 1"
                      disabled={info.stock <= 0}
                      onClick={() => ajusterProduit(p.id, p.nomCourt, { stock: Math.max(0, info.stock - 1) })}
                    >
                      <Minus size={14} />
                    </button>
                    <output>{info.stock}</output>
                    <button
                      type="button"
                      aria-label="Ajouter 1"
                      onClick={() => ajusterProduit(p.id, p.nomCourt, { stock: info.stock + 1 })}
                    >
                      <Plus size={14} />
                    </button>
                  </div>

                  <Bouton
                    variante="contour"
                    taille="petit"
                    onClick={() => {
                      ajusterProduit(p.id, p.nomCourt, { actif: !info.actif })
                      notifier(info.actif ? 'Produit masqué' : 'Produit publié', p.nomCourt, 'info')
                    }}
                  >
                    {info.actif ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                    {info.actif ? 'Masquer' : 'Publier'}
                  </Bouton>

                  <Bouton variante="marine" taille="petit" onClick={() => ouvrirEdition(p)}>
                    <Edit3 size={14} aria-hidden="true" />
                    Modifier
                  </Bouton>
                </div>
              </div>
            </Carte>
          )
        })}
      </div>

      {edition && (
        <Modale
          icone={Edit3}
          titre={edition.nomCourt}
          onFermer={() => setEdition(null)}
          actions={
            <>
              <Bouton variante="contour" taille="large" onClick={() => setEdition(null)}>
                Annuler
              </Bouton>
              <Bouton variante="primaire" taille="large" onClick={enregistrer}>
                Enregistrer
              </Bouton>
            </>
          }
        >
          <div style={{ display: 'grid', gap: 12 }}>
            <Champ
              label="Prix TTC (FCFA)"
              inputMode="numeric"
              value={prixEdit}
              onChange={(e) => setPrixEdit(e.target.value)}
            />
            <Champ
              label="Stock disponible"
              inputMode="numeric"
              value={stockEdit}
              onChange={(e) => setStockEdit(e.target.value)}
            />
          </div>
        </Modale>
      )}
    </Page>
  )
}
