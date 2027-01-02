import { useEffect, useState } from 'react'
import { historiqueDossier, serveurActif } from '../serveur'
import { statutsDossier } from './console'
import { dateHeure } from './format'
import { statutEquipe } from './statuts'

/** Migration 0040 : une ligne de l'historique commun d'un dossier. */
export type LigneHistorique = {
  id: number
  le: string
  acteur: string
  role: 'client' | 'equipe' | 'technicien' | 'systeme'
  genre: 'creation' | 'statut' | 'message_client' | 'action'
  action: string
  texte: string
  avant: string | null
  apres: string | null
  etape: number | null
  vuClient: boolean
  vuTechnicien: boolean
}

type Brute = Omit<LigneHistorique, 'vuClient' | 'vuTechnicien'> & { vu_client: boolean; vu_technicien: boolean }

export const rolesHistorique: Record<LigneHistorique['role'], string> = {
  client: 'Client',
  equipe: 'Équipe Hud Hud',
  technicien: 'Technicien',
  systeme: 'Automatique',
}

/** La phrase d'une ligne : un changement de statut se lit avec les noms de l'équipe (statuts.ts). */
export function phraseHistorique(l: LigneHistorique) {
  if (l.genre === 'statut' && l.apres) {
    const nom = (s: string) => statutsDossier[statutEquipe(s)].nom
    return l.avant ? `Statut : ${nom(l.avant)} → ${nom(l.apres)}` : `Statut : ${nom(l.apres)}`
  }
  return l.texte || l.action
}

export const dateHistorique = (l: LigneHistorique) => dateHeure(l.le)

export type EtatHistorique = { etat: 'chargement' | 'erreur' | 'demo'; lignes: LigneHistorique[] } | { etat: 'pret'; lignes: LigneHistorique[] }

/**
 * L'historique d'un dossier, relu quand `cle` change (après une action sur le dossier).
 * En démonstration il n'y a pas de serveur : l'écran garde alors son ancien historique.
 */
export function useHistorique(code: string, qui: 'equipe' | 'technicien', cle: string, actif = true): EtatHistorique {
  const [etat, setEtat] = useState<EtatHistorique>({ etat: serveurActif && actif ? 'chargement' : 'demo', lignes: [] })
  useEffect(() => {
    if (!serveurActif || !actif) return
    let fini = false
    historiqueDossier(code, qui)
      .then((brut) => {
        if (fini) return
        const lignes = (brut as Brute[]).map(({ vu_client, vu_technicien, ...l }) => ({ ...l, vuClient: vu_client, vuTechnicien: vu_technicien }))
        setEtat({ etat: 'pret', lignes })
      })
      .catch(() => !fini && setEtat((e) => ({ etat: 'erreur', lignes: e.lignes })))
    return () => {
      fini = true
    }
  }, [code, qui, cle, actif])
  return etat
}
