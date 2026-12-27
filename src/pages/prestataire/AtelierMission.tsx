import { ClipboardList, HandCoins, MessageSquareText, PackageSearch } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Zone } from '../../components/ui'
import { ecrire, etatConsole, type DossierConsole } from '../../donnees/console'
import { dateHeure } from '../../donnees/format'
import { noteMission } from '../../donnees/espacePrestataire'
import { BulleNote } from '../admin/Atelier'
import { useMoi } from './moi'

/**
 * Migration 0030 : ce que le technicien doit savoir sur l'appareil (fiche de dépôt, pièce attendue, acompte),
 * et les notes internes du dossier, partagées avec l'équipe. Le client ne les voit jamais.
 */
export function AtelierMission({ d }: { d: DossierConsole }) {
  const { reel, moi } = useMoi()
  const notifier = useNotifier()
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const notes = d.notes ?? []

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    const t = texte.trim()
    if (t.length < 2 || t.length > 1000) return setErreur('Écrivez une note de 2 à 1 000 caractères.')
    setEnvoi(true)
    let probleme = ''
    if (reel) probleme = await noteMission(d.code, t)
    else
      ecrire({
        notes: [...(etatConsole().notes ?? []), { id: `n${Date.now()}`, code: d.code, auteur: moi.nom, role: 'technicien', texte: t, le: new Date().toISOString() }],
      })
    setEnvoi(false)
    if (probleme) return notifier('Note non envoyée', probleme, 'erreur')
    setTexte('')
    notifier('Note ajoutée', 'L’équipe la voit dans le dossier.', 'succes')
  }

  return (
    <Carte titre="Infos de l’atelier et notes">
      {/* Migration 0031 : devis à plusieurs choix. */}
      {d.optionsEnAttente && (
        <p className={styles.orange} role="status">
          Le client n’a pas encore choisi parmi les options du devis : faites le diagnostic, mais ne commencez pas la réparation.
        </p>
      )}
      {d.optionChoisie && <p className={styles.vert}>Option choisie par le client : {d.optionChoisie}</p>}
      {d.acompteAttendu && (
        <p className={`${styles.orange} ${styles.avecIcone}`} role="status">
          <HandCoins size={16} aria-hidden="true" />
          Acompte du client pas encore reçu : faites le diagnostic, mais ne commencez pas la réparation.
        </p>
      )}
      {d.attentePiece && (
        <p className={`${d.attentePiece.arrivee ? styles.vert : styles.orange} ${styles.avecIcone}`}>
          <PackageSearch size={16} aria-hidden="true" />
          {d.attentePiece.arrivee
            ? `Pièce arrivée le ${dateHeure(d.attentePiece.arrivee)} : la réparation peut reprendre.`
            : `En attente de pièce depuis le ${dateHeure(d.attentePiece.depuis)}`}
          {d.attentePiece.note && ` · ${d.attentePiece.note}`}
        </p>
      )}
      {d.depot && (
        <div className={styles.cadre}>
          <p className={`${styles.etiquette} ${styles.avecIcone}`}>
            <ClipboardList size={14} aria-hidden="true" /> Fiche de dépôt ({dateHeure(d.depot.le)})
          </p>
          <p>{d.depot.etat}</p>
          <p className={styles.petit}>Accessoires laissés : {d.depot.accessoires.length ? d.depot.accessoires.join(', ') : 'aucun'}</p>
          {d.depot.remarques && <p className={styles.petit}>Remarques : {d.depot.remarques}</p>}
        </div>
      )}
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <MessageSquareText size={14} aria-hidden="true" /> Notes internes ({notes.length})
      </p>
      {notes.length > 0 && (
        <div className={styles.fil}>
          {notes.map((n) => (
            <BulleNote key={n.id} n={n} />
          ))}
        </div>
      )}
      <form className={styles.envoi} onSubmit={envoyer} noValidate>
        <Zone
          label="Ajouter une note pour l’équipe"
          rows={2}
          maxLength={1000}
          value={texte}
          erreur={erreur}
          placeholder="Ex : la carte mère est oxydée, prévoir un devis complémentaire"
          onChange={(e) => {
            setTexte(e.target.value)
            setErreur('')
          }}
        />
        <Bouton type="submit" variante="marine" disabled={envoi}>
          Ajouter la note
        </Bouton>
      </form>
    </Carte>
  )
}
