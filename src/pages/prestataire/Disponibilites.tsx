import { CalendarClock, CalendarOff, CircleCheck, CircleX, Clock, MapPin, RefreshCw, Wrench, type LucideIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Case, Champ, Encart, PastilleIcone } from '../../components/ui'
import { disponibilites, ecrire, etatConsole, majPrestataire, zonesPrestataire, type Disponibilite } from '../../donnees/console'
import { messagesConge, periodeConge, statutsConge, type Conge } from '../../donnees/conges'
import { jourIso } from '../../donnees/dates'
import { changerDisponibilite, demanderConge } from '../../donnees/espacePrestataire'
import { EnTeteProfil, MOI, useMoi } from './moi'

const icones: Record<Disponibilite, LucideIcon> = {
  disponible: CircleCheck,
  occupe: Clock,
  intervention: Wrench,
  indisponible: CircleX,
  conge: CalendarOff,
}

const Etape = ({ n, icone, children }: { n: number; icone: LucideIcon; children: ReactNode }) => (
  <div className={styles.avecIcone}>
    <PastilleIcone icone={icone} taille={32} />
    <div>
      <p className={`${styles.etiquette} ${styles.orange}`}>Étape {n} sur 3</p>
      <h2 className={styles.h3}>{children}</h2>
    </div>
  </div>
)

/** Figma : « Prestataire Disponibilités » (1325:171378). */
export function Disponibilites() {
  const { moi, horaires: enregistres, reel } = useMoi()
  const notifier = useNotifier()
  const [horaires, setHoraires] = useState(enregistres)
  const [zones, setZones] = useState(moi.zones)
  const [erreur, setErreur] = useState('')

  const changer = (i: number, changement: Partial<(typeof horaires)[number]>) => {
    setErreur('')
    setHoraires(horaires.map((h, j) => (i === j ? { ...h, ...changement } : h)))
  }

  /** Vrai compte : le statut et les zones vont au serveur, l'administration les voit. Les horaires restent sur cet appareil. */
  async function statut(dispo: Disponibilite) {
    if (!reel) return majPrestataire(MOI, { dispo })
    const probleme = await changerDisponibilite(dispo, moi.zones)
    if (probleme) notifier('Action impossible', probleme, 'erreur')
  }

  async function enregistrer() {
    const faux = horaires.find((h) => {
      const [debut, fin] = h.heures.split(' - ')
      return h.actif && !(debut && fin && debut < fin)
    })
    if (faux) return setErreur(`Vérifiez les horaires du ${faux.jour}. : l’heure de fin doit suivre l’heure de début.`)
    if (!zones.length) return setErreur('Choisissez au moins une zone.')
    ecrire({ horaires })
    if (reel) {
      const probleme = await changerDisponibilite(moi.dispo, zones)
      if (probleme) return setErreur(probleme)
    } else majPrestataire(MOI, { zones })
    notifier(
      'Disponibilités synchronisées',
      reel
        ? 'L’administration voit votre statut et vos zones à jour. Vos horaires sont gardés sur cet appareil.'
        : 'L’administration voit vos horaires et vos zones à jour.',
    )
  }

  return (
    <PageConsole>
      <EnTeteProfil page="Disponibilités" />
      <Carte>
        <Etape n={1} icone={CircleCheck}>
          Statut de disponibilité en temps réel
        </Etape>
        <div className={styles.puces} role="group" aria-label="Statut de disponibilité">
          {(Object.keys(disponibilites) as Disponibilite[]).map((dispo) => {
            const Icone = icones[dispo]
            return (
              <button
                key={dispo}
                type="button"
                className="etat-choix"
                data-vert={dispo === 'disponible' || undefined}
                aria-pressed={moi.dispo === dispo}
                disabled={moi.statut !== 'valide'}
                onClick={() => void statut(dispo)}
              >
                <Icone size={14} aria-hidden="true" />
                {disponibilites[dispo].nom}
              </button>
            )
          })}
        </div>
      </Carte>
      <div className={styles.principal}>
        <Carte>
          <Etape n={2} icone={CalendarClock}>
            Emploi du temps hebdomadaire d’intervention
          </Etape>
          {horaires.map(({ jour, actif, heures }, i) => {
            const [debut, fin] = heures.split(' - ')
            return (
              <div key={jour} className={styles.jour}>
                <Case checked={actif} onChange={() => changer(i, { actif: !actif })}>
                  <b>{jour}</b>
                </Case>
                <div>
                  <input
                    type="time"
                    aria-label={`${jour}, début`}
                    value={debut}
                    disabled={!actif}
                    onChange={(e) => changer(i, { heures: `${e.target.value} - ${fin}` })}
                  />
                  -
                  <input
                    type="time"
                    aria-label={`${jour}, fin`}
                    value={fin}
                    disabled={!actif}
                    onChange={(e) => changer(i, { heures: `${debut} - ${e.target.value}` })}
                  />
                </div>
              </div>
            )
          })}
        </Carte>
        <Carte>
          <Etape n={3} icone={MapPin}>
            Zones géographiques couvertes
          </Etape>
          <ChoixZones zones={zones} onChange={setZones} />
        </Carte>
      </div>
      {erreur && (
        <Encart ton="erreur" rond={false} role="alert">
          {erreur}
        </Encart>
      )}
      <div className={styles.groupe}>
        <Bouton taille="large" onClick={() => void enregistrer()}>
          <RefreshCw size={16} aria-hidden="true" />
          Synchroniser mes disponibilités
        </Bouton>
      </div>
      {moi.statut === 'valide' && <MesConges />}
    </PageConsole>
  )
}

