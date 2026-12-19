import type { ReactNode } from 'react'
import styles from '../../components/espaces.module.css'
import { useConsole } from '../../donnees/console'

/** Figma : ligne « Administration / Écran » et compteurs, en haut de chaque écran. */
export function EnTeteAdmin({ children }: { children: ReactNode }) {
  const { dossiers, prestataires } = useConsole()
  return (
    <div className={styles.haut}>
      <p>
        Administration / <h1>{children}</h1>
      </p>
      <span>
        {dossiers.length} dossiers · {prestataires.length} prestataires
      </span>
    </div>
  )
}

/** Ce qui attend une décision. La longueur de l'historique rend l'alerte nouvelle après un refus de mission. */
export function useAlertes() {
  const { dossiers, prestataires, alertesLues } = useConsole()
  const alertes = [
    ...dossiers
      .filter((d) => d.statut === 'attente' || d.statut === 'nouvelle')
      .map((d) => ({
        id: `${d.code}-${d.historique.length}`,
        titre: 'Nouvelle demande client',
        texte: `Dossier ${d.code} (${d.zone} · ${d.service}) en attente d’affectation.`,
        vers: `/admin/affectations?dossier=${d.code}`,
      })),
    ...prestataires
      .filter((p) => p.statut === 'attente')
      .map((p) => ({
        id: p.id,
        titre: 'Nouvelle candidature',
        texte: `${p.nom} (${p.specialite}) en attente de validation.`,
        vers: `/admin/prestataires?profil=${p.id}`,
      })),
  ]
  return { alertes, nonLues: alertes.filter((a) => !alertesLues.includes(a.id)) }
}
