import type { MoyenContrat } from './contrats'

/** Migration 0028 : clôture de la caisse du soir (gérant). Attendu calculé par le site, compté par le gérant. */
export const moyensCaisse = ['especes', 'wave', 'orange_money', 'virement'] as const satisfies readonly MoyenContrat[]
export type MoyenCaisse = (typeof moyensCaisse)[number]
export type MontantsCaisse = Record<MoyenCaisse, number>

export type Caisse = { jour: string; attendu: MontantsCaisse; compte: MontantsCaisse; ecart: number; note: string; par: string; le: string }

export const caisseVide = (): MontantsCaisse => ({ especes: 0, wave: 0, orange_money: 0, virement: 0 })

export const messagesCaisse: Record<string, string> = {
  caisse_invalide: 'Vérifiez la date (aujourd’hui ou les 60 derniers jours) et les montants.',
  caisse_deja_cloturee: 'Cette journée est déjà clôturée.',
  reserve_gerant: 'Réservé au gérant.',
}

export const caissesMaquette = (): Caisse[] => {
  const hier = new Date()
  hier.setDate(hier.getDate() - 1)
  const jour = `${hier.getFullYear()}-${String(hier.getMonth() + 1).padStart(2, '0')}-${String(hier.getDate()).padStart(2, '0')}`
  return [
    {
      jour,
      attendu: { especes: 22000, wave: 28000, orange_money: 0, virement: 0 },
      compte: { especes: 21500, wave: 28000, orange_money: 0, virement: 0 },
      ecart: -500,
      note: 'Monnaie rendue à un client.',
      par: 'Administration Hud Hud',
      le: `${jour}T19:10:00`,
    },
  ]
}
