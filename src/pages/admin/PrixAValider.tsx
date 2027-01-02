import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ } from '../../components/ui'
import { deciderPrix, useAdmin } from '../../donnees/administration'
import type { PropositionPrix } from '../../donnees/droits'
import { dateHeure, fcfa } from '../../donnees/format'
import { useAction } from './commun'

/** Migration 0042 : prix proposés par la secrétaire ; le gérant accepte ou refuse, la secrétaire suit. */
export function PrixAValider({ genre }: { genre: PropositionPrix['genre'] }) {
  const { propositionsPrix = [], role } = useAdmin()
  const gerant = role !== 'secretaire'
  const enAttente = propositionsPrix.filter((p) => p.genre === genre && p.statut === 'en_attente')
  const recentes = propositionsPrix.filter((p) => p.genre === genre && p.statut !== 'en_attente').slice(0, 3)
  if (!enAttente.length && !(recentes.length && !gerant)) return null
  return (
    <Carte titre={gerant ? 'Prix à valider' : 'Vos propositions de prix'}>
      <p className={styles.petit}>
        {gerant
          ? 'La secrétaire a proposé ces prix. Rien ne change pour les clients tant que vous n’avez pas accepté.'
          : 'Le gérant valide chaque prix avant qu’il s’applique.'}
      </p>
      <ul className={styles.prixListe}>
        {enAttente.map((p) => (
          <LignePrix key={p.id} p={p} gerant={gerant} />
        ))}
        {!gerant &&
          recentes.map((p) => (
            <li key={p.id} className={styles.entre}>
              <div>
                <p className={styles.fort}>{p.nom}</p>
                <p className={styles.petit}>
                  {fcfa(p.nouveau)} · {p.decidePar}
                  {p.motif && ` : ${p.motif}`}
                </p>
              </div>
              <Badge ton={p.statut === 'acceptee' ? 'succes' : 'erreur'}>{p.statut === 'acceptee' ? 'Accepté' : 'Refusé'}</Badge>
            </li>
          ))}
      </ul>
    </Carte>
  )
}

function LignePrix({ p, gerant }: { p: PropositionPrix; gerant: boolean }) {
  const agir = useAction()
  const [refus, setRefus] = useState(false)
  const [motif, setMotif] = useState('')
  return (
    <li className={styles.colonne}>
      <div className={styles.entre}>
        <div>
          <p className={styles.fort}>
            {p.nom}
            {p.ancien === undefined && ` · ${p.genre === 'produit' ? 'nouveau matériel' : 'nouveau service'}`}
          </p>
          <p className={styles.petit}>
            {p.ancien !== undefined ? `${fcfa(p.ancien)} → ` : ''}
            <b>{fcfa(p.nouveau)}</b> · proposé par {p.proposePar} · {dateHeure(p.proposeLe)}
          </p>
        </div>
        {gerant ? (
          <div className={styles.groupe}>
            <Bouton variante="succes" taille="petit" onClick={() => void agir(() => deciderPrix(p, true), 'Prix validé', `${p.nom} : ${fcfa(p.nouveau)}.`)}>
              Accepter
            </Bouton>
            <Bouton variante="contour" taille="petit" onClick={() => setRefus(!refus)}>
              Refuser
            </Bouton>
          </div>
        ) : (
          <Badge ton="attente">En attente du gérant</Badge>
        )}
      </div>
      {refus && (
        <div className={styles.groupe}>
          <Champ label="Motif (optionnel)" masquerLabel placeholder="Motif du refus (optionnel)" value={motif} onChange={(e) => setMotif(e.target.value)} />
          <Bouton
            variante="marine"
            taille="petit"
            onClick={() => void agir(() => deciderPrix(p, false, motif.trim()), 'Prix refusé', `${p.nom} garde son prix actuel.`)}
          >
            Confirmer le refus
          </Bouton>
        </div>
      )}
    </li>
  )
}
