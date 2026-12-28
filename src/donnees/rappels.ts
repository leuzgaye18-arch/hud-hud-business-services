import type { CommandeConsole, DossierConsole } from './console'
import { concerneClim, FORFAIT_CLIM, textePrix } from './deplacement'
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
    // Migration 0034 : pour une clim, le message propose le forfait de nettoyage.
    const clim = concerneClim(d)
    liste.push({
      cle: `entretien:${d.code}`,
      titre: `${d.code} · ${d.client}`,
      quand: echeance.toISOString(),
      detail: clim
        ? `Nettoyage de clim conseillé · intervention du ${dateFr(fin, false).toLowerCase()}`
        : `Entretien conseillé · ${minuscule(d.appareil)} réparé le ${dateFr(fin, false).toLowerCase()}`,
      telephone: d.telephone,
      message: [
        `Bonjour ${prenom(d.client)},`,
        clim
          ? `il y a six mois, Hud Hud est intervenu sur votre climatiseur (dossier *${d.code}*).`
          : `il y a six mois, Hud Hud est intervenu sur votre ${minuscule(d.appareil)} (dossier *${d.code}*).`,
        clim
          ? `Un nettoyage tous les six mois garde la clim efficace et réduit la facture d’électricité : ${textePrix(FORFAIT_CLIM)} par clim, déplacement compris. Voulez-vous fixer un rendez-vous ?`
          : 'Un petit entretien (nettoyage, contrôle, mises à jour) le garde en forme plus longtemps. Voulez-vous fixer un rendez-vous ?',
        `Demandez votre devis ici : ${location.origin}/client/devis`,
        '',
        signature,
      ].join('\n'),
      vers: `/admin/dossiers?dossier=${d.code}`,
    })
  }
  return liste
}

/* ---------- Migration 0034 : campagne de nettoyage des clims, en mars ---------- */

/** Mois de la campagne (0 = janvier) : mars, avant la chaleur. */
export const MOIS_CAMPAGNE_CLIM = 2
const chiffres = (t: string) => t.replace(/\D/g, '')
const achatClim = (c: CommandeConsole) => c.statut === 'livree' && c.lignes.some(([nom]) => /climatis|\bsplit\b/i.test(nom))

/**
 * En mars, chaque client qui a une clim (intervention terminée sur une clim, ou clim achetée en boutique)
 * est à prévenir une fois : clé « clim:ANNÉE:NUMÉRO ». Pas de rappel s'il a déjà demandé une intervention clim cette année.
 */
export function campagneClim(dossiers: DossierConsole[], commandes: CommandeConsole[], maintenant = new Date()): Rappel[] {
  // Jusqu'au 30 mars : un client noté « prévenu » le 1er reste lu comme prévenu (rappels des 30 derniers jours).
  if (maintenant.getMonth() !== MOIS_CAMPAGNE_CLIM || maintenant.getDate() > 30) return []
  const annee = maintenant.getFullYear()
  const debut = `${annee}-01-01`
  const clients = new Map<string, { nom: string; telephone: string; vers: string; origine: string }>()
  for (const d of dossiers) {
    if (d.statut !== 'terminee' || !d.telephone || !concerneClim(d)) continue
    const n = chiffres(d.telephone)
    if (!clients.has(n)) clients.set(n, { nom: d.client, telephone: d.telephone, vers: `/admin/dossiers?dossier=${d.code}`, origine: `intervention ${d.code}` })
  }
  for (const c of commandes) {
    if (!achatClim(c) || !c.telephone) continue
    const n = chiffres(c.telephone)
    if (!clients.has(n)) clients.set(n, { nom: c.client, telephone: c.telephone, vers: `/admin/commandes/${c.numero}`, origine: `achat ${c.numero}` })
  }
  const liste: Rappel[] = []
  for (const [n, c] of clients) {
    const dejaFait = dossiers.some((d) => chiffres(d.telephone) === n && concerneClim(d) && (d.creeLe ?? '') >= debut)
    if (dejaFait) continue
    liste.push({
      cle: `clim:${annee}:${n}`,
      titre: c.nom,
      quand: `${annee}-03-01T09:00:00`,
      detail: `Campagne clim avant la chaleur · ${c.origine}`,
      telephone: c.telephone,
      message: [
        `Bonjour ${prenom(c.nom)},`,
        'la chaleur arrive : c’est le bon moment pour faire nettoyer votre climatiseur.',
        `Un nettoyage garde la clim efficace et réduit la facture d’électricité : ${textePrix(FORFAIT_CLIM)} par clim, déplacement compris.`,
        `Demandez votre rendez-vous ici : ${location.origin}/client/devis ou répondez simplement à ce message.`,
        '',
        signature,
      ].join('\n'),
      vers: c.vers,
    })
  }
  return liste.sort((a, b) => a.titre.localeCompare(b.titre))
}
