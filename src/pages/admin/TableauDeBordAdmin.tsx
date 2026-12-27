import { Hourglass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { dossiersBloques, duree } from '../../donnees/bloques'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { serveurActif } from '../../serveur'
import listes from '../commande/listes.module.css'
import { AlertesTelephone } from './AlertesTelephone'
import { EnTeteAdmin, useAlertes } from './commun'
import { PrevenirDemain } from './PrevenirDemain'
import { AtelierDuJour } from './AtelierDuJour'
import { Impayes } from './Restitution'
import { RelancesDuJour } from './Relances'
import { ClientsAPrevenir, StockBas } from './PiecesClients'

const semainesFictives: [string, number][] = [
  ['Sem. 45', 14],
  ['Sem. 46', 19],
  ['Sem. 47', 17],
  ['Sem. 48', 24],
  ['Actuelle', 24],
]

/** Demandes reçues sur les cinq dernières périodes de sept jours. */
const parSemaine = (dates: string[]): [string, number][] =>
  [4, 3, 2, 1, 0].map((n) => [
    n === 0 ? '7 derniers j' : `Il y a ${n} sem.`,
    dates.filter((d) => Math.floor((Date.now() - Date.parse(d)) / 604_800_000) === n).length,
  ])

const compter = (valeurs: string[]) => {
  const total = new Map<string, number>()
  for (const v of valeurs) total.set(v, (total.get(v) ?? 0) + 1)
  return [...total].sort((a, b) => b[1] - a[1])
}

/** Migration 0029 : dossiers restés trop longtemps à la même étape (délais par étape). */
function DossiersBloques() {
  const { dossiers } = useAdmin()
  const bloques = dossiersBloques(dossiers)
  if (!bloques.length) return null
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <Hourglass size={16} aria-hidden="true" /> Dossiers bloqués ({bloques.length})
      </h2>
      <p className={styles.discret}>
        Sans technicien depuis plus de 4 h, en diagnostic depuis plus de 2 jours, en réparation depuis plus de 5 jours ou suspendus depuis
        plus de 7 jours.
      </p>
      <ul className={styles.texteLignes}>
        {bloques.slice(0, 8).map(({ d, etape, depuis }) => (
          <li key={d.code}>
            <Link to={`/admin/dossiers?dossier=${d.code}`}>
              {d.code} · {d.client}
            </Link>{' '}
            · {d.appareil} · <b className={styles.orange}>{etape} depuis {duree(depuis)}</b>
          </li>
        ))}
      </ul>
      {bloques.length > 8 && <p className={styles.discret}>Et {bloques.length - 8} autres.</p>}
    </Carte>
  )
}

/** Figma : « Admin Tableau de bord » (1325:171634) et ses variantes après décision. */
export function TableauDeBordAdmin() {
  const { dossiers, prestataires } = useAdmin()
  const { alertes } = useAlertes()
  const attente = dossiers.filter((d) => d.statut === 'attente' || d.statut === 'nouvelle').length
  const candidats = prestataires.filter((p) => p.statut === 'attente').length
  const valides = prestataires.filter((p) => p.statut === 'valide')
  const semaines = serveurActif ? parSemaine(dossiers.map((d) => d.creeLe!)) : semainesFictives
  const haut = Math.max(24, ...semaines.map(([, n]) => n))
  const stats = [
    ['Demandes clients', dossiers.length],
    ['En attente affectation', attente, 'orange'],
    ['Réparations en cours', dossiers.filter((d) => d.statut === 'cours' || d.statut === 'diagnostic').length],
    ['Missions terminées', dossiers.filter((d) => d.statut === 'terminee').length, 'succes'],
    ['Prestataires dispos', valides.filter((p) => p.dispo === 'disponible').length, 'succes'],
    ['Prestataires occupés', valides.filter((p) => p.dispo === 'occupe' || p.dispo === 'intervention').length, 'orange'],
  ] as const

  return (
    <PageConsole>
      <EnTeteAdmin>Tableau de bord</EnTeteAdmin>
      {alertes.length > 0 && (
        <div className={styles.alerte}>
          <div>
            <p className={styles.etiquette}>Alertes ({alertes.length}) · Actions prioritaires</p>
            <p>
              {attente} dossier{attente > 1 && 's'} en attente d’affectation · {candidats} candidature{candidats > 1 && 's'} à
              examiner.
            </p>
          </div>
          <div className={styles.groupe}>
            {attente > 0 && <Bouton to="/admin/affectations">Affecter les missions</Bouton>}
            {candidats > 0 && (
              <Bouton to="/admin/prestataires?liste=attente" variante="marine">
                Examiner candidatures
              </Bouton>
            )}
          </div>
        </div>
      )}
      <div className={styles.stats} data-n="6">
        {stats.map(([nom, valeur, ton]) => (
          <p key={nom} className={styles.stat} data-ton={ton}>
            {nom}
            <b>{valeur}</b>
          </p>
        ))}
      </div>
      <AtelierDuJour />
      <Impayes compact />
      <DossiersBloques />
      <PrevenirDemain />
      <ClientsAPrevenir compact />
      <StockBas compact />
      <RelancesDuJour />
      <AlertesTelephone />
      <div className={styles.duo}>
        <Carte>
          <h2 className={styles.fort}>{serveurActif ? 'Demandes reçues par semaine' : 'Volume et évolution des interventions par période'}</h2>
          <ul className={styles.barres}>
            {semaines.map(([nom, n]) => (
              <li key={nom}>
                <b>{n}</b>
                <i style={{ height: (n / haut) * 110 }} aria-hidden="true" />
                {nom}
              </li>
            ))}
          </ul>
        </Carte>
        <Carte>
          <h2 className={styles.fort}>Répartition par commune</h2>
          {compter(dossiers.map((d) => d.zone)).map(([zone, n]) => (
            <div key={zone} className={styles.repartition}>
              <p className={styles.entre}>
                {zone} <b>{n}</b>
              </p>
              <div className={styles.jauge} aria-hidden="true">
                <i style={{ width: `${(n / dossiers.length) * 100}%` }} />
              </div>
            </div>
          ))}
          <h2 className={`${styles.fort} ${styles.separe}`}>Répartition par catégorie de service</h2>
          {compter(dossiers.map((d) => d.service)).map(([service, n]) => (
            <p key={service} className={`${styles.repartition} ${styles.entre}`}>
              {service}
              <b>
                {n} dossier{n > 1 && 's'}
              </b>
            </p>
          ))}
        </Carte>
      </div>
      <Carte className={styles.carteTable}>
        <h2 className={styles.fort}>Performance des prestataires validés</h2>
        <table className={listes.tableau}>
          <thead>
            <tr>
              {['Technicien', 'Spécialité', 'Commune', 'Missions terminées', 'Note interne', 'Volume généré'].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {valides.map((p) => (
              <tr key={p.id}>
                <td data-nom="Technicien">
                  <b>{p.nom}</b>
                </td>
                <td data-nom="Spécialité">{p.specialite}</td>
                <td data-nom="Commune">{p.zone}</td>
                <td data-nom="Missions terminées">{p.terminees}</td>
                <td data-nom="Note interne" className={styles.orange}>
                  {p.note ? `${p.note}/5` : 'Aucune'}
                </td>
                <td data-nom="Volume généré">{p.volume}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </PageConsole>
  )
}
