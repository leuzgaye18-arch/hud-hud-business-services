import { ArrowRight, MessageCircle, ShieldCheck, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { ajouter } from '../../donnees/magasin'
import { produits, trouverProduit, type Produit } from '../../donnees/produits'
import { trouverSousRubrique } from '../../donnees/rubriques'
import { contact } from '../../mise-en-page/contact'
import { PageIntrouvable } from '../PageIntrouvable'
import { BoutonFavori } from './BoutonFavori'
import styles from './boutique.module.css'
import { Quantite } from './Quantite'

/** Figma : « Client Fiche produit » (1325:169939, mobile 1325:198458). */
export function FicheProduit() {
  const { id = '' } = useParams()
  const produit = trouverProduit(id)
  return produit ? <Fiche key={id} produit={produit} /> : <PageIntrouvable />
}

const onglets = ['Caractéristiques', 'Description', 'Garantie et retours'] as const

/** Trois matériels en vente : même sous-rubrique d'abord, puis même rubrique, puis le reste de la boutique. */
function produitsAssocies(p: Produit) {
  const rubrique = trouverSousRubrique(p.sousRubrique)?.rubrique.id
  const proximite = (a: Produit) =>
    a.sousRubrique === p.sousRubrique ? 0 : trouverSousRubrique(a.sousRubrique)?.rubrique.id === rubrique ? 1 : 2
  return produits
    .filter((a) => a.id !== p.id && a.stock > 0 && a.prix > 0)
    .map((a, rang) => ({ a, rang, proche: proximite(a) }))
    .sort((x, y) => x.proche - y.proche || x.rang - y.rang)
    .slice(0, 3)
    .map(({ a }) => a)
}

function Fiche({ produit: p }: { produit: Produit }) {
  const notifier = useNotifier()
  const [photo, setPhoto] = useState(p.photos[0])
  const [qte, setQte] = useState(1)
  const [onglet, setOnglet] = useState<(typeof onglets)[number]>('Caractéristiques')
  const message =
    p.stock > 0
      ? `Bonjour Hud Hud, je souhaite commander : ${qte} × ${p.nomCourt} (${fcfa(p.prix * qte)}).`
      : `Bonjour Hud Hud, prévenez-moi quand ce matériel revient en stock : ${p.nomCourt}.`

  const associes = produitsAssocies(p)

  const ajouterUn = (x: Produit, n = 1) => {
    ajouter(x.id, n)
    notifier('Ajouté au panier', `${n} × ${x.nomCourt}`)
  }

  return (
    <Page serre>
      <nav aria-label="Fil d’Ariane">
        <Link to="/client/boutique">Boutiques</Link> ›{' '}
        <Link to={`/client/boutique?etat=${p.etat === 'Neuf' ? 'neuf' : 'reconditionne'}`}>{p.etat}</Link> ›{' '}
        {p.nomCourt.replace(' Reconditionné', '')}
      </nav>

      <div className={styles.fiche}>
        <div className={styles.photos}>
          <img src={photo} alt={p.nomCourt} />
          {p.photos.length > 1 && (
            <div className={styles.vignettes}>
              {p.photos.map((v, i) => (
                <button key={v} type="button" aria-label={`Photo ${i + 1}`} aria-pressed={v === photo} onClick={() => setPhoto(v)}>
                  <img src={v} alt="" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.infos}>
          <div className={styles.badges}>
            <Badge ton="succes">{[p.etat, p.qualite].filter(Boolean).join(' · ')}</Badge>
            {p.stock > 0 ? <Badge ton="neutre">{p.stock} en stock</Badge> : <Badge ton="erreur">Épuisé</Badge>}
          </div>
          <h1>{p.nomCourt}</h1>
          <p>{p.detailCourt}</p>
          <p className={styles.prix}>
            <strong>{fcfa(p.prix)}</strong> TTC
          </p>
          <p className={styles.garantie}>
            <ShieldCheck size={18} aria-hidden="true" />
            Garantie {p.garantie}
          </p>
          {p.stock > 0 ? (
            <div className={styles.commande}>
              <div className={styles.autres}>
                <Quantite valeur={qte} max={p.stock} nom={p.nomCourt} onChange={setQte} />
                <Bouton taille="large" onClick={() => ajouterUn(p, qte)}>
                  Ajouter au panier
                  <ArrowRight size={16} aria-hidden="true" />
                </Bouton>
              </div>
              <p className={styles.sousTotal}>
                {qte} × {fcfa(p.prix)} <strong>Total : {fcfa(p.prix * qte)}</strong>
              </p>
              <BoutonFavori produit={p} avecTexte />
            </div>
          ) : (
            <div className={styles.commande}>
              <p className={styles.sousTotal} role="status">
                Épuisé pour le moment. Écrivez-nous sur WhatsApp : nous vous prévenons dès son retour en stock.
              </p>
              <BoutonFavori produit={p} avecTexte />
            </div>
          )}
          <div className={styles.autres}>
            <Bouton variante="contour" taille="large" to="/client/devis">
              Demander un devis
            </Bouton>
            <BoutonExterne href={`${contact.whatsappLien}?text=${encodeURIComponent(message)}`}>
              <MessageCircle size={16} aria-hidden="true" />
              {p.stock > 0 ? 'Commander par WhatsApp' : 'Me prévenir sur WhatsApp'}
            </BoutonExterne>
          </div>
          <ul className={styles.avantages}>
            <li>
              <Truck size={18} aria-hidden="true" />
              Livraison à Dakar et région, délai indicatif 24 h à 48 h
            </li>
            <li>
              <ShieldCheck size={18} aria-hidden="true" />
              Contrôlé et testé à l’atelier avant remise
            </li>
            <li>
              <MessageCircle size={18} aria-hidden="true" />
              Assistance WhatsApp 7 j/7
            </li>
          </ul>
        </div>
      </div>

      <div>
        <div className={styles.ongletsFiche} role="tablist" aria-label="Détails du produit">
          {onglets.map((o) => (
            <button key={o} type="button" role="tab" id={`onglet-${o}`} aria-selected={o === onglet} aria-controls="panneau-fiche" onClick={() => setOnglet(o)}>
              {o}
            </button>
          ))}
        </div>
        <div className={styles.panneau} role="tabpanel" id="panneau-fiche" aria-labelledby={`onglet-${onglet}`}>
          {onglet === 'Caractéristiques' && (
            <dl>
              {[
                ...p.caracteristiques,
                ['État', [p.etat, p.qualite].filter(Boolean).join(' · ')],
                ['Garantie', p.garantie],
                ['Disponibilité', p.stock > 0 ? `${p.stock} en stock` : 'Épuisé'],
              ].map(([nom, valeur]) => (
                <div key={nom}>
                  <dt>{nom}</dt>
                  <dd>{valeur}</dd>
                </div>
              ))}
            </dl>
          )}
          {onglet === 'Description' &&
            (p.description ? (
              p.description
                .split(/\n\s*\n/)
                .filter((paragraphe) => paragraphe.trim())
                .map((paragraphe) => <p key={paragraphe}>{paragraphe.trim()}</p>)
            ) : (
              <p>
                {p.nom}. {p.detail}. Équipement testé en atelier à Dakar, remis avec une facture conforme et une garantie écrite.
              </p>
            ))}
          {onglet === 'Garantie et retours' && (
            <p>
              Garantie {p.garantie}, remise par écrit avec la facture. Le produit peut être retourné sous 72 h à compter de la
              réception, dans son état d’origine. <Link to="/client/garantie">Lire la garantie écrite</Link>
            </p>
          )}
        </div>
      </div>

      <h2 className={styles.titreAssocies}>Produits associés</h2>
      <div className={styles.associes}>
        {associes.map((a) => (
          <Carte key={a.id} className={styles.associe}>
            <Link to={`/client/boutique/${a.id}`}>
              <img src={a.photos[0]} alt="" loading="lazy" />
              <h3>{a.nom}</h3>
              <p>{a.detailCourt}</p>
            </Link>
            <strong>{fcfa(a.prix)}</strong>
            <Bouton variante="marine" taille="large" aria-label={`Ajouter au panier : ${a.nomCourt}`} onClick={() => ajouterUn(a)}>
              Ajouter au panier
            </Bouton>
          </Carte>
        ))}
      </div>
    </Page>
  )
}
