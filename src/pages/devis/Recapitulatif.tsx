import coche from '../../assets/icones/coche-cercle-peche.svg'
import type { Demande } from './Devis'
import { fraisDiagnostic } from '../../donnees/diagnostic'
import { fcfa } from '../../donnees/format'
import { phraseHoraires } from '../../donnees/horaires'
import { useHoraires } from '../../donnees/site'
import styles from './Recapitulatif.module.css'
import { appareilDe, detailMode, libelles, modeDe, modesRemise, modesPour, phraseFrais, serviceDe } from './services'

const garanties = (horaires: string) => [
  'Aucune création de compte obligatoire.',
  `Réponse sur WhatsApp ${horaires}.`,
  'Garantie écrite Hud Hud : 3 mois pièces & main-d’œuvre.',
]

/** Se remplit à chaque choix : service, modèle, problèmes, photo et fourchette de prix. */
export function Recapitulatif({ demande, apercu }: { demande?: Demande; apercu?: string }) {
  const horaires = useHoraires()
  const service = serviceDe(demande?.service)
  const appareil = demande && appareilDe(demande)
  const { modele, pannes } = demande ? libelles(demande) : { modele: undefined, pannes: [] }
  return (
    <aside className={styles.carte} aria-label="Récapitulatif en direct">
      <div>
        <p className={styles.surtitre}>Récapitulatif en direct</p>
        <h2>Estimation transparente</h2>
      </div>
      {service && (
        <div className={styles.appareil}>
          <img src={apercu ?? service.photo} alt={apercu ? 'Votre photo de la panne' : ''} />
          <p>
            <strong>{service.carte}</strong>
            {modele ?? 'Modèle à choisir'}
          </p>
        </div>
      )}
      {pannes.length > 0 && (
        <div className={styles.pannes}>
          <p className={styles.libelle}>Problème indiqué</p>
          <ul>
            {pannes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {service && (
        <div className={styles.pannes}>
          <p className={styles.libelle}>Votre appareil</p>
          <p>
            {modesPour(demande?.service).length > 1 && !demande?.pannes.includes('nettoyage_clim')
              ? `${modesRemise[modeDe(demande!)].nom} · ${detailMode(demande?.service, modeDe(demande!))}`
              : 'Un technicien se déplace chez vous'}
          </p>
          {phraseFrais(demande!) && <p>{phraseFrais(demande!)}</p>}
        </div>
      )}
      <div className={styles.fourchette}>
        <p className={styles.libelle}>Fourchette indicative (FCFA)</p>
        <p className={styles.montant}>
          {appareil
            ? `${appareil.fourchette[0]} FCFA – ${appareil.fourchette[1]} FCFA`
            : service
              ? `Dès ${service.aPartirDe} FCFA`
              : '0 FCFA'}
        </p>
        <p>
          {appareil
            ? `Tarif final confirmé avant réparation. Diagnostic : ${fcfa(fraisDiagnostic(appareil.id))}, compris dans la réparation si vous acceptez le devis.`
            : service
              ? 'Indiquez votre modèle pour affiner l’estimation.'
              : 'Choisissez votre service pour voir l’estimation.'}
        </p>
      </div>
      <ul className={styles.garanties}>
        {garanties(phraseHoraires(horaires)).map((g) => (
          <li key={g}>
            <img src={coche} alt="" />
            {g}
          </li>
        ))}
      </ul>
    </aside>
  )
}

