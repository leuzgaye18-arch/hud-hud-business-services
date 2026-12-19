import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react'
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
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

  return (
    <Contexte.Provider value={useMemo(() => notifier, [notifier])}>
      {children}
      <div className={styles.pile} role="status">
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
