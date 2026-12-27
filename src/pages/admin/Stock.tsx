import { Boxes, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Case, Champ, EtatVide, Filtres } from '../../components/ui'
import { ajusterStock, enregistrerPiece, supprimerPiece, useAdmin, type ValeursPiece } from '../../donnees/administration'
import { fcfa } from '../../donnees/format'
import { stockBas, type Piece } from '../../donnees/stock'
import { EnTeteAdmin, useEssai } from './commun'
import { AttentesPiece, RecupereesAValider } from './PiecesClients'

type Filtre = 'toutes' | 'basses' | 'retirees'
const filtres = [
  { valeur: 'toutes', libelle: 'En stock' },
  { valeur: 'basses', libelle: 'Sous le seuil' },
  { valeur: 'retirees', libelle: 'Retirées' },
] as const

const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Migration 0024 : stock de pièces de l'atelier. Le technicien note les pièces posées, le stock suit. */
export function Stock() {
  const { pieces = [], dossiers, role, attentesPieces = [] } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [filtre, setFiltre] = useState<Filtre>(params.get('filtre') === 'basses' ? 'basses' : 'toutes')
  const [recherche, setRecherche] = useState('')
  const actives = pieces.filter((p) => p.actif)
  const basses = actives.filter(stockBas)
  const visibles = pieces
    .filter((p) => (filtre === 'retirees' ? !p.actif : filtre === 'basses' ? stockBas(p) : p.actif))
    .filter((p) => sansAccent(`${p.nom} ${p.categorie}`).includes(sansAccent(recherche.trim())))
  const nouvelle = params.get('piece') === 'nouvelle'
  const choisie = nouvelle ? undefined : (pieces.find((p) => p.id === params.get('piece')) ?? visibles[0])
  const mois = new Date().toISOString().slice(0, 7)
  const coutMois = dossiers
    .filter((d) => (d.paiement?.iso ?? d.creeLe ?? '').startsWith(mois))
    .reduce((s, d) => s + (d.pieces ?? []).reduce((t, p) => t + p.quantite * (p.prixAchat ?? 0), 0), 0)

  return (
    <PageConsole>
      <EnTeteAdmin>Stock de pièces</EnTeteAdmin>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat}>
          Pièces en stock
          <b>{actives.reduce((s, p) => s + p.quantite, 0)}</b>
        </p>
        <p className={styles.stat}>
          Valeur du stock (achat)
          <b>{fcfa(actives.reduce((s, p) => s + p.quantite * p.prixAchat, 0))}</b>
        </p>
        <p className={styles.stat} data-ton={basses.length ? 'orange' : 'succes'}>
          Sous le seuil
          <b>{basses.length}</b>
        </p>
        <p className={styles.stat}>
          Pièces posées ce mois (achat)
          <b>{fcfa(coutMois)}</b>
        </p>
      </div>
      {/* Migration 0032 : l'alerte et la commande au fournisseur sont réservées au gérant. */}
      {basses.length > 0 && role !== 'secretaire' && (
        <div className={styles.alerte}>
          <div>
            <p className={styles.etiquette}>À racheter ({basses.length})</p>
            <p>{basses.map((p) => `${p.nom} (${p.quantite} restant${p.quantite > 1 ? 's' : ''})`).join(' · ')}</p>
          </div>
          <Bouton to="/admin/fournisseurs">Préparer les bons de commande</Bouton>
        </div>
      )}
      <RecupereesAValider />
      <Carte>
        <div className={styles.entre}>
          <Filtres label="Filtrer les pièces" options={filtres} valeur={filtre} onChange={setFiltre} />
          <Bouton onClick={() => setParams({ piece: 'nouvelle' }, { replace: true })}>
            <Plus size={14} aria-hidden="true" /> Nouvelle pièce
          </Bouton>
        </div>
        <Champ label="Rechercher une pièce" masquerLabel placeholder="Rechercher : écran, batterie, SSD…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      </Carte>
      <div className={styles.partage}>
        <div className={styles.liste}>
          {visibles.length === 0 && (
            <EtatVide icone={Boxes} titre={pieces.length ? 'Aucune pièce ici' : 'Stock vide'}>
              {pieces.length ? 'Changez de filtre ou de recherche.' : 'Ajoutez vos premières pièces avec « Nouvelle pièce ».'}
            </EtatVide>
          )}
          {visibles.map((p) => (
            <button
              key={p.id}
              type="button"
              className={styles.selection}
              aria-pressed={p === choisie}
              onClick={() => setParams({ piece: p.id }, { replace: true })}
            >
              <span className={styles.entre}>
                <span className={styles.fort}>{p.nom}</span>
                {stockBas(p) ? <Badge ton="orange">{p.quantite} en stock</Badge> : <Badge ton={p.actif ? 'succes' : 'neutre'}>{p.quantite} en stock</Badge>}
                {p.occasion && <Badge ton="info">Occasion</Badge>}
                {attentesPieces.some((a) => a.piece === p.id && !a.prevenuLe) && (
                  <Badge ton="attente">{attentesPieces.filter((a) => a.piece === p.id && !a.prevenuLe).length} en attente</Badge>
                )}
              </span>
              <span>
                {[p.categorie, `achat ${fcfa(p.prixAchat)}`, p.prixVente ? `vente ${fcfa(p.prixVente)}` : '', `${p.utilisees} posée${p.utilisees > 1 ? 's' : ''}`]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          ))}
        </div>
        {nouvelle ? (
          <FichePiece key="nouvelle" onFait={(id) => setParams(id ? { piece: id } : {}, { replace: true })} />
        ) : (
          choisie && <FichePiece key={choisie.id} p={choisie} onFait={() => setParams({}, { replace: true })} />
        )}
      </div>
    </PageConsole>
  )
}

