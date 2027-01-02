import { ArrowRight, Check, MessageCircle } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Carte, EtapesCommande, Page } from '../../components/ui'
import { dateLongue } from '../../donnees/format'
import { libelles, lieuDe, nomMoyen, useMagasin } from '../../donnees/magasin'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { PageIntrouvable } from '../PageIntrouvable'
import styles from './commande.module.css'
import { phraseHoraires } from '../../donnees/horaires'
import { useHoraires } from '../../donnees/site'
import { NoteDemo } from './NoteDemo'
import { Recapitulatif } from './Recapitulatif'

const conseils = {
  domicile: 'Il confirme avec vous le créneau et l’adresse de livraison.',
  retrait: 'Il confirme avec vous le créneau de retrait.',
  installation: 'Il confirme avec vous le créneau et le tarif d’installation.',
}

/** Figma : « Client Commande confirmée » (1325:170095) et ses variantes retrait, installation, à la remise. */
export function ConfirmationCommande() {
  const horaires = useHoraires()
  const { numero = '' } = useParams()
  const commande = useMagasin().commandes.find((c) => c.numero === numero)
  if (!commande) return <PageIntrouvable />
  const { livraison: l } = commande
  const retrait = l.mode === 'retrait'

  return (
    <Page serre>
      <EtapesCommande courante={5} />
      <header className={styles.merci}>
        <span aria-hidden="true">
          <Check size={36} />
        </span>
        <h1>Commande confirmée</h1>
        <p>
          Merci {l.nom.split(' ')[0]}. Nous avons bien reçu votre commande. Un conseiller vous contacte sur WhatsApp pour
          confirmer le créneau de {retrait ? 'retrait' : 'livraison'}.
        </p>
      </header>
      {!commande.transmise && <NoteDemo />}

      <div className={styles.colonnes}>
        <div className={styles.principal}>
          <Carte titre="Détails de la commande" grandTitre>
            <dl className={styles.details}>
              <div>
                <dt>N° de commande</dt>
                <dd className={styles.code}>{commande.numero}</dd>
              </div>
              <div>
                <dt>Date</dt>
                <dd>{dateLongue(commande.date)}</dd>
              </div>
              <div>
                <dt>Paiement</dt>
                <dd>{nomMoyen(commande)}</dd>
              </div>
              {commande.installation && (
                <div>
                  <dt>Dossier d’installation</dt>
                  <dd className={styles.code}>{commande.installation}</dd>
                </div>
              )}
              <div>
                <dt>Réception</dt>
                <dd>
                  {libelles[l.mode].nom} · {lieuDe(l)} · {l.creneau.replace(' · ', ' ')}
                </dd>
              </div>
            </dl>
          </Carte>
          <Carte titre="Et maintenant ?" grandTitre>
            <ol className={styles.maintenant}>
              <li>
                <b>Nous préparons votre commande</b>
                <span>Vos produits sont contrôlés et emballés à l’atelier.</span>
              </li>
              <li>
                <b>Un conseiller vous écrit sur WhatsApp</b>
                <span>
                  {conseils[l.mode]}
                  {commande.installation && ` Un technicien Hud Hud vient ensuite installer le matériel : suivez-le avec le code ${commande.installation}.`}
                </span>
              </li>
              <li>
                <b>Vous {retrait ? 'retirez' : 'recevez'} votre matériel</b>
                <span>La garantie Hud Hud s’applique dès la remise.</span>
              </li>
            </ol>
          </Carte>
          <div className={styles.boutons}>
            <Bouton taille="large" to={`/client/commandes/${commande.numero}/facture`}>
              Télécharger la facture
            </Bouton>
            <Bouton variante="marine" taille="large" to={`/client/commandes/${commande.numero}`}>
              Suivre ma commande
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
            {commande.installation && (
              <Bouton variante="contour" taille="large" to={`/client/suivi/${commande.installation}`}>
                Suivre l’installation
              </Bouton>
            )}
            <Bouton variante="contour" taille="large" to="/client/boutique">
              Retour à la boutique
            </Bouton>
          </div>
        </div>
        <div className={styles.cote}>
          <Recapitulatif articles={commande.articles} mode={l.mode} remise={commande.remise} />
          <Carte titre="Besoin d’aide ?" className={styles.aide}>
            <p>Notre équipe répond sur WhatsApp {phraseHoraires(horaires)}.</p>
            <BoutonExterne href={lienWhatsapp(`Bonjour Hud Hud, j’ai une question sur ma commande ${commande.numero}.`)}>
              <MessageCircle size={16} aria-hidden="true" />
              Écrire sur WhatsApp
            </BoutonExterne>
          </Carte>
        </div>
      </div>
    </Page>
  )
}
