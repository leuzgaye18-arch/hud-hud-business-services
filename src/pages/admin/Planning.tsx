import { CalendarDays, CalendarOff, ChevronLeft, ChevronRight, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide } from '../../components/ui'
import { deciderConge, useAdmin } from '../../donnees/administration'
import { enConge, periodeConge } from '../../donnees/conges'
import { jourIso } from '../../donnees/dates'
import { conflits, creneaux, lundiDe, type Creneau } from '../../donnees/planning'
import { EnTeteAdmin, useEssai } from './commun'

const deux = (n: number) => String(n).padStart(2, '0')
const heure = (iso: string) => {
  const d = new Date(iso)
  return `${deux(d.getHours())} h ${deux(d.getMinutes())}`
}
const nomsJours = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

/** Migration 0026 : planning de la semaine, une ligne par technicien. Aucune table : rendez-vous et visites. */
export function Planning() {
  const { dossiers, contrats = [], prestataires, conges = [] } = useAdmin()
  const [params, setParams] = useSearchParams()
  const lundi = lundiDe(params.get('semaine') ?? jourIso())
  const jours = Array.from({ length: 7 }, (_, i) => jourIso(i, lundi))
  const tous = creneaux(dossiers, contrats)
  const semaine = tous.filter((c) => jours.includes(jourIso(0, new Date(c.le))))
  const lignes = [
    ...prestataires.filter((p) => p.statut === 'valide' || semaine.some((c) => c.prestataire === p.id)).map((p) => ({ id: p.id as string | undefined, nom: p.nom })),
    ...(semaine.some((c) => !c.prestataire) ? [{ id: undefined, nom: 'Sans technicien' }] : []),
  ]
  const enConflit = semaine.filter((c) => !c.fait && conflits(tous, c.prestataire, c.le, c.id).length > 0)
  const aller = (decalage: number) => setParams({ semaine: jourIso(decalage, lundi) }, { replace: true })
  const titre = `Semaine du ${lundi.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} au ${new Date(`${jours[6]}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`

  return (
    <PageConsole>
      <EnTeteAdmin>Planning de l’équipe</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Rendez-vous cette semaine
          <b>{semaine.filter((c) => c.type === 'rdv').length}</b>
        </p>
        <p className={styles.stat}>
          Visites d’entretien
          <b>{semaine.filter((c) => c.type === 'visite').length}</b>
        </p>
        <p className={styles.stat} data-ton={enConflit.length ? 'orange' : 'succes'}>
          Chevauchements (moins de 2 h)
          <b>{enConflit.length}</b>
        </p>
      </div>
      <Carte>
        <div className={styles.entre}>
          <h2 className={styles.fort}>{titre}</h2>
          <div className={styles.enLigne}>
            <Bouton variante="contour" taille="petit" aria-label="Semaine précédente" onClick={() => aller(-7)}>
              <ChevronLeft size={16} aria-hidden="true" />
            </Bouton>
            <Bouton variante="contour" taille="petit" onClick={() => setParams({}, { replace: true })}>
              Cette semaine
            </Bouton>
            <Bouton variante="contour" taille="petit" aria-label="Semaine suivante" onClick={() => aller(7)}>
              <ChevronRight size={16} aria-hidden="true" />
            </Bouton>
          </div>
        </div>
        <p className={styles.discret}>
          Rendez-vous fixés dans les dossiers et visites planifiées des contrats. Un clic ouvre le dossier ou le contrat pour changer
          la date. Un technicien qui a deux passages à moins de 2 heures d’écart est signalé en orange.
        </p>
      </Carte>
      {lignes.length === 0 ? (
        <EtatVide icone={CalendarDays} titre="Aucun technicien validé">
          Validez un prestataire pour lui donner des rendez-vous.
        </EtatVide>
      ) : (
        <div className={styles.planning} role="region" aria-label={titre} tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Technicien</th>
                {jours.map((j, i) => (
                  <th key={j} scope="col" data-aujourdhui={j === jourIso() || undefined}>
                    {nomsJours[i]} {Number(j.slice(8))}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.id ?? 'aucun'}>
                  <th scope="row">{l.nom}</th>
                  {jours.map((j) => {
                    const ici = semaine.filter((c) => c.prestataire === l.id && jourIso(0, new Date(c.le)) === j)
                    const conge = enConge(conges, l.id, j)
                    return (
                      <td key={j} data-conge={conge ? true : undefined}>
                        {conge && <span className={styles.congeCase}>Congé</span>}
                        {ici.map((c) => (
                          <Case key={c.id} c={c} conflit={enConflit.includes(c)} />
                        ))}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <CongesEquipe />
    </PageConsole>
  )
}

/** Migration 0029 : demandes de congé des techniciens, acceptées ou refusées par le gérant ou la secrétaire. */
function CongesEquipe() {
  const { conges = [], prestataires } = useAdmin()
  const essai = useEssai()
  const [notes, setNotes] = useState<Record<string, string>>({})
  const auj = jourIso()
  const nom = (id: string) => prestataires.find((p) => p.id === id)?.nom ?? 'Technicien'
  const demandes = conges.filter((c) => c.statut === 'demande').sort((a, b) => a.du.localeCompare(b.du))
  const acceptes = conges.filter((c) => c.statut === 'acceptee' && c.au >= auj).sort((a, b) => a.du.localeCompare(b.du))
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <CalendarOff size={16} aria-hidden="true" /> Congés des techniciens{demandes.length ? ` · ${demandes.length} à décider` : ''}
      </h2>
      {demandes.length === 0 && acceptes.length === 0 && <p className={styles.discret}>Aucune demande de congé en cours.</p>}
      {demandes.map((c) => (
        <div key={c.id} className={styles.cadre}>
          <p>
            <b>{nom(c.prestataire)}</b> · {periodeConge(c)}
            {c.motif && ` · « ${c.motif} »`} · <Badge ton="attente">En attente</Badge>
          </p>
          <Champ
            label="Message au technicien (facultatif)"
            maxLength={200}
            value={notes[c.id] ?? ''}
            onChange={(e) => setNotes({ ...notes, [c.id]: e.target.value })}
          />
          <div className={styles.rangee}>
            <Bouton variante="marine" taille="petit" onClick={() => void essai(() => deciderConge(c, true, notes[c.id]), 'Congé accepté', `${nom(c.prestataire)} · ${periodeConge(c)}`)}>
              Accepter
            </Bouton>
            <Bouton variante="contour" taille="petit" onClick={() => void essai(() => deciderConge(c, false, notes[c.id]), 'Congé refusé', `${nom(c.prestataire)} · ${periodeConge(c)}`)}>
              Refuser
            </Bouton>
          </div>
        </div>
      ))}
      {acceptes.length > 0 && (
        <>
          <p className={styles.etiquette}>Congés acceptés à venir</p>
          <ul className={styles.texteLignes}>
            {acceptes.map((c) => (
              <li key={c.id}>
                <b>{nom(c.prestataire)}</b> · {periodeConge(c)}
                {c.motif && ` · ${c.motif}`}{' '}
                <Bouton variante="contour" taille="petit" onClick={() => void essai(() => deciderConge(c, false, 'Congé retiré par l’équipe'), 'Congé retiré', `${nom(c.prestataire)} · ${periodeConge(c)}`)}>
                  Retirer
                </Bouton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Carte>
  )
}

function Case({ c, conflit }: { c: Creneau; conflit: boolean }) {
  return (
    <Link to={c.vers} className={styles.creneau} data-type={c.type} data-conflit={conflit || undefined} data-fait={c.fait || undefined}>
      <b>
        {conflit && <TriangleAlert size={12} aria-label="Chevauchement" />} {heure(c.le)}
      </b>
      <span>{c.titre}</span>
      <small>{c.fait ? 'Fait' : c.texte}</small>
    </Link>
  )
}
