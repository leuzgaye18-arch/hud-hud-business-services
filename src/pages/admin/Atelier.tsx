import { ClipboardList, HandCoins, MessageSquareText, PackageSearch, Printer, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Champ, Liste, Zone } from '../../components/ui'
import {
  acompteDemande,
  attentePiece,
  ecrireNote,
  enregistrerAcompte,
  remplirDepot,
  supprimerNote,
  useAdmin,
} from '../../donnees/administration'
import { accessoiresCourants, rolesNote, SEUIL_ACOMPTE, TAUX_ACOMPTE, type NoteDossier } from '../../donnees/atelier'
import { aLAtelier, moyensFrais, type DossierConsole, type MoyenFrais } from '../../donnees/console'
import { dateHeure, fcfa } from '../../donnees/format'
import { useEssai } from './commun'

/** Migration 0030 : acompte de 30 % sur les devis de 50 000 FCFA ou plus, noté par le gérant. */
export function AcompteAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { role, clientsMensuels = [] } = useAdmin()
  const gerant = role !== 'secretaire'
  const du = acompteDemande(d, clientsMensuels)
  const [moyen, setMoyen] = useState<MoyenFrais | ''>(d.acompte?.moyen ?? '')
  if (!d.acompte && (!du || d.paiement || d.statut === 'annulee')) return null
  const aRembourser = d.statut === 'annulee' && d.acompte
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <HandCoins size={16} aria-hidden="true" />
        Acompte ({TAUX_ACOMPTE} % des devis de {fcfa(SEUIL_ACOMPTE)} ou plus)
      </p>
      <p className={d.acompte ? (aRembourser ? styles.orange : styles.vert) : styles.orange} role="status">
        {d.acompte
          ? `${aRembourser ? 'À rembourser au client (dossier annulé)' : 'Acompte reçu'} · ${fcfa(d.acompte.montant)} · ${moyensFrais[d.acompte.moyen]} · ${dateHeure(d.acompte.le)}`
          : `Acompte demandé : ${fcfa(du)}. La réparation ne commence qu’après sa réception.`}
      </p>
      {d.acompte && d.tarif && !d.paiement && d.statut !== 'annulee' && (
        <p className={styles.discret}>Il restera {fcfa(Math.max(0, d.tarif - d.acompte.montant))} à payer à la fin, avant remises éventuelles.</p>
      )}
      {!gerant ? (
        !d.acompte && <p className={styles.discret}>Le gérant note l’acompte quand le client l’a payé.</p>
      ) : (
        !d.paiement && (
          <>
            <div className={styles.champs}>
              <Liste label="Acompte" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais | '')}>
                <option value="">{d.acompte ? (aRembourser ? 'Remboursé au client' : 'Annuler l’acompte') : 'Pas encore reçu'}</option>
                {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
                  <option key={m} value={m}>
                    Reçu · {moyensFrais[m]}
                  </option>
                ))}
              </Liste>
            </div>
            <div className={styles.rangee}>
              <Bouton
                variante="marine"
                disabled={moyen === (d.acompte?.moyen ?? '')}
                onClick={() =>
                  void essai(
                    () => enregistrerAcompte(d, moyen),
                    'Acompte enregistré',
                    moyen ? 'Le client le voit dans son suivi ; la réparation peut commencer.' : aRembourser ? 'Remboursement noté.' : 'Acompte retiré.',
                  )
                }
              >
                Enregistrer l’acompte
              </Bouton>
            </div>
          </>
        )
      )}
    </div>
  )
}

/** Migration 0030 : fiche de dépôt (état de l'appareil, accessoires laissés), à imprimer avec l'étiquette QR. */
export function DepotAdmin({ d }: { d: DossierConsole }) {
  const [edition, setEdition] = useState(false)
  if (!aLAtelier(d) || (d.statut === 'annulee' && !d.depot)) return null
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <ClipboardList size={16} aria-hidden="true" />
        Fiche de dépôt à l’atelier
      </p>
      {d.depot && !edition ? (
        <>
          <p className={styles.fort}>{d.depot.etat}</p>
          <p className={styles.petit}>
            Accessoires laissés : {d.depot.accessoires.length ? d.depot.accessoires.join(', ') : 'aucun'}
            {d.depot.remarques && ` · Remarques internes : ${d.depot.remarques}`}
          </p>
          <p className={styles.discret}>
            Remplie le {dateHeure(d.depot.le)}
            {d.depot.par && ` par ${d.depot.par}`}
          </p>
          <div className={styles.rangee}>
            <Bouton variante="marine" to={`/admin/depot/${d.code}`}>
              <Printer size={14} aria-hidden="true" />
              Imprimer la fiche et l’étiquette
            </Bouton>
            {!d.restitue && d.statut !== 'annulee' && (
              <Bouton variante="contour" onClick={() => setEdition(true)}>
                Modifier
              </Bouton>
            )}
          </div>
        </>
      ) : d.restitue || d.statut === 'annulee' ? (
        <p className={styles.discret}>Pas de fiche de dépôt pour ce dossier.</p>
      ) : (
        <FormulaireDepot d={d} fermer={() => setEdition(false)} />
      )}
    </div>
  )
}

