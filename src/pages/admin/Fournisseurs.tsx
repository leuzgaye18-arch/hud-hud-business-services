import { Ban, PackageCheck, PackagePlus, Pencil, Plus, Trash2, Truck } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Case, Champ, EtatVide, Zone } from '../../components/ui'
import {
  annulerCommande,
  creerCommandeFournisseur,
  enregistrerFournisseur,
  lienWhatsappVers,
  recevoirCommande,
  supprimerFournisseur,
  texteCommande,
  useAdmin,
  type ValeursFournisseur,
} from '../../donnees/administration'
import { dateFr, jourIso } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import { quantiteProposee, statutsCommandeF, type CommandeFournisseur, type Fournisseur } from '../../donnees/fournisseurs'
import { stockBas, type Piece } from '../../donnees/stock'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin, useEssai } from './commun'

const entier = (t: string, max = 10_000) => Math.min(max, Number(t.replace(/\D/g, '')) || 0)

/** Migration 0027 : fournisseurs de pièces, bons de commande envoyés par WhatsApp et réception dans le stock (gérant). */
export function Fournisseurs() {
  const { fournisseurs = [], commandesFournisseurs = [], pieces = [] } = useAdmin()
  const [fiche, setFiche] = useState<Fournisseur | 'nouveau' | null>(null)
  // Migration 0032 : « Préparer le bon WhatsApp » depuis l'alerte de stock bas du tableau de bord.
  const [params] = useSearchParams()
  const [bon, setBon] = useState<string | null>(params.get('bon'))
  const fournisseurBon = fournisseurs.find((f) => f.id === bon && f.actif)
  const actifs = fournisseurs.filter((f) => f.actif)
  const mois = jourIso().slice(0, 7)
  const enAttente = commandesFournisseurs.filter((c) => c.statut === 'envoyee')
  const achatsMois = commandesFournisseurs.filter((c) => c.statut === 'recue' && c.recueLe?.slice(0, 7) === mois).reduce((s, c) => s + c.total, 0)
  const basses = pieces.filter(stockBas)
  const sansFournisseur = basses.filter((p) => !actifs.some((f) => f.id === p.fournisseur))
  const nomDe = (id: string) => fournisseurs.find((f) => f.id === id)?.nom ?? 'Fournisseur retiré'

  return (
    <PageConsole>
      <EnTeteAdmin>Fournisseurs</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Fournisseurs actifs
          <b>{actifs.length}</b>
        </p>
        <p className={styles.stat} data-ton={enAttente.length ? 'orange' : undefined}>
          Commandes en attente
          <b>{enAttente.length}</b>
        </p>
        <p className={styles.stat}>
          Achats reçus ce mois
          <b>{fcfa(achatsMois)}</b>
        </p>
      </div>

      <Carte>
        <h2 className={`${styles.fort} ${styles.avecIcone}`}>
          <PackagePlus size={18} aria-hidden="true" />
          Pièces à racheter ({basses.length})
        </h2>
        {basses.length === 0 ? (
          <p className={styles.discret}>Aucune pièce sous son seuil : le stock est suffisant.</p>
        ) : (
          <ul className={styles.relances}>
            {actifs
              .filter((f) => basses.some((p) => p.fournisseur === f.id))
              .map((f) => (
                <li key={f.id}>
                  <div>
                    <p className={styles.fort}>{f.nom}</p>
                    <p className={styles.discret}>
                      {basses
                        .filter((p) => p.fournisseur === f.id)
                        .map((p) => `${p.nom} (${p.quantite} en stock)`)
                        .join(', ')}
                    </p>
                  </div>
                  <Bouton onClick={() => setBon(f.id)}>Préparer le bon</Bouton>
                </li>
              ))}
            {sansFournisseur.length > 0 && (
              <li>
                <div>
                  <p className={styles.fort}>Sans fournisseur</p>
                  <p className={styles.discret}>
                    {sansFournisseur.map((p) => p.nom).join(', ')} · cochez ces pièces dans la fiche d’un fournisseur.
                  </p>
                </div>
              </li>
            )}
          </ul>
        )}
        {fournisseurBon && (
          <BonCommande
            key={fournisseurBon.id}
            f={fournisseurBon}
            pieces={pieces}
            onFait={() => setBon(null)}
          />
        )}
      </Carte>

      <Carte>
        <div className={styles.entre}>
          <p className={styles.discret}>
            Notez vos fournisseurs et les pièces qu’ils vous vendent. Le bon de commande part par WhatsApp ; à la livraison, la
            réception met le stock et le prix d’achat à jour et note la dépense « Achats ».
          </p>
          <Bouton onClick={() => setFiche('nouveau')}>
            <Plus size={14} aria-hidden="true" /> Nouveau fournisseur
          </Bouton>
        </div>
        {fiche && (
          <FicheFournisseur
            key={fiche === 'nouveau' ? 'n' : fiche.id}
            f={fiche === 'nouveau' ? undefined : fiche}
            pieces={pieces}
            onFait={() => setFiche(null)}
          />
        )}
        {fournisseurs.length === 0 ? (
          <EtatVide icone={Truck} titre="Aucun fournisseur">
            Ajoutez le premier avec « Nouveau fournisseur ».
          </EtatVide>
        ) : (
          <ul className={styles.relances}>
            {fournisseurs.map((f) => {
              const siennes = pieces.filter((p) => p.fournisseur === f.id)
              return (
                <li key={f.id}>
                  <div>
                    <p className={styles.fort}>
                      {f.nom} {!f.actif && <Badge ton="neutre">Retiré</Badge>}
                    </p>
                    <p className={styles.discret}>
                      {f.whatsapp || 'Pas de WhatsApp'} · {siennes.length ? siennes.map((p) => p.nom).join(', ') : 'aucune pièce associée'}
                    </p>
                    {f.note && <p className={styles.discret}>{f.note}</p>}
                  </div>
                  <div className={styles.enLigne}>
                    {f.actif && (
                      <Bouton variante="contour" onClick={() => setBon(f.id)}>
                        Nouveau bon
                      </Bouton>
                    )}
                    <Bouton variante="contour" taille="petit" aria-label={`Modifier ${f.nom}`} onClick={() => setFiche(f)}>
                      <Pencil size={14} aria-hidden="true" />
                    </Bouton>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Carte>

      <Carte>
        <h2 className={`${styles.fort} ${styles.avecIcone}`}>
          <Truck size={18} aria-hidden="true" />
          Bons de commande
        </h2>
        {commandesFournisseurs.length === 0 ? (
          <p className={styles.discret}>Aucun bon de commande pour le moment.</p>
        ) : (
          <ul className={styles.relances}>
            {commandesFournisseurs.map((c) => (
              <LigneCommande key={c.id} c={c} f={fournisseurs.find((f) => f.id === c.fournisseur)} nom={nomDe(c.fournisseur)} />
            ))}
          </ul>
        )}
      </Carte>
    </PageConsole>
  )
}

function FicheFournisseur({ f, pieces, onFait }: { f?: Fournisseur; pieces: Piece[]; onFait: () => void }) {
  const essai = useEssai()
  const [v, setV] = useState<ValeursFournisseur>({
    nom: f?.nom ?? '',
    whatsapp: f?.whatsapp ?? '',
    note: f?.note ?? '',
    actif: f?.actif ?? true,
    pieces: f ? pieces.filter((p) => p.fournisseur === f.id).map((p) => p.id) : [],
  })
  const cocher = (id: string, oui: boolean) => setV({ ...v, pieces: oui ? [...v.pieces, id] : v.pieces.filter((x) => x !== id) })

  return (
    <div className={styles.section}>
      <p className={styles.etiquette}>{f ? `Modifier ${f.nom}` : 'Nouveau fournisseur'}</p>
      <div className={styles.champs}>
        <Champ label="Nom" maxLength={80} value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} placeholder="Sandaga Pièces Mobiles" />
        <Champ
          label="WhatsApp (facultatif)"
          inputMode="tel"
          value={v.whatsapp}
          onChange={(e) => setV({ ...v, whatsapp: e.target.value })}
          placeholder="+221 77 000 00 00"
        />
      </div>
      <Zone label="Note (facultatif)" maxLength={300} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Délais, conditions, contact…" />
      <fieldset className={styles.cases}>
        <legend className={styles.etiquette}>Pièces fournies</legend>
        {pieces
          .filter((p) => p.actif)
          .map((p) => (
            <Case key={p.id} checked={v.pieces.includes(p.id)} onChange={(e) => cocher(p.id, e.target.checked)}>
              {p.nom}
              {p.fournisseur && p.fournisseur !== f?.id ? ' (chez un autre fournisseur)' : ''}
            </Case>
          ))}
      </fieldset>
      {f && (
        <Case checked={v.actif} onChange={(e) => setV({ ...v, actif: e.target.checked })}>
          Fournisseur actif
        </Case>
      )}
      <div className={styles.rangee}>
        <Bouton
          variante="marine"
          disabled={v.nom.trim().length < 2}
          onClick={() => void essai(() => enregistrerFournisseur(f?.id ?? null, v), f ? 'Fournisseur modifié' : 'Fournisseur ajouté', v.nom.trim()).then((ok) => ok && onFait())}
        >
          {f ? 'Enregistrer' : 'Ajouter le fournisseur'}
        </Bouton>
        {f && (
          <Bouton variante="contour" onClick={() => void essai(() => supprimerFournisseur(f), 'Fournisseur retiré', f.nom).then((ok) => ok && onFait())}>
            <Trash2 size={14} aria-hidden="true" /> Supprimer
          </Bouton>
        )}
        <Bouton variante="contour" onClick={onFait}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}

/** Bon proposé : les pièces sous leur seuil (quantité pour revenir au double du seuil), modifiable. */
function BonCommande({ f, pieces, onFait }: { f: Fournisseur; pieces: Piece[]; onFait: () => void }) {
  const notifier = useNotifier()
  const [envoi, setEnvoi] = useState(false)
  const siennes = pieces.filter((p) => p.actif && p.fournisseur === f.id)
  const liste = siennes.length ? siennes : pieces.filter((p) => p.actif)
  const [quantites, setQuantites] = useState<Record<string, number>>(() =>
    Object.fromEntries(liste.map((p) => [p.id, stockBas(p) ? quantiteProposee(p) : 0])),
  )
  const [note, setNote] = useState('')
  const lignes = liste.filter((p) => quantites[p.id] > 0).map((p) => ({ piece: p.id, quantite: quantites[p.id] }))

  async function preparer() {
    setEnvoi(true)
    const { erreur, numero } = await creerCommandeFournisseur(f, lignes, note)
    setEnvoi(false)
    if (erreur) return notifier('Bon non enregistré', erreur, 'erreur')
    notifier('Bon de commande prêt', `${numero} : envoyez-le maintenant avec le bouton WhatsApp.`)
    onFait()
  }

  return (
    <div className={styles.section}>
      <p className={styles.etiquette}>Bon de commande · {f.nom}</p>
      <ul className={styles.relances}>
        {liste.map((p) => (
          <li key={p.id}>
            <div>
              <p className={styles.fort}>{p.nom}</p>
              <p className={styles.discret}>
                {p.quantite} en stock · seuil {p.seuil} · dernier prix {fcfa(p.prixAchat)}
              </p>
            </div>
            <div className={styles.quantite}>
            <Champ
              label={`Quantité à commander : ${p.nom}`}
              masquerLabel
              inputMode="numeric"
              value={quantites[p.id] ? String(quantites[p.id]) : ''}
              placeholder="0"
              onChange={(e) => setQuantites({ ...quantites, [p.id]: entier(e.target.value) })}
            />
            </div>
          </li>
        ))}
      </ul>
      <Zone label="Message pour le fournisseur (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Livraison à l’atelier avant jeudi si possible." />
      <div className={styles.rangee}>
        <Bouton variante="marine" disabled={!lignes.length || envoi} onClick={() => void preparer()}>
          Préparer le bon ({lignes.length} pièce{lignes.length > 1 ? 's' : ''})
        </Bouton>
        <Bouton variante="contour" onClick={onFait}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}

function LigneCommande({ c, f, nom }: { c: CommandeFournisseur; f?: Fournisseur; nom: string }) {
  const essai = useEssai()
  const notifier = useNotifier()
  const [reception, setReception] = useState(false)
  const statut = statutsCommandeF[c.statut]
  return (
    <li className={styles.colonneLigne}>
      <div className={styles.entre}>
        <div>
          <p className={styles.fort}>
            {c.numero} · {nom} <Badge ton={statut.ton}>{statut.nom}</Badge>
          </p>
          <p className={styles.discret}>
            Préparé le {dateFr(c.creeLe, false).toLowerCase()}
            {c.recueLe && ` · reçu le ${dateFr(c.recueLe, false).toLowerCase()} · ${fcfa(c.total)}`}
          </p>
          <p className={styles.discret}>
            {c.lignes.map((l) => (c.statut === 'recue' ? `${l.nom} : ${l.quantiteRecue}/${l.quantite} à ${fcfa(l.prixAchat)}` : `${l.quantite} × ${l.nom}`)).join(' · ')}
          </p>
        </div>
        {c.statut === 'envoyee' && (
          <div className={styles.boutonsLigne}>
            {f?.whatsapp &&
              (serveurActif ? (
                <BoutonExterne href={lienWhatsappVers(f.whatsapp, texteCommande(f, c))}>WhatsApp</BoutonExterne>
              ) : (
                <Bouton variante="succes" onClick={() => notifier('Démonstration', `Numéro fictif ${f.whatsapp} : le bon ${c.numero} n’est pas envoyé.`, 'info')}>
                  WhatsApp
                </Bouton>
              ))}
            <Bouton variante="contour" onClick={() => setReception(!reception)}>
              <PackageCheck size={14} aria-hidden="true" /> Réceptionner
            </Bouton>
            <Bouton variante="contour" onClick={() => void essai(() => annulerCommande(c), 'Bon annulé', c.numero)}>
              <Ban size={14} aria-hidden="true" /> Annuler
            </Bouton>
          </div>
        )}
      </div>
      {reception && <Reception c={c} onFait={() => setReception(false)} />}
    </li>
  )
}

function Reception({ c, onFait }: { c: CommandeFournisseur; onFait: () => void }) {
  const essai = useEssai()
  const [lignes, setLignes] = useState(c.lignes.map((l) => ({ piece: l.piece, nom: l.nom, quantite: l.quantite, prixAchat: l.prixAchat })))
  const total = lignes.reduce((s, l) => s + l.quantite * l.prixAchat, 0)
  const changer = (i: number, ch: Partial<(typeof lignes)[number]>) => setLignes(lignes.map((l, j) => (j === i ? { ...l, ...ch } : l)))
  return (
    <div className={styles.section}>
      <p className={styles.etiquette}>Réception de {c.numero} : quantités reçues et prix payé à l’unité</p>
      {lignes.map((l, i) => (
        <div key={l.piece} className={styles.champs}>
          <Champ label={`${l.nom} : reçues`} inputMode="numeric" value={String(l.quantite)} onChange={(e) => changer(i, { quantite: entier(e.target.value) })} />
          <Champ
            label="Prix payé à l’unité (FCFA)"
            inputMode="numeric"
            value={String(l.prixAchat)}
            onChange={(e) => changer(i, { prixAchat: entier(e.target.value, 10_000_000) })}
          />
        </div>
      ))}
      <p className={styles.fort}>Total payé : {fcfa(total)} · noté dans les dépenses (Achats)</p>
      <div className={styles.rangee}>
        <Bouton
          variante="marine"
          onClick={() =>
            void essai(() => recevoirCommande(c, lignes), 'Commande reçue', `Stock mis à jour · ${fcfa(total)} noté dans les dépenses.`).then((ok) => ok && onFait())
          }
        >
          Valider la réception
        </Bouton>
        <Bouton variante="contour" onClick={onFait}>
          Annuler
        </Bouton>
      </div>
    </div>
  )
}
