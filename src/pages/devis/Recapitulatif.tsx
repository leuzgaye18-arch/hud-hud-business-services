import coche from '../../assets/icones/coche-cercle-peche.svg'
import type { Appareil } from './appareils'
import styles from './Recapitulatif.module.css'

const garanties = [
  'Aucune création de compte obligatoire.',
  'Suivi immédiat en 4 étapes grâce au code QR généré automatiquement.',
  'Garantie écrite Hud Hud : 3 mois pièces & main-d’œuvre.',
]

export function Recapitulatif({ appareil }: { appareil?: Appareil }) {
  return (
    <aside className={styles.carte} aria-label="Récapitulatif en direct">
      <div>
        <p className={styles.surtitre}>Récapitulatif en direct</p>
        <h2>Estimation transparente</h2>
      </div>
      {appareil && (
        <div className={styles.appareil}>
          <img src={appareil.photo} alt="" />
          <p>
            <strong>{appareil.nom}</strong>
            {appareil.service}
          </p>
        </div>
      )}
      <div className={styles.fourchette}>
        <p className={styles.libelle}>Fourchette indicative (FCFA)</p>
        <p className={styles.montant}>
          {appareil ? `${appareil.fourchette[0]} FCFA – ${appareil.fourchette[1]} FCFA` : '0 FCFA'}
        </p>
        <p>
          {appareil
            ? 'Inclut le déplacement sur Plateau. Tarif final confirmé avant réparation.'
            : 'Choisissez votre appareil pour voir l’estimation.'}
        </p>
      </div>
      <ul className={styles.garanties}>
        {garanties.map((g) => (
          <li key={g}>
            <img src={coche} alt="" />
            {g}
          </li>
        ))}
      </ul>
    </aside>
  )
}