/** Migration 0029 : le technicien demande ses congés ; le gérant ou la secrétaire les accepte ou les refuse. */
function MesConges() {
  const { conges, reel } = useMoi()
  const notifier = useNotifier()
  const [du, setDu] = useState('')
  const [au, setAu] = useState('')
  const [motif, setMotif] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const auj = jourIso()

  async function demander() {
    setErreur('')
    const fin = au || du
    if (!du || du < auj || fin < du) return setErreur(messagesConge.conge_invalide)
    if ((Date.parse(fin) - Date.parse(du)) / 864e5 > 60) return setErreur(messagesConge.conge_invalide)
    if (!reel) {
      if (conges.some((c) => (c.statut === 'demande' || c.statut === 'acceptee') && c.du <= fin && c.au >= du)) return setErreur(messagesConge.conge_chevauche)
      ecrire({ conges: [{ id: `cg${Date.now()}`, prestataire: MOI, du, au: fin, motif: motif.trim(), statut: 'demande', note: '' }, ...etatConsole().conges] })
    } else {
      setEnvoi(true)
      const probleme = await demanderConge('demander', { du, au: fin, motif: motif.trim() })
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
    }
    setDu('')
    setAu('')
    setMotif('')
    notifier('Congé demandé', `${periodeConge({ du, au: fin })} : l’équipe vous répond ici.`)
  }

  async function annuler(c: Conge) {
    if (!reel) {
      ecrire({ conges: etatConsole().conges.map((x) => (x.id === c.id ? { ...x, statut: 'annulee' } : x)) })
      return notifier('Congé annulé', periodeConge(c))
    }
    const probleme = await demanderConge('annuler', { id: c.id })
    notifier(probleme ? 'Action impossible' : 'Congé annulé', probleme || periodeConge(c), probleme ? 'erreur' : undefined)
  }

  return (
    <Carte>
      <div className={styles.avecIcone}>
        <PastilleIcone icone={CalendarOff} taille={32} />
        <h2 className={styles.h3}>Mes congés</h2>
      </div>
      <p className={styles.discret}>Demandez vos jours de congé à l’avance : l’équipe ne vous confie pas de mission pendant un congé accepté.</p>
      <div className={styles.champs}>
        <Champ label="Du" type="date" min={auj} value={du} onChange={(e) => setDu(e.target.value)} />
        <Champ label="Au (inclus)" type="date" min={du || auj} value={au} onChange={(e) => setAu(e.target.value)} />
        <Champ label="Motif (facultatif)" maxLength={200} placeholder="Baptême, repos…" value={motif} onChange={(e) => setMotif(e.target.value)} />
      </div>
      {erreur && (
        <Encart ton="erreur" rond={false} role="alert">
          {erreur}
        </Encart>
      )}
      <div className={styles.rangee}>
        <Bouton variante="marine" disabled={!du || envoi} onClick={() => void demander()}>
          Demander ce congé
        </Bouton>
      </div>
      {conges.length > 0 && (
        <ul className={styles.texteLignes}>
          {conges.map((c) => (
            <li key={c.id}>
              <b>{periodeConge(c).replace(/^./, (x) => x.toUpperCase())}</b>
              {c.motif && ` · ${c.motif}`} · <Badge ton={statutsConge[c.statut].ton}>{statutsConge[c.statut].nom}</Badge>
              {c.note && ` · « ${c.note} »`}
              {(c.statut === 'demande' || c.statut === 'acceptee') && c.au >= auj && (
                <>
                  {' '}
                  <Bouton variante="contour" taille="petit" onClick={() => void annuler(c)}>
                    Annuler
                  </Bouton>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </Carte>
  )
}

export const basculer = (liste: string[], valeur: string) =>
  liste.includes(valeur) ? liste.filter((x) => x !== valeur) : [...liste, valeur]

export const ChoixZones = ({ zones, onChange }: { zones: string[]; onChange: (zones: string[]) => void }) => (
  <div className={styles.puces} role="group" aria-label="Zones couvertes">
    {zonesPrestataire.map((z) => (
      <button key={z} type="button" className="etat-choix" aria-pressed={zones.includes(z)} onClick={() => onChange(basculer(zones, z))}>
        <MapPin size={12} aria-hidden="true" />
        {z}
      </button>
    ))}
  </div>
)
