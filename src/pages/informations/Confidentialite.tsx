import { Carte, EnTetePage, Page } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import styles from './informations.module.css'

/** Confidentialité et conditions générales de service. */
export function Confidentialite() {
  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Confidentialité et conditions' },
        ]}
        titre="Confidentialité et conditions générales"
      >
        Dernière mise à jour : décembre 2026 · Hud Hud Business Services, Dakar.
      </EnTetePage>

      <Carte titre="1. Données collectées">
        <div className={styles.bloc}>
          <p>
            Lorsque vous demandez un devis ou passez une commande, nous collectons uniquement les informations nécessaires
            à la coordination de votre intervention : nom, numéro de téléphone (WhatsApp), zone, adresse de livraison et,
            si vous choisissez d’en ajouter une, photo de l’équipement concerné.
          </p>
          <p>
            Les photos jointes aux demandes de devis sont stockées dans un espace privé et accessibles uniquement par notre équipe.
          </p>
        </div>
      </Carte>

      <Carte titre="2. Stockage local en démonstration">
        <div className={styles.bloc}>
          <p>
            Le panier, le profil client de démonstration et l’historique de commandes boutique sont enregistrés localement
            dans votre navigateur (`localStorage`) jusqu’au branchement complet des comptes et des paiements serveur.
          </p>
        </div>
      </Carte>

      <Carte titre="3. Conditions d’intervention et de vente">
        <div className={styles.bloc}>
          <h3>Devis transparent</h3>
          <p>
            Une fourchette tarifaire en FCFA vous est communiquée avant tout déplacement. Aucune opération supplémentaire
            n’est facturée sans votre accord.
          </p>
          <h3>Paiement & facturation</h3>
          <p>
            Une facture conforme accompagne chaque prestation validée et chaque vente de matériel. Les paiements en ligne
            Orange Money et Wave présents sur le site sont actuellement en mode démonstration.
          </p>
          <h3>Retours & réclamations</h3>
          <p>
            Le matériel acheté peut être retourné sous 72 h dans son état d’origine. Pour toute demande sur vos données ou
            vos droits, écrivez à <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>.
          </p>
        </div>
      </Carte>
    </Page>
  )
}
