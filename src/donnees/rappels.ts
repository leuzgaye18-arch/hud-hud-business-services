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

/** Migration 0028 : six mois après une intervention, proposer un entretien (fenêtre de 30 jours, clé « entretien:CODE »). */
export const MOIS_ENTRETIEN = 6

export function entretiensAProposer(dossiers: DossierConsole[], maintenant = new Date()): Rappel[] {
  const liste: Rappel[] = []
  const finDe = (d: DossierConsole) => d.rapportLe ?? d.paiement?.iso ?? (d.garantie ? `${d.garantie.debut}T12:00:00` : undefined)
  for (const d of dossiers) {
    if (d.statut !== 'terminee' || d.retourDe || !d.telephone) continue
    const fin = finDe(d)
    if (!fin) continue
    const echeance = new Date(fin)
    echeance.setMonth(echeance.getMonth() + MOIS_ENTRETIEN)
    const retard = maintenant.getTime() - echeance.getTime()
    if (retard < 0 || retard > 30 * 864e5) continue
    // Déjà revenu depuis pour le même appareil : pas besoin de rappel.
    if (dossiers.some((x) => x.code !== d.code && x.telephone === d.telephone && x.appareil === d.appareil && (x.creeLe ?? '') > fin)) continue
    liste.push({
      cle: `entretien:${d.code}`,
      titre: `${d.code} · ${d.client}`,
      quand: echeance.toISOString(),
      detail: `Entretien conseillé · ${minuscule(d.appareil)} réparé le ${dateFr(fin, false).toLowerCase()}`,
      telephone: d.telephone,
      message: [
        `Bonjour ${prenom(d.client)},`,
        `il y a six mois, Hud Hud est intervenu sur votre ${minuscule(d.appareil)} (dossier *${d.code}*).`,
        'Un petit entretien (nettoyage, contrôle, mises à jour) le garde en forme plus longtemps. Voulez-vous fixer un rendez-vous ?',
        `Demandez votre devis ici : ${location.origin}/client/devis`,
        '',
        signature,
      ].join('\n'),
      vers: `/admin/dossiers?dossier=${d.code}`,
    })
  }
  return liste
}
