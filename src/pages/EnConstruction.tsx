import { Bouton } from '../components/Bouton'
import styles from './EnConstruction.module.css'

/** Provisoire : remplacé page par page au fil de l'intégration de la maquette. */
export function EnConstruction() {
  return (
    <section className={styles.page}>
      <h1>Page en cours d’intégration</h1>
      <p>Cette page de la maquette n’est pas encore codée.</p>
      <Bouton to="/client">Retour à l’accueil</Bouton>
    </section>
  )
}
