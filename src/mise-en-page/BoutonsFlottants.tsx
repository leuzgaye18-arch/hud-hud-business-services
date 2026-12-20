import { Link } from 'react-router-dom'
import robot from '../assets/icones/robot.svg'
import whatsapp from '../assets/icones/whatsapp.svg'
import styles from './BoutonsFlottants.module.css'
import { useSite } from '../donnees/site'
import { contact } from './contact'

export function BoutonsFlottants() {
  useSite()
  return (
    <div className={styles.boutons}>
      <Link to="/client/aide" className={styles.assistance} aria-label="Assistance IA">
        <img src={robot} alt="" />
      </Link>
      <a
        href={contact.whatsappLien}
        target="_blank"
        rel="noreferrer"
        className={styles.whatsapp}
        aria-label="Écrire sur WhatsApp"
      >
        <img src={whatsapp} alt="" />
      </a>
    </div>
  )
}
