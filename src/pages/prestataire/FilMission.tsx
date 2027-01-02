import { Carte } from '../../components/ui'
import { FilATrois } from '../../components/FilATrois'
import { ecrireFilTechnicien, type FilClient } from '../../donnees/parcoursClient'
import { useAppel } from '../../donnees/suiviMission'

/**
 * Note 0047 · conversation à trois de la mission (client, technicien, Hud Hud), si le gérant l'a ouverte
 * et que le client l'a acceptée. Lisible encore 7 jours après sa fermeture. Aucun numéro n'y est montré.
 */
export function FilMission({ code }: { code: string }) {
  const { donnees: f, relire } = useAppel<FilClient | null>('compte', 'prestataire_fil', { p_code: code })
  if (!f || (f.etat !== 'ouvert' && f.etat !== 'ferme')) return null
  return (
    <Carte titre="Conversation avec le client et Hud Hud">
      <FilATrois
        messages={f.messages}
        moi="technicien"
        ouvert={f.etat === 'ouvert'}
        vide="Le client a accepté d’échanger ici. Hud Hud lit la conversation."
        ecrire={async (t) => {
          const probleme = await ecrireFilTechnicien(code, t)
          if (!probleme) await relire()
          return probleme
        }}
      />
    </Carte>
  )
}
