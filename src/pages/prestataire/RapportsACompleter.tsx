import { FilePen } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Zone } from '../../components/ui'
import { useEspacePrestataire } from '../../donnees/espacePrestataire'
import { dateFr } from '../../donnees/dates'
import { completerRapport, useAppel, type RapportACompleter } from '../../donnees/suiviMission'

/**
 * Migration 0045 : l'équipe a relu un rapport et demande un complément. Le technicien l'écrit ici ;
 * le dossier reste terminé et sa part n'est pas bloquée.
 */
export function RapportsACompleter() {
  const reel = useEspacePrestataire() !== null
  const { donnees: liste, relire } = useAppel<RapportACompleter[]>('compte', 'mes_rapports_a_completer', {}, reel)
  if (!liste || liste.length === 0) return null
  return (
    <Carte titre={`Rapports à compléter (${liste.length})`}>
      {liste.map((r) => (
        <Complement key={r.code} r={r} onFait={() => void relire()} />
      ))}
    </Carte>
  )
}

function Complement({ r, onFait }: { r: RapportACompleter; onFait: () => void }) {
  const notifier = useNotifier()
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const envoyer = async () => {
    setEnvoi(true)
    const probleme = await completerRapport(r.code, texte)
    setEnvoi(false)
    if (probleme) return notifier('Complément non envoyé', probleme, 'erreur')
    notifier('Complément envoyé', 'Hud Hud relit votre rapport.')
    onFait()
  }
  return (
    <div className={styles.cadre}>
      <p className={styles.groupe}>
        <FilePen size={16} aria-hidden="true" />
        <span className={styles.code}>{r.code}</span>
        <span className={styles.petit}>demandé le {dateFr(r.le)}</span>
      </p>
      <p>À compléter : {r.note}</p>
      <Zone label={`Complément pour ${r.code}`} rows={2} maxLength={1000} value={texte} onChange={(e) => setTexte(e.target.value)} />
      <div className={styles.rangee}>
        <Bouton variante="marine" onClick={() => void envoyer()} disabled={envoi || texte.trim().length < 5}>
          Envoyer le complément
        </Bouton>
      </div>
    </div>
  )
}
