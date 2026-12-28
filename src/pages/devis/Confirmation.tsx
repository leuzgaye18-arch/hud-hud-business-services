import { Link } from 'react-router-dom'
import bulle from '../../assets/icones/bulle.svg'
import calendrier from '../../assets/icones/calendrier.svg'
import cleSombre from '../../assets/icones/cle-sombre.svg'
import cle from '../../assets/icones/cle.svg'
import flecheMarine from '../../assets/icones/fleche-marine-16.svg'
import prestataireSombre from '../../assets/icones/prestataire-sombre.svg'
import prestataire from '../../assets/icones/prestataire.svg'
import rechercheSombre from '../../assets/icones/recherche-sombre.svg'
import recherche from '../../assets/icones/recherche.svg'
import repere from '../../assets/icones/repere.svg'
import succes22 from '../../assets/icones/succes-22.svg'
import succes36 from '../../assets/icones/succes-36.svg'
import telephone from '../../assets/icones/telephone.svg'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './Confirmation.module.css'
import { fraisDiagnostic } from '../../donnees/diagnostic'
import { fcfa } from '../../donnees/format'
import { contact } from '../../mise-en-page/contact'
import { useDevis } from './Devis'
import { Etapes } from './Etapes'
import { lienDemande } from './messageWhatsapp'
import { appareilDe, libelles, phraseFrais, SANS_PANNE, serviceDe } from './services'

const suite = [
  {
    icone: [recherche, rechercheSombre],
    titre: 'Analyse de votre demande',
    texte: 'Un technicien vérifie le diagnostic et confirme l’estimation.',
  },
  {
    icone: [prestataire, prestataireSombre],
    titre: 'Affectation d’un prestataire',
    texte: 'L’administration choisit le prestataire validé de votre zone.',
  },
  {
    icone: [cle, cleSombre],
    titre: 'Intervention',
    texte: 'Le technicien intervient au créneau confirmé avec vous.',
  },
]

/**
 * Figma : « Client Confirmation de demande de devis » (1325:169440, mobile 1325:197551).
 * Sans serveur, pas de code de suivi : le client envoie lui-même sa demande sur WhatsApp.
 * Le QR et « Suivre mon dossier » reviendront avec la page de suivi.
 */
export function Confirmation() {
  const { demande, apercu } = useDevis()
  const appareil = appareilDe(demande)!
  const service = serviceDe(demande.service)!
  const diagnostic = libelles(demande)
  const lienWhatsapp = demande.code
    ? `${contact.whatsappLien}?text=${encodeURIComponent(
        `Bonjour, je souhaite recevoir mon code de suivi ${demande.code}.`,
      )}`
    : lienDemande(demande)

  return (
    <div className={styles.page}>
      <header>
        <h1>Demande de devis & prise de rendez-vous</h1>
        <p>
          {demande.code
            ? 'Étape terminée : votre demande est enregistrée.'
            : 'Dernière étape : envoyez votre demande sur WhatsApp.'}
        </p>
      </header>

      <Etapes courante={4} demande={demande} />

      <div className={styles.grille}>
        <section className={styles.carte}>
          <div className={styles.succes}>
            <span className={styles.icone}>
              <img src={succes22} alt="" className={styles.bureau} />
              <img src={succes36} alt="" className={styles.mobile} />
            </span>
            <h2>
              {demande.code ? 'Votre demande a bien été envoyée' : 'Votre demande est prête'}
            </h2>
          </div>
          <p className={styles.intro}>
            {demande.code
              ? 'Notre équipe analyse votre demande et vous contacte sur WhatsApp ou par appel pour confirmer le créneau d’intervention.'
              : 'Dans WhatsApp, ajoutez la photo de la panne et appuyez sur Envoyer. Notre équipe vous répond ensuite pour confirmer le créneau d’intervention.'}
          </p>
          {demande.code && (
            <div className={styles.code}>
              <p>Code de suivi</p>
              <strong>{demande.code}</strong>
            </div>
          )}
          <div className={styles.suite}>
            <h3>Prochaines étapes</h3>
            <ol>
              {suite.map(({ icone, titre, texte }) => (
                <li key={titre}>
                  <span className={styles.iconeEtape}>
                    <ImageTheme clair={icone[0]} sombre={icone[1]} />
                  </span>
                  <div>
                    <p className={styles.titreEtape}>{titre}</p>
                    <p>{texte}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className={styles.actions}>
            <a href={lienWhatsapp} target="_blank" rel="noreferrer" className={styles.whatsapp}>
              <img src={bulle} alt="" className={styles.mobile} />
              {demande.code ? 'Recevoir le code sur WhatsApp' : 'Ouvrir WhatsApp'}
              <img src={flecheMarine} alt="" className={styles.bureau} />
            </a>
            <Link to="/client">Retour à l’accueil</Link>
          </div>
        </section>

        <aside className={styles.recapitulatif}>
          <h2>Récapitulatif de votre demande</h2>
          <div className={styles.appareil}>
            <img src={apercu ?? service.photo} alt={apercu ? 'Votre photo de la panne' : ''} />
            <div>
              <strong>{diagnostic.modele ? `${service.carte} · ${diagnostic.modele}` : service.carte}</strong>
              <p>{diagnostic.pannes.length ? diagnostic.pannes.join(' ; ') : SANS_PANNE}</p>
            </div>
          </div>
          <dl>
            <div>
              <img src={repere} alt="" />
              <dt>Zone d’intervention</dt>
              <dd>{demande.zone}</dd>
            </div>
            <div>
              <img src={telephone} alt="" />
              <dt>Contact</dt>
              <dd>{demande.numero}</dd>
            </div>
            <div>
              <img src={calendrier} alt="" />
              <dt>Délai indicatif</dt>
              <dd>24h – 48h</dd>
            </div>
          </dl>
          <div className={styles.estimation}>
            <p>Fourchette indicative (FCFA)</p>
            <strong>{appareil.fourchette.join(' – ')}</strong>
            <p>
              Tarif final confirmé avant toute intervention. Diagnostic : {fcfa(fraisDiagnostic(appareil.id))}, compris dans la réparation si vous
              acceptez le devis ; seul le diagnostic est dû si vous le refusez.{phraseFrais(demande) ? ` ${phraseFrais(demande)}` : ''}
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
