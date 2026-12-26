import { type ReactNode } from 'react'
import { fcfa, milliers } from '../../donnees/format'
import { libelles, sousTotal, totalDe, type Article, type Mode } from '../../donnees/magasin'
import styles from './commande.module.css'

/** Carte marine « Votre commande », commune aux étapes 2 à 4. */
export function Recapitulatif({
  articles,
  mode,
  compact = false,
  remise,
}: {
  articles: Article[]
  mode: Mode
  compact?: boolean
  /** Migration 0026 : code promo appliqué. */
  remise?: { code: string; montant: number }
}) {
  const reduction = remise && remise.montant > 0 ? remise : undefined
  return (
    <aside className={styles.recap}>
      <h2>Votre commande</h2>
      <ul className={compact ? styles.compact : ''}>
        {articles.map((a) => (
          <li key={a.nom}>
            {!compact && a.photo && <img src={a.photo} alt="" />}
            <span>
              {a.qte > 1 && `${a.qte} × `}
              {a.nom}
            </span>
            <b>{compact ? fcfa(a.prix * a.qte) : milliers(a.prix * a.qte)}</b>
          </li>
        ))}
        {compact && reduction && <Ligne nom={`Code ${reduction.code}`} valeur={`− ${fcfa(reduction.montant)}`} />}
        {compact && <Ligne nom={libelles[mode].nom} valeur={libelles[mode].frais} />}
      </ul>
      {!compact && (
        <ul className={styles.compact}>
          <Ligne nom="Sous-total" valeur={fcfa(sousTotal(articles))} />
          {reduction && <Ligne nom={`Code ${reduction.code}`} valeur={`− ${fcfa(reduction.montant)}`} />}
          <Ligne nom={mode === 'domicile' ? 'Livraison' : libelles[mode].nom} valeur={libelles[mode].frais} />
        </ul>
      )}
      <p className={compact ? styles.totalCompact : styles.total}>
        {libelles[mode].total} <strong>{fcfa(totalDe(articles, mode, reduction?.montant))}</strong>
      </p>
    </aside>
  )
}

function Ligne({ nom, valeur }: { nom: ReactNode; valeur: ReactNode }) {
  return (
    <li>
      <span>{nom}</span>
      <b>{valeur}</b>
    </li>
  )
}
