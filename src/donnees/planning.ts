import type { Contrat } from './contrats'
import type { DossierConsole } from './console'

/** Rendez-vous des dossiers et visites des contrats, mis sur une même ligne du temps. */
export type Creneau = {
  id: string
  le: string
  prestataire?: string
  type: 'rdv' | 'visite'
  titre: string
  texte: string
  vers: string
  fait: boolean
}

export const ECART_CONFLIT = 2 * 60 * 60 * 1000

export function creneaux(dossiers: DossierConsole[], contrats: Contrat[] = []): Creneau[] {
  const rdv: Creneau[] = dossiers
    .filter((d) => d.rdvLe && d.statut !== 'annulee')
    .map((d) => ({
      id: `rdv-${d.code}`,
      le: d.rdvLe!,
      prestataire: d.prestataire,
      type: 'rdv',
      titre: `${d.appareil} · ${d.client}`,
      texte: `${d.zone} · ${d.code}`,
      vers: `/admin/dossiers?dossier=${d.code}`,
      fait: d.statut === 'terminee',
    }))
  const visites: Creneau[] = contrats
    .filter((c) => c.statut === 'actif')
    .flatMap((c) =>
      c.visites
        .filter((v) => v.prevueLe && v.statut !== 'annulee')
        .map((v) => ({
          id: `visite-${v.id}`,
          le: v.prevueLe!,
          prestataire: v.prestataire ?? c.referent,
          type: 'visite' as const,
          titre: `Visite · ${c.entreprise}`,
          texte: c.adresse || c.formule,
          vers: `/admin/contrats?contrat=${c.id}`,
          fait: v.statut === 'faite',
        })),
    )
  return [...rdv, ...visites].sort((a, b) => a.le.localeCompare(b.le))
}

/** Autres créneaux du même technicien à moins de 2 heures de « le » (on prévient, on ne bloque pas). */
export function conflits(liste: Creneau[], prestataire: string | undefined, le: string, sauf?: string) {
  if (!prestataire || !le) return []
  const t = new Date(le).getTime()
  return liste.filter((c) => c.id !== sauf && c.prestataire === prestataire && !c.fait && Math.abs(new Date(c.le).getTime() - t) < ECART_CONFLIT)
}

/** Lundi de la semaine qui contient ce jour (AAAA-MM-JJ). */
export function lundiDe(jour: string) {
  const d = new Date(`${jour}T12:00:00`)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d
}
