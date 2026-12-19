import { ArrowLeft, Printer, Receipt } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import logoBlanc from '../../assets/logo/horizontal-blanc.svg'
import logoCouleur from '../../assets/logo/horizontal-couleur.svg'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Lignes, LigneTotal, Page } from '../../components/ui'
import { dateLongue, fcfa } from '../../donnees/format'
import {
  fraisDe,
  libelles,
  lieuDe,
  nomMoyen,
  sousTotal,
  statuts,
  totalDe,
  useMagasin,
} from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import { ImageTheme } from '../../theme/ImageTheme'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'

/** Facture conforme imprimable pour une commande. */
export function FactureCommande() {
  const { numero = '' } = useParams()
  const commande = useMagasin().commandes.find((c) => c.numero === numero)
  if (!commande) return <PageIntrouvable />

  const statut = statuts[commande.statut]
  const sous = sousTotal(commande.articles)
  const frais = fraisDe(commande.livraison.mode)
  const total = totalDe(commande.articles, commande.livraison.mode)

  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Mes commandes', vers: '/client/commandes' },
          { libelle: commande.facture },
        ]}
        titre={`Facture ${commande.facture}`}
        actions={
          <>
            <Bouton variante="contour" taille="large" to={`/client/commandes/${commande.numero}/recu`}>
              <Receipt size={16} aria-hidden="true" />
              Voir le reçu
            </Bouton>
            <Bouton variante="primaire" taille="large" onClick={() => print()}>
              <Printer size={16} aria-hidden="true" />
              Imprimer / PDF
            </Bouton>
          </>
        }
      >
        Émise le {dateLongue(commande.date)} · Commande {commande.numero}
      </EnTetePage>

      <Carte className={styles.facture}>
        <div className={styles.factureHaut}>
          <div>
            <ImageTheme clair={logoCouleur} sombre={logoBlanc} alt="Hud Hud Business Services" />
            <b>Hud Hud Business Services</b>
            <span>{contact.adresse}</span>
            <span>{contact.telephone} · {contact.courriel}</span>
          </div>
          <div>
            <span className={styles.surtitre}>Facture</span>
            <p className={styles.numero}>{commande.facture}</p>
            <Badge ton={statut.ton}>{statut.nom}</Badge>
          </div>
        </div>

        <hr />

        <dl className={styles.parties}>
          <div>
            <dt>Facturé à</dt>
            <dd>
              {[
                commande.livraison.nom || 'Client Hud Hud',
                commande.livraison.telephone,
                commande.livraison.mode === 'retrait' ? 'Retrait en boutique' : commande.livraison.adresse,
                lieuDe(commande.livraison),
              ]
                .filter(Boolean)
                .join('\n')}
            </dd>
          </div>
          <div>
            <dt>Références</dt>
            <dd>{`Commande : ${commande.numero}\nReçu : ${commande.recu}\nDate : ${dateLongue(commande.date)}`}</dd>
          </div>
          <div>
            <dt>Paiement</dt>
            <dd>
              {[nomMoyen(commande), commande.reference, libelles[commande.livraison.mode].nom]
                .filter(Boolean)
                .join('\n')}
            </dd>
          </div>
        </dl>

        <table className={styles.table}>
          <thead>
            <tr>
              <th>Désignation</th>
              <th>Qté</th>
              <th>Prix unitaire</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {commande.articles.map((a) => (
              <tr key={a.nom}>
                <td>
                  <b>{a.nom}</b>
                  <p>{a.detail}</p>
                </td>
                <td>{a.qte}</td>
                <td>{fcfa(a.prix)}</td>
                <td>
                  <b>{fcfa(a.prix * a.qte)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className={styles.sommes}>
          <Lignes
            lignes={[
              { nom: 'Sous-total matériel', valeur: fcfa(sous) },
              {
                nom: libelles[commande.livraison.mode].nom,
                valeur: frais > 0 ? fcfa(frais) : libelles[commande.livraison.mode].frais,
              },
            ]}
          />
          <LigneTotal nom={libelles[commande.livraison.mode].total}>{fcfa(total)}</LigneTotal>
        </div>

        <hr />

        <p>
          Garantie écrite Hud Hud de 6 à 12 mois selon l’équipement. Retour possible sous 72 h dans son état d’origine.
          Document de démonstration généré côté navigateur.
        </p>
      </Carte>

      <Link to="/client/commandes" className={styles.retour}>
        <ArrowLeft size={16} aria-hidden="true" />
        Retour à mes commandes
      </Link>
    </Page>
  )
}
