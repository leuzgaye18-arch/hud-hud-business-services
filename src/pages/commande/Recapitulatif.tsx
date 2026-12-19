import { ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { fcfa } from '../../donnees/format'
import { fraisDe, libelles, sousTotal, totalDe, type Article, type Mode } from '../../donnees/magasin'
import styles from './commande.module.css'

type Props = {
  articles: Article[]
  mode: Mode
  /** Variante plus compacte sur l'étape Panier (sans miniatures). */
  compact?: boolean
  /** Contenu optionnel affiché sous le total (ex. bouton d'action ou case installation). */
  children?: ReactNode
}

export function Recapitulatif({ articles, mode, compact = false, children }: Props) {
  const sous = sousTotal(articles)
  const frais = fraisDe(mode)
  const total = totalDe(articles, mode)
  const infoMode = libelles[mode]

  return (
    <aside className={`${styles.recap} ${compact ? styles.recapPanier : ''}`} aria-label="Récapitulatif de la commande">
      <h2>Votre commande</h2>
      <ul className={compact ? styles.compact : undefined}>
        {articles.map((a) => (
          <li key={a.nom}>
            {!compact && a.photo && <img src={a.photo} alt="" />}
            <span>
              {a.nom}
              {!compact && a.qte > 1 ? ` × ${a.qte}` : ''}
            </span>
            {compact && a.qte > 1 && <span>× {a.qte}</span>}
            <b>{fcfa(a.prix * a.qte)}</b>
          </li>
        ))}
      </ul>

      <ul className={styles.compact}>
        <li>
          <span>Sous-total matériel</span>
          <b>{fcfa(sous)}</b>
        </li>
        <li>
          <span>{infoMode.nom}</span>
          <b>{frais > 0 ? fcfa(frais) : infoMode.frais}</b>
        </li>
      </ul>

      <p className={compact ? styles.totalCompact : styles.total}>
        <span>{infoMode.total}</span>
        <strong>{fcfa(total)}</strong>
      </p>

      {children}

      <ul className={`${styles.compact} ${styles.garanties}`}>
        <li>
          <ShieldCheck size={16} aria-hidden="true" />
          <span>Facture conforme & garantie écrite 6 à 12 mois</span>
        </li>
      </ul>
    </aside>
  )
}
