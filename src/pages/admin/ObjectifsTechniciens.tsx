import { Target, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, Liste } from '../../components/ui'
import { enregistrerObjectif, useAdmin } from '../../donnees/administration'
import type { Prestataire } from '../../donnees/console'
import { atteint, progression, type Objectif } from '../../donnees/objectifs'
import { useEssai } from './commun'

const moisIso = (decalage: number) => {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() + decalage)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}
const nomMois = (m: string) => new Date(`${m.slice(0, 7)}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const virgule = (n: number) => n.toLocaleString('fr-FR')

/** Migration 0028 : objectifs du mois des techniciens et classement (gérant). Chaque technicien ne voit que le sien. */
export function ObjectifsTechniciens() {
  const { dossiers, prestataires, objectifs = [] } = useAdmin()
  const [mois, setMois] = useState(moisIso(0))
  const [fiche, setFiche] = useState<string | null>(null)
  const valides = prestataires.filter((p) => p.statut === 'valide')
  const lignes = valides
    .map((p) => {
      const o = objectifs.find((x) => x.prestataire === p.id && x.mois === mois)
      const prog = progression(dossiers, p.id, mois.slice(0, 7))
      return { p, o, prog, ok: o ? atteint(o, prog) : false }
    })
    .sort((a, b) => b.prog.faites - a.prog.faites || (b.prog.note ?? 0) - (a.prog.note ?? 0) || a.prog.retours - b.prog.retours)

  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <Trophy size={18} aria-hidden="true" /> Objectifs et classement des techniciens
      </h2>
      <p className={styles.discret}>
        Fixez pour chaque technicien un nombre de missions, une note minimum et un nombre de retours sous garantie à ne pas dépasser.
        Chacun voit son objectif et sa progression dans son espace ; le classement reste ici.
      </p>
      <Liste label="Mois" value={mois} onChange={(e) => setMois(e.target.value)}>
        <option value={moisIso(0)}>{nomMois(moisIso(0))}</option>
        <option value={moisIso(1)}>{nomMois(moisIso(1))}</option>
        <option value={moisIso(-1)}>{nomMois(moisIso(-1))} (passé)</option>
      </Liste>
      <ol className={styles.relances}>
        {lignes.map(({ p, o, prog, ok }, i) => (
          <li key={p.id}>
            <div>
              <p className={styles.fort}>
                {i + 1}. {p.nom} {ok && <Badge ton="succes">Objectif atteint</Badge>}
              </p>
              <p className={styles.discret}>
                {prog.faites} mission{prog.faites > 1 ? 's' : ''}
                {o?.missions ? ` sur ${o.missions}` : ''} · note {prog.note !== undefined ? `${virgule(prog.note)}/5` : '—'}
                {o?.noteMin !== undefined && ` (min. ${virgule(o.noteMin)})`} · {prog.retours} retour{prog.retours > 1 ? 's' : ''}
                {o?.retoursMax !== undefined && ` (max. ${o.retoursMax})`}
                {!o && ' · pas d’objectif'}
              </p>
              {fiche === p.id && <FicheObjectif p={p} mois={mois} o={o} onFait={() => setFiche(null)} />}
            </div>
            {fiche !== p.id && (
              <Bouton variante="contour" onClick={() => setFiche(p.id)}>
                <Target size={14} aria-hidden="true" /> {o ? 'Modifier' : 'Fixer'}
              </Bouton>
            )}
          </li>
        ))}
      </ol>
      {lignes.length === 0 && <p className={styles.discret}>Aucun technicien validé pour le moment.</p>}
    </Carte>
  )
}

function FicheObjectif({ p, mois, o, onFait }: { p: Prestataire; mois: string; o?: Objectif; onFait: () => void }) {
  const essai = useEssai()
  const [missions, setMissions] = useState(o ? String(o.missions) : '')
  const [note, setNote] = useState(o?.noteMin !== undefined ? virgule(o.noteMin) : '')
  const [retours, setRetours] = useState(o?.retoursMax !== undefined ? String(o.retoursMax) : '')
  const nombre = (t: string) => (t.trim() === '' ? undefined : Number(t.replace(',', '.')))
  const valeurs = { missions: nombre(missions) ?? 0, noteMin: nombre(note), retoursMax: nombre(retours) }
  const vide = !valeurs.missions && valeurs.noteMin === undefined && valeurs.retoursMax === undefined
  const enregistrer = async () => {
    const ok = await essai(
      () => enregistrerObjectif(p.id, mois, valeurs),
      vide ? 'Objectif retiré' : 'Objectif enregistré',
      vide ? `${p.nom} n’a plus d’objectif pour ce mois.` : `${p.nom} le voit dans son espace.`,
    )
    if (ok) onFait()
  }
  return (
    <div className={styles.section}>
      <div className={styles.champs}>
        <Champ label="Missions à terminer" inputMode="numeric" value={missions} onChange={(e) => setMissions(e.target.value.replace(/\D/g, ''))} placeholder="12" />
        <Champ label="Note minimum (1 à 5)" inputMode="decimal" value={note} onChange={(e) => setNote(e.target.value.replace(/[^\d,.]/g, ''))} placeholder="4,5" />
        <Champ label="Retours sous garantie, au plus" inputMode="numeric" value={retours} onChange={(e) => setRetours(e.target.value.replace(/\D/g, ''))} placeholder="1" />
      </div>
      <p className={styles.discret}>Laissez tout vide pour retirer l’objectif.</p>
      <div className={styles.rangee}>
        <Bouton onClick={enregistrer}>{vide ? 'Retirer l’objectif' : 'Enregistrer'}</Bouton>
        <Bouton variante="contour" onClick={onFait}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}
