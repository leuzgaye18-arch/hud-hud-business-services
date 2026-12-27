import { ClipboardCheck, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, Zone } from '../../components/ui'
import { deciderInventaire, enregistrerInventaire, lireMateriels, retirerInventaire, useAdmin, type MaterielAdmin } from '../../donnees/administration'
import { statutsInventaire, type Inventaire as TypeInventaire } from '../../donnees/atelier'
import { dateHeure } from '../../donnees/format'
import { serveurActif } from '../../serveur'
import listes from '../commande/listes.module.css'
import { alpha, EnTeteAdmin, useEssai } from './commun'

type Article = { type: 'piece' | 'produit'; id: string; nom: string; groupe: string; attendu: number }

const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const ecartTexte = (n: number) => (n > 0 ? `+${n}` : String(n))

/**
 * Migration 0030 : inventaire du stock. La secrétaire (ou le gérant) compte les pièces de l'atelier et le matériel de la boutique ;
 * les écarts s'affichent ; le stock n'est corrigé qu'une fois le comptage validé par le gérant.
 */
export function Inventaire() {
  const { inventaires = [] } = useAdmin()
  const enCours = inventaires.find((i) => i.statut === 'a_valider')
  const passes = inventaires.filter((i) => i.statut !== 'a_valider')
  return (
    <PageConsole>
      <EnTeteAdmin>Inventaire du stock</EnTeteAdmin>
      {enCours ? <AValider key={enCours.id} i={enCours} /> : <Comptage />}
      {passes.length > 0 && (
        <Carte grandTitre titre={`Inventaires précédents (${passes.length})`}>
          {passes.slice(0, 12).map((i) => (
            <details key={i.id} className={styles.cadre}>
              <summary className={styles.entre}>
                <span>
                  <b className={styles.etiquette}>Comptage du {dateHeure(i.compteLe)}</b> · {i.lignes.length} article(s) · {i.ecarts} écart(s) · par {i.comptePar}
                </span>
                <Badge ton={statutsInventaire[i.statut].ton}>{statutsInventaire[i.statut].nom}</Badge>
              </summary>
              <TableEcarts i={i} />
              {i.decidePar && (
                <p className={styles.petit}>
                  {i.statut === 'valide' ? 'Validé' : 'Refusé'} par {i.decidePar}
                  {i.decideLe && ` le ${dateHeure(i.decideLe)}`}
                  {i.noteDecision && ` · ${i.noteDecision}`}
                </p>
              )}
            </details>
          ))}
        </Carte>
      )}
    </PageConsole>
  )
}

