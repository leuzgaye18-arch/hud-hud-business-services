import { Plus, X } from 'lucide-react'
import type { ChoixPiece, PieceAtelier, PieceDossier } from '../donnees/stock'
import { Bouton } from './Bouton'
import styles from './espaces.module.css'
import { Champ, Liste } from './ui'

type Props = {
  /** Pièces que l'on peut ajouter (stock actif). */
  catalogue: PieceAtelier[]
  /** Pièces déjà enregistrées sur le dossier : leur quantité compte comme disponible. */
  avant: PieceDossier[]
  valeur: ChoixPiece[]
  onChange: (valeur: ChoixPiece[]) => void
  desactive?: boolean
}

/** Liste des pièces posées : une ligne par pièce, quantité limitée au stock disponible. */
export function EditeurPieces({ catalogue, avant, valeur, onChange, desactive }: Props) {
  const deja = new Map(avant.map((p) => [p.piece, p]))
  const options = [
    ...catalogue,
    // Une pièce retirée de la liste depuis reste visible sur le dossier où elle a été posée.
    ...avant.filter((p) => !catalogue.some((c) => c.id === p.piece)).map((p) => ({ id: p.piece, nom: p.nom, categorie: '', quantite: 0 })),
  ]
  const dispo = (id: string) => (options.find((o) => o.id === id)?.quantite ?? 0) + (deja.get(id)?.quantite ?? 0)
  const libres = options.filter((o) => dispo(o.id) > 0 && !valeur.some((v) => v.piece === o.id))
  const changer = (i: number, ch: Partial<ChoixPiece>) => onChange(valeur.map((v, j) => (j === i ? { ...v, ...ch } : v)))

  return (
    <div className={styles.champs}>
      {valeur.length === 0 && <p className={styles.discret}>Aucune pièce du stock notée.</p>}
      {valeur.map((v, i) => {
        const max = dispo(v.piece)
        return (
          <div key={v.piece} className={styles.lignePiece}>
            <Liste
              label={i === 0 ? 'Pièce' : `Pièce ${i + 1}`}
              value={v.piece}
              disabled={desactive}
              onChange={(e) => changer(i, { piece: e.target.value, quantite: 1 })}
            >
              {options
                .filter((o) => o.id === v.piece || libres.includes(o))
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.nom} · {dispo(o.id)} dispo.
                  </option>
                ))}
            </Liste>
            <Champ
              label="Quantité"
              type="number"
              inputMode="numeric"
              min={1}
              max={Math.max(1, max)}
              value={v.quantite || ''}
              disabled={desactive}
              onChange={(e) => changer(i, { quantite: Math.max(0, Math.min(100, Math.trunc(Number(e.target.value) || 0))) })}
              erreur={v.quantite > max ? `${max} disponible${max > 1 ? 's' : ''}` : undefined}
            />
            <Bouton
              type="button"
              variante="contour"
              disabled={desactive}
              onClick={() => onChange(valeur.filter((_, j) => j !== i))}
              aria-label={`Retirer ${options.find((o) => o.id === v.piece)?.nom ?? 'la pièce'}`}
            >
              <X size={14} aria-hidden="true" />
            </Bouton>
          </div>
        )
      })}
      {libres.length > 0 ? (
        <Bouton type="button" variante="contour" disabled={desactive} onClick={() => onChange([...valeur, { piece: libres[0].id, quantite: 1 }])}>
          <Plus size={14} aria-hidden="true" /> Ajouter une pièce du stock
        </Bouton>
      ) : (
        valeur.length === 0 && <p className={styles.discret}>Le stock de l’atelier est vide pour le moment.</p>
      )}
    </div>
  )
}

/** Choix valides à envoyer : quantités entre 1 et le disponible. */
export const choixValides = (valeur: ChoixPiece[]) => valeur.every((v) => Number.isInteger(v.quantite) && v.quantite >= 1 && v.quantite <= 100)

/** Les choix diffèrent-ils de ce qui est enregistré ? */
export const piecesChangees = (valeur: ChoixPiece[], avant: PieceDossier[]) =>
  valeur.length !== avant.length || valeur.some((v) => avant.find((a) => a.piece === v.piece)?.quantite !== v.quantite)
