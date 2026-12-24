import { useEffect, useRef, type ReactNode } from 'react'
import { disponibilites, statutsDossier, statutsPrestataire, type Disponibilite, type StatutDossier, type StatutPrestataire } from '../donnees/console'
import styles from './espaces.module.css'
import { Badge } from './ui'

export const PageConsole = ({ children }: { children: ReactNode }) => <div className={styles.page}>{children}</div>

export const BadgeDossier = ({ statut }: { statut: StatutDossier }) => (
  <Badge ton={statutsDossier[statut].ton}>{statutsDossier[statut].nom}</Badge>
)
export const BadgeDispo = ({ dispo }: { dispo: Disponibilite }) => (
  <Badge ton={disponibilites[dispo].ton}>{disponibilites[dispo].nom}</Badge>
)
export const BadgePrestataire = ({ statut }: { statut: StatutPrestataire }) => (
  <Badge ton={statutsPrestataire[statut].ton}>{statutsPrestataire[statut].nom}</Badge>
)

/** Photo, ou initiales quand il n'y en a pas. */
export function Portrait({ photo, nom, taille = 36 }: { photo?: string; nom: string; taille?: number }) {
  const dimensions = { width: taille, height: taille }
  if (photo) return <img src={photo} alt="" className={styles.portrait} style={dimensions} />
  const initiales = nom.split(/\s+/).map((m) => m[0]).join('').slice(0, 2).toUpperCase()
  return (
    <span className={styles.portrait} style={dimensions} aria-hidden="true">
      {initiales}
    </span>
  )
}

/** Sur mobile le détail est sous la liste : on y amène la personne après son choix. */
export const versDetail = () =>
  requestAnimationFrame(() => {
    if (!matchMedia('(min-width: 1104px)').matches) document.getElementById('detail')?.scrollIntoView({ behavior: 'smooth' })
  })

export type Bulle = { cle: string | number; moi: boolean; qui: string; code?: string | null; quand?: string; texte: string }

/** Fil de messages (coordination ↔ prestataire), descendu tout en bas à chaque nouveau message. */
export function FilMessages({ bulles, vide }: { bulles: Bulle[]; vide: string }) {
  const fil = useRef<HTMLDivElement>(null)
  const dernier = bulles.at(-1)?.cle
  useEffect(() => {
    if (fil.current) fil.current.scrollTop = fil.current.scrollHeight
  }, [dernier])
  return (
    <div ref={fil} className={styles.fil} aria-live="polite">
      {bulles.length === 0 && <p className={styles.moyen}>{vide}</p>}
      {bulles.map((b) => (
        <div key={b.cle} className={`${styles.bulle} ${b.moi ? styles.moi : ''}`}>
          <small>{[b.qui, b.code, b.quand].filter(Boolean).join(' · ')}</small>
          {b.texte}
        </div>
      ))}
    </div>
  )
}
