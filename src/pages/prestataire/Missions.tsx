import { Ban, FileCheck, Inbox, MapPin, Navigation, ShieldAlert, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import camera from '../../assets/devis/camera.jpg'
import ordinateur from '../../assets/devis/ordinateur-portable.jpg'
import reseau from '../../assets/devis/reseau.jpg'
import telephone from '../../assets/devis/telephone.jpg'
import { Bouton } from '../../components/Bouton'
import { BadgeDossier, PageConsole, versDetail } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, EnTetePage, EtatVide, Filtres, Modale, Zone } from '../../components/ui'
import { envoyerMessage, estActive, heure, majDossier, majPrestataire, statutsDossier, type DossierConsole } from '../../donnees/console'
import { Tableau } from '../commande/Commandes'
import { EnTeteProfil, etapeDe, MOI, useMoi } from './moi'

const phases = [
  [Inbox, '1. Réponse', 'Accepter / refuser'],
  [Navigation, '2. Déplacement', 'Trajet & arrivée'],
  [Wrench, '3. Intervention', 'Diagnostic & soins'],
  [FileCheck, '4. Rapport final', 'Clôture finale'],
] as const

const photoDe = (d: DossierConsole) =>
  /cam/i.test(d.appareil) ? camera : /t[ée]l[ée]phone/i.test(d.appareil) ? telephone : /r[ée]seau|routeur/i.test(d.appareil) ? reseau : ordinateur

/** Figma : « Prestataire Mes missions » (1325:171241) et la modale de refus (1325:171313). */
export function Missions() {
  const { missions } = useMoi()
  const [params, setParams] = useSearchParams()
  const actives = missions.filter(estActive)
  const choisie = actives.find((d) => d.code === params.get('dossier')) ?? actives[0]

  return (
    <PageConsole>
      <EnTeteProfil page="Mes missions" />
      {!choisie ? (
        <EtatVide
          icone={Inbox}
          titre="Aucune mission à traiter"
          action={
            <Bouton to="/prestataire/historique" variante="contour">
              Voir l’historique
            </Bouton>
          }
        >
          Vous serez prévenu dès que l’administration vous confie une intervention.
        </EtatVide>
      ) : (
        <div className={styles.partage}>
          <div className={styles.liste}>
            {actives.map((d) => (
              <button
                key={d.code}
                type="button"
                className={styles.selection}
                aria-pressed={d === choisie}
                onClick={() => {
                  setParams({ dossier: d.code }, { replace: true })
                  versDetail()
                }}
              >
                <span className={styles.entre}>
                  <span className={styles.code}>{d.code}</span>
                  <BadgeDossier statut={d.statut} />
                </span>
                <span className={styles.fort}>
                  {d.service} · {d.appareil}
                </span>
                <span className={styles.entre}>
                  <span className={styles.repere}>
                    <MapPin size={14} aria-hidden="true" />
                    {d.zone} · {d.creneau}
                  </span>
                  <span className={styles.etiquette}>Étape {etapeDe(d)}/4</span>
                </span>
              </button>
            ))}
            <Bouton to="/prestataire/missions/liste" variante="contour">
              Liste des missions
            </Bouton>
          </div>
          <DetailMission key={choisie.code} d={choisie} />
        </div>
      )}
    </PageConsole>
  )
}

