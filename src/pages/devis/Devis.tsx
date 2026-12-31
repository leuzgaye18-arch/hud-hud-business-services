import { useEffect, useMemo, useState } from 'react'
import { DoorOpen } from 'lucide-react'
import { Navigate, Outlet, useBlocker, useLocation, useOutletContext } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { Encart, Modale } from '../../components/ui'
import styles from './Devis.module.css'
import { Etapes } from './Etapes'
import { Recapitulatif } from './Recapitulatif'
import { etape2Complete, type ModeRemise } from './services'
import type { Moment } from '../../donnees/dates'
import type { ApercuCode } from '../../donnees/promo'
import { choisirEquipement, compteOuvert, equipementChoisi } from '../../serveur'

/**
 * service, modele, format, pannes, autrePanne et photo : étapes 1 et 2 (voir services.ts).
 * code : rendu par le serveur, absent quand la demande part par WhatsApp.
 */
export type Demande = {
  service?: string
  modele?: string
  format?: string
  pannes: string[]
  autrePanne: string
  photo?: File
  detail: string
  mode?: ModeRemise
  /** Moment souhaité, facultatif (migration 0023) : jour AAAA-MM-JJ et demi-journée. Jamais pour un dépôt. */
  jour?: string
  moment?: Moment
  zone?: string
  numero?: string
  code?: string
  /** Migration 0026 : code promo ou de parrainage accepté avant l'envoi. */
  codePromo?: ApercuCode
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
  // Équipement choisi depuis son passeport : la demande lui sera rattachée à l’envoi.
  const [equipement, setEquipement] = useState(() => (compteOuvert() ? equipementChoisi() : null))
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
      etape !== 'confirmation' && !!demande.service && !/^\/client\/devis(\/|$)/.test(nextLocation.pathname),
  )

  if (etape && !demande.service) return <Navigate to="/client/devis" replace />
  if ((etape === 'numero' || etape === 'confirmation') && !etape2Complete(demande))
    return <Navigate to="/client/devis/panne" replace />
  if (etape === 'confirmation' && !(demande.numero && demande.zone))
    return <Navigate to="/client/devis/numero" replace />

  if (etape === 'confirmation') return <Outlet context={contexte} />

  return (
    <div className={styles.page}>
      <header className={styles.entete}>
        <h1>Demande de devis & prise de rendez-vous</h1>
        <p>
          3 étapes simples : choisissez le service, indiquez votre appareil, sa panne et sa photo,
          puis laissez votre zone et votre numéro.
        </p>
      </header>
      {equipement && (
        <Encart rond={false}>
          Cette demande sera ajoutée au passeport de « {equipement.nom} ».{' '}
          <Bouton
            variante="contour"
            taille="petit"
            onClick={() => {
              choisirEquipement(null)
              setEquipement(null)
            }}
          >
            Ne pas rattacher
          </Bouton>
        </Encart>
      )}
      <Etapes courante={etape === 'panne' ? 2 : etape === 'numero' ? 3 : 1} demande={demande} />
      <div className={styles.colonnes}>
        <Outlet context={contexte} />
        <Recapitulatif demande={etape ? demande : undefined} apercu={etape ? apercu : undefined} />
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
          Votre choix de service, la panne indiquée et votre photo ne seront pas conservés si vous quittez maintenant.
        </Modale>
      )}
    </div>
  )
}
