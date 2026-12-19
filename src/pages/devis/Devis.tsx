import { useEffect, useMemo, useState } from 'react'
import { Navigate, Outlet, useLocation, useOutletContext } from 'react-router-dom'
import type { Appareil } from './appareils'
import styles from './Devis.module.css'
import { Etapes } from './Etapes'
import { Recapitulatif } from './Recapitulatif'

/** code : rendu par le serveur, absent quand la demande part par WhatsApp. */
export type Demande = { appareil?: Appareil; photo?: File; detail: string; zone?: string; numero?: string; code?: string }

type Contexte = {
  demande: Demande
  apercu?: string
  modifier: (changement: Partial<Demande>) => void
}

export const useDevis = () => useOutletContext<Contexte>()

/**
 * Parcours de devis. Les réponses restent en mémoire : sans l'étape précédente
 * (rechargement, lien direct), on revient à la première étape manquante.
 */
export function Devis() {
  const [demande, setDemande] = useState<Demande>({ detail: '' })
  const [apercu, setApercu] = useState<string>()
  const etape = useLocation().pathname.split('/')[3] ?? ''

  useEffect(() => {
    if (!demande.photo) return setApercu(undefined)
    const url = URL.createObjectURL(demande.photo)
    setApercu(url)
    return () => URL.revokeObjectURL(url)
  }, [demande.photo])

  const contexte = useMemo(
    () => ({
      demande,
      apercu,
      modifier: (changement: Partial<Demande>) => setDemande((d) => ({ ...d, ...changement })),
    }),
    [demande, apercu],
  )

  if (etape && !demande.appareil) return <Navigate to="/client/devis" replace />
  if ((etape === 'numero' || etape === 'confirmation') && !demande.photo)
    return <Navigate to="/client/devis/photo" replace />
  if (etape === 'confirmation' && !(demande.numero && demande.zone))
    return <Navigate to="/client/devis/numero" replace />

  if (etape === 'confirmation') return <Outlet context={contexte} />

  return (
    <div className={styles.page}>
      <header className={styles.entete}>
        <h1>Demande de devis & prise de rendez-vous</h1>
        <p>
          3 étapes simples : choisissez votre appareil, ajoutez sa photo, puis laissez votre zone et
          votre numéro.
        </p>
      </header>
      <Etapes courante={etape === 'photo' ? 2 : etape === 'numero' ? 3 : 1} demande={demande} />
      <div className={styles.colonnes}>
        <Outlet context={contexte} />
        <Recapitulatif appareil={etape ? demande.appareil : undefined} />
      </div>
    </div>
  )
}
