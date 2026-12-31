/**
 * Lot 5 de la refonte (Figma page 04, « Phase 5 · Notifications et propositions ») : ce que Hud Hud dit au technicien
 * sur ses missions. Tout se déduit de ses missions (mes_missions) : rien de plus n'est stocké sur le serveur.
 * Les notifications lues sont retenues sur l'appareil du technicien.
 */
import { useSyncExternalStore } from 'react'
import type { Ton } from '../components/ui'
import type { DossierConsole } from './console'
import { estDemain } from './dates'

export type NotificationTechnicien = { id: string; code: string; titre: string; texte: string; etat: string; ton: Ton; vers: string; le?: string }

const CLE_LUES = 'hudhud-notifications-technicien-lues'
const CLE_BROUILLONS = 'hudhud-propositions-brouillons'

export function notificationsTechnicien(missions: DossierConsole[]): NotificationTechnicien[] {
  const liste: NotificationTechnicien[] = []
  for (const d of missions) {
    const vers = `/prestataire/missions/${d.code}`
    if (d.statut === 'sollicite')
      liste.push({ id: `mission-${d.code}`, code: d.code, titre: `Nouvelle mission ${d.code}`, texte: `${d.service} · ${d.zone}`, etat: 'À accepter', ton: 'orange', vers: `/prestataire/missions?dossier=${d.code}`, le: d.creeLe })
    if (d.rdvLe && estDemain(d.rdvLe) && d.statut !== 'terminee' && d.statut !== 'annulee')
      liste.push({ id: `rdv-${d.code}-${d.rdvLe}`, code: d.code, titre: `${d.code} · rendez-vous demain`, texte: `${d.appareil} · ${d.zone}`, etat: 'Demain', ton: 'info', vers, le: d.rdvLe })
    const p = d.propositions?.[0]
    if (p?.statut === 'correction')
      liste.push({ id: `proposition-${p.id}-correction`, code: d.code, titre: `${d.code} · correction demandée`, texte: p.note ? `Hud Hud : ${p.note}` : 'Hud Hud vous demande de revoir la proposition.', etat: 'À corriger', ton: 'orange', vers: `/prestataire/missions/${d.code}/proposition`, le: p.decideLe })
    if (p?.statut === 'validee') {
      const client = d.reponseDevis?.reponse
      liste.push({
        id: `proposition-${p.id}-validee-${client ?? 'attente'}`,
        code: d.code,
        titre: `${d.code} · proposition validée`,
        texte: client === 'acceptee' ? 'Le client a accepté : la réparation peut commencer.' : client === 'refusee' ? 'Le client a refusé le devis.' : 'Hud Hud recueille l’accord du client.',
        etat: client === 'acceptee' ? 'Accepté par le client' : client === 'refusee' ? 'Refusé par le client' : 'En attente du client',
        ton: client === 'acceptee' ? 'succes' : client === 'refusee' ? 'neutre' : 'info',
        vers,
        le: d.reponseDevis?.le ?? p.decideLe,
      })
    }
    if (p?.statut === 'refusee')
      liste.push({ id: `proposition-${p.id}-refusee`, code: d.code, titre: `${d.code} · proposition refusée`, texte: p.note ? `Hud Hud : ${p.note}` : 'Hud Hud n’a pas retenu la proposition.', etat: 'Refusée', ton: 'neutre', vers, le: p.decideLe })
    if (d.rapportEnvoye && d.statut !== 'terminee')
      liste.push({ id: `rapport-${d.code}`, code: d.code, titre: `${d.code} · rapport transmis`, texte: 'Hud Hud le vérifie avant envoi au client.', etat: 'En validation', ton: 'neutre', vers })
    for (const r of d.recuperees ?? [])
      if (r.statut !== 'proposee')
        liste.push({ id: `recuperee-${r.id}-${r.statut}`, code: d.code, titre: `${d.code} · pièce récupérée`, texte: `${r.quantite} × ${r.nom}`, etat: r.statut === 'acceptee' ? 'Entrée en stock' : 'Refusée', ton: r.statut === 'acceptee' ? 'succes' : 'neutre', vers })
  }
  return liste.sort((a, b) => (b.le ?? '').localeCompare(a.le ?? ''))
}

/* ---------- Notifications lues (sur cet appareil) ---------- */

const abonnes = new Set<() => void>()
let lues: string[] = lire(CLE_LUES, [])
let brouillons: Record<string, Brouillon> = lire(CLE_BROUILLONS, {})

function lire<T>(cle: string, defaut: T): T {
  try {
    return JSON.parse(localStorage.getItem(cle) ?? '') as T
  } catch {
    return defaut
  }
}
function prevenir() {
  for (const f of abonnes) f()
}
const abonner = (f: () => void) => {
  abonnes.add(f)
  return () => abonnes.delete(f)
}

export function useNotificationsLues() {
  return useSyncExternalStore(abonner, () => lues)
}

export function marquerLues(ids: string[]) {
  lues = [...new Set([...lues, ...ids])].slice(-300)
  localStorage.setItem(CLE_LUES, JSON.stringify(lues))
  prevenir()
}

/* ---------- Brouillons de proposition (sur cet appareil, jamais envoyés) ---------- */

export type Brouillon = { travaux: string; duree: string; materiel: string; le: string }

export function useBrouillons() {
  return useSyncExternalStore(abonner, () => brouillons)
}

export function garderBrouillon(code: string, b: Omit<Brouillon, 'le'> | null) {
  const suite = { ...brouillons }
  if (b) suite[code] = { ...b, le: new Date().toISOString() }
  else delete suite[code]
  brouillons = suite
  localStorage.setItem(CLE_BROUILLONS, JSON.stringify(brouillons))
  prevenir()
}

/** La durée estimée voyage dans le constat : Hud Hud la lit avec le reste. */
export const MARQUE_DUREE = 'Durée estimée : '
export const assemblerConstat = (travaux: string, duree: string) => (duree.trim() ? `${travaux.trim()}\n${MARQUE_DUREE}${duree.trim()}` : travaux.trim())
export function separerConstat(constat: string) {
  const i = constat.lastIndexOf(`\n${MARQUE_DUREE}`)
  return i < 0 ? { travaux: constat, duree: '' } : { travaux: constat.slice(0, i), duree: constat.slice(i + MARQUE_DUREE.length + 1) }
}
