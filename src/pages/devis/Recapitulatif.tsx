import coche from '../../assets/icones/coche-cercle-peche.svg'
import type { Demande } from './Devis'
import { libellesDiagnostic } from './pannes'
import styles from './Recapitulatif.module.css'

const garanties = [
  'Aucune création de compte obligatoire.',
  'Réponse sur WhatsApp du lundi au samedi, de 9 h à 22 h.',
  'Garantie écrite Hud Hud : 3 mois pièces & main-d’œuvre.',
]

export function Recapitulatif({ demande }: { demande?: Demande }) {
  const appareil = demande?.appareil
  const { modele, pannes } = libellesDiagnostic(appareil?.id, demande?.modele, demande?.pannes, demande?.autrePanne)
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
            <strong>{modele ? `${appareil.nom} · ${modele}` : appareil.nom}</strong>
            {appareil.service}
          </p>
        </div>
      )}
      {pannes.length > 0 && (
        <div className={styles.pannes}>
          <p className={styles.libelle}>Panne indiquée</p>
          <ul>
            {pannes.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <div className={styles.fourchette}>
        <p className={styles.libelle}>Fourchette indicative (FCFA)</p>
        <p className={styles.montant}>
          {appareil ? `${appareil.fourchette[0]} FCFA – ${appareil.fourchette[1]} FCFA` : '0 FCFA'}
        </p>
        <p>
          {appareil
            ? 'Tarif final confirmé avant réparation.'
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