function TableEcarts({ i, tout = false }: { i: TypeInventaire; tout?: boolean }) {
  const lignes = tout ? i.lignes : i.lignes.filter((l) => l.compte !== l.attendu)
  if (!lignes.length) return <p className={styles.vert}>Aucun écart : le stock compté correspond au stock noté.</p>
  return (
    <table className={listes.tableau}>
      <thead>
        <tr>
          <th>Article</th>
          <th>Stock noté</th>
          <th>Compté</th>
          <th>Écart</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map((l) => (
          <tr key={`${l.type}-${l.id}`}>
            <td data-nom="Article">
              {l.nom}
              <small className={styles.petit}> · {l.type === 'piece' ? 'pièce de l’atelier' : 'boutique'}</small>
            </td>
            <td data-nom="Stock noté">{l.attendu}</td>
            <td data-nom="Compté">{l.compte}</td>
            <td data-nom="Écart" className={l.compte === l.attendu ? '' : l.compte < l.attendu ? styles.orange : styles.vert}>
              <b>{ecartTexte(l.compte - l.attendu)}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** Comptage qui attend le gérant : valider (stock corrigé de l'écart), refuser, ou retirer pour recompter. */
function AValider({ i }: { i: TypeInventaire }) {
  const essai = useEssai()
  const { role, moiAdmin, equipe = [], nomAdmin } = useAdmin()
  const gerant = role !== 'secretaire'
  const moi = serveurActif ? nomAdmin : equipe.find((m) => m.id === moiAdmin)?.nom
  const [note, setNote] = useState('')
  return (
    <Carte grandTitre titre="Comptage à valider">
      <p className={styles.orange} role="status">
        Compté le {dateHeure(i.compteLe)} par {i.comptePar} : {i.lignes.length} article(s), {i.ecarts} écart(s).
        {!gerant && ' Le gérant doit le valider pour corriger le stock.'}
      </p>
      {i.note && <p className={styles.petit}>Note : {i.note}</p>}
      <TableEcarts i={i} />
      {gerant && (
        <>
          <p className={styles.discret}>
            À la validation, chaque écart est appliqué au stock actuel (les pièces posées depuis le comptage restent déduites).
          </p>
          <Champ label="Note pour la décision (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <div className={styles.rangee}>
            <Bouton variante="succes" onClick={() => void essai(() => deciderInventaire(i, true, note), 'Inventaire validé', 'Le stock est corrigé.')}>
              <ClipboardCheck size={14} aria-hidden="true" />
              Valider et corriger le stock
            </Bouton>
            <Bouton variante="contour" onClick={() => void essai(() => deciderInventaire(i, false, note), 'Inventaire refusé', 'Le stock ne change pas.')}>
              Refuser
            </Bouton>
          </div>
        </>
      )}
      {(gerant || i.comptePar === moi) && (
        <Bouton variante="contour" onClick={() => void essai(() => retirerInventaire(i), 'Comptage retiré', 'Vous pouvez recompter.')}>
          Retirer ce comptage pour recompter
        </Bouton>
      )}
    </Carte>
  )
}

/** Saisie du comptage : seules les lignes remplies sont envoyées. */
function Comptage() {
  const essai = useEssai()
  const { pieces = [] } = useAdmin()
  const [materiels, setMateriels] = useState<MaterielAdmin[]>([])
  const [comptes, setComptes] = useState<Record<string, string>>({})
  const [recherche, setRecherche] = useState('')
  const [note, setNote] = useState('')
  const [erreur, setErreur] = useState('')
  useEffect(() => {
    if (!serveurActif) return
    let actif = true
    lireMateriels().then(
      (m) => actif && setMateriels(m),
      () => undefined,
    )
    return () => {
      actif = false
    }
  }, [])
  const articles: Article[] = [
    ...pieces.filter((p) => p.actif).map((p): Article => ({ type: 'piece', id: p.id, nom: p.nom, groupe: `Atelier · ${p.categorie || 'Pièces'}`, attendu: p.quantite })),
    ...materiels.filter((m) => m.actif).map((m): Article => ({ type: 'produit', id: m.id, nom: m.nomCourt || m.nom, groupe: 'Boutique', attendu: m.stock })),
  ].sort((a, b) => alpha(a.groupe, b.groupe) || alpha(a.nom, b.nom))
  const cle = (a: Article) => `${a.type}:${a.id}`
  const visibles = articles.filter((a) => !recherche.trim() || sansAccent(`${a.nom} ${a.groupe}`).includes(sansAccent(recherche.trim())))
  const remplis = articles.filter((a) => (comptes[cle(a)] ?? '').trim() !== '')
  const ecarts = remplis.filter((a) => Number(comptes[cle(a)]) !== a.attendu).length

  async function envoyer() {
    if (!remplis.length) return setErreur('Comptez au moins un article.')
    if (remplis.some((a) => !/^\d{1,6}$/.test(comptes[cle(a)].trim()))) return setErreur('Les quantités comptées sont des nombres entiers (0 ou plus).')
    const lignes = remplis.map((a) => ({ type: a.type, id: a.id, nom: a.nom, attendu: a.attendu, compte: Number(comptes[cle(a)]) }))
    if (await essai(() => enregistrerInventaire(lignes, note), 'Comptage enregistré', 'Le gérant le valide pour corriger le stock.')) {
      setComptes({})
      setNote('')
    }
  }

  return (
    <Carte grandTitre titre="Nouveau comptage">
      <p className={styles.discret}>
        Comptez ce qui est réellement en rayon et notez la quantité. Laissez vide ce que vous n’avez pas compté. Le stock n’est corrigé qu’après la
        validation du gérant.{!serveurActif && ' Démonstration : pièces de l’atelier seulement.'}
      </p>
      <Champ label="Rechercher un article" masquerLabel icone={Search} placeholder="Rechercher un article…" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
      <table className={listes.tableau}>
        <thead>
          <tr>
            <th>Article</th>
            <th>Stock noté</th>
            <th>Compté</th>
            <th>Écart</th>
          </tr>
        </thead>
        <tbody>
          {visibles.map((a) => {
            const valeur = comptes[cle(a)] ?? ''
            const n = valeur.trim() === '' || !/^\d+$/.test(valeur.trim()) ? null : Number(valeur) - a.attendu
            return (
              <tr key={cle(a)}>
                <td data-nom="Article">
                  <b>{a.nom}</b>
                  <br />
                  <small className={styles.petit}>{a.groupe}</small>
                </td>
                <td data-nom="Stock noté">{a.attendu}</td>
                <td data-nom="Compté">
                  <Champ
                    label={`Quantité comptée : ${a.nom}`}
                    masquerLabel
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="—"
                    value={valeur}
                    onChange={(e) => {
                      setComptes((c) => ({ ...c, [cle(a)]: e.target.value.replace(/\D/g, '') }))
                      setErreur('')
                    }}
                  />
                </td>
                <td data-nom="Écart" className={n === null || n === 0 ? '' : n < 0 ? styles.orange : styles.vert}>
                  {n === null ? '' : <b>{ecartTexte(n)}</b>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!visibles.length && <p className={styles.petit}>Aucun article ne correspond.</p>}
      <Zone label="Note (facultatif)" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ex : comptage du rayon téléphones" />
      <p className={styles.fort} role="status">
        {remplis.length} article(s) compté(s) · {ecarts} écart(s)
      </p>
      {erreur && <p className={styles.orange}>{erreur}</p>}
      <Bouton variante="marine" onClick={() => void envoyer()}>
        Enregistrer le comptage
      </Bouton>
    </Carte>
  )
}
