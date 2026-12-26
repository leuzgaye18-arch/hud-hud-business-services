import { Building2 } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Encart, Zone } from '../../components/ui'
import { visiteDemo } from '../../donnees/administration'
import { etatConsole } from '../../donnees/console'
import { formulesContrat, moisFr, statutsVisite } from '../../donnees/contrats'
import { dateFr } from '../../donnees/dates'
import { compteRenduVisite, type VisiteTechnicien } from '../../donnees/espacePrestataire'
import { useMoi } from './moi'

/** Migration 0024 : visites d'entretien des contrats entreprises confiées au technicien. */
export function VisitesEntretien() {
  const { visites } = useMoi()
  if (!visites.length) return null
  const ouvertes = visites
    .filter((v) => v.statut === 'a_planifier' || v.statut === 'planifiee')
    .sort((a, b) => (a.prevueLe ?? `${a.mois}T99`).localeCompare(b.prevueLe ?? `${b.mois}T99`))
  const faites = visites.filter((v) => v.statut === 'faite').sort((a, b) => (b.faiteLe ?? '').localeCompare(a.faiteLe ?? '')).slice(0, 3)
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <Building2 size={16} aria-hidden="true" /> Visites d’entretien des entreprises
      </h2>
      {ouvertes.length === 0 && <p className={styles.discret}>Aucune visite à faire pour le moment.</p>}
      <ul className={styles.relances}>
        {ouvertes.map((v) => (
          <Visite key={v.id} v={v} />
        ))}
      </ul>
      {faites.length > 0 && (
        <>
          <h3 className={styles.etiquette}>Dernières visites faites</h3>
          <ul className={styles.relances}>
            {faites.map((v) => (
              <li key={v.id}>
                <div>
                  <p className={styles.fort}>{v.entreprise}</p>
                  <p className={styles.discret}>{v.compteRendu}</p>
                </div>
                <span className={styles.discret}>{v.faiteLe && dateFr(v.faiteLe, false)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Carte>
  )
}

function Visite({ v }: { v: VisiteTechnicien }) {
  const { reel, moi } = useMoi()
  const notifier = useNotifier()
  const [ouvert, setOuvert] = useState(false)
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const statut = statutsVisite[v.statut]

  async function envoyer() {
    if (texte.trim().length < 5) return setErreur('Écrivez un court compte rendu (5 caractères au moins).')
    setEnvoi(true)
    let probleme: string
    if (reel) probleme = await compteRenduVisite(v.id, texte.trim())
    else {
      const c = etatConsole().contrats.find((x) => x.visites.some((y) => y.id === v.id))
      const visite = c?.visites.find((y) => y.id === v.id)
      probleme = c && visite && !visiteDemo(c, visite, 'faite', { compteRendu: texte }, moi.nom) ? '' : 'Cette visite a changé entre-temps.'
    }
    setEnvoi(false)
    if (probleme) return setErreur(probleme)
    notifier('Visite enregistrée', `Le compte rendu est transmis à ${v.entreprise} et à la coordination.`)
  }

  return (
    <li>
      <div>
        <p className={styles.groupe}>
          <b className={styles.fort}>{v.entreprise}</b>
          <Badge ton={statut.ton}>{statut.nom}</Badge>
        </p>
        <p className={styles.discret}>
          {v.prevueLe ? dateFr(v.prevueLe) : `Date à fixer par la coordination · ${moisFr(v.mois)}`} ·{' '}
          {formulesContrat[v.formule]?.court ?? v.formule}
        </p>
        <p className={styles.discret}>
          {[v.adresse || 'Adresse communiquée par la coordination', v.contact && `contact : ${v.contact}`].filter(Boolean).join(' · ')}
        </p>
        {v.note && <p className={styles.discret}>{v.note}</p>}
        {ouvert && (
          <div className={styles.champs}>
            <Zone
              label="Compte rendu de la visite"
              value={texte}
              onChange={(e) => {
                setTexte(e.target.value)
                setErreur('')
              }}
              placeholder="Sauvegardes vérifiées, antivirus à jour sur 8 postes, onduleur testé."
              maxLength={2000}
            />
            {erreur && (
              <Encart ton="erreur" rond={false} role="alert">
                {erreur}
              </Encart>
            )}
            <div className={styles.rangee}>
              <Bouton variante="succes" chargement={envoi} onClick={() => void envoyer()}>
                Envoyer : visite faite
              </Bouton>
              <Bouton variante="contour" disabled={envoi} onClick={() => setOuvert(false)}>
                Annuler
              </Bouton>
            </div>
          </div>
        )}
      </div>
      {!ouvert && (
        <Bouton variante="marine" onClick={() => setOuvert(true)}>
          Compte rendu
        </Bouton>
      )}
    </li>
  )
}
