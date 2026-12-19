import { Link, type LinkProps } from 'react-router-dom'
import styles from './Bouton.module.css'

type Props = LinkProps & {
  variante?: 'primaire' | 'marine'
  taille?: 'moyen' | 'petit'
}

/** Figma : Bouton/Primaire et Bouton/Marine. */
export function Bouton({ variante = 'primaire', taille = 'moyen', className = '', ...props }: Props) {
  return (
    <Link
      className={`${styles.bouton} ${styles[variante]} ${styles[taille]} ${className}`}
      {...props}
    />
  )
}
