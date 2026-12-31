import { useEffect, useState } from 'react'
import { Carte } from '../../components/ui'
import type { Equipement } from '../../donnees/equipements'
import { appeler } from '../../serveur'
import { Historique, Informations } from '../parc/Details'

/** Passeport technique de l’équipement d’une mission : ni prix, ni référence d’achat, ni document. */
export function EquipementMission({ code }: { code: string }) {
  const [e, setE] = useState<Equipement | null>(null)
  useEffect(() => {
    // Mission sans équipement, ou base sans la migration 0035 : rien à afficher.
    appeler<Equipement | null>('compte', 'equipement_mission', { p_code: code }).then(setE, () => setE(null))
  }, [code])
  if (!e) return null
  return (
    <Carte titre={`Équipement : ${e.nom}`}>
      <Informations e={e} />
      <Historique operations={e.operations} />
    </Carte>
  )
}
