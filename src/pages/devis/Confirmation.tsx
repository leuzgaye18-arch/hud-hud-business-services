import { Link } from 'react-router-dom'
import qr from '../../assets/devis/qr-illustratif.svg'
import bulle from '../../assets/icones/bulle.svg'
import calendrier from '../../assets/icones/calendrier.svg'
import cleSombre from '../../assets/icones/cle-sombre.svg'
import cle from '../../assets/icones/cle.svg'
import flecheBlanche from '../../assets/icones/fleche-blanche-14.svg'
import flecheMarine from '../../assets/icones/fleche-marine-16.svg'
import prestataireSombre from '../../assets/icones/prestataire-sombre.svg'
import prestataire from '../../assets/icones/prestataire.svg'
import rechercheSombre from '../../assets/icones/recherche-sombre.svg'
import recherche from '../../assets/icones/recherche.svg'
import repere from '../../assets/icones/repere.svg'
import succes22 from '../../assets/icones/succes-22.svg'
import succes36 from '../../assets/icones/succes-36.svg'
import telephone from '../../assets/icones/telephone.svg'
import { contact } from '../../mise-en-page/contact'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './Confirmation.module.css'
import { useDevis } from './Devis'
import { Etapes } from './Etapes'

/** Dossier de démonstration de la maquette ; le vrai code viendra du serveur. */
const CODE_SUIVI = 'HH-2026-0042'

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
    titre: 'Intervention et suivi',
    texte: 'Suivez les 4 étapes en direct avec votre code ou votre QR.',
  },
]

/** Figma : « Client Confirmation de demande de devis » (1325:169440, mobile 1325:197551). */
export function Confirmation() {
  const { demande } = useDevis()
  const appareil = demande.appareil!
  const lienWhatsapp = `${contact.whatsappLien}?text=${encodeURIComponent(
    `Bonjour, je souhaite recevoir mon code de suivi ${CODE_SUIVI}.`,
  )}`

  return (
    <div className={styles.page}>
      <header>
        <h1>Demande de devis & prise de rendez-vous</h1>
        <p>Étape terminée : votre demande est enregistrée.</p>
      </header>

      <Etapes courante={4} demande={demande} />

      <div className={styles.grille}>
        <section className={styles.carte}>
          <div className={styles.succes}>
            <span className={styles.icone}>
              <img src={succes22} alt="" className={styles.bureau} />
              <img src={succes36} alt="" className={styles.mobile} />
            </span>
            <h2>Votre demande a bien été envoyée</h2>
          </div>
          <p className={styles.intro}>
            Notre équipe analyse votre demande et vous contacte sur WhatsApp ou par appel pour
            confirmer le créneau d’intervention.
          </p>
          <div className={styles.code}>
            <p>Code de suivi</p>
            <strong>{CODE_SUIVI}</strong>
          </div>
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
            <Link to="/client/suivi" className={styles.suivre}>
              Suivre mon dossier
              <img src={flecheMarine} alt="" className={styles.bureau} />
              <img src={flecheBlanche} alt="" className={styles.mobile} />
            </Link>
            <a href={lienWhatsapp} target="_blank" rel="noreferrer" className={styles.whatsapp}>
              <img src={bulle} alt="" className={styles.mobile} />
              Recevoir le code sur WhatsApp
            </a>
            <Link to="/client">Retour à l’accueil</Link>
          </div>
        </section>

        <aside className={styles.recapitulatif}>
          <h2>Récapitulatif de votre demande</h2>
          <div className={styles.appareil}>
            <img src={appareil.photo} alt="" />
            <div>
              <strong>{appareil.nom}</strong>
              <p>{appareil.service}</p>
            </div>
          </div>
          <dl>
            <div>
              <img src={repere} alt="" />
              <dt>Zone d’intervention</dt>
              <dd>Plateau</dd>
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
            <p>Tarif final confirmé avant toute intervention.</p>
          </div>
          <figure>
            <img src={qr} alt="" />
            <figcaption>QR code de suivi (illustratif)</figcaption>
          </figure>
        </aside>
      </div>
    </div>
  )
}
