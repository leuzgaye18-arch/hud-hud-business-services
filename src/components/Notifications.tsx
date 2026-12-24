import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import styles from './Notifications.module.css'
import { PastilleIcone } from './ui'

const icones = { succes: CircleCheck, erreur: CircleX, info: Info, attente: TriangleAlert }

type Notification = { id: number; titre: string; texte: string; ton: keyof typeof icones }

const Contexte = createContext<(titre: string, texte: string, ton?: Notification['ton']) => void>(() => {})

export const useNotifier = () => useContext(Contexte)

/** Figma : « 1. Toasts ». En haut à droite, pendant 5 secondes. */
export function Notifications({ children }: { children: ReactNode }) {
  const [liste, setListe] = useState<Notification[]>([])
  const suivant = useRef(0)
  const fermer = (id: number) => setListe((l) => l.filter((n) => n.id !== id))

  const notifier = useCallback((titre: string, texte: string, ton: Notification['ton'] = 'succes') => {
    const id = suivant.current++
    setListe((l) => [...l.slice(-2), { id, titre, texte, ton }])
    setTimeout(() => fermer(id), 5000)
  }, [])

  // Couche supérieure du navigateur (popover), remontée à chaque message :
  // les toasts restent visibles au-dessus d'une fenêtre ouverte (fiche prestataire…).
  const pile = useRef<HTMLDivElement>(null)
  const dernier = liste.at(-1)?.id
  useEffect(() => {
    const p = pile.current
    if (!p?.showPopover) return
    if (p.matches(':popover-open')) p.hidePopover()
    if (dernier !== undefined) p.showPopover()
  }, [dernier])

  return (
    <Contexte.Provider value={useMemo(() => notifier, [notifier])}>
      {children}
      <div ref={pile} popover="manual" className={styles.pile} role="status">
        {liste.map(({ id, titre, texte, ton }) => (
          <div key={id} className={styles.toast}>
            <PastilleIcone icone={icones[ton]} ton={ton} />
            <div>
              <strong>{titre}</strong>
              <p>{texte}</p>
            </div>
            <button type="button" onClick={() => fermer(id)} aria-label="Fermer la notification">
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
    </Contexte.Provider>
  )
}
