import { useEffect, useRef } from 'react'
import { Liste } from '../../components/ui'
import { ligneAdresse, useMesOrganisations, type AdresseClient } from '../../donnees/organisations'

/**
 * Migration 0038 : adresses enregistrées du client, proposées dans un formulaire.
 * L'adresse principale est appliquée une fois, si `vide` dit que le formulaire n'a encore rien.
 * Rien n'apparaît hors compte Google ou sans adresse enregistrée.
 */
export function ChoixAdresse({
  id,
  vide,
  choisir,
  classe,
}: {
  id: string
  vide: boolean
  choisir: (a: AdresseClient) => void
  /** Formulaire de devis : champ natif dans le style de la page plutôt que la liste commune. */
  classe?: string
}) {
  const { donnees } = useMesOrganisations()
  const adresses = donnees?.adresses ?? []
  const fait = useRef(false)
  const principale = adresses.find((a) => a.principale)

  useEffect(() => {
    if (fait.current || !principale) return
    fait.current = true
    if (vide) choisir(principale)
  }, [principale, vide, choisir])

  if (!adresses.length) return null
  const options = (
    <>
      <option value="">Choisir une de mes adresses…</option>
      {adresses.map((a) => (
        <option key={a.id} value={a.id}>
          {`${ligneAdresse(a)}${a.principale ? ' (principale)' : ''}`}
        </option>
      ))}
    </>
  )
  const changer = (valeur: string) => {
    const a = adresses.find((x) => x.id === valeur)
    if (a) choisir(a)
  }
  if (classe)
    return (
      <div className={classe}>
        <label htmlFor={id}>Mes adresses enregistrées</label>
        <select id={id} defaultValue="" onChange={(e) => changer(e.target.value)}>
          {options}
        </select>
      </div>
    )
  return (
    <Liste id={id} label="Mes adresses enregistrées" defaultValue="" onChange={(e) => changer(e.target.value)}>
      {options}
    </Liste>
  )
}
