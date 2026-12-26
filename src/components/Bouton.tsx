import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'
import styles from './Bouton.module.css'

type Style = {
  variante?: 'primaire' | 'marine' | 'contour' | 'succes'
  /** large : 44 px sur mobile, 40 px sur ordinateur. */
  taille?: 'moyen' | 'petit' | 'large'
}

type Props = Style &
  (LinkProps | (ButtonHTMLAttributes<HTMLButtonElement> & { to?: undefined; /** Envoi en cours : anneau animé, clic bloqué. */ chargement?: boolean }))

/** Figma : Bouton/Primaire, Marine, Contour et Succès. Un lien avec `to`, sinon un bouton. */
export function Bouton({ variante = 'primaire', taille = 'moyen', className = '', ...props }: Props) {
  const classes = `${styles.bouton} ${styles[variante]} ${styles[taille]} ${className}`
  if (props.to !== undefined) return <Link className={classes} {...props} />
  const { chargement, disabled, ...reste } = props
  return <button type="button" className={classes} disabled={disabled || chargement} aria-busy={chargement || undefined} {...reste} />
}

type PropsExterne = Style & {
  href: string
  className?: string
  children: React.ReactNode
  /** « _self » pour un appel (tel:) : pas de nouvel onglet. */
  target?: '_blank' | '_self'
  'aria-label'?: string
  onClick?: () => void
}

/** Même apparence, vers une adresse extérieure (WhatsApp). */
export function BoutonExterne({ variante = 'succes', taille = 'large', className = '', ...props }: PropsExterne) {
  return (
    <a
      className={`${styles.bouton} ${styles[variante]} ${styles[taille]} ${className}`}
      target="_blank"
      rel="noreferrer"
      {...props}
    />
  )
}