function FormulaireDepot({ d, fermer }: { d: DossierConsole; fermer: () => void }) {
  const essai = useEssai()
  const [etat, setEtat] = useState(d.depot?.etat ?? '')
  const [choisis, setChoisis] = useState<string[]>(d.depot?.accessoires.filter((a) => accessoiresCourants.includes(a)) ?? [])
  const [autres, setAutres] = useState(d.depot?.accessoires.filter((a) => !accessoiresCourants.includes(a)).join(', ') ?? '')
  const [remarques, setRemarques] = useState(d.depot?.remarques ?? '')
  const [erreur, setErreur] = useState('')
  const basculer = (a: string) => setChoisis((l) => (l.includes(a) ? l.filter((x) => x !== a) : [...l, a]))

  async function enregistrer(e: FormEvent) {
    e.preventDefault()
    if (etat.trim().length < 2) return setErreur('Décrivez l’état de l’appareil à son arrivée.')
    const accessoires = [...choisis, ...autres.split(',').map((a) => a.trim()).filter(Boolean)]
    if (await essai(() => remplirDepot(d, { etat, accessoires, remarques }), 'Fiche de dépôt enregistrée', 'Imprimez-la avec l’étiquette à coller sur l’appareil.'))
      fermer()
  }

  return (
    <form className={styles.envoi} onSubmit={enregistrer} noValidate>
      <Zone
        label="État de l’appareil à son arrivée"
        rows={2}
        maxLength={300}
        value={etat}
        erreur={erreur}
        placeholder="Ex : écran fissuré en haut à droite, coque rayée, s’allume"
        onChange={(e) => {
          setEtat(e.target.value)
          setErreur('')
        }}
      />
      <p className={styles.etiquette}>Accessoires laissés par le client</p>
      <div className={styles.puces} role="group" aria-label="Accessoires laissés">
        {accessoiresCourants.map((a) => (
          <button key={a} type="button" aria-pressed={choisis.includes(a)} onClick={() => basculer(a)}>
            {a}
          </button>
        ))}
      </div>
      <Champ label="Autres accessoires (séparés par des virgules)" maxLength={300} value={autres} onChange={(e) => setAutres(e.target.value)} placeholder="Ex : stylet, coque bleue" />
      <Zone
        label="Remarques internes (non imprimées pour le client)"
        rows={2}
        maxLength={500}
        value={remarques}
        onChange={(e) => setRemarques(e.target.value)}
        placeholder="Ex : sauvegarde des photos demandée"
      />
      <div className={styles.rangee}>
        <Bouton type="submit" variante="succes">
          Enregistrer la fiche
        </Bouton>
        {d.depot && (
          <Bouton variante="contour" onClick={fermer}>
            Annuler
          </Bouton>
        )}
      </div>
    </form>
  )
}

