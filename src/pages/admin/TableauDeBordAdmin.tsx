import { Hourglass } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { dossiersBloques, duree } from '../../donnees/bloques'
import { BadgeDossier, PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte } from '../../components/ui'
import { GraphiqueBarres, Repartition } from '../../components/hh'
import { useAdmin } from '../../donnees/administration'
import { aLAtelier } from '../../donnees/console'
import { serveurActif } from '../../serveur'
import listes from '../commande/listes.module.css'
import { AlertesTelephone } from './AlertesTelephone'
import { EnTeteAdmin, useAlertes } from './commun'
import { PrevenirDemain } from './PrevenirDemain'
import { AtelierDuJour } from './AtelierDuJour'
import { Impayes } from './Restitution'
import { RelancesDuJour } from './Relances'
import { ClientsAPrevenir, StockBas } from './PiecesClients'
import { RapportsAControler } from './ControleDossier'
import { DifficultesSignalees } from './MissionExterne'
import { ParcoursATraiter } from './ParcoursAdmin'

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

/** Figma V2 « Centre de contrôle » : appareils à l’atelier, avec leur étape et leur technicien. */
function AtelierEnCours() {
  const { dossiers, prestataires } = useAdmin()
  const atelier = dossiers.filter((d) => aLAtelier(d) && d.statut !== 'terminee' && d.statut !== 'annulee')
  if (!atelier.length) return null
  return (
    <Carte className={styles.carteTable}>
      <div className={styles.entre}>
        <h2 className={styles.fort}>Atelier du jour ({atelier.length})</h2>
        <Link to="/admin/dossiers" className={styles.orange}>
          Tout l’atelier
        </Link>
      </div>
      <table className={listes.tableau}>
        <thead>
          <tr>
            {['Dossier', 'Appareil', 'Étape', 'Technicien'].map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {atelier.slice(0, 6).map((d) => (
            <tr key={d.code}>
              <td data-nom="Dossier">
                <Link to={`/admin/dossiers?dossier=${d.code}`} className={styles.code}>
                  {d.code}
                </Link>
              </td>
              <td data-nom="Appareil">
                <b>{d.appareil}</b>
              </td>
              <td data-nom="Étape">
                <BadgeDossier statut={d.statut} />
              </td>
              <td data-nom="Technicien">{prestataires.find((p) => p.id === d.prestataire)?.nom ?? d.ancienPrestataire ?? 'Pas encore affecté'}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
  const pourcent = (n: number) => `${Math.round((n / Math.max(1, dossiers.length)) * 100)} %`
  const semaines = serveurActif ? parSemaine(dossiers.map((d) => d.creeLe!)) : semainesFictives
  const enCours = dossiers.filter((d) => d.statut === 'cours' || d.statut === 'diagnostic')
  const enAttente = dossiers.filter((d) => d.statut === 'attente' || d.statut === 'nouvelle')
  const plusAncienne = Math.min(...enAttente.map((d) => Date.parse(d.statutLe ?? d.creeLe ?? '')).filter((t) => !Number.isNaN(t)))
  const occupes = valides.filter((p) => p.dispo === 'occupe' || p.dispo === 'intervention')
  const stats: [string, number, string, ('orange' | 'succes')?][] = [
    ['Demandes clients', dossiers.length, 'Tous les dossiers'],
    [
      'En attente affectation',
      attente,
      Number.isFinite(plusAncienne) ? `Plus ancienne : ${duree(Date.now() - plusAncienne)}` : attente ? 'À affecter' : 'Aucune en attente',
      'orange',
    ],
    ['Réparations en cours', enCours.length, `Dont ${enCours.filter(aLAtelier).length} à l’atelier`],
    ['Missions terminées', dossiers.filter((d) => d.statut === 'terminee').length, 'Rapport envoyé', 'succes'],
    ['Prestataires dispos', valides.filter((p) => p.dispo === 'disponible').length, `Sur ${valides.length} validés`, 'succes'],
    ['Prestataires occupés', occupes.length, 'En intervention', 'orange'],
  ]

  return (
    <PageConsole>
      <EnTeteAdmin
        sousTitre={`${new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).replace(/^./, (l) => l.toUpperCase())} · l’atelier, les missions et l’équipe en un coup d’œil.`}
        actions={<Bouton to="/admin/dossiers" variante="marine">Voir les dossiers</Bouton>}
      >
        Tableau de bord
      </EnTeteAdmin>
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
        {stats.map(([nom, valeur, detail, ton]) => (
          <p key={nom} className={styles.stat} data-ton={ton}>
            {nom}
            <b>{valeur}</b>
            <small>{detail}</small>
          </p>
        ))}
      </div>
      <div className={styles.duo} data-large="">
        <AtelierEnCours />
        <DossiersBloques />
      </div>
      <AtelierDuJour />
      <Impayes compact />
      <PrevenirDemain />
      <ClientsAPrevenir compact />
      <StockBas compact />
      <RelancesDuJour />
      {serveurActif && <DifficultesSignalees />}
      {serveurActif && <RapportsAControler />}
      {serveurActif && <ParcoursATraiter />}
      <AlertesTelephone />
      <div className={styles.duo}>
        <Carte>
          <h2 className={styles.fort}>{serveurActif ? 'Demandes reçues par semaine' : 'Volume et évolution des interventions par période'}</h2>
          <GraphiqueBarres donnees={semaines} hauteur={120} />
        </Carte>
        <Carte>
          <h2 className={styles.fort}>Répartition par catégorie</h2>
          <Repartition donnees={compter(dossiers.map((d) => d.service))} sur={dossiers.length} format={pourcent} />
          <h2 className={`${styles.fort} ${styles.separe}`}>Répartition par commune</h2>
          <Repartition donnees={compter(dossiers.map((d) => d.zone))} sur={dossiers.length} />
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
