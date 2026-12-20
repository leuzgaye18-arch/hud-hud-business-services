import { ArrowRight, FileCheck, Inbox, Navigation, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BadgeDossier, PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, PastilleIcone } from '../../components/ui'
import { estActive } from '../../donnees/console'
import { EnTeteProfil, useMoi } from './moi'

const etapes = [
  [Inbox, '1. Recevoir & accepter', 'Consultez la demande et acceptez la mission'],
  [Navigation, '2. Déplacement sur site', 'Signalez votre départ puis votre arrivée'],
  [Wrench, '3. Diagnostic & réparation', 'Réparez et mettez à jour l’avancement'],
  [FileCheck, '4. Rapport technique final', 'Clôturez et envoyez au Super Administrateur'],
] as const

/** Figma : « Prestataire Tableau de bord » (1325:171165). */
export function TableauDeBord() {
  const { moi, missions } = useMoi()
  const combien = (...statuts: string[]) => missions.filter((d) => statuts.includes(d.statut)).length
  const actives = missions.filter(estActive)
  const stats = [
    ['Missions reçues', combien('sollicite')],
    ['Missions acceptées', combien('acceptee')],
    ['En cours', combien('diagnostic', 'cours'), 'orange'],
    ['Terminées (total)', moi.terminees, 'succes'],
    ['Rémunérations', moi.volume, 'montant'],
  ] as const

  return (
    <PageConsole>
      <EnTeteProfil page="Tableau de bord" />
      <Carte>
        <div className={styles.entre}>
          <div>
            <h2 className={styles.h3}>Comment se déroule une intervention Hud Hud</h2>
            <p className={styles.moyen}>4 étapes simples de la réception jusqu’au rapport final.</p>
          </div>
          <Bouton to="/prestataire/missions">Voir mes missions</Bouton>
        </div>
        <ol className={styles.etapes}>
          {etapes.map(([icone, titre, texte]) => (
            <li key={titre} className="etat-carte">
              <PastilleIcone icone={icone} taille={32} />
              <b className={styles.etiquette}>{titre}</b>
              {texte}
            </li>
          ))}
        </ol>
      </Carte>
      <div className={styles.stats} data-n="5">
        {stats.map(([nom, valeur, ton]) => (
          <p key={nom} className={styles.stat} data-ton={ton}>
            {nom}
            <b>{valeur}</b>
          </p>
        ))}
      </div>
      <Carte>
        <div className={styles.entre}>
          <h2 className={styles.fort}>Missions actives attribuées par le Super Administrateur</h2>
          <Link to="/prestataire/missions/liste" className={`${styles.groupe} ${styles.orange} ${styles.petit}`}>
            Toutes mes missions <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
        {actives.length === 0 && <p>Aucune mission active pour le moment.</p>}
        {actives.map((d) => (
          <div key={d.code} className={`${styles.cadre} ${styles.entre}`}>
            <div>
              <p className={styles.groupe}>
                <span className={styles.code}>{d.code}</span>
                <BadgeDossier statut={d.statut} />
              </p>
              <p className={styles.moyen}>
                {d.service} · {d.appareil} · {d.zone}
              </p>
            </div>
            <Bouton to={`/prestataire/missions?dossier=${d.code}`} variante="marine" aria-label={`Ouvrir ${d.code}`}>
              Ouvrir
            </Bouton>
          </div>
        ))}
      </Carte>
    </PageConsole>
  )
}
