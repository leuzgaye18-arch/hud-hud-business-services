import { FileText, NotebookPen, Plus, Star, Trash2, Upload } from 'lucide-react'
import { useState, type ChangeEvent, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { BadgeDossier } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Liste, Modale, Zone } from '../../components/ui'
import { verifierAcces } from '../../donnees/administration'
import type { Prestataire } from '../../donnees/console'
import { dateFr } from '../../donnees/dates'
import { statutEquipe } from '../../donnees/statuts'
import {
  ajouterJustificatif,
  creerTechnicien,
  observerTechnicien,
  retirerJustificatif,
  typesJustificatif,
  useAppel,
  type FicheTechnicien as Fiche,
  type TypeJustificatif,
} from '../../donnees/suiviMission'
import { lienJustificatif } from '../../serveur'
import { nomsMetiers } from '../prestataire/Candidature'
import { ChoixZones } from '../prestataire/Disponibilites'
import { useEssai } from './commun'
import local from './FicheTechnicien.module.css'

const controle = { valide: ['Rapport validé', 'succes'], a_completer: ['Rapport à compléter', 'orange'] } as const

/**
 * Migration 0045 : fiche complète du technicien pour l'équipe. Historique des missions avec la note
 * réellement laissée par chaque client, justificatifs déposés et observations internes datées.
 * Aucun montant : la part du technicien reste dans sa carte dédiée, réservée au gérant.
 */
export function FicheTechnicien({ p }: { p: Prestataire }) {
  const { donnees: f, erreur, relire } = useAppel<Fiche>('admin', 'admin_fiche_prestataire', { p_prestataire: p.id })
  const [tout, setTout] = useState(false)
  if (erreur) return <p className={styles.petit}>La fiche complète n’a pas pu être chargée.</p>
  if (!f) return null
  const b = f.bilan
  const missions = tout ? f.missions : f.missions.slice(0, 5)

  return (
    <>
      <Carte titre="Historique des missions">
        <p className={styles.groupe}>
          <Badge ton="info">{b.total} mission{b.total > 1 ? 's' : ''}</Badge>
          <Badge ton="succes">{b.terminees} terminée{b.terminees > 1 ? 's' : ''}</Badge>
          {b.en_cours > 0 && <Badge ton="orange">{b.en_cours} en cours</Badge>}
          {b.rapports_a_completer > 0 && <Badge ton="attente">{b.rapports_a_completer} rapport(s) à compléter</Badge>}
        </p>
        <p className={styles.petit}>
          {b.avis > 0 && b.moyenne !== null
            ? `Note moyenne des clients : ${String(b.moyenne).replace('.', ',')}/5 sur ${b.avis} avis.`
            : 'Aucun client n’a encore noté ce technicien.'}
        </p>
        {f.missions.length === 0 && <p className={styles.petit}>Aucune mission pour le moment.</p>}
        {missions.map((m) => (
          <div key={m.code} className={`${styles.cadre} ${styles.entre}`}>
            <div>
              <p className={styles.groupe}>
                <Link to={`/admin/dossiers?dossier=${m.code}`} className={styles.code}>
                  {m.code}
                </Link>
                <BadgeDossier statut={statutEquipe(m.statut)} />
                {m.rapport_controle && <Badge ton={controle[m.rapport_controle][1]}>{controle[m.rapport_controle][0]}</Badge>}
              </p>
              <p className={styles.petit}>
                {[m.service, m.appareil, m.zone].filter(Boolean).join(' · ')} · {dateFr(m.creee_le, false)}
              </p>
              {m.commentaire && <p className={styles.petit}>« {m.commentaire} »</p>}
            </div>
            {m.note !== null && (
              <span className={styles.groupe} aria-label={`Note du client : ${m.note} sur 5`}>
                <Star size={14} aria-hidden="true" />
                {m.note}/5
              </span>
            )}
          </div>
        ))}
        {f.missions.length > 5 && (
          <Bouton variante="contour" onClick={() => setTout(!tout)}>
            {tout ? 'Voir moins' : `Voir les ${f.missions.length} missions`}
          </Bouton>
        )}
      </Carte>
      <Justificatifs p={p} f={f} relire={() => void relire()} />
      <Observations p={p} f={f} relire={() => void relire()} />
    </>
  )
}

