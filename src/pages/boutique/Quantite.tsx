import { Minus, Plus } from 'lucide-react'
import styles from './boutique.module.css'

export function Quantite({ valeur, max, nom, onChange }: { valeur: number; max: number; nom: string; onChange: (n: number) => void }) {
  return (
    <div className={styles.quantite} role="group" aria-label={`Quantité : ${nom}`}>
      <button type="button" aria-label="Diminuer" disabled={valeur <= 1} onClick={() => onChange(valeur - 1)}>
        <Minus size={14} />
      </button>
      <output>{valeur}</output>
      <button type="button" aria-label="Augmenter" disabled={valeur >= max} onClick={() => onChange(valeur + 1)}>
        <Plus size={14} />
      </button>
    </div>
  )
}
