import type { DossierConsole } from './console'
import type { Contrat } from './contrats'
import { dateFr, estDemain, jourIso } from './dates'

/**
 * Migration 0027 : rendez-vous et visites d'entretien du lendemain, à prévenir la veille par WhatsApp.
 * La clé est la même côté serveur (table rappels_rdv) : « rdv:CODE:AAAA-MM-JJ » ou « visite:ID:AAAA-MM-JJ ».
 * Elle contient la date : si le rendez-vous est déplacé, le client est à prévenir de nouveau.
 */
export type Rappel = {
  cle: string
  titre: string
  quand: string
  detail: string
  telephone: string
  message: string
  vers: string
}

const prenom = (nom: string) => nom.trim().split(/\s+/)[0] || 'Madame, Monsieur'
const minuscule = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t)
const signature = 'L’équipe Hud Hud Business Services'

export const cleRappel = (type: 'rdv' | 'visite', id: string, iso: string) => `${type}:${id}:${jourIso(0, new Date(iso))}`

export function rappelsDemain(dossiers: DossierConsole[], contrats: Contrat[], nomDe: (id?: string) => string | undefined): Rappel[] {
  const liste: Rappel[] = []
  for (const d of dossiers) {
    if (!d.rdvLe || !estDemain(d.rdvLe) || d.mode === 'depot' || ['terminee', 'annulee'].includes(d.statut)) continue
    const technicien = nomDe(d.prestataire)
    const quand = minuscule(dateFr(d.rdvLe))
    const qui = d.mode === 'livraison' ? 'notre livreur' : technicien ? `notre technicien ${prenom(technicien)}` : 'notre technicien'
    liste.push({
      cle: cleRappel('rdv', d.code, d.rdvLe),
      titre: `${d.code} · ${d.client}`,
      quand: d.rdvLe,
      detail: `${d.mode === 'livraison' ? 'Récupération' : 'Rendez-vous'} ${quand} · ${technicien ?? 'technicien à choisir'} · ${d.appareil}`,
      telephone: d.telephone,
      message: [
        `Bonjour ${prenom(d.client)},`,
        `petit rappel : ${qui} passe demain, ${quand}, pour votre ${minuscule(d.appareil)}${d.adresse ? ` (${d.adresse})` : ''}.`,
        `Votre code de suivi : *${d.code}*. Suivez votre dossier ici : ${location.origin}/client/suivi/${d.code}`,
        'En cas d’empêchement, répondez simplement à ce message.',
        '',
        signature,
      ].join('\n'),
      vers: `/admin/dossiers?dossier=${d.code}`,
    })
  }
  for (const c of contrats) {
    if (c.statut !== 'actif') continue
    for (const v of c.visites) {
      if (v.statut !== 'planifiee' || !v.prevueLe || !estDemain(v.prevueLe)) continue
      const technicien = nomDe(v.prestataire)
      const quand = minuscule(dateFr(v.prevueLe))
      liste.push({
        cle: cleRappel('visite', v.id, v.prevueLe),
        titre: c.entreprise,
        quand: v.prevueLe,
        detail: `Visite d’entretien ${quand} · ${technicien ?? 'technicien à choisir'}`,
        telephone: c.telephone,
        message: [
          `Bonjour ${prenom(c.nom)},`,
          `petit rappel : notre technicien${technicien ? ` ${prenom(technicien)}` : ''} passe demain, ${quand}, pour la visite d’entretien de ${c.entreprise}${c.adresse ? ` (${c.adresse})` : ''}.`,
          'En cas d’empêchement, répondez simplement à ce message.',
          '',
          signature,
        ].join('\n'),
        vers: `/admin/contrats?contrat=${c.id}`,
      })
    }
  }
  return liste.sort((a, b) => a.quand.localeCompare(b.quand))
}