function Justificatifs({ p, f, relire }: { p: Prestataire; f: Fiche; relire: () => void }) {
  const essai = useEssai()
  const notifier = useNotifier()
  const [type, setType] = useState<TypeJustificatif>('identite')
  const [envoi, setEnvoi] = useState(false)
  const [aRetirer, setARetirer] = useState('')

  const ajouter = async (e: ChangeEvent<HTMLInputElement>) => {
    const choisi = e.target.files?.[0]
    e.target.value = ''
    if (!choisi) return
    setEnvoi(true)
    const ok = await essai(() => ajouterJustificatif(p.id, type, choisi), 'Justificatif ajouté', `${typesJustificatif[type]} ajouté à la fiche de ${p.nom}.`)
    setEnvoi(false)
    if (ok) relire()
  }
  const ouvrir = async (chemin: string) => {
    const lien = await lienJustificatif(chemin)
    if (lien) window.open(lien, '_blank', 'noopener')
    else notifier('Document indisponible', 'Réessayez dans un instant.', 'erreur')
  }
  const retirer = async (id: string) => {
    if (await essai(() => retirerJustificatif(id), 'Justificatif retiré', 'Le fichier est effacé.')) {
      setARetirer('')
      relire()
    }
  }

  return (
    <Carte titre="Justificatifs">
      {f.documents.length === 0 && <p className={styles.petit}>Aucun justificatif déposé. Ils restent privés : seule l’équipe les voit.</p>}
      {f.documents.map((d) => (
        <div key={d.id} className={`${styles.cadre} ${styles.entre}`}>
          <div>
            <p className={styles.groupe}>
              <FileText size={16} aria-hidden="true" />
              <b>{typesJustificatif[d.type]}</b>
              <span className={styles.petit}>{d.nom}</span>
            </p>
            <p className={styles.petit}>
              Ajouté par {d.par} le {dateFr(d.le)}
            </p>
          </div>
          <div className={styles.groupe}>
            <Bouton variante="contour" onClick={() => void ouvrir(d.chemin)}>
              Ouvrir
            </Bouton>
            {aRetirer === d.id ? (
              <>
                <Bouton variante="contour" className={styles.danger} onClick={() => void retirer(d.id)} aria-label={`Confirmer le retrait de ${d.nom}`}>
                  Confirmer le retrait
                </Bouton>
                <Bouton variante="contour" onClick={() => setARetirer('')}>
                  Garder
                </Bouton>
              </>
            ) : (
              <Bouton variante="contour" onClick={() => setARetirer(d.id)} aria-label={`Retirer ${d.nom}`}>
                <Trash2 size={14} aria-hidden="true" />
                Retirer
              </Bouton>
            )}
          </div>
        </div>
      ))}
      <div className={styles.rangee}>
        <Liste label="Type de document" value={type} onChange={(e) => setType(e.target.value as TypeJustificatif)}>
          {Object.entries(typesJustificatif).map(([v, nom]) => (
            <option key={v} value={v}>
              {nom}
            </option>
          ))}
        </Liste>
        <label className={styles.fichier} aria-disabled={envoi}>
          <Upload size={16} aria-hidden="true" />
          Ajouter un justificatif (PDF ou photo, 5 Mo au plus)
          <input type="file" className="visuellement-cache" accept="application/pdf,image/jpeg,image/png" disabled={envoi} onChange={(e) => void ajouter(e)} />
        </label>
      </div>
      {envoi && <p role="status">Envoi en cours…</p>}
    </Carte>
  )
}

