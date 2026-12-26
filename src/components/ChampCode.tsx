import { TicketPercent, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useConsole } from '../donnees/console'
import { fcfa } from '../donnees/format'
import { messagesCode, valeurCode, verifierCodeDemo, type ApercuCode } from '../donnees/promo'
import { serveurActif, verifierCodeServeur } from '../serveur'
import styles from './ChampCode.module.css'

/**
 * Migration 0026 : code promo ou de parrainage, vérifié avant l'envoi (et de nouveau à l'enregistrement).
 * « applique » est le code accepté ; vide tant qu'aucun code n'est appliqué.
 */
export function ChampCode({
  cible,
  telephone,
  applique,
  onChange,
}: {
  cible: 'boutique' | 'reparations'
  telephone?: string
  applique?: ApercuCode
  onChange: (code?: ApercuCode) => void
}) {
  const id = useId()
  const { codes } = useConsole()
  const [ouvert, setOuvert] = useState(Boolean(applique))
  const [saisie, setSaisie] = useState(applique?.code ?? '')
  const [erreur, setErreur] = useState('')
  const [verif, setVerif] = useState(false)

  async function appliquer() {
    if (!saisie.trim() || verif) return
    setErreur('')
    setVerif(true)
    try {
      const r = serveurActif ? await verifierCodeServeur(saisie, cible, telephone ?? '') : verifierCodeDemo(codes, saisie, cible, telephone)
      if (typeof r === 'string') setErreur(messagesCode[r] ?? messagesCode.code_invalide)
      else onChange(r ?? undefined)
    } finally {
      setVerif(false)
    }
  }

  if (applique)
    return (
      <p className={styles.applique} role="status">
        <TicketPercent size={16} aria-hidden="true" />
        <span>
          <b>{applique.code}</b> ·{' '}
          {applique.parrainage
            ? `parrainage : ${fcfa(applique.valeur)} de remise sur votre réparation`
            : `${valeurCode(applique)} de remise ${cible === 'boutique' ? 'sur vos articles' : 'sur le prix confirmé de la réparation'}`}
        </span>
        <button
          type="button"
          aria-label="Retirer le code"
          onClick={() => {
            onChange(undefined)
            setSaisie('')
          }}
        >
          <X size={16} aria-hidden="true" />
        </button>
      </p>
    )

  if (!ouvert)
    return (
      <button type="button" className={styles.ouvrir} onClick={() => setOuvert(true)}>
        + J’ai un code promo ou de parrainage
      </button>
    )

  return (
    <div className={styles.champ}>
      <label htmlFor={id}>Code promo ou de parrainage</label>
      <div className={styles.ligne}>
        <input
          id={id}
          value={saisie}
          maxLength={20}
          autoCapitalize="characters"
          placeholder="Ex : AMI-7K2Q9P"
          aria-invalid={erreur !== ''}
          aria-describedby={erreur ? `${id}-erreur` : undefined}
          onChange={(e) => {
            setSaisie(e.target.value.toUpperCase())
            setErreur('')
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void appliquer()
            }
          }}
        />
        <button type="button" onClick={() => void appliquer()} disabled={!saisie.trim() || verif} aria-busy={verif || undefined}>
          {verif ? 'Vérification…' : 'Appliquer'}
        </button>
      </div>
      {erreur && (
        <p id={`${id}-erreur`} role="alert" className={styles.erreur}>
          {erreur}
        </p>
      )}
    </div>
  )
}
