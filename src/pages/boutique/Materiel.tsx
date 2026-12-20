import { ShoppingCart, Trash2 } from 'lucide-react'
import { type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, EnTetePage, Liste, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { ajouter, modifierLivraison, retirer, useMagasin } from '../../donnees/magasin'
import { produits, trouverProduit } from '../../donnees/produits'
import { useSite } from '../../donnees/site'
import { zones } from '../../mise-en-page/zones'
import styles from './boutique.module.css'

const filtres = [
  ['tous', 'Tous'],
  ['neuf', 'Neuf'],
  ['reconditionne', 'Reconditionné'],
] as const

/** Figma : « Client Matériel », panier vide et rempli. Le filtre reste dans l'adresse (?etat=neuf). */
export function Materiel() {
  useSite()
  const [parametres, setParametres] = useSearchParams()
  const notifier = useNotifier()
  const etat = parametres.get('etat') ?? 'tous'
  const nomEtat = filtres.find(([v]) => v === etat)?.[1]
  const visibles = nomEtat && etat !== 'tous' ? produits.filter((p) => p.etat === nomEtat) : produits

  return (
    <Page>
      <div className={styles.entete}>
        <EnTetePage titre="Matériel neuf & reconditionné garanti">
          Équipements testés en atelier à Dakar avec facture conforme et garantie écrite de 6 à 12 mois.
        </EnTetePage>
        <div className={styles.onglets} role="group" aria-label="Filtrer par état">
          {filtres.map(([valeur, libelle]) => (
            <button
              key={valeur}
              type="button"
              aria-pressed={valeur === etat}
              onClick={() => setParametres(valeur === 'tous' ? {} : { etat: valeur }, { replace: true, preventScrollReset: true })}
            >
              {libelle}
            </button>
          ))}
        </div>
      </div>

      <div className={styles.catalogue}>
        <div className={styles.produits}>
          {visibles.map((p) => (
            <article key={p.id} className={styles.produit}>
              <Link to={`/client/materiel/${p.id}`}>
                <img src={p.photos[0]} alt="" loading="lazy" />
                <div className={styles.texte}>
                  <p>
                    {p.etat} · Garantie {p.garantie} · {p.stock} en stock
                  </p>
                  <h2>{p.nom}</h2>
                  <p>{p.detail}</p>
                </div>
              </Link>
              <div className={styles.achat}>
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
              </div>
            </article>
          ))}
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
                <Link to={`/client/materiel/${id}`}>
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
