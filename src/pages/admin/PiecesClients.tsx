import { BellRing, Microscope, PackagePlus, Recycle, Stethoscope } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, Liste } from '../../components/ui'
import {
  ajouterAttente,
  deciderRecuperee,
  encaisserDiagnostic,
  lienWhatsappVers,
  majAttente,
  proposerRecuperee,
  useAdmin,
} from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import {
  diagnosticDu,
  nomFraisRefus,
  messageArrivee,
  moyensDiagnostic,
  nomOccasion,
  statutsRecuperee,
  type AttentePieceClient,
  type MoyenDiagnostic,
  type PieceRecuperee,
} from '../../donnees/diagnostic'
import { dateHeure, fcfa } from '../../donnees/format'
import { quantiteProposee } from '../../donnees/fournisseurs'
import { stockBas, type Piece } from '../../donnees/stock'
import { serveurActif } from '../../serveur'
import { useEssai } from './commun'

/* ---------- Frais de diagnostic (fiche du dossier) ---------- */

/** Migration 0032 : diagnostic dû après un devis refusé ; le gérant l'encaisse ou l'offre. */
export function DiagnosticAdmin({ d }: { d: DossierConsole }) {
  const { role } = useAdmin()
  const essai = useEssai()
  const du = diagnosticDu(d)
  const [moyen, setMoyen] = useState<MoyenDiagnostic | ''>(d.diagnostic?.moyen ?? '')
  if (!du && !d.diagnostic) return null
  const gerant = role !== 'secretaire'
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <Stethoscope size={16} aria-hidden="true" />
        {nomFraisRefus(d.lignes)} · {fcfa(du)} (devis refusé)
      </p>
      <p className={d.diagnostic ? styles.vert : styles.orange} role="status">
        {!d.diagnostic
          ? 'À encaisser quand le client récupère son appareil.'
          : d.diagnostic.moyen === 'offert'
            ? `Offerts par ${d.diagnostic.par ?? 'le gérant'} le ${dateHeure(d.diagnostic.le)}.`
            : `Encaissés · ${moyensDiagnostic[d.diagnostic.moyen]} · ${dateHeure(d.diagnostic.le)}${d.diagnostic.par ? ` · ${d.diagnostic.par}` : ''}`}
      </p>
      {gerant ? (
        <>
          <div className={styles.champs}>
            <Liste label="Frais de diagnostic" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenDiagnostic | '')}>
              <option value="">Pas encore encaissés</option>
              {(Object.keys(moyensDiagnostic) as MoyenDiagnostic[]).map((m) => (
                <option key={m} value={m}>
                  {m === 'offert' ? 'Offerts au client' : `Encaissés · ${moyensDiagnostic[m]}`}
                </option>
              ))}
            </Liste>
          </div>
          <div className={styles.rangee}>
            <Bouton
              variante="marine"
              disabled={moyen === (d.diagnostic?.moyen ?? '')}
              onClick={() => void essai(() => encaisserDiagnostic(d, moyen), 'Diagnostic enregistré', 'Le client voit le règlement sur son suivi.')}
            >
              Enregistrer
            </Bouton>
          </div>
        </>
      ) : (
        <p className={styles.discret}>Le gérant note l’encaissement.</p>
      )}
    </div>
  )
}

/* ---------- Pièces récupérées (fiche du dossier) ---------- */