function Observations({ p, f, relire }: { p: Prestataire; f: Fiche; relire: () => void }) {
  const essai = useEssai()
  const [texte, setTexte] = useState('')
  const ajouter = async () => {
    if (await essai(() => observerTechnicien(p.id, texte), 'Observation ajoutée', 'Elle reste interne : ni le technicien ni le client ne la voient.')) {
      setTexte('')
      relire()
    }
  }
  return (
    <Carte titre="Observations internes">
      {f.observations.length === 0 && <p className={styles.petit}>Aucune observation pour le moment.</p>}
      {f.observations.map((o) => (
        <div key={o.id} className={styles.cadre}>
          <p className={styles.groupe}>
            <NotebookPen size={14} aria-hidden="true" />
            <span className={styles.petit}>
              {o.par} · {dateFr(o.le)}
            </span>
          </p>
          <p>{o.texte}</p>
        </div>
      ))}
      <Zone label="Nouvelle observation" rows={2} maxLength={800} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Ponctualité, qualité du travail, retour d’un client…" />
      <div className={styles.rangee}>
        <Bouton variante="marine" onClick={() => void ajouter()} disabled={texte.trim().length < 3}>
          Ajouter l’observation
        </Bouton>
      </div>
    </Carte>
  )
}

/** L'équipe ajoute un technicien rencontré hors du site ; il entre comme candidature, le gérant la valide. */
export function AjoutTechnicien() {
  const essai = useEssai()
  const [ouvert, setOuvert] = useState(false)
  const [specialites, setSpecialites] = useState<string[]>([])
  const [zones, setZones] = useState<string[]>([])

  const envoyer = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const v = new FormData(e.currentTarget)
    const ok = await essai(
      () =>
        creerTechnicien({
          nom: String(v.get('nom') ?? ''),
          telephone: String(v.get('telephone') ?? ''),
          experience: String(v.get('experience') ?? '') || 'Non précisée',
          specialites,
          zones,
          presentation: String(v.get('presentation') ?? ''),
        }),
      'Technicien ajouté',
      'Sa candidature attend la validation du gérant.',
    )
    if (ok) {
      setOuvert(false)
      setSpecialites([])
      setZones([])
      void verifierAcces()
    }
  }

  return (
    <>
      <Bouton variante="marine" onClick={() => setOuvert(true)}>
        <Plus size={16} aria-hidden="true" />
        Ajouter un technicien
      </Bouton>
      {ouvert && (
        <Modale large icone={Plus} titre="Ajouter un technicien" onFermer={() => setOuvert(false)}>
          <form onSubmit={(e) => void envoyer(e)} className={local.formulaire}>
            <Champ label="Nom complet" name="nom" required minLength={2} maxLength={120} />
            <Champ label="Téléphone" name="telephone" required inputMode="tel" placeholder="77 123 45 67" />
            <Champ label="Expérience" name="experience" maxLength={80} placeholder="Ex. : 5 ans" />
            <fieldset className={styles.groupe}>
              <legend className={styles.petit}>Compétences</legend>
              {nomsMetiers.map((nom) => (
                <button
                  key={nom}
                  type="button"
                  className="etat-choix"
                  aria-pressed={specialites.includes(nom)}
                  onClick={() => setSpecialites(specialites.includes(nom) ? specialites.filter((x) => x !== nom) : [...specialites, nom])}
                >
                  {nom}
                </button>
              ))}
            </fieldset>
            <ChoixZones zones={zones} onChange={setZones} />
            <Zone label="Présentation (facultatif)" name="presentation" rows={2} maxLength={1000} />
            <p className={styles.petit}>Le technicien entre comme candidature : il ne reçoit aucune mission tant que le gérant ne l’a pas validé.</p>
            <Bouton type="submit" variante="marine" disabled={specialites.length === 0 || zones.length === 0}>
              Enregistrer la candidature
            </Bouton>
          </form>
        </Modale>
      )}
    </>
  )
}
