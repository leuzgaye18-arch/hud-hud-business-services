import { useEffect, useMemo, useState } from 'react'
import { DoorOpen } from 'lucide-react'
import { Navigate, Outlet, useBlocker, useLocation, useOutletContext } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Modale } from '../../components/ui'
import type { Appareil } from './appareils'
import styles from './Devis.module.css'
import { Etapes } from './Etapes'
import { Recapitulatif } from './Recapitulatif'
import { diagnosticComplet } from './pannes'

/** code : rendu par le serveur, absent quand la demande part par WhatsApp. */
/** modele, pannes et autrePanne : étape « Modèle et panne » (voir pannes.ts). */
export type Demande = {
  appareil?: Appareil
  modele?: string
  pannes: string[]
  autrePanne: string
  photo?: File
  detail: string
  zone?: string
  numero?: string
  code?: string
}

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
  const [demande, setDemande] = useState<Demande>({ detail: '', pannes: [], autrePanne: '' })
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

  // Les réponses ne sont pas conservées hors du parcours : on prévient avant de les perdre.
  const sortie = useBlocker(
    ({ nextLocation }) =>
      etape !== 'confirmation' && !!demande.appareil && !/^\/client\/devis(\/|$)/.test(nextLocation.pathname),
  )

  if (etape && !demande.appareil) return <Navigate to="/client/devis" replace />
  if (etape && etape !== 'panne' && !diagnosticComplet(demande)) return <Navigate to="/client/devis/panne" replace />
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
          4 étapes simples : choisissez votre appareil, indiquez son modèle et sa panne, ajoutez sa photo,
          puis laissez votre zone et votre numéro.
        </p>
      </header>
      <Etapes courante={etape === 'panne' ? 2 : etape === 'photo' ? 3 : etape === 'numero' ? 4 : 1} demande={demande} />
      <div className={styles.colonnes}>
        <Outlet context={contexte} />
        <Recapitulatif demande={etape ? demande : undefined} />
      </div>
      {sortie.state === 'blocked' && (
        <Modale
          icone={DoorOpen}
          titre="Quitter la demande de devis ?"
          onFermer={() => sortie.reset()}
          actions={
            <>
              <Bouton variante="contour" onClick={() => sortie.reset()}>
                Continuer ma demande
              </Bouton>
              <Bouton variante="marine" onClick={() => sortie.proceed()}>
                Quitter
              </Bouton>
            </>
          }
        >
          Votre choix d’appareil, la panne indiquée et votre photo ne seront pas conservés si vous quittez maintenant.
        </Modale>
      )}
    </div>
  )
}
