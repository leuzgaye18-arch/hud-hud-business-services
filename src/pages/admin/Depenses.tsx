import { Pencil, Plus, Receipt, Trash2, Truck, Recycle } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Champ, EtatVide, Liste } from '../../components/ui'
import { enregistrerDepense, supprimerDepense, useAdmin, type ValeursDepense } from '../../donnees/administration'
import { dateFr, jourIso } from '../../donnees/dates'
import { categoriesDepense, type CategorieDepense, type Depense } from '../../donnees/depenses'
import { fcfa } from '../../donnees/format'
import { EnTeteAdmin, useEssai } from './commun'

const moisDe = (iso: string) => iso.slice(0, 7)
const nomMois = (m: string) => new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

/** Migration 0026 : dépenses de Hud Hud (gérant), reprises dans le bénéfice réel des statistiques. */
export function Depenses() {
  const { depenses = [] } = useAdmin()
  const [edition, setEdition] = useState<Depense | 'nouvelle' | null>(null)
  const mois = moisDe(jourIso())
  const totalMois = depenses.filter((d) => moisDe(d.le) === mois).reduce((s, d) => s + d.montant, 0)
  const parMois = [...new Set(depenses.map((d) => moisDe(d.le)))].sort().reverse()
  const parCategorie = Object.keys(categoriesDepense)
    .map((k) => [k as CategorieDepense, depenses.filter((d) => moisDe(d.le) === mois && d.categorie === k).reduce((s, d) => s + d.montant, 0)] as const)
    .filter(([, n]) => n > 0)

  return (
    <PageConsole>
      <EnTeteAdmin>Dépenses</EnTeteAdmin>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat} data-ton="orange">
          Dépenses ce mois
          <b>{fcfa(totalMois)}</b>
        </p>
        <p className={styles.stat}>
          Plus grosse catégorie
          <b>{parCategorie.length ? categoriesDepense[[...parCategorie].sort((a, b) => b[1] - a[1])[0][0]] : '—'}</b>
        </p>
        <p className={styles.stat}>
          Dépenses notées
          <b>{depenses.length}</b>
        </p>
      </div>
      <Carte>
        <div className={styles.entre}>
          <p className={styles.discret}>
            Notez ici les dépenses de Hud Hud : loyer, transport, carburant, salaires, achats hors stock… Les achats de pièces
            reçus des fournisseurs s’ajoutent tout seuls ; ils ne sont pas retirés du bénéfice, car les pièces comptent quand elles
            sont posées. Le bénéfice réel apparaît dans Statistiques.
          </p>
          <Bouton onClick={() => setEdition('nouvelle')}>
            <Plus size={14} aria-hidden="true" /> Nouvelle dépense
          </Bouton>
        </div>
        {edition && <FicheDepense key={edition === 'nouvelle' ? 'n' : edition.id} d={edition === 'nouvelle' ? undefined : edition} onFait={() => setEdition(null)} />}
      </Carte>
      {depenses.length === 0 ? (
        <EtatVide icone={Receipt} titre="Aucune dépense notée">
          Ajoutez la première avec « Nouvelle dépense ».
        </EtatVide>
      ) : (
        parMois.map((m) => {
          const lignes = depenses.filter((d) => moisDe(d.le) === m)
          return (
            <Carte key={m}>
              <div className={styles.entre}>
                <h2 className={styles.fort}>{nomMois(m)}</h2>
                <b>{fcfa(lignes.reduce((s, d) => s + d.montant, 0))}</b>
              </div>
              <ul className={styles.relances}>
                {lignes.map((d) => (
                  <li key={d.id}>
                    <div>
                      <p className={styles.fort}>{d.libelle || categoriesDepense[d.categorie]}</p>
                      <p className={styles.discret}>
                        {dateFr(d.le, false)} · {d.commandeFournisseur ? 'Achat de pièces pour le stock' : d.reprise ? 'Rachat d’un appareil (reprise)' : categoriesDepense[d.categorie]}
                        {d.par && ` · noté par ${d.par}`}
                      </p>
                    </div>
                    <div className={styles.enLigne} style={{ alignItems: 'center' }}>
                      <b>{fcfa(d.montant)}</b>
                      {d.commandeFournisseur ? (
                        <Bouton variante="contour" taille="petit" to="/admin/fournisseurs" aria-label={`Voir la commande de ${d.libelle}`}>
                          <Truck size={14} aria-hidden="true" />
                        </Bouton>
                      ) : d.reprise ? (
                        <Bouton variante="contour" taille="petit" to="/admin/reprises" aria-label={`Voir la reprise de ${d.libelle}`}>
                          <Recycle size={14} aria-hidden="true" />
                        </Bouton>
                      ) : (
                        <Bouton variante="contour" taille="petit" aria-label={`Modifier ${d.libelle || categoriesDepense[d.categorie]}`} onClick={() => setEdition(d)}>
                          <Pencil size={14} aria-hidden="true" />
                        </Bouton>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </Carte>
          )
        })
      )}
    </PageConsole>
  )
}

function FicheDepense({ d, onFait }: { d?: Depense; onFait: () => void }) {
  const essai = useEssai()
  const [v, setV] = useState<ValeursDepense>(d ?? { le: jourIso(), categorie: 'transport', libelle: '', montant: 0 })

  return (
    <div className={styles.section}>
      <p className={styles.etiquette}>{d ? 'Modifier la dépense' : 'Nouvelle dépense'}</p>
      <div className={styles.champs}>
        <Champ label="Date" type="date" value={v.le} max={jourIso()} onChange={(e) => setV({ ...v, le: e.target.value })} />
        <Liste label="Catégorie" value={v.categorie} onChange={(e) => setV({ ...v, categorie: e.target.value as CategorieDepense })}>
          {Object.entries(categoriesDepense).map(([k, nom]) => (
            <option key={k} value={k}>
              {nom}
            </option>
          ))}
        </Liste>
        <Champ label="Libellé (facultatif)" maxLength={160} value={v.libelle} onChange={(e) => setV({ ...v, libelle: e.target.value })} placeholder="Ex : taxi pour une livraison" />
        <Champ
          label="Montant (FCFA)"
          inputMode="numeric"
          value={v.montant ? String(v.montant) : ''}
          onChange={(e) => setV({ ...v, montant: Math.min(100_000_000, Number(e.target.value.replace(/\D/g, '')) || 0) })}
          placeholder="5000"
        />
      </div>
      <div className={styles.rangee}>
        <Bouton
          variante="marine"
          disabled={!v.montant || !v.le}
          onClick={() =>
            void essai(() => enregistrerDepense(d?.id ?? null, v), d ? 'Dépense modifiée' : 'Dépense notée', `${fcfa(v.montant)} · ${categoriesDepense[v.categorie]}.`).then(
              (ok) => ok && onFait(),
            )
          }
        >
          {d ? 'Enregistrer' : 'Noter la dépense'}
        </Bouton>
        {d && (
          <Bouton variante="contour" onClick={() => void essai(() => supprimerDepense(d), 'Dépense supprimée', `${fcfa(d.montant)} retirés.`).then((ok) => ok && onFait())}>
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
