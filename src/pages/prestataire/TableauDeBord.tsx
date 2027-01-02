import { ArrowRight, FileCheck, Inbox, Navigation, Target, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BadgeDossier, PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, PastilleIcone } from '../../components/ui'
import { estActive, moyensFrais } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { dateLongue, fcfa } from '../../donnees/format'
import { EnTeteProfil, useMoi } from './moi'
import { VisitesEntretien } from './Visites'
import { atteint, type ObjectifTechnicien } from '../../donnees/objectifs'
import type { DossierConsole } from '../../donnees/console'
import { useNonLuesTechnicien } from './PropositionMission'
import { RapportsACompleter } from './RapportsACompleter'

const etapes = [
  [Inbox, '1. Recevoir & accepter', 'Consultez la demande et acceptez la mission'],
  [Navigation, '2. Déplacement sur site', 'Signalez votre départ puis votre arrivée'],
  [Wrench, '3. Diagnostic & réparation', 'Réparez et mettez à jour l’avancement'],
  [FileCheck, '4. Rapport technique final', 'Clôturez et envoyez au Super Administrateur'],
] as const

/** Migration 0028 : l'objectif du mois fixé par le gérant, et où en est le technicien. Lui seul voit le sien. */
function MonObjectif({ o }: { o: ObjectifTechnicien }) {
  const mois = new Date(`${o.mois.slice(0, 7)}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long' })
  const part = o.missions ? Math.min(100, Math.round((o.faites / o.missions) * 100)) : 100
  const ok = atteint(o, o)
  return (
    <Carte>
      <div className={styles.entre}>
        <h2 className={`${styles.fort} ${styles.avecIcone}`}>
          <Target size={18} aria-hidden="true" /> Mon objectif de {mois}
        </h2>
        {ok && <Badge ton="succes">Objectif atteint, bravo !</Badge>}
      </div>
      {o.missions > 0 && (
        <>
          <p className={styles.moyen}>
            Missions terminées : <b>{o.faites}</b> sur {o.missions}
          </p>
          <div className={styles.jauge} role="progressbar" aria-valuenow={part} aria-valuemin={0} aria-valuemax={100} aria-label="Missions terminées">
            <i style={{ width: `${part}%` }} />
          </div>
        </>
      )}
      <ul className={styles.puces}>
        {o.noteMin !== undefined && (
          <li>
            Note moyenne : <b>{o.note !== undefined ? `${o.note.toLocaleString('fr-FR')}/5` : 'pas encore d’avis'}</b> (objectif : {o.noteMin.toLocaleString('fr-FR')} ou plus)
          </li>
        )}
        {o.retoursMax !== undefined && (
          <li>
            Retours sous garantie : <b>{o.retours}</b> (au plus {o.retoursMax})
          </li>
        )}
      </ul>
    </Carte>
  )
}

/** Figma : « Prestataire Tableau de bord » (1325:171165). */
export function TableauDeBord() {
  const { moi, missions, objectif } = useMoi()
  const combien = (...statuts: string[]) => missions.filter((d) => statuts.includes(d.statut)).length
  const actives = missions.filter(estActive)
  const nonLues = useNonLuesTechnicien()
  // V2 (note 0046) : les 8 rubriques de l'espace prestataire, calculées sur ses seules missions.
  const maintenant = Date.now()
  const planifiee = (d: DossierConsole) => d.statut === 'acceptee' && Boolean(d.rdvLe) && new Date(d.rdvLe!).getTime() > maintenant
  const attendHudHud = (d: DossierConsole) =>
    d.propositions?.[0]?.statut === 'attente' ||
    Boolean(d.difficultes?.some((x) => !x.regle_le)) ||
    Boolean(d.creneauxProposes?.length && !d.creneauxProposes.some((c) => c.choisi) && d.statut === 'acceptee') ||
    (d.rapportEnvoye === true && d.statut === 'terminee' && d.rapportControle === undefined && (d.rapportLe ?? d.creeLe ?? '') > new Date(maintenant - 7 * 864e5).toISOString())
  const stats = [
    ['Nouvelles missions', combien('sollicite'), 'orange'],
    ['En attente de réponse de Hud Hud', missions.filter(attendHudHud).length, 'attente'],
    ['Missions acceptées', missions.filter((d) => d.statut === 'acceptee' && !planifiee(d)).length],
    ['Interventions planifiées', missions.filter(planifiee).length],
    ['Interventions en cours', combien('diagnostic', 'cours', 'suspendue'), 'orange'],
    ['Rapports à compléter', missions.filter((d) => d.rapportControle === 'a_completer').length, 'attente'],
    ['Missions terminées', moi.terminees, 'succes'],
    ['Notifications de Hud Hud', nonLues],
  ] as const

  return (
    <PageConsole>
      <EnTeteProfil page="Tableau de bord" />
      <ProchaineEtape missions={missions} />
      <RapportsACompleter />
      <div className={styles.rangee}>
        <Bouton variante="contour" to="/prestataire/notifications">
          Notifications ({nonLues})
        </Bouton>
        <Bouton variante="contour" to="/prestataire/propositions">
          Mes propositions
        </Bouton>
      </div>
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
      <div className={styles.stats} data-n="4">
        {stats.map(([nom, valeur, ton]) => (
          <p key={nom} className={styles.stat} data-ton={ton}>
            {nom}
            <b>{valeur}</b>
          </p>
        ))}
      </div>
      {objectif && <MonObjectif o={objectif} />}
      <MonPlanning />
      {moi.gagne !== undefined && <MesGains />}
      <VisitesEntretien />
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
                {d.retourDe && ' · retour sous garantie'}
              </p>
              {d.rdvLe && <p className={styles.orange}>Rendez-vous : {dateFr(d.rdvLe)}</p>}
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

/** Lot 5 : la seule action qui attend le technicien, la plus urgente d'abord. */
function ProchaineEtape({ missions }: { missions: DossierConsole[] }) {
  const aAccepter = missions.find((d) => d.statut === 'sollicite')
  const aCorriger = missions.find((d) => d.propositions?.[0]?.statut === 'correction')
  const enCours = missions.find((d) => ['acceptee', 'diagnostic', 'cours'].includes(d.statut) && !d.rapportEnvoye)
  const etape = aAccepter
    ? { titre: `Répondre à la mission ${aAccepter.code}`, vers: `/prestataire/missions?dossier=${aAccepter.code}`, bouton: 'Voir la mission' }
    : aCorriger
      ? { titre: `Corriger la proposition ${aCorriger.code}`, vers: `/prestataire/missions/${aCorriger.code}/proposition`, bouton: 'Corriger' }
      : enCours
        ? { titre: `Continuer la mission ${enCours.code}`, vers: `/prestataire/missions?dossier=${enCours.code}`, bouton: 'Ouvrir la mission' }
        : undefined
  return (
    <div className={styles.prochaine}>
      <p>Prochaine étape · Responsable : Vous</p>
      <h2 className={styles.h3}>{etape?.titre ?? 'Aucune action en attente'}</h2>
      {etape ? <Bouton to={etape.vers}>{etape.bouton}</Bouton> : <p className={styles.moyen}>Hud Hud vous prévient dès qu’une mission vous est proposée.</p>}
    </div>
  )
}

/** Migration 0026 : ses rendez-vous et visites des 7 prochains jours, jour par jour. */
function MonPlanning() {
  const { missions, visites } = useMoi()
  const maintenant = new Date()
  const debut = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).getTime()
  const fin = debut + 7 * 24 * 60 * 60 * 1000
  const dans = (iso: string) => {
    const t = new Date(iso).getTime()
    return t >= debut && t < fin
  }
  const liste = [
    ...missions
      .filter((d) => d.rdvLe && estActive(d) && dans(d.rdvLe))
      .map((d) => ({ id: d.code, le: d.rdvLe!, titre: `${d.appareil} · ${d.zone}`, texte: d.code, vers: `/prestataire/missions?dossier=${d.code}`, visite: false })),
    ...visites
      .filter((v) => v.statut === 'planifiee' && v.prevueLe && dans(v.prevueLe))
      .map((v) => ({ id: v.id, le: v.prevueLe!, titre: `Visite · ${v.entreprise}`, texte: v.adresse || v.formule, vers: '/prestataire/visites', visite: true })),
  ].sort((a, b) => a.le.localeCompare(b.le))
  const jours = [...new Set(liste.map((x) => x.le.slice(0, 10)))]
  return (
    <Carte>
      <h2 className={styles.fort}>Mon planning · 7 prochains jours</h2>
      {liste.length === 0 ? (
        <p className={styles.discret}>Aucun rendez-vous ni visite prévu cette semaine. L’équipe vous prévient dès qu’un créneau est fixé.</p>
      ) : (
        jours.map((j) => (
          <div key={j}>
            <p className={styles.etiquette}>{dateFr(j, false)}</p>
            <ul className={styles.relances}>
              {liste
                .filter((x) => x.le.startsWith(j))
                .map((x) => (
                  <li key={x.id}>
                    <div>
                      <p className={styles.fort}>
                        {new Date(x.le).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} · {x.titre}
                      </p>
                      <p className={styles.discret}>
                        {x.visite ? 'Contrat d’entretien' : 'Rendez-vous client'} · {x.texte}
                      </p>
                    </div>
                    <Link to={x.vers} className={`${styles.groupe} ${styles.orange} ${styles.petit}`}>
                      Ouvrir <ArrowRight size={12} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </Carte>
  )
}

/** Migration 0023 : sa part des réparations encaissées, ce que l'équipe lui a versé, et le reste. */
function MesGains() {
  const { moi, missions } = useMoi()
  const gagne = moi.gagne ?? 0
  const recu = moi.recu ?? 0
  const payees = missions.filter((d) => d.partPrestataire !== undefined)
  const versements = moi.versementsRecus ?? []
  return (
    <Carte>
      <h2 className={styles.fort}>Mes gains · votre part : {moi.part ?? 70} %, pièces déduites</h2>
      <p className={gagne - recu > 0 ? styles.orange : styles.vert} role="status">
        Gagné {fcfa(gagne)} · reçu {fcfa(recu)} ·{' '}
        {gagne - recu > 0 ? `${fcfa(gagne - recu)} à recevoir de Hud Hud` : 'vous êtes à jour'}
      </p>
      {payees.length === 0 ? (
        <p className={styles.discret}>Votre part apparaît ici dès que Hud Hud encaisse une réparation que vous avez faite.</p>
      ) : (
        <ul className={styles.relances}>
          {payees.map((d) => (
            <li key={d.code}>
              <div>
                <p className={styles.fort}>
                  {d.code} · {d.appareil}
                </p>
                <p className={styles.discret}>
                  {/* Migration 0042 : sa part seulement, jamais le prix payé par le client. */}
                  {d.pieces?.length ? `Pièces déduites : ${d.pieces.map((x) => `${x.quantite} × ${x.nom}`).join(', ')}` : 'Votre part'}
                  {d.paiement?.iso && ` · encaissé le ${dateLongue(d.paiement.iso)}`}
                </p>
              </div>
              <b>{fcfa(d.partPrestataire ?? 0)}</b>
            </li>
          ))}
        </ul>
      )}
      {versements.length > 0 && (
        <>
          <h3 className={styles.etiquette}>Versements reçus</h3>
          <ul className={styles.relances}>
            {versements.map((v, i) => (
              <li key={i}>
                <p className={styles.discret}>
                  {dateLongue(v.le)} · {moyensFrais[v.moyen]}
                </p>
                <b>{fcfa(v.montant)}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Carte>
  )
}