/** Migration 0030 : dossier en attente d'une pièce commandée (bon de commande du fournisseur, pour le gérant). */
export function AttentePieceAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { role, commandesFournisseurs = [], fournisseurs = [] } = useAdmin()
  const gerant = role !== 'secretaire'
  const [ouvert, setOuvert] = useState(false)
  const [note, setNote] = useState(d.attentePiece?.note ?? '')
  const [commande, setCommande] = useState(d.attentePiece?.commande ?? '')
  const a = d.attentePiece
  if (!a && (d.statut === 'terminee' || d.statut === 'annulee' || d.statut === 'nouvelle')) return null
  const bon = commandesFournisseurs.find((c) => c.id === a?.commande)
  const ouvertes = commandesFournisseurs.filter((c) => c.statut === 'envoyee' || c.id === a?.commande)
  const nomFournisseur = (id: string) => fournisseurs.find((f) => f.id === id)?.nom ?? 'Fournisseur'

  async function valider(e: FormEvent) {
    e.preventDefault()
    if (
      await essai(
        () => attentePiece(d, 'attendre', { note, commande: gerant ? commande || undefined : undefined }),
        'Attente de pièce enregistrée',
        a ? 'La fiche du dossier est à jour.' : 'Le client voit dans son suivi qu’une pièce est commandée.',
      )
    )
      setOuvert(false)
  }

  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <PackageSearch size={16} aria-hidden="true" />
        Attente de pièce
      </p>
      {a && (
        <p className={a.arrivee ? styles.vert : styles.orange} role="status">
          {a.arrivee
            ? `Pièce arrivée le ${dateHeure(a.arrivee)} : prévenez le client, puis terminez l’attente.`
            : `En attente depuis le ${dateHeure(a.depuis)}${a.note ? ` · ${a.note}` : ''}`}
          {bon && ` · Bon ${bon.numero} (${nomFournisseur(bon.fournisseur)}, ${bon.statut === 'recue' ? 'reçu' : 'envoyé'})`}
        </p>
      )}
      {!a && !ouvert && <p className={styles.discret}>Une pièce manque ? Le dossier n’est alors pas compté comme bloqué, et le client est informé.</p>}
      {ouvert ? (
        <form className={styles.envoi} onSubmit={valider} noValidate>
          <Champ label="Pièce attendue (note interne)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : écran 15,6 pouces commandé" />
          {gerant && (
            <Liste label="Bon de commande du fournisseur (facultatif)" value={commande} onChange={(e) => setCommande(e.target.value)}>
              <option value="">Aucun bon relié</option>
              {ouvertes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.numero} · {nomFournisseur(c.fournisseur)}
                </option>
              ))}
            </Liste>
          )}
          <div className={styles.rangee}>
            <Bouton type="submit" variante="marine">
              {a ? 'Enregistrer' : 'Mettre en attente de pièce'}
            </Bouton>
            <Bouton variante="contour" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
          </div>
        </form>
      ) : (
        <div className={styles.rangee}>
          {(!a || !a.arrivee) && d.statut !== 'terminee' && d.statut !== 'annulee' && (
            <Bouton variante="contour" onClick={() => setOuvert(true)}>
              {a ? 'Modifier' : 'Mettre en attente de pièce'}
            </Bouton>
          )}
          {a && !a.arrivee && (
            <Bouton variante="succes" onClick={() => void essai(() => attentePiece(d, 'arrivee'), 'Pièce arrivée', 'Le client voit que la réparation reprend.')}>
              Pièce arrivée
            </Bouton>
          )}
          {a && (
            <Bouton variante="contour" onClick={() => void essai(() => attentePiece(d, 'fin'), 'Attente terminée', 'Le dossier reprend son cours normal.')}>
              Terminer l’attente
            </Bouton>
          )}
        </div>
      )}
    </div>
  )
}

/** Migration 0030 : notes internes du dossier, partagées avec le technicien de la mission. Jamais montrées au client. */
export function NotesDossier({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { notes = [], role } = useAdmin()
  const [texte, setTexte] = useState('')
  const [erreur, setErreur] = useState('')
  const siennes = notes.filter((n) => n.code === d.code)

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (texte.trim().length < 2) return setErreur('Écrivez la note.')
    if (await essai(() => ecrireNote(d.code, texte), 'Note ajoutée', 'Visible par l’équipe et par le technicien de la mission.')) setTexte('')
  }

  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <MessageSquareText size={16} aria-hidden="true" />
        Notes internes ({siennes.length})
      </p>
      <p className={styles.discret}>Visibles par le gérant, la secrétaire et le technicien de la mission. Jamais par le client.</p>
      {siennes.length > 0 && (
        <div className={styles.fil}>
          {siennes.map((n) => (
            <BulleNote key={n.id} n={n} retirable={role !== 'secretaire' || Boolean(n.moi)} retirer={() => void essai(() => supprimerNote(n), 'Note retirée', 'Elle n’apparaît plus dans le dossier.')} />
          ))}
        </div>
      )}
      <form className={styles.envoi} onSubmit={envoyer} noValidate>
        <Zone
          label="Nouvelle note"
          rows={2}
          maxLength={1000}
          value={texte}
          erreur={erreur}
          placeholder="Ex : client joignable après 18 h"
          onChange={(e) => {
            setTexte(e.target.value)
            setErreur('')
          }}
        />
        <Bouton type="submit" variante="marine">
          Ajouter la note
        </Bouton>
      </form>
    </div>
  )
}

export function BulleNote({ n, retirable, retirer }: { n: NoteDossier; retirable?: boolean; retirer?: () => void }) {
  return (
    <div className={`${styles.bulle} ${n.moi ? styles.moi : ''}`}>
      <small>
        {n.auteur} · {rolesNote[n.role]} · {dateHeure(n.le)}
      </small>
      <span className={styles.texteLignes}>{n.texte}</span>
      {retirable && retirer && (
        <button type="button" className={styles.lienBouton} onClick={retirer} aria-label={`Retirer la note de ${n.auteur}`}>
          <Trash2 size={12} aria-hidden="true" /> Retirer
        </button>
      )}
    </div>
  )
}
