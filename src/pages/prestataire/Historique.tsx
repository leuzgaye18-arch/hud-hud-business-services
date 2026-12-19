import { Link } from 'react-router-dom'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte } from '../../components/ui'
import { EnTeteProfil, useMoi } from './moi'

const evaluations = [
  ['2026-11-20 · 5/5', 'Diagnostic très précis et restitution rapide sans retour.'],
  ['2026-10-14 · 4.8/5', 'Excellente tenue des rapports avant/après.'],
]

/** Figma : « Prestataire Historique » (1325:171523) et sa variante « mission clôturée ». */
export function Historique() {
  const { moi, missions } = useMoi()
  const terminees = missions.filter((d) => d.statut === 'terminee')
  return (
    <PageConsole>
      <EnTeteProfil page="Historique" />
      <div className={styles.duo}>
        <Carte grandTitre titre={`Missions terminées (${terminees.length})`}>
          {terminees.length === 0 && <p>Aucune mission clôturée sur la période.</p>}
          {terminees.map((d) => (
            <Link key={d.code} to={`/prestataire/missions/${d.code}/terminee`} className={styles.gris}>
              <span className={styles.code}>{d.code} · Terminée</span>
              <span>
                {d.service} · {d.appareil} · {d.zone}
              </span>
            </Link>
          ))}
        </Carte>
        <Carte grandTitre titre={`Évaluations internes Hud Hud (${moi.note}/5)`}>
          {evaluations.map(([date, texte]) => (
            <div key={date} className={styles.gris}>
              <p>{date}</p>
              <p>{texte}</p>
            </div>
          ))}
        </Carte>
      </div>
    </PageConsole>
  )
}
