import { Link } from 'react-router-dom'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte } from '../../components/ui'
import { EnTeteProfil, useMoi } from './moi'

/** Exemples du mode démonstration seulement. */
const evaluationsDemo = [
  ['2026-11-20 · 5/5', 'Diagnostic très précis et restitution rapide sans retour.'],
  ['2026-10-14 · 4.8/5', 'Excellente tenue des rapports avant/après.'],
]

/** Figma : « Prestataire Historique » (1325:171523) et sa variante « mission clôturée ». */
export function Historique() {
  const { moi, missions, reel } = useMoi()
  const terminees = missions.filter((d) => d.statut === 'terminee')
  // Vrai compte : les vraies notes laissées par les clients, jamais d'exemple présenté comme réel.
  const evaluations = reel
    ? terminees
        .filter((d) => d.avis)
        .map((d) => [`${(d.rapportLe ?? d.creeLe ?? '').slice(0, 10)} · ${d.avis!.note}/5`, d.avis!.commentaire || 'Note sans commentaire.'])
    : evaluationsDemo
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
        <Carte grandTitre titre={reel ? `Notes des clients (${evaluations.length ? `${moi.note}/5` : 'aucune'})` : `Évaluations internes Hud Hud (${moi.note}/5)`}>
          {evaluations.length === 0 && <p>Aucun client n’a encore noté vos interventions.</p>}
          {evaluations.map(([date, texte], i) => (
            <div key={`${date}-${i}`} className={styles.gris}>
              <p>{date}</p>
              <p>{texte}</p>
            </div>
          ))}
        </Carte>
      </div>
    </PageConsole>
  )
}
