import { Check, MessageCircle, ShieldCheck } from 'lucide-react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Carte, EnTetePage, Lignes, Page, PastilleIcone } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import styles from './informations.module.css'

/** Politique de garantie écrite et retours. */
export function Garantie() {
  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Garantie écrite' },
        ]}
        titre="Garantie écrite Hud Hud"
      >
        Chaque intervention et chaque équipement vendu est remis avec une facture conforme et une garantie précisée par écrit.
      </EnTetePage>

      <Carte titre="Durées de garantie par catégorie">
        <Lignes
          lignes={[
            { nom: 'Réparation informatique & téléphones', valeur: '3 mois pièces et main-d’œuvre' },
            { nom: 'Maintenance informatique ponctuelle', valeur: '1 mois' },
            { nom: 'Installation réseau & Wi-Fi', valeur: '6 mois' },
            { nom: 'Matériel reconditionné Qualité A / Entreprise', valeur: '6 mois Hud Hud' },
            { nom: 'Matériel neuf & caméras / domotique', valeur: '12 mois' },
          ]}
        />
      </Carte>

      <div className={styles.grille}>
        <Carte titre="Ce qui est couvert">
          <ul className={styles.listePoints}>
            {[
              'Panne liée aux pièces remplacées ou à la pose effectuée par nos techniciens.',
              'Défaut matériel constaté sur un équipement neuf ou reconditionné vendu par Hud Hud.',
              'Reprise prioritaire en atelier et rapport de contrôle après intervention.',
              'Retour possible sous 72 h après réception du matériel, dans son état d’origine.',
            ].map((item) => (
              <li key={item}>
                <Check size={16} aria-hidden="true" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </Carte>

        <Carte titre="Exclusions courantes">
          <div className={styles.bloc}>
            <p>La garantie ne couvre pas :</p>
            <p>• Les chocs physiques, chutes, fissures d’écran ou traces de liquide postérieures à la remise.</p>
            <p>• Les surtensions électriques en l’absence de protection adaptée.</p>
            <p>• Les ouvertures ou réparations effectuées par un tiers non mandaté par Hud Hud.</p>
            <p>• Les logiciels piratés, virus ou suppressions accidentelles de données.</p>
          </div>
        </Carte>
      </div>

      <Carte>
        <div className={styles.canal}>
          <PastilleIcone icone={ShieldCheck} ton="succes" taille={40} />
          <div>
            <h3>Activer votre garantie</h3>
            <p>
              Conservez simplement votre reçu ou facture (numéro HH-2026-0000 ou FAC-2026-0000) et contactez notre équipe.
            </p>
          </div>
        </div>
        <div className={styles.actions}>
          <Bouton variante="marine" taille="large" to="/client/reclamations">
            Signaler un souci
          </Bouton>
          <BoutonExterne href={contact.whatsappLien}>
            <MessageCircle size={16} aria-hidden="true" />
            Support WhatsApp
          </BoutonExterne>
        </div>
      </Carte>
    </Page>
  )
}
