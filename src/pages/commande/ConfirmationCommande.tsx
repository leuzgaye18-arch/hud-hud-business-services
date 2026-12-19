import { ArrowRight, Check, FileText, MessageCircle, Printer, Receipt } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Badge, Carte, EtapesCommande, Page } from '../../components/ui'
import { dateHeure, fcfa } from '../../donnees/format'
import {
  libelles,
  lieuDe,
  nomMoyen,
  statuts,
  totalDe,
  useMagasin,
} from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'
import { Recapitulatif } from './Recapitulatif'

/** Étape 4/4 du tunnel de commande : Confirmation. */
export function ConfirmationCommande() {
  const { numero = '' } = useParams()
  const commande = useMagasin().commandes.find((c) => c.numero === numero)
  if (!commande) return <PageIntrouvable />

  const total = totalDe(commande.articles, commande.livraison.mode)
  const statut = statuts[commande.statut]
  const message = `Bonjour Hud Hud, ma commande ${commande.numero} (${fcfa(total)}) vient d’être enregistrée.`

  return (
    <Page>
      <EtapesCommande courante={5} />

      <div className={styles.merci}>
        <span aria-hidden="true">
          <Check size={32} strokeWidth={3} />
        </span>
        <h1>Commande enregistrée</h1>
        <p>
          Merci {commande.livraison.nom || 'pour votre confiance'}. Votre commande{' '}
          <strong>{commande.numero}</strong> est bien prise en compte par notre équipe à Dakar.
        </p>
      </div>

      <div className={`${styles.colonnes} ${styles.deuxTiers}`}>
        <div className={styles.principal}>
          <Carte titre="Détails de la commande">
            <dl className={styles.details}>
              <div>
                <dt>Numéro de commande</dt>
                <dd className={styles.code}>{commande.numero}</dd>
              </div>
              <div>
                <dt>Statut</dt>
                <dd>
                  <Badge ton={statut.ton}>{statut.nom}</Badge>
                </dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{dateHeure(commande.date)}</dd>
              </div>
              <div>
                <dt>Paiement</dt>
                <dd>
                  {nomMoyen(commande)}
                  {commande.reference ? ` · ${commande.reference}` : ''}
                </dd>
              </div>
              <div>
                <dt>Mode de réception</dt>
                <dd>{libelles[commande.livraison.mode].nom}</dd>
              </div>
              <div>
                <dt>Zone / boutique</dt>
                <dd>{lieuDe(commande.livraison)}</dd>
              </div>
              <div>
                <dt>Créneau souhaité</dt>
                <dd>{commande.livraison.creneau}</dd>
              </div>
              <div>
                <dt>Contact</dt>
                <dd>{commande.livraison.telephone || '—'}</dd>
              </div>
            </dl>
          </Carte>

          <Carte titre="Et maintenant ?">
            <ol className={styles.maintenant}>
              <li>
                <b>Préparation & contrôle en atelier</b>
                <span>Nos techniciens testent chaque équipement et préparent la facture conforme.</span>
              </li>
              <li>
                <b>Confirmation du créneau</b>
                <span>Notre coordination vous contacte sur WhatsApp avant l’expédition ou la remise.</span>
              </li>
              <li>
                <b>Remise et garantie écrite</b>
                <span>Vous recevez votre matériel avec sa garantie écrite de 6 à 12 mois.</span>
              </li>
            </ol>
          </Carte>

          <div className={styles.boutons}>
            <Bouton to={`/client/commandes/${commande.numero}/recu`} taille="large">
              <Receipt size={16} aria-hidden="true" />
              Voir le reçu
            </Bouton>
            <Bouton variante="contour" to={`/client/commandes/${commande.numero}/facture`} taille="large">
              <FileText size={16} aria-hidden="true" />
              Voir la facture
            </Bouton>
            <Bouton variante="contour" to="/client/commandes" taille="large">
              Mes commandes
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
          </div>
        </div>

        <div className={styles.cote}>
          <Recapitulatif articles={commande.articles} mode={commande.livraison.mode} />

          <Carte className={styles.aide} titre="Besoin d’aide ?">
            <p>Notre équipe est joignable par WhatsApp pour modifier un créneau ou poser une question.</p>
            <BoutonExterne href={`${contact.whatsappLien}?text=${encodeURIComponent(message)}`}>
              <MessageCircle size={16} aria-hidden="true" />
              Écrire sur WhatsApp
            </BoutonExterne>
            <Bouton variante="contour" taille="large" onClick={() => print()}>
              <Printer size={16} aria-hidden="true" />
              Imprimer cette page
            </Bouton>
          </Carte>
        </div>
      </div>
    </Page>
  )
}
