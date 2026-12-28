import { zones } from '../mise-en-page/zones'

/**
 * Migration 0034 : frais de déplacement du technicien et forfait de nettoyage des climatiseurs.
 * - Sur place : 5 000 FCFA dans les zones listées du site, montant à définir au devis ailleurs.
 *   Toujours dus, même si le client accepte la réparation ; ajoutés au diagnostic s'il refuse le devis.
 * - Nettoyage de clim : 20 000 FCFA par climatiseur, déplacement compris, recharge de gaz en plus.
 * Mêmes règles que le serveur (frais_diagnostic).
 */

export const FRAIS_DEPLACEMENT = 5000
export const FORFAIT_CLIM = 20000

/** Nom de la panne « nettoyage » du devis électroménager (repris dans le détail de la demande). */
export const PANNE_NETTOYAGE_CLIM = 'Nettoyage de la clim (forfait par climatiseur)'

/** 5 000 FCFA dans une zone listée ; undefined : montant à définir au devis (autre quartier). */
export const fraisDeplacement = (zone?: string) => (zone && zones.includes(zone) ? FRAIS_DEPLACEMENT : undefined)

const nombre = (n: number) => n.toLocaleString('fr-FR').replace(/\s/g, ' ')
export const textePrix = (n: number) => `${nombre(n)} FCFA`

/** Phrase pour le client au devis. */
export const phraseDeplacement = (zone?: string) => {
  const frais = fraisDeplacement(zone)
  return frais
    ? `Déplacement du technicien : ${textePrix(frais)}, en plus de la réparation, dû même si vous refusez le devis.`
    : `Déplacement : ${textePrix(FRAIS_DEPLACEMENT)} dans nos zones ; hors de ces zones, le montant vous est indiqué au devis.`
}

export const phraseForfaitClim = `Nettoyage de climatiseur : ${textePrix(FORFAIT_CLIM)} par clim, déplacement compris. Recharge de gaz en plus si nécessaire.`

type Demande = { description?: string; appareil?: string; service?: string }

/** Dossier qui concerne un climatiseur (modèle choisi au devis, ou mot dans le détail). */
export const concerneClim = (d: Demande) => /climatis|\bclim\b|\bsplit\b/i.test(`${d.appareil ?? ''} ${d.description ?? ''}`)

/** Demande de nettoyage de clim seul : forfait, déplacement compris. */
export function nettoyageClimSeul(d: Demande) {
  const panne = /^Panne : (.*)$/m.exec(d.description ?? '')?.[1]
  return panne?.trim() === PANNE_NETTOYAGE_CLIM
}

/** Lignes proposées au premier devis détaillé d'une intervention sur place. */
export function lignesProposees(d: Demande & { mode?: string; zone?: string }) {
  if (nettoyageClimSeul(d)) return [{ type: 'main_oeuvre' as const, libelle: 'Nettoyage climatiseur (1 clim)', montant: FORFAIT_CLIM }]
  if (d.mode !== 'sur_place' && d.mode !== undefined) return []
  const frais = fraisDeplacement(d.zone)
  return [{ type: 'deplacement' as const, libelle: d.zone ? `Déplacement ${d.zone}` : 'Déplacement', montant: frais ?? 0 }]
}

/** Somme des lignes « déplacement » du devis : due même si le client refuse la réparation. */
export const deplacementDevis = (lignes?: { type: string; montant: number }[]) =>
  (lignes ?? []).filter((l) => l.type === 'deplacement').reduce((s, l) => s + l.montant, 0)
