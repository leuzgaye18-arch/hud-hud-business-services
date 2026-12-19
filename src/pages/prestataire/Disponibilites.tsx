import { PauseCircle, PlayCircle } from 'lucide-react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, EnTetePage, Page } from '../../components/ui'
import {
  basculerCreneau,
  basculerPause,
  basculerZone,
  jours,
  usePrestataire,
  type CreneauJour,
} from '../../donnees/prestataire'
import { zones } from '../../mise-en-page/zones'
import styles from './prestataire.module.css'

const moments: { cle: keyof CreneauJour; libelle: string }[] = [
  { cle: 'matin', libelle: 'Matin (9 h – 12 h)' },
  { cle: 'apresMidi', libelle: 'Après-midi (14 h – 17 h)' },
  { cle: 'soiree', libelle: 'Soirée (17 h – 19 h)' },
]

/** Réglage des créneaux et zones d'intervention du prestataire. */
export function Disponibilites() {
  const { planning, zonesActives, enPause } = usePrestataire()
  const notifier = useNotifier()

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Prestataire', vers: '/prestataire' },
          { libelle: 'Disponibilités' },
        ]}
        titre="Mes disponibilités"
        actions={
          <Bouton
            variante={enPause ? 'succes' : 'contour'}
            taille="large"
            onClick={() => {
              basculerPause()
              notifier(
                enPause ? 'Profil réactivé' : 'Profil mis en pause',
                enPause
                  ? 'Vous pouvez de nouveau recevoir des missions.'
                  : 'Aucune nouvelle mission ne vous sera proposée.',
                'info',
              )
            }}
          >
            {enPause ? <PlayCircle size={16} aria-hidden="true" /> : <PauseCircle size={16} aria-hidden="true" />}
            {enPause ? 'Reprendre les missions' : 'Mettre en pause'}
          </Bouton>
        }
      >
        Indiquez vos créneaux habituels et les quartiers de Dakar dans lesquels vous intervenez.
      </EnTetePage>

      <Carte
        titre={
          <>
            Statut actuel :{' '}
            <Badge ton={enPause ? 'attente' : 'succes'}>
              {enPause ? 'Indisponible (pause)' : 'Actif pour nouvelles missions'}
            </Badge>
          </>
        }
      >
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Jour</th>
                {moments.map((m) => (
                  <th key={m.cle}>{m.libelle}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jours.map((jour) => (
                <tr key={jour}>
                  <td>{jour}</td>
                  {moments.map((m) => {
                    const actif = planning[jour]?.[m.cle] ?? false
                    return (
                      <td key={m.cle}>
                        <button
                          type="button"
                          className={`${styles.cellule} ${actif ? styles.celluleActive : ''}`}
                          aria-pressed={actif}
                          onClick={() => basculerCreneau(jour, m.cle)}
                        >
                          {actif ? 'Dispo' : 'Off'}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Carte>

      <Carte titre={`Zones d’intervention actives (${zonesActives.length}/${zones.length})`}>
        <div className={styles.puces}>
          {zones.map((z) => {
            const actif = zonesActives.includes(z)
            return (
              <button
                key={z}
                type="button"
                className={`${styles.puce} ${actif ? styles.puceActive : ''}`}
                aria-pressed={actif}
                onClick={() => basculerZone(z)}
              >
                {z}
              </button>
            )
          })}
        </div>
      </Carte>
    </Page>
  )
}
