import { Phone, type LucideIcon } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import logoBlanc from '../assets/logo/horizontal-blanc.svg'
import styles from './Connexion.module.css'

/** Figma : « Connexion » des trois sites. Panneau marine à gauche, carte à droite. */
export function PageConnexion({
  accueil,
  site,
  accroche,
  points,
  bas,
  children,
}: {
  accueil: string
  site: string
  accroche: string
  points: readonly (readonly [LucideIcon, string])[]
  bas: string
  children: ReactNode
}) {
  return (
    <div className={styles.page}>
      <aside className={styles.panneau}>
        <Link to={accueil} className={styles.logo}>
          <img src={logoBlanc} alt="Hud Hud Business Services" />
        </Link>
        <p className={styles.site}>{site}</p>
        <p className={styles.accroche}>{accroche}</p>
        <ul>
          {points.map(([Icone, texte]) => (
            <li key={texte}>
              <span aria-hidden="true">
                <Icone size={18} />
              </span>
              {texte}
            </li>
          ))}
        </ul>
        <p className={styles.bas}>
          <Phone size={14} aria-hidden="true" />
          {bas}
        </p>
      </aside>
      <div className={styles.zone}>{children}</div>
    </div>
  )
}

export function CarteConnexion({ titre, intro, children }: { titre: string; intro: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.carte}>
      <h1>{titre}</h1>
      <p>{intro}</p>
      {children}
    </section>
  )
}

export const Ou = () => (
  <p className={styles.ou}>
    <span>ou</span>
  </p>
)

/** « Pas encore de compte ? Créer un compte » */
export const Renvoi = ({ question, children }: { question: string; children: ReactNode }) => (
  <p className={styles.renvoi}>
    {question} {children}
  </p>
)

export const classesConnexion = styles

/** Un seul champ réel sous six cases : collage et remplissage automatique du SMS fonctionnent. */
export function CodeSixChiffres({
  valeur,
  onChange,
  erreur,
  disabled,
}: {
  valeur: string
  onChange: (code: string) => void
  erreur?: string
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div>
      <div className={`${styles.code} ${erreur ? styles.codeErreur : ''}`}>
        <input
          aria-label="Code à 6 chiffres"
          aria-invalid={Boolean(erreur)}
          aria-describedby={erreur ? id : undefined}
          autoComplete="one-time-code"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          disabled={disabled}
          value={valeur}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} aria-hidden="true" className={!disabled && i === Math.min(valeur.length, 5) ? styles.active : ''}>
            {valeur[i]}
          </span>
        ))}
      </div>
      {erreur && (
        <p id={id} role="alert" className={styles.erreur}>
          {erreur}
        </p>
      )}
    </div>
  )
}
