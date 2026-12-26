import type { DossierConsole } from './console'

/** Migration 0028 : objectif du mois d'un technicien, fixé par le gérant. */
export type Objectif = { prestataire: string; mois: string; missions: number; noteMin?: number; retoursMax?: number }

/** Progression d'un technicien sur un mois (AAAA-MM), calculée comme le serveur (mes_missions). */
export function progression(dossiers: DossierConsole[], prestataire: string, mois: string) {
  const finDe = (d: DossierConsole) => d.rapportLe ?? d.creeLe ?? ''
  const faites = dossiers.filter((d) => d.prestataire === prestataire && d.statut === 'terminee' && !d.retourDe && finDe(d).startsWith(mois))
  const notes = faites.flatMap((d) => (d.avis ? [d.avis.note] : []))
  const retours = dossiers.filter((r) => {
    if (!r.retourDe || !(r.creeLe ?? '').startsWith(mois)) return false
    return dossiers.find((o) => o.code === r.retourDe)?.prestataire === prestataire
  }).length
  return { faites: faites.length, note: notes.length ? Math.round((notes.reduce((s, n) => s + n, 0) / notes.length) * 10) / 10 : undefined, retours }
}

/** Objectif atteint : missions faites, note au-dessus du minimum, retours sous le maximum. */
export function atteint(o: Pick<Objectif, 'missions' | 'noteMin' | 'retoursMax'>, p: { faites: number; note?: number; retours: number }) {
  return p.faites >= o.missions && (o.noteMin === undefined || (p.note ?? 0) >= o.noteMin) && (o.retoursMax === undefined || p.retours <= o.retoursMax)
}

export const messagesObjectif: Record<string, string> = {
  objectif_invalide: 'Missions de 0 à 200, note de 1 à 5, retours de 0 à 50.',
  prestataire_introuvable: 'Ce technicien n’est plus validé.',
  reserve_gerant: 'Réservé au gérant.',
}

export const objectifsMaquette = (): Objectif[] => {
  const d = new Date()
  const mois = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
  return [
    { prestataire: 'moussa', mois, missions: 12, noteMin: 4.5, retoursMax: 1 },
    { prestataire: 'cheikh', mois, missions: 8, noteMin: 4.5 },
  ]
}

/** Ce que voit le technicien : son objectif du mois et sa progression. */
export type ObjectifTechnicien = Omit<Objectif, 'prestataire'> & { faites: number; note?: number; retours: number }
