import { ShoppingCart, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, EnTetePage, Liste, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { ajouter, modifierLivraison, retirer, useMagasin } from '../../donnees/magasin'
import { produits, trouverProduit } from '../../donnees/produits'
import { rubriques, trouverSousRubrique } from '../../donnees/rubriques'
import { useSite } from '../../donnees/site'
import { zones } from '../../mise-en-page/zones'
import styles from './boutique.module.css'

const filtres = [
  ['tous', 'Tous'],
  ['neuf', 'Neuf'],
  ['reconditionne', 'Reconditionné'],
] as const

/** Sans rubrique ni recherche, la boutique affiche les matériels par paquets. */
const PAR_PAGE = 12

const sansAccents = (texte: string) => texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Figma : « Boutiques », panier vide et rempli. Les filtres restent dans l'adresse (?etat=neuf&sous=cameras). */
export function Boutique() {
  useSite()
  const [parametres, setParametres] = useSearchParams()
  const [recherche, setRecherche] = useState('')
  const notifier = useNotifier()
  const etat = parametres.get('etat') ?? 'tous'
  const sous = parametres.get('sous')
  const nomEtat = filtres.find(([v]) => v === etat)?.[1]
  const cible = trouverSousRubrique(sous ?? '')
  const motRecherche = sansAccents(recherche.trim())
  const [limite, setLimite] = useState(PAR_PAGE)

  const visibles = produits.filter(
    (p) =>
      (!nomEtat || etat === 'tous' || p.etat === nomEtat) &&
      (!sous || p.sousRubrique === sous) &&
      (!motRecherche || sansAccents(`${p.nom} ${p.detail}`).includes(motRecherche)),
  )
    // Les emplacements « à venir » (sans prix) passent après les matériels en vente ; sort est stable.
    .sort((x, y) => Number(!x.prix) - Number(!y.prix))

  return (
    <Page>
      <div className={styles.entete}>
        <EnTetePage titre={cible ? cible.sousRubrique.nom : 'Boutiques'}>
          {cible
            ? cible.rubrique.nom
            : 'Équipements testés en atelier à Dakar avec facture conforme et garantie écrite de 3 à 12 mois.'}
        </EnTetePage>
        <nav className={styles.rubriques} aria-label="Rubriques de la boutique">
          {rubriques.map((r) => (
            <section key={r.id} className={styles.rubrique}>
              <h2>{r.nom}</h2>
              <ul>
                {r.sousRubriques.map((s) => (
                  <li key={s.id}>
                    <Link to={`/client/boutique?sous=${s.id}`}>{s.nom}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <Champ
          type="search"
          label="Rechercher dans la boutique"
          masquerLabel
          placeholder="Rechercher un produit"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
      </div>

      {sous && (
        <div className={styles.onglets} role="group" aria-label="Filtrer par état">
          {filtres.map(([valeur, libelle]) => (
            <button
              key={valeur}
              type="button"
              aria-pressed={valeur === etat}
              onClick={() => setParametres(valeur === 'tous' ? { sous } : { etat: valeur, sous }, { replace: true, preventScrollReset: true })}
            >
              {libelle}
            </button>
          ))}
        </div>
      )}

      <div className={styles.catalogue}>
        <div className={styles.produits}>
          {visibles.length === 0 && (
            <p className={styles.vide}>
              Aucun produit dans cette rubrique pour l'instant.{' '}
              <Link to="/client/devis">Demander un devis</Link>
            </p>
          )}
          {(sous || motRecherche ? visibles : visibles.slice(0, limite)).map((p) => {
            const disponible = p.stock > 0
            const contenu = (
              <>
                {p.photos[0] ? (
                  <img src={p.photos[0]} alt="" loading="lazy" />
                ) : (
                  <div className={styles.sansPhoto} aria-hidden="true">Photo à venir</div>
                )}
                <div className={styles.texte}>
                  <p>{disponible ? `${p.etat} · Garantie ${p.garantie} · ${p.stock} en stock` : `${p.etat} · Bientôt disponible`}</p>
                  <h2>{p.nom}</h2>
                  <p>{p.detail}</p>
                </div>
              </>
            )
            return (
              <article key={p.id} className={styles.produit}>
                {disponible ? <Link to={`/client/boutique/${p.id}`}>{contenu}</Link> : <div>{contenu}</div>}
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
                  ) : (
                    <>
                      <strong>Prix à venir</strong>
                      <Link to="/client/devis">Demander un devis</Link>
                    </>
                  )}
                </div>
              </article>
            )
          })}
          {!sous && !motRecherche && visibles.length > limite && (
            <Bouton variante="contour" taille="large" className={styles.plus} onClick={() => setLimite((n) => n + PAR_PAGE)}>
              Voir plus de produits ({visibles.length - limite} restants)
            </Bouton>
          )}
        </div>
        <MiniPanier />
      </div>
    </Page>
  )
}

function MiniPanier() {
  const { panier, livraison } = useMagasin()
  const naviguer = useNavigate()
  const lignes = panier.map((l) => ({ ...l, produit: trouverProduit(l.id)! }))
  const nombre = panier.reduce((s, l) => s + l.qte, 0)
  const total = lignes.reduce((s, l) => s + l.qte * l.produit.prix, 0)

  function confirmer(e: FormEvent) {
    e.preventDefault()
    naviguer('/client/panier')
  }

  return (
    <Carte className={styles.mini}>
      <h2>
        Votre panier <span>{nombre > 0 ? `${nombre} article${nombre > 1 ? 's' : ''}` : '0 article(s)'}</span>
      </h2>
      {nombre === 0 ? (
        <p>Ajoutez un équipement neuf ou reconditionné pour générer votre commande et facture.</p>
      ) : (
        <>
          <ul>
            {lignes.map(({ id, qte, produit }) => (
              <li key={id}>
                <Link to={`/client/boutique/${id}`}>
                  <b>{produit.nom}</b>
                  <span>
                    {qte} × {fcfa(produit.prix)}
                  </span>
                </Link>
                <button type="button" aria-label={`Retirer ${produit.nomCourt}`} onClick={() => retirer(id)}>
                  <Trash2 size={14} />
                </button>
              </li>
            ))}
          </ul>
          <p className={styles.miniTotal}>
            Total TTC <strong>{fcfa(total)}</strong>
          </p>
          <form onSubmit={confirmer}>
            <Champ
              label="Nom complet"
              masquerLabel
              placeholder="Nom complet"
              autoComplete="name"
              value={livraison.nom}
              onChange={(e) => modifierLivraison({ nom: e.target.value })}
            />
            <Champ
              label="Téléphone (WhatsApp)"
              masquerLabel
              placeholder="+221 77 000 00 00"
              type="tel"
              autoComplete="tel"
              value={livraison.telephone}
              onChange={(e) => modifierLivraison({ telephone: e.target.value })}
            />
            <Liste
              label="Zone de livraison"
              masquerLabel
              value={livraison.zone}
              onChange={(e) => modifierLivraison({ zone: e.target.value })}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  Livraison : {z}
                </option>
              ))}
            </Liste>
            <Bouton type="submit" taille="large">
              Confirmer la commande
            </Bouton>
          </form>
        </>
      )}
    </Carte>
  )
}
