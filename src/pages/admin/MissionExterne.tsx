import { AlertTriangle, CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Zone } from '../../components/ui'
import type { DossierConsole } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { choisirCreneau, reglerDifficulte, typesDifficulte, type CreneauAdmin, type DifficulteAdmin } from '../../donnees/missionExterne'
import { useAppel } from '../../donnees/suiviMission'
import { useEssai } from './commun'

/** Une difficulté : le texte du technicien, puis la réponse de l'équipe ou le champ pour répondre. */
function LigneDifficulte({ x, avecCode, apres }: { x: DifficulteAdmin; avecCode?: boolean; apres: () => void }) {
  const essai = useEssai()
  const [reponse, setReponse] = useState('')
  const regler = async () => {
    if (await essai(() => reglerDifficulte(x.id, reponse), 'Difficulté réglée', 'La réponse arrive dans la messagerie du technicien.')) {
      setReponse('')
      apres()
    }
  }
  return (
    <div className={styles.cadre}>
      <p className={styles.groupe}>
        <AlertTriangle size={16} aria-hidden="true" />
        {avecCode && <span className={styles.code}>{x.code}</span>}
        <b>{typesDifficulte[x.type]}</b>
        <Badge ton={x.regle_le ? 'succes' : 'orange'}>{x.regle_le ? 'Réglée' : 'À traiter'}</Badge>
      </p>
      <p>{x.texte}</p>
      <p className={styles.petit}>
        Signalée par {x.technicien ?? 'le technicien'} le {dateFr(x.le)}
      </p>
      {x.regle_le ? (
        <p className={styles.petit}>
          Réponse de {x.regle_par} le {dateFr(x.regle_le)} : {x.reponse}
        </p>
      ) : (
        <>
          <Zone
            label={`Réponse au technicien${avecCode ? ` (${x.code})` : ''}`}
            rows={2}
            maxLength={800}
            value={reponse}
            onChange={(e) => setReponse(e.target.value)}
            placeholder="Ex. : nous appelons le client, attendez 10 minutes."
          />
          <div className={styles.rangee}>
            <Bouton variante="marine" onClick={() => void regler()} disabled={reponse.trim().length < 3}>
              Répondre et marquer réglée
            </Bouton>
            {avecCode && (
              <Link to={`/admin/dossiers?dossier=${x.code}`} className={styles.petit}>
                Ouvrir le dossier
              </Link>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Migration 0046 : difficultés signalées par le technicien sur ce dossier. */
export function DifficultesDossier({ d }: { d: DossierConsole }) {
  const { donnees: liste, relire } = useAppel<DifficulteAdmin[]>('admin', 'admin_difficultes', { p_code: d.code })
  if (!liste || liste.length === 0) return null
  return (
    <Carte titre="Difficultés signalées par le technicien">
      {liste.map((x) => (
        <LigneDifficulte key={x.id} x={x} apres={() => void relire()} />
      ))}
    </Carte>
  )
}

/** Tableau de bord : difficultés encore ouvertes (et réglées cette semaine). */
export function DifficultesSignalees() {
  const { donnees: liste, relire } = useAppel<DifficulteAdmin[]>('admin', 'admin_difficultes', {})
  const ouvertes = (liste ?? []).filter((x) => !x.regle_le)
  if (ouvertes.length === 0) return null
  return (
    <Carte titre={`Difficultés signalées (${ouvertes.length})`}>
      {ouvertes.slice(0, 6).map((x) => (
        <LigneDifficulte key={x.id} x={x} avecCode apres={() => void relire()} />
      ))}
    </Carte>
  )
}

/** Migration 0046 : créneaux proposés par le technicien ; celui choisi devient le rendez-vous. */
export function CreneauxDossier({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { donnees: liste, relire } = useAppel<CreneauAdmin[]>('admin', 'admin_creneaux', { p_code: d.code })
  const actuels = (liste ?? []).filter((c) => c.actuel)
  if (actuels.length === 0) return null
  const ouvert = d.statut !== 'terminee' && d.statut !== 'annulee'
  const choisir = async (c: CreneauAdmin) => {
    if (await essai(() => choisirCreneau(c.id), 'Rendez-vous fixé', 'Le client le voit sur son suivi ; le technicien reçoit un message.')) void relire()
  }
  return (
    <Carte titre="Créneaux proposés par le technicien">
      <p className={styles.petit}>
        Proposés par {actuels[0].technicien ?? 'le technicien'} le {dateFr(actuels[0].propose_le)}. Le créneau choisi devient le rendez-vous.
      </p>
      {actuels.map((c) => {
        const passe = new Date(c.debut).getTime() < Date.now()
        return (
          <div key={c.id} className={`${styles.cadre} ${styles.entre}`}>
            <p className={styles.groupe}>
              <CalendarClock size={16} aria-hidden="true" />
              <b>{dateFr(c.debut)}</b>
              {c.choisi && <Badge ton="succes">Rendez-vous fixé</Badge>}
              {passe && !c.choisi && <Badge ton="neutre">Passé</Badge>}
            </p>
            {ouvert && !c.choisi && !passe && (
              <Bouton variante="contour" onClick={() => void choisir(c)} aria-label={`Choisir le créneau du ${dateFr(c.debut)}`}>
                Choisir ce créneau
              </Bouton>
            )}
          </div>
        )
      })}
    </Carte>
  )
}
