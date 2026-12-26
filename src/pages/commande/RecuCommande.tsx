import { Navigate, useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Lignes, LigneTotal, Page } from '../../components/ui'
import { dateHeure, dateLongue, fcfa } from '../../donnees/format'
import { Chargement } from '../../components/Chargement'
import { useCommandesClient } from '../../donnees/espaceClient'
import { totalCommandeClient } from '../../donnees/magasin'
import { contact, lienWhatsapp } from '../../mise-en-page/contact'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'
import { NoteDemo } from './NoteDemo'

/** Figma : « Client Reçu de paiement » (1325:172711). Pas de reçu tant que la commande n'est pas payée. */
export function RecuCommande() {
  const { numero = '' } = useParams()
  const { commandes, chargement } = useCommandesClient()
  const commande = commandes.find((c) => c.numero === numero)
  if (!commande) return chargement ? <Chargement /> : <PageIntrouvable />
  if (commande.moyen === 'remise') return <Navigate to={`/client/commandes/${numero}`} replace />

  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Boutiques', vers: '/client/boutique' }, { libelle: 'Reçu' }]} titre="Reçu de paiement">
        Reçu {commande.recu} · {dateLongue(commande.date)}
      </EnTetePage>

      <div className={`${styles.colonnes} ${styles.deuxTiers}`}>
        <Carte>
          <div className={styles.emetteur}>
            <b aria-hidden="true">HH</b>
            <p>Hud Hud Business Services</p>
            <Badge ton="succes">Payé</Badge>
          </div>
          <NoteDemo />
          <Lignes
            lignes={[
              { nom: 'N° de reçu', valeur: commande.recu, code: true },
              { nom: 'Client', valeur: commande.livraison.nom },
              { nom: 'Commande', valeur: commande.numero, code: true },
              { nom: 'Moyen de paiement', valeur: commande.moyen },
              { nom: 'Référence', valeur: commande.reference, code: true },
              { nom: 'Date', valeur: dateHeure(commande.date) },
              { nom: 'Facture', valeur: commande.facture, code: true },
              ...(commande.remise ? [{ nom: `Code ${commande.remise.code}`, valeur: `− ${fcfa(commande.remise.montant)}` }] : []),
            ]}
          />
          <div className={styles.paye}>
            <LigneTotal nom="Total payé">{fcfa(totalCommandeClient(commande))}</LigneTotal>
          </div>
          <div className={styles.boutons}>
            <Bouton taille="large" onClick={() => print()}>
              Télécharger le PDF
            </Bouton>
            <Bouton variante="contour" taille="large" to={`/client/commandes/${numero}/facture`}>
              Voir la facture
            </Bouton>
            <Bouton variante="contour" taille="large" to={`/client/commandes/${numero}`}>
              Retour à la commande
            </Bouton>
          </div>
        </Carte>
        <Carte titre="Besoin d’aide ?" className={styles.aide}>
          <p>Une question sur ce paiement ? Écrivez-nous sur WhatsApp au {contact.whatsapp}.</p>
          <BoutonExterne href={lienWhatsapp(`Bonjour Hud Hud, j’ai une question sur le reçu ${commande.recu}.`)}>
            Écrire sur WhatsApp
          </BoutonExterne>
        </Carte>
      </div>
    </Page>
  )
}
