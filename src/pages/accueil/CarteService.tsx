import fleche from '../../assets/icones/fleche-blanche-14.svg'
import { Link } from 'react-router-dom'
import styles from './CarteService.module.css'

export type Service = {
  photo: string
  meta: string
  titre: string
  texte: string
  prix: string
  /** Service ouvert dans la demande de devis (voir pages/devis/services.ts). */
  devis?: string
  /** Partie de la photo gardée dans le cadre (CSS object-position), si le centre ne convient pas. */
  cadrage?: string
}

export function CarteService({ photo, meta, titre, texte, prix, devis, cadrage }: Service) {
  return (
    <li className={styles.carte}>
      <img
        src={photo}
        alt=""
        className={styles.photo}
        style={cadrage ? { objectPosition: cadrage } : undefined}
        loading="lazy"
      />
      <div className={styles.texte}>
        <p className={styles.meta}>{meta}</p>
        <h3>{titre}</h3>
        <p>{texte}</p>
      </div>
      <Link to={devis ? `/client/devis?service=${devis}` : '/client/devis'} className={styles.pied}>
        <span>
          <span className={styles.meta}>À partir de</span>
          <span className={styles.prix}>{prix}</span>
        </span>
        <span className={styles.action}>
          Demander devis
          <span className="visuellement-cache"> : {titre}</span>
          <img src={fleche} alt="" />
        </span>
      </Link>
    </li>
  )
}
