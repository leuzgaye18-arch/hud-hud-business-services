import { ArrowLeft, FileText, Printer, Receipt } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Link, useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Lignes, LigneTotal, Page } from '../../components/ui'
import { dateHeure, fcfa } from '../../donnees/format'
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
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'

/** Reçu et détail d'une commande. */
export function RecuCommande() {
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
          { libelle: commande.recu },
        ]}
        titre={`Reçu ${commande.recu}`}
        actions={
          <>
            <Bouton variante="contour" taille="large" onClick={() => print()}>
              <Printer size={16} aria-hidden="true" />
              Imprimer
            </Bouton>
            <Bouton variante="marine" taille="large" to={`/client/commandes/${commande.numero}/facture`}>
              <FileText size={16} aria-hidden="true" />
              Facture
            </Bouton>
          </>
        }
      >
        Commande {commande.numero} · {dateHeure(commande.date)}
      </EnTetePage>

      <div className={`${styles.colonnes} ${styles.deuxTiers}`}>
        <div className={styles.principal}>
          <Carte>
            <div className={styles.emetteur}>
              <b>
                <Receipt size={22} aria-hidden="true" />
              </b>
              <p>Hud Hud Business Services · Dakar</p>
              <Badge ton={statut.ton}>{statut.nom}</Badge>
            </div>

            <Lignes
              lignes={[
                { nom: 'N° de reçu', valeur: commande.recu, code: true },
                { nom: 'N° de commande', valeur: commande.numero, code: true },
                { nom: 'N° de facture', valeur: commande.facture, code: true },
                { nom: 'Client', valeur: commande.livraison.nom || 'Client Hud Hud' },
                { nom: 'Téléphone', valeur: commande.livraison.telephone || '—' },
                { nom: 'Réception', valeur: `${libelles[commande.livraison.mode].nom} · ${lieuDe(commande.livraison)}` },
                { nom: 'Créneau', valeur: commande.livraison.creneau },
                { nom: 'Moyen de paiement', valeur: nomMoyen(commande) },
                ...(commande.reference ? [{ nom: 'Référence paiement', valeur: commande.reference, code: true }] : []),
              ]}
            />
          </Carte>

          <Carte titre="Articles">
            <Lignes
              lignes={[
                ...commande.articles.map((a) => ({
                  nom: `${a.nom} × ${a.qte}`,
                  valeur: fcfa(a.prix * a.qte),
                })),
                { nom: 'Sous-total matériel', valeur: fcfa(sous) },
                {
                  nom: libelles[commande.livraison.mode].nom,
                  valeur: frais > 0 ? fcfa(frais) : libelles[commande.livraison.mode].frais,
                },
              ]}
            />
            <div className={styles.paye}>
              <LigneTotal nom={libelles[commande.livraison.mode].total}>{fcfa(total)}</LigneTotal>
            </div>
          </Carte>

          <Link to="/client/commandes" className={styles.retour}>
            <ArrowLeft size={16} aria-hidden="true" />
            Retour à mes commandes
          </Link>
        </div>

        <aside className={styles.cote}>
          <Carte className={styles.etat} titre="Code de vérification">
            <div className={styles.qr}>
              <QRCodeSVG
                value={`${location.origin}/client/commandes/${commande.numero}/recu`}
                size={140}
                fgColor="#0b2545"
                title={`Code QR du reçu ${commande.recu}`}
              />
            </div>
            <p>{commande.recu}</p>
          </Carte>

          <Carte className={styles.aide} titre="Émetteur">
            <p>{contact.adresse}</p>
            <p>Tél. : {contact.telephone}</p>
            <p>WhatsApp : {contact.whatsapp}</p>
            <p>{contact.courriel}</p>
          </Carte>
        </aside>
      </div>
    </Page>
  )
}