/** Pièces encore bonnes notées sur cet appareil (technicien ou équipe) ; le gérant valide leur entrée en stock. */
export function RecupereesDossier({ d }: { d: DossierConsole }) {
  const { piecesRecuperees = [] } = useAdmin()
  const essai = useEssai()
  const liste = piecesRecuperees.filter((r) => r.code === d.code)
  const [ouvert, setOuvert] = useState(false)
  const [nom, setNom] = useState('')
  const [quantite, setQuantite] = useState('1')
  const [note, setNote] = useState('')
  if (!liste.length && d.statut === 'nouvelle') return null
  function envoyer() {
    void essai(
      () => proposerRecuperee(d, { nom, quantite: Number(quantite.replace(/\D/g, '')) || 0, note }),
      'Pièce notée',
      'Le gérant la valide avant son entrée en stock.',
    ).then((ok) => {
      if (!ok) return
      setNom('')
      setQuantite('1')
      setNote('')
      setOuvert(false)
    })
  }
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <Recycle size={16} aria-hidden="true" />
        Pièces récupérables ({liste.length})
      </p>
      {liste.length > 0 && (
        <ul className={styles.relances}>
          {liste.map((r) => (
            <li key={r.id}>
              <div>
                <p className={styles.fort}>
                  {r.quantite} × {r.nom}
                </p>
                <p className={styles.discret}>
                  Notée par {r.par} le {dateHeure(r.le)}
                  {r.note && ` · ${r.note}`}
                  {r.noteDecision && ` · gérant : ${r.noteDecision}`}
                </p>
              </div>
              <Badge ton={r.statut === 'acceptee' ? 'succes' : r.statut === 'refusee' ? 'neutre' : 'orange'}>{statutsRecuperee[r.statut]}</Badge>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <>
          <div className={styles.champs}>
            <Champ label="Pièce encore bonne" maxLength={80} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex : Barrette mémoire 8 Go" />
            <Champ label="Quantité" inputMode="numeric" value={quantite} onChange={(e) => setQuantite(e.target.value)} />
            <Champ label="Note (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Testée, fonctionne" />
          </div>
          <div className={styles.rangee}>
            <Bouton variante="marine" disabled={nom.trim().length < 2} onClick={envoyer}>
              Noter la pièce
            </Bouton>
            <Bouton variante="contour" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
          </div>
        </>
      ) : (
        <div className={styles.rangee}>
          <Bouton variante="contour" onClick={() => setOuvert(true)}>
            Noter une pièce récupérable
          </Bouton>
        </div>
      )}
    </div>
  )
}

/* ---------- Stock bas (tableau de bord, gérant seul) ---------- */

/** Migration 0032 : pièces sous leur seuil, regroupées par fournisseur, avec le bon de commande à préparer. */
export function StockBas({ compact = false }: { compact?: boolean }) {
  const { role, pieces = [], fournisseurs = [] } = useAdmin()
  const basses = pieces.filter(stockBas)
  if (role === 'secretaire' || (compact && !basses.length)) return null
  const actifs = fournisseurs.filter((f) => f.actif)
  const groupes = actifs.map((f) => ({ f, liste: basses.filter((p) => p.fournisseur === f.id) })).filter((g) => g.liste.length)
  const sans = basses.filter((p) => !actifs.some((f) => f.id === p.fournisseur))
  const ligne = (p: Piece) => `${p.nom} (${p.quantite === 0 ? 'épuisée' : `${p.quantite} restante${p.quantite > 1 ? 's' : ''}`}, seuil ${p.seuil}, commander ${quantiteProposee(p)})`
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <PackagePlus size={18} aria-hidden="true" /> Stock bas ({basses.length})
      </h2>
      {basses.length === 0 ? (
        <p className={styles.vert}>Toutes les pièces sont au-dessus de leur seuil d’alerte.</p>
      ) : (
        <ul className={styles.relances}>
          {groupes.map(({ f, liste }) => (
            <li key={f.id}>
              <div>
                <p className={styles.fort}>{f.nom}</p>
                <p className={styles.discret}>{liste.map(ligne).join(' · ')}</p>
              </div>
              <Bouton to={`/admin/fournisseurs?bon=${f.id}`}>Préparer le bon WhatsApp</Bouton>
            </li>
          ))}
          {sans.length > 0 && (
            <li>
              <div>
                <p className={styles.fort}>Sans fournisseur</p>
                <p className={styles.discret}>{sans.map(ligne).join(' · ')}</p>
              </div>
              <Bouton variante="contour" to="/admin/fournisseurs">
                Choisir un fournisseur
              </Bouton>
            </li>
          )}
        </ul>
      )}
    </Carte>
  )
}

/* ---------- Liste d'attente : clients à prévenir (tableau de bord, toute l'équipe) ---------- */

function BoutonPrevenir({ a }: { a: AttentePieceClient }) {
  const essai = useEssai()
  const notifier = useNotifier()
  const noter = () => void essai(() => majAttente(a, 'prevenu'), 'Client prévenu', `${a.nom || 'Le client'} sort de la liste d’attente.`)
  return serveurActif ? (
    <BoutonExterne href={lienWhatsappVers(a.telephone, messageArrivee(a))} onClick={noter}>
      Prévenir sur WhatsApp
    </BoutonExterne>
  ) : (
    <Bouton
      variante="succes"
      onClick={() => {
        notifier('Démonstration', `Numéro fictif ${a.telephone} : le message n’est pas envoyé.`, 'info')
        noter()
      }}
    >
      Prévenir sur WhatsApp
    </Bouton>
  )
}

/** Pièce arrivée : clients de la liste d'attente à prévenir. */
export function ClientsAPrevenir({ compact = false }: { compact?: boolean }) {
  const { attentesPieces = [] } = useAdmin()
  const aPrevenir = attentesPieces.filter((a) => a.disponibleLe && !a.prevenuLe)
  const enAttente = attentesPieces.filter((a) => !a.disponibleLe && !a.prevenuLe).length
  if (compact && !aPrevenir.length) return null
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <BellRing size={18} aria-hidden="true" /> Pièce arrivée : clients à prévenir ({aPrevenir.length})
      </h2>
      <p className={styles.discret}>
        {enAttente
          ? `${enAttente} autre${enAttente > 1 ? 's' : ''} client${enAttente > 1 ? 's' : ''} attend${enAttente > 1 ? 'ent' : ''} encore une pièce.`
          : 'Aucun autre client n’attend de pièce.'}
      </p>
      {aPrevenir.length > 0 && (
        <ul className={styles.relances}>
          {aPrevenir.map((a) => (
            <li key={a.id}>
              <div>
                <p className={styles.fort}>
                  {a.nom || 'Client'} · {a.telephone}
                </p>
                <p className={styles.discret}>
                  {a.pieceNom ?? 'Pièce du dossier'}
                  {a.code && (
                    <>
                      {' · '}
                      <Link to={`/admin/dossiers?dossier=${a.code}`}>{a.code}</Link>
                    </>
                  )}{' '}
                  · inscrit le {dateHeure(a.le)}
                  {a.note && ` · ${a.note}`}
                </p>
              </div>
              <div className={styles.boutonsLigne}>
                <BoutonPrevenir a={a} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  )
}

/** Fiche d'une pièce du stock : clients qui l'attendent et inscription d'un nouveau client. */
export function AttentesPiece({ p }: { p: Piece }) {
  const { attentesPieces = [] } = useAdmin()
  const essai = useEssai()
  const liste = attentesPieces.filter((a) => a.piece === p.id && !a.prevenuLe)
  const [ouvert, setOuvert] = useState(false)
  const [v, setV] = useState({ nom: '', telephone: '', dossier: '', note: '' })
  function inscrire() {
    void essai(() => ajouterAttente({ piece: p.id, ...v }), 'Client inscrit', `${v.nom.trim()} sera à prévenir dès que ${p.nom} est en stock.`).then((ok) => {
      if (!ok) return
      setV({ nom: '', telephone: '', dossier: '', note: '' })
      setOuvert(false)
    })
  }
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <BellRing size={18} aria-hidden="true" /> Liste d’attente ({liste.length})
      </h2>
      <p className={styles.discret}>Clients à prévenir sur WhatsApp dès que cette pièce revient en stock.</p>
      {liste.length > 0 && (
        <ul className={styles.relances}>
          {liste.map((a) => (
            <li key={a.id}>
              <div>
                <p className={styles.fort}>
                  {a.nom} · {a.telephone}
                </p>
                <p className={styles.discret}>
                  {a.disponibleLe ? 'Pièce arrivée : à prévenir' : `Inscrit le ${dateHeure(a.le)}`}
                  {a.code && ` · dossier ${a.code}`}
                  {a.note && ` · ${a.note}`}
                </p>
              </div>
              <div className={styles.boutonsLigne}>
                {a.disponibleLe && <BoutonPrevenir a={a} />}
                <Bouton
                  variante="contour"
                  onClick={() => void essai(() => majAttente(a, 'retirer'), 'Client retiré', 'Il n’est plus sur la liste d’attente.')}
                >
                  Retirer
                </Bouton>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ouvert ? (
        <>
          <div className={styles.champs}>
            <Champ label="Nom du client" maxLength={80} value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} />
            <Champ
              label="Numéro WhatsApp"
              inputMode="tel"
              value={v.telephone}
              onChange={(e) => setV({ ...v, telephone: e.target.value })}
              placeholder={v.dossier ? 'Celui du dossier si vide' : '77 123 45 67'}
            />
            <Champ label="Dossier (facultatif)" maxLength={20} value={v.dossier} onChange={(e) => setV({ ...v, dossier: e.target.value })} placeholder="HH-2026-0042" />
            <Champ label="Note (facultatif)" maxLength={200} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} />
          </div>
          <div className={styles.rangee}>
            <Bouton variante="marine" disabled={v.nom.trim().length < 2} onClick={inscrire}>
              Inscrire le client
            </Bouton>
            <Bouton variante="contour" onClick={() => setOuvert(false)}>
              Annuler
            </Bouton>
          </div>
        </>
      ) : (
        <div className={styles.rangee}>
          <Bouton variante="contour" onClick={() => setOuvert(true)}>
            Inscrire un client
          </Bouton>
        </div>
      )}
    </Carte>
  )
}

/* ---------- Pièces récupérées à valider (page Stock) ---------- */

function DecisionRecuperee({ r, pieces }: { r: PieceRecuperee; pieces: Piece[] }) {
  const essai = useEssai()
  const occasion = pieces.find((p) => p.nom.toLowerCase() === nomOccasion(r.nom).toLowerCase())
  const [cible, setCible] = useState(occasion?.id ?? '')
  const [prix, setPrix] = useState(occasion ? String(occasion.prixVente) : '')
  const [categorie, setCategorie] = useState('')
  const [note, setNote] = useState('')
  const valider = (accepte: boolean) =>
    void essai(
      () => deciderRecuperee(r, accepte, cible ? { piece: cible, note } : { prixVente: Number(prix.replace(/\D/g, '')) || 0, categorie, note }),
      accepte ? 'Pièce entrée en stock' : 'Pièce refusée',
      accepte ? `${r.quantite} × ${cible ? pieces.find((p) => p.id === cible)?.nom : nomOccasion(r.nom)} ajoutée${r.quantite > 1 ? 's' : ''} au stock.` : 'Le technicien voit la décision.',
    )
  return (
    <li>
      <div>
        <p className={styles.fort}>
          {r.quantite} × {r.nom}
        </p>
        <p className={styles.discret}>
          <Link to={`/admin/dossiers?dossier=${r.code}`}>{r.code}</Link>
          {r.appareil && ` · ${r.appareil}`} · notée par {r.par} le {dateHeure(r.le)}
          {r.note && ` · ${r.note}`}
        </p>
        <div className={styles.champs}>
          <Liste label="Entrer dans le stock" value={cible} onChange={(e) => setCible(e.target.value)}>
            <option value="">Nouvelle pièce « {nomOccasion(r.nom)} »</option>
            {pieces
              .filter((p) => p.actif || p.id === occasion?.id)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  Ajouter à : {p.nom} ({p.quantite})
                </option>
              ))}
          </Liste>
          {!cible && (
            <>
              <Champ label="Prix de vente conseillé (FCFA)" inputMode="numeric" value={prix} onChange={(e) => setPrix(e.target.value)} placeholder="Ex : 8000" />
              <Champ label="Catégorie (facultatif)" maxLength={60} value={categorie} onChange={(e) => setCategorie(e.target.value)} placeholder="Occasion" />
            </>
          )}
          <Champ label="Note (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className={styles.rangee}>
          <Bouton variante="succes" onClick={() => valider(true)}>
            Valider l’entrée en stock
          </Bouton>
          <Bouton variante="contour" onClick={() => valider(false)}>
            Refuser
          </Bouton>
        </div>
      </div>
    </li>
  )
}

/** Migration 0032 : le technicien propose, le gérant valide (pièce « occasion », prix d'achat 0). */
export function RecupereesAValider() {
  const { role, piecesRecuperees = [], pieces = [] } = useAdmin()
  const aValider = piecesRecuperees.filter((r) => r.statut === 'proposee')
  const decidees = piecesRecuperees.filter((r) => r.statut !== 'proposee').slice(0, 5)
  if (!aValider.length && !decidees.length) return null
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <Microscope size={18} aria-hidden="true" /> Pièces récupérées à valider ({aValider.length})
      </h2>
      <p className={styles.discret}>
        Pièces encore bonnes sur des appareils non réparables ou abandonnés. Elles entrent en stock comme pièces d’occasion, avec un prix
        d’achat de 0.
      </p>
      {aValider.length > 0 &&
        (role === 'secretaire' ? (
          <ul className={styles.relances}>
            {aValider.map((r) => (
              <li key={r.id}>
                <div>
                  <p className={styles.fort}>
                    {r.quantite} × {r.nom}
                  </p>
                  <p className={styles.discret}>
                    {r.code} · notée par {r.par} · le gérant valide l’entrée en stock
                  </p>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <ul className={styles.relances}>
            {aValider.map((r) => (
              <DecisionRecuperee key={r.id} r={r} pieces={pieces} />
            ))}
          </ul>
        ))}
      {decidees.length > 0 && (
        <>
          <p className={styles.etiquette}>Dernières décisions</p>
          <ul className={styles.relances}>
            {decidees.map((r) => (
              <li key={r.id}>
                <div>
                  <p className={styles.fort}>
                    {r.quantite} × {r.nom}
                  </p>
                  <p className={styles.discret}>
                    {r.code} · {statutsRecuperee[r.statut].toLowerCase()}
                    {r.decidePar && ` par ${r.decidePar}`}
                    {r.decideLe && ` le ${dateHeure(r.decideLe)}`}
                    {r.noteDecision && ` · ${r.noteDecision}`}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </Carte>
  )
}
