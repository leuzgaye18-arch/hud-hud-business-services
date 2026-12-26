import { CircleCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BadgeDispo, BadgeDossier, PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Champ, EtatVide, Liste } from '../../components/ui'
import { affecter, useAdmin } from '../../donnees/administration'
import { pertinence, statutsDossier, type DossierConsole } from '../../donnees/console'
import { enConge, periodeConge } from '../../donnees/conges'
import { jourIso } from '../../donnees/dates'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin, useAction } from './commun'

const ouvert = (d: DossierConsole) => d.statut !== 'terminee' && d.statut !== 'annulee'
const montantMini = (d: DossierConsole) => d.tarif ?? Number(d.estimation.split('FCFA')[0].replace(/\D/g, ''))

/** Figma : « Admin Affectation missions » (1325:171768). */
export function Affectations() {
  const { dossiers } = useAdmin()
  const [params, setParams] = useSearchParams()
  const ouverts = dossiers.filter(ouvert)
  const d = ouverts.find((x) => x.code === params.get('dossier')) ?? ouverts.find((x) => !x.prestataire) ?? ouverts[0]

  return (
    <PageConsole>
      <EnTeteAdmin>Affectation missions</EnTeteAdmin>
      {d ? (
        <Module key={d.code} d={d} ouverts={ouverts} choisir={(code) => setParams({ dossier: code }, { replace: true })} />
      ) : (
        <EtatVide icone={CircleCheck} titre="Tout est affecté">
          Aucun dossier ouvert pour le moment.
        </EtatVide>
      )}
    </PageConsole>
  )
}

function Module({ d, ouverts, choisir }: { d: DossierConsole; ouverts: DossierConsole[]; choisir: (code: string) => void }) {
  const { prestataires, dossiers, conges = [] } = useAdmin()
  const agir = useAction()
  // Migration 0029 : jour prévu de l'intervention (rendez-vous, souhait du client, sinon aujourd'hui) pour signaler un congé.
  const jourPrevu = d.rdvLe ? jourIso(0, new Date(d.rdvLe)) : d.souhait && d.souhait.jour >= jourIso() ? d.souhait.jour : jourIso()
  const naviguer = useNavigate()
  const [instructions, setInstructions] = useState(d.instructions ?? '')
  const [tarif, setTarif] = useState(String((serveurActif ? d.tarif : montantMini(d)) || ''))
  const montant = Number(tarif.replace(/\D/g, '')) || undefined
  const classes = prestataires
    .filter((p) => p.statut === 'valide')
    .map((p) => ({ p, ...pertinence(d, p, dossiers) }))
    .sort((a, b) => b.score - a.score)

  return (
    <>
      <Carte>
        <h2 className={`${styles.h3} ${styles.avecIcone}`}>
          <Sparkles size={20} aria-hidden="true" />
          Module intelligent d’affectation des missions
        </h2>
        <Liste label="Sélectionner le dossier à affecter / réaffecter" value={d.code} onChange={(e) => choisir(e.target.value)}>
          {ouverts.map((x) => (
            <option key={x.code} value={x.code}>
              {x.code} · {x.service} ({x.zone}) · {statutsDossier[x.statut].nom}
            </option>
          ))}
        </Liste>
        <div className={styles.champs}>
          <Champ
            label="Instructions pour le prestataire"
            placeholder="Ex : Vérifier garantie avant remplacement pièce..."
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
          />
          <Champ label="Tarif confirmé (FCFA)" inputMode="numeric" placeholder="Vide si le prix n’est pas encore fixé" value={tarif} onChange={(e) => setTarif(e.target.value)} />
        </div>
      </Carte>
      <Carte>
        <div className={styles.entre}>
          <p className={styles.groupe}>
            <span className={styles.code}>{d.code}</span>
            <BadgeDossier statut={d.statut} />
            <span className={styles.fort}>
              {d.service} · {d.appareil} · {d.zone}
            </span>
          </p>
          <b className={styles.etiquette}>Estimé : {d.estimation}</b>
        </div>
      </Carte>
      <h2 className={styles.fort}>Comparatif des prestataires validés (classés par pertinence)</h2>
      {classes.length === 0 && (
        <EtatVide icone={CircleCheck} titre="Aucun prestataire validé">
          Validez d’abord une candidature dans « Prestataires ».
        </EtatVide>
      )}
      <ul className={styles.comparatif}>
        {classes.map(({ p, score, raisons, charge }) => {
          const deja = d.prestataire === p.id
          const conge = enConge(conges, p.id, jourPrevu)
          return (
            <li key={p.id} className="etat-carte">
              <div>
                <div className={styles.entre}>
                  <h3 className={styles.h3}>{p.nom}</h3>
                  <span className={styles.code}>{score}%</span>
                </div>
                <p className={styles.moyen}>
                  {p.specialite} · {p.zone}
                </p>
                <p className={styles.groupe}>
                  <BadgeDispo dispo={p.dispo} />
                  <span className={styles.petit}>
                    Charge : {charge} active(s) · {p.note ? `Note ${p.note}/5` : 'Pas encore de note'}
                  </span>
                </p>
                <p className={styles.petit}>{raisons}</p>
                {conge && (
                  <p className={styles.orange} role="note">
                    En congé {periodeConge(conge)} : vérifiez avant de lui confier la mission.
                  </p>
                )}
              </div>
              <Bouton
                variante="marine"
                disabled={deja}
                aria-label={deja ? undefined : `Affecter cette mission à ${p.nom}`}
                onClick={async () => {
                  const fait = await agir(
                    () => affecter(d, p, instructions.trim(), montant),
                    'Mission affectée',
                    serveurActif ? `${d.code} : prévenez maintenant ${p.nom} sur WhatsApp.` : `${d.code} a été transmise à ${p.nom}.`,
                  )
                  if (fait) naviguer(serveurActif ? `/admin/prestataires?profil=${p.id}` : `/admin/dossiers?dossier=${d.code}`)
                }}
              >
                {deja ? 'Déjà affectée' : 'Affecter cette mission'}
              </Bouton>
            </li>
          )
        })}
      </ul>
    </>
  )
}
