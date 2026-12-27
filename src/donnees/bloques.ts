import type { DossierConsole } from './console'

/** Migration 0029 : au-delà de ces délais à la même étape, le dossier est signalé comme bloqué. */
const H = 3600e3
export const delaisBlocage: { statuts: DossierConsole['statut'][]; ms: number; etape: string }[] = [
  { statuts: ['nouvelle', 'attente', 'sollicite'], ms: 4 * H, etape: 'sans technicien' },
  { statuts: ['diagnostic'], ms: 2 * 24 * H, etape: 'en diagnostic' },
  { statuts: ['cours'], ms: 5 * 24 * H, etape: 'en réparation' },
  { statuts: ['suspendue'], ms: 7 * 24 * H, etape: 'suspendu' },
]

export type DossierBloque = { d: DossierConsole; etape: string; depuis: number }

export function dossiersBloques(dossiers: DossierConsole[], maintenant = Date.now()): DossierBloque[] {
  const liste: DossierBloque[] = []
  for (const d of dossiers) {
    // Migration 0030 : un dossier qui attend une pièce commandée n'est pas bloqué tant qu'elle n'est pas arrivée.
    if (d.attentePiece && !d.attentePiece.arrivee) continue
    const regle = delaisBlocage.find((r) => r.statuts.includes(d.statut))
    const debut = d.statutLe ?? d.activiteLe ?? d.creeLe
    if (!regle || !debut) continue
    const depuis = maintenant - new Date(debut).getTime()
    if (depuis > regle.ms) liste.push({ d, etape: regle.etape, depuis })
  }
  return liste.sort((a, b) => b.depuis - a.depuis)
}

/** « 3 jours », « 5 h » */
export const duree = (ms: number) => {
  const h = Math.floor(ms / 3600e3)
  if (h < 48) return `${h} h`
  return `${Math.floor(h / 24)} jours`
}
