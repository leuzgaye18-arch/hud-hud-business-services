import { Bouton } from './Bouton'
import styles from './CarteSite.module.css'

export type Site = {
  url: string
  nom: string
  sousTitre: string
  description: string
  action: string
}

export function CarteSite({ url, nom, sousTitre, description, action }: Site) {
  return (
    <article className={styles.carte}>
      <h2 className={styles.nom}>{nom}</h2>
      <p className={styles.sousTitre}>{sousTitre}</p>
      <p className={styles.description}>{description}</p>
      <Bouton variante="marine" className={styles.action} to={url}>
        {action}
      </Bouton>
    </article>
  )
}