function FichePiece({ p, onFait }: { p?: Piece; onFait: (id?: string) => void }) {
  const essai = useEssai()
  const { dossiers } = useAdmin()
  const [v, setV] = useState<ValeursPiece>(
    p ?? { nom: '', categorie: '', quantite: 0, prixAchat: 0, prixVente: 0, seuil: 2, actif: true },
  )
  const [ajout, setAjout] = useState('')
  const [note, setNote] = useState('')
  const nombre = (t: string) => Math.max(0, Math.min(10_000_000, Number(t.replace(/\D/g, '')) || 0))
  const poses = p ? dossiers.filter((d) => d.pieces?.some((x) => x.piece === p.id)) : []

  function enregistrer() {
    void essai(
      () => enregistrerPiece(p?.id ?? null, { ...v, nom: v.nom.trim(), categorie: v.categorie.trim() }),
      p ? 'Pièce modifiée' : 'Pièce ajoutée',
      p ? 'La fiche est à jour.' : `${v.nom.trim()} est dans le stock.`,
    ).then((ok) => ok && !p && onFait())
  }

  function ajuster(signe: 1 | -1) {
    const n = Number(ajout.replace(/\D/g, ''))
    if (!p || !n) return
    void essai(
      () => ajusterStock(p, signe * n, note),
      signe > 0 ? 'Stock réapprovisionné' : 'Stock corrigé',
      `${p.nom} : ${p.quantite + signe * n} en stock.`,
    ).then((ok) => {
      if (!ok) return
      setAjout('')
      setNote('')
    })
  }

  return (
    <div id="detail" className={styles.detail}>
      <Carte>
        <h2 className={styles.h3}>{p ? p.nom : 'Nouvelle pièce'}</h2>
        {p && (
          <p className={stockBas(p) ? styles.orange : styles.discret} role="status">
            {p.quantite} en stock · alerte à {p.seuil} · {p.utilisees} déjà posée{p.utilisees > 1 && 's'}
            {!p.actif && ' · retirée de la liste'}
          </p>
        )}
        <div className={styles.champs}>
          <Champ label="Nom de la pièce" maxLength={120} value={v.nom} onChange={(e) => setV({ ...v, nom: e.target.value })} placeholder="Écran iPhone 11" />
          <Champ label="Catégorie (facultatif)" maxLength={60} value={v.categorie} onChange={(e) => setV({ ...v, categorie: e.target.value })} placeholder="Écrans, Batteries, Réseau…" />
          {!p && (
            <Champ label="Quantité en stock" inputMode="numeric" value={String(v.quantite)} onChange={(e) => setV({ ...v, quantite: Math.min(100000, nombre(e.target.value)) })} />
          )}
          <Champ label="Prix d’achat (FCFA)" inputMode="numeric" value={String(v.prixAchat)} onChange={(e) => setV({ ...v, prixAchat: nombre(e.target.value) })} />
          <Champ label="Prix de vente conseillé (FCFA)" inputMode="numeric" value={String(v.prixVente)} onChange={(e) => setV({ ...v, prixVente: nombre(e.target.value) })} />
          <Champ label="Alerte quand il en reste" inputMode="numeric" value={String(v.seuil)} onChange={(e) => setV({ ...v, seuil: Math.min(1000, nombre(e.target.value)) })} />
          {p && (
            <Case checked={!v.actif} onChange={(e) => setV({ ...v, actif: !e.target.checked })}>
              Retirer de la liste (plus utilisée : le technicien ne la voit plus)
            </Case>
          )}
        </div>
        <div className={styles.rangee}>
          <Bouton variante="marine" disabled={v.nom.trim().length < 2} onClick={enregistrer}>
            {p ? 'Enregistrer la fiche' : 'Ajouter au stock'}
          </Bouton>
          {!p && (
            <Bouton variante="contour" onClick={() => onFait()}>
              Annuler
            </Bouton>
          )}
        </div>
        {p && (
          <div className={styles.section}>
            <p className={styles.etiquette}>Réapprovisionner ou corriger l’inventaire</p>
            <div className={styles.champs}>
              <Champ label="Quantité" inputMode="numeric" value={ajout} onChange={(e) => setAjout(e.target.value)} placeholder="5" />
              <Champ label="Note (facultatif)" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : facture fournisseur, casse" />
            </div>
            <div className={styles.rangee}>
              <Bouton variante="succes" disabled={!Number(ajout.replace(/\D/g, ''))} onClick={() => ajuster(1)}>
                Ajouter au stock
              </Bouton>
              <Bouton variante="contour" disabled={!Number(ajout.replace(/\D/g, ''))} onClick={() => ajuster(-1)}>
                Retirer (perte, casse)
              </Bouton>
            </div>
          </div>
        )}
        {p && p.utilisees === 0 && (
          <div className={styles.section}>
            <Bouton
              variante="contour"
              onClick={() => void essai(() => supprimerPiece(p), 'Pièce supprimée', `${p.nom} ne figure plus dans le stock.`).then((ok) => ok && onFait())}
            >
              <Trash2 size={14} aria-hidden="true" /> Supprimer cette pièce
            </Bouton>
          </div>
        )}
      </Carte>
      {p && p.actif && <AttentesPiece p={p} />}
      {poses.length > 0 && (
        <Carte>
          <h2 className={styles.fort}>Posée sur {poses.length} dossier{poses.length > 1 && 's'}</h2>
          <ul className={styles.relances}>
            {poses.map((d) => {
              const x = d.pieces!.find((y) => y.piece === p!.id)!
              return (
                <li key={d.code}>
                  <div>
                    <Link to={`/admin/dossiers?dossier=${d.code}`} className={styles.code}>
                      {d.code}
                    </Link>
                    <p className={styles.discret}>
                      {d.appareil} · {x.par ? `noté par ${x.par}` : 'noté par l’équipe'}
                    </p>
                  </div>
                  <b>{x.quantite}</b>
                </li>
              )
            })}
          </ul>
        </Carte>
      )}
    </div>
  )
}