function DetailMission({ d }: { d: DossierConsole }) {
  const { moi } = useMoi()
  const notifier = useNotifier()
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const etape = etapeDe(d)

  function accepter() {
    majDossier(d.code, { statut: 'acceptee' }, 'Mission acceptée par le prestataire.', moi.nom)
    notifier('Mission acceptée', `Vous pouvez préparer votre déplacement pour ${d.code}.`)
  }

  function refuser() {
    if (motif.trim().length < 5) {
      setErreur('Indiquez le motif de votre refus.')
      return
    }
    majDossier(d.code, { statut: 'attente', prestataire: undefined }, `Mission refusée. Motif : ${motif.trim()}`, moi.nom)
    envoyerMessage({ prestataire: MOI, de: 'prestataire', code: d.code, texte: `Mission refusée. Motif : ${motif.trim()}` })
    setRefus(false)
    notifier('Refus transmis', 'L’administration proposera la mission à un autre prestataire.', 'info')
  }

  function arriver() {
    majDossier(d.code, { statut: 'cours', arrivee: heure() }, 'Arrivée sur site confirmée.', moi.nom)
    majPrestataire(MOI, { dispo: 'intervention' })
  }

  return (
    <div id="detail" className={styles.detail}>
      <Carte>
        <div className={styles.entete}>
          <div>
            <p className={styles.groupe}>
              <span className={styles.grandCode}>{d.code}</span>
              <BadgeDossier statut={d.statut} />
            </p>
            <h2 className={styles.h3}>
              {d.service} · {d.appareil}
            </h2>
            <p className={styles.repere}>
              <MapPin size={14} aria-hidden="true" />
              {d.zone} ({d.adresse}) · Créneau : {d.creneau}
            </p>
          </div>
          <img src={photoDe(d)} alt="" className={styles.vignette} />
        </div>
        <ol className={styles.phases}>
          {phases.map(([Icone, nom, texte], i) => (
            <li key={nom} aria-current={i + 1 === etape ? 'step' : undefined} data-faite={i + 1 < etape || undefined}>
              <Icone size={16} aria-hidden="true" />
              <b>{nom}</b>
              {texte}
            </li>
          ))}
        </ol>
        <div className={styles.champs}>
          <div className={styles.gris}>
            <p>Description de la panne</p>
            <p>{d.description}</p>
          </div>
          <div className={styles.gris}>
            <p>Instructions du Super Administrateur</p>
            <p>{d.instructions ?? 'Aucune instruction particulière.'}</p>
            <p>Contact client : {d.telephoneAutorise ? d.telephone : 'sur autorisation de l’administration'}</p>
          </div>
        </div>
        <p className={styles.regle}>
          <ShieldAlert size={16} aria-hidden="true" />
          Règle opérationnelle : aucun contact direct non autorisé avec le client et aucune modification du tarif communiqué.
          Toute précision passe par la messagerie Administration.
        </p>
        <div className={`${styles.cadre} ${styles.cadreOrange}`}>
          {etape === 1 && (
            <>
              <p className={`${styles.fort} ${styles.avecIcone}`}>
                <Inbox size={16} aria-hidden="true" /> Étape 1 · Confirmer votre prise en charge
              </p>
              <div className={styles.groupe}>
                <Bouton variante="succes" onClick={accepter}>
                  Accepter la mission
                </Bouton>
                <Bouton variante="contour" className={styles.danger} onClick={() => setRefus(true)}>
                  Refuser (motif obligatoire)
                </Bouton>
              </div>
            </>
          )}
          {etape === 2 && (
            <>
              <p className={`${styles.fort} ${styles.avecIcone}`}>
                <Navigation size={16} aria-hidden="true" /> Étape 2 · {d.enRoute ? 'Confirmer votre arrivée' : 'Signaler votre départ'}
              </p>
              {d.enRoute ? (
                <Bouton variante="succes" onClick={arriver}>
                  Je suis arrivé sur site
                </Bouton>
              ) : (
                <Bouton onClick={() => majDossier(d.code, { enRoute: true }, 'Prestataire en route vers le client.', moi.nom)}>
                  Je suis en route
                </Bouton>
              )}
            </>
          )}
          {etape === 3 && (
            <>
              <p className={`${styles.fort} ${styles.avecIcone}`}>
                <Wrench size={16} aria-hidden="true" /> Étape 3 · Réaliser l’intervention
              </p>
              <Bouton to={`/prestataire/missions/${d.code}`}>Ouvrir la mission</Bouton>
            </>
          )}
        </div>
      </Carte>
      {refus && (
        <Modale
          icone={Ban}
          titre={`Refuser la mission ${d.code} ?`}
          onFermer={() => setRefus(false)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setRefus(false)}>
                Annuler
              </Bouton>
              <Bouton variante="marine" onClick={refuser}>
                Confirmer le refus
              </Bouton>
            </>
          }
        >
          <p>
            Indiquez la raison de votre refus. Elle sera transmise à l’administration Hud Hud, qui proposera la mission à un
            autre prestataire.
          </p>
          <Zone
            label="Motif du refus (obligatoire)"
            placeholder="Ex : indisponible sur ce créneau, zone trop éloignée…"
            value={motif}
            erreur={erreur}
            onChange={(e) => {
              setMotif(e.target.value)
              setErreur('')
            }}
          />
        </Modale>
      )}
    </div>
  )
}

const onglets = {
  venir: { nom: 'À venir', statuts: ['sollicite', 'acceptee'] },
  cours: { nom: 'En cours', statuts: ['diagnostic', 'cours', 'suspendue'] },
  terminees: { nom: 'Terminées', statuts: ['terminee'] },
} as const
type Onglet = keyof typeof onglets

/** Figma : « Prestataire Liste des missions » (1325:190980). */
export function ListeMissions() {
  const { missions } = useMoi()
  const de = (o: Onglet) => missions.filter((d) => (onglets[o].statuts as readonly string[]).includes(d.statut))
  const [onglet, setOnglet] = useState<Onglet>(() => (de('cours').length ? 'cours' : 'venir'))
  const visibles = de(onglet)

  return (
    <PageConsole>
      <EnTetePage fil={[{ libelle: 'Espace Prestataire', vers: '/prestataire' }, { libelle: 'Missions' }]} titre="Liste des missions">
        Vos interventions à venir, en cours et terminées.
      </EnTetePage>
      <Filtres
        label="Filtrer les missions"
        options={(Object.keys(onglets) as Onglet[]).map((o) => ({ valeur: o, libelle: `${onglets[o].nom} (${de(o).length})` }))}
        valeur={onglet}
        onChange={setOnglet}
      />
      {visibles.length === 0 ? (
        <EtatVide icone={Inbox} titre="Aucune mission">
          Aucune mission dans cette liste pour le moment.
        </EtatVide>
      ) : (
        <Tableau
          colonnes={['Dossier', 'Intervention', 'Adresse', 'Horaire', 'Statut']}
          lignes={visibles.map((d) => ({
            vers:
              d.statut === 'terminee'
                ? `/prestataire/missions/${d.code}/terminee`
                : onglet === 'cours'
                  ? `/prestataire/missions/${d.code}`
                  : `/prestataire/missions?dossier=${d.code}`,
            action: d.statut === 'terminee' ? 'Voir le résumé' : 'Ouvrir la mission',
            code: d.code,
            cellules: [`${d.appareil}, ${d.adresse}`, d.zone, d.creneau],
            badge: [statutsDossier[d.statut].nom, statutsDossier[d.statut].ton],
          }))}
        />
      )}
      <p>
        <Link to="/prestataire/missions" className={styles.orange}>
          Retour à mes missions actives
        </Link>
      </p>
    </PageConsole>
  )
}
