import { useSyncExternalStore } from 'react'
import { agirMission, compteOuvert, enregistrerDisponibilite, envoyerCompteRendu, lireMissions, noterPiecesMission, type ActionMission } from '../serveur'
import { etatConsole, tachesDe, useConsole, type Disponibilite, type DossierConsole, type Prestataire } from './console'
import { dateFr } from './dates'
import { fcfa } from './format'
import { messagesStock, type ChoixPiece, type PieceAtelier } from './stock'

/** Visite d'entretien confiée au technicien (migration 0024). */
export type VisiteTechnicien = {
  id: string
  mois: string
  prevueLe?: string
  statut: 'a_planifier' | 'planifiee' | 'faite' | 'annulee'
  compteRendu: string
  faiteLe?: string
  entreprise: string
  formule: string
  contact: string
  adresse: string
  note: string
}

/**
 * Espace du prestataire connecté avec Google : ses vraies missions (migration 0008).
 * Le compte de démonstration (identifiant et mot de passe) garde les exemples de console.ts.
 */

type Reponse = {
  prestataire: {
    id: string
    nom: string
    experience: string
    specialites: string[]
    zones: string[]
    dispo: Disponibilite
    terminees: number
    volume: number
    note: number | null
    /** Migration 0023 : pourcentage, total déjà versé ; volume = total de ses parts. */
    part_pourcent?: number
    recu?: number
  }
  versements?: { montant: number; moyen: 'especes' | 'wave' | 'orange_money'; le: string }[]
  /** Migration 0024. */
  pieces?: PieceAtelier[]
  visites?: {
    id: string
    mois: string
    prevue_le: string | null
    statut: VisiteTechnicien['statut']
    compte_rendu: string
    faite_le: string | null
    entreprise: string
    formule: string
    contact: string
    adresse: string
    note: string
  }[]
  missions: {
    code: string
    creee_le: string
    service: string
    appareil: string
    zone: string
    detail: string
    creneau: string | null
    rdv_le?: string | null
    part_prestataire?: number | null
    retour_garantie?: boolean
    estimation_min: number
    estimation_max: number
    montant_confirme: number | null
    statut: string
    instructions: string
    en_route: boolean
    arrivee_le: string | null
    mode?: DossierConsole['mode']
    pris_en_charge_le?: string | null
    taches: [string, boolean][]
    rapport: DossierConsole['rapport'] | null
    rapport_le: string | null
    note: number | null
    commentaire: string | null
    pieces?: { piece: string; nom: string; quantite: number }[]
  }[]
}

type Contenu = { moi: Prestataire; missions: DossierConsole[]; pieces: PieceAtelier[]; visites: VisiteTechnicien[] }
export type EspacePrestataire = ({ etat: 'chargement' | 'erreur' | 'ferme' } & Contenu) | ({ etat: 'pret' } & Contenu)

const versStatut: Record<string, DossierConsole['statut']> = {
  recue: 'nouvelle',
  attente: 'attente',
  sollicite: 'sollicite',
  affectee: 'acceptee',
  diagnostic: 'diagnostic',
  en_cours: 'cours',
  suspendue: 'suspendue',
  terminee: 'terminee',
  annulee: 'annulee',
}

const deux = (n: number) => String(n).padStart(2, '0')
/** Même forme que heure() de console.ts : « 14 h 05 ». */
const heureDe = (iso: string) => {
  const d = new Date(iso)
  return `${deux(d.getHours())} h ${deux(d.getMinutes())}`
}

const profilVide = (nom: string): Prestataire => ({
  id: '',
  nom: nom || 'Prestataire',
  photo: '',
  specialite: '',
  services: [],
  zone: '',
  zones: [],
  annees: 0,
  statut: 'valide',
  dispo: 'disponible',
  competences: '',
  appareils: '',
  justificatifs: '',
  terminees: 0,
  note: 0,
  volume: fcfa(0),
})

function traduire(r: Reponse): Contenu {
  const p = r.prestataire
  const moi: Prestataire = {
    ...profilVide(p.nom),
    id: p.id,
    specialite: p.specialites[0] ?? '',
    services: p.specialites,
    zone: p.zones[0] ?? '',
    zones: p.zones,
    annees: Number.parseInt(p.experience) || 0,
    dispo: p.dispo,
    competences: p.specialites.join(', '),
    terminees: p.terminees,
    note: Number(p.note ?? 0),
    volume: fcfa(p.volume),
    part: p.part_pourcent ?? 70,
    gagne: p.part_pourcent === undefined ? undefined : p.volume,
    recu: p.recu ?? 0,
    versementsRecus: r.versements ?? [],
  }
  const missions: DossierConsole[] = r.missions.map((m) => ({
    code: m.code,
    // Le prestataire ne reçoit ni le nom, ni le numéro, ni l'adresse du client : ils passent par l'administration.
    client: 'Client Hud Hud',
    telephone: '',
    service: m.service,
    appareil: m.appareil,
    zone: m.zone,
    adresse: '',
    creneau: m.rdv_le ? dateFr(m.rdv_le) : (m.creneau ?? 'À confirmer'),
    rdvLe: m.rdv_le ?? undefined,
    partPrestataire: m.part_prestataire ?? undefined,
    retourDe: m.retour_garantie ? 'intervention précédente' : undefined,
    description: m.detail || 'Le client n’a pas ajouté de précision.',
    estimation: `${fcfa(m.estimation_min)} – ${fcfa(m.estimation_max)}`,
    tarif: m.montant_confirme ?? undefined,
    instructions: m.instructions || undefined,
    prestataire: p.id,
    statut: versStatut[m.statut] ?? 'attente',
    enRoute: m.en_route,
    mode: m.mode ?? 'sur_place',
    priseEnCharge: m.pris_en_charge_le ? heureDe(m.pris_en_charge_le) : undefined,
    arrivee: m.arrivee_le ? heureDe(m.arrivee_le) : undefined,
    taches: m.taches.length ? m.taches : tachesDe(m.appareil),
    rapport: m.rapport ?? undefined,
    rapportEnvoye: Boolean(m.rapport_le),
    depart: m.rapport_le ? heureDe(m.rapport_le) : undefined,
    creeLe: m.creee_le,
    avis: m.note ? { note: m.note, commentaire: m.commentaire ?? '' } : undefined,
    pieces: m.pieces,
    historique: [],
  }))
  const visites: VisiteTechnicien[] = (r.visites ?? []).map((v) => ({
    id: v.id,
    mois: v.mois,
    prevueLe: v.prevue_le ?? undefined,
    statut: v.statut,
    compteRendu: v.compte_rendu,
    faiteLe: v.faite_le ?? undefined,
    entreprise: v.entreprise,
    formule: v.formule,
    contact: v.contact,
    adresse: v.adresse,
    note: v.note,
  }))
  return { moi, missions, pieces: r.pieces ?? [], visites }
}

/* ---------- Magasin ---------- */

let espace: EspacePrestataire | null = null
let tour = 0
const abonnes = new Set<() => void>()

function changer(suite: EspacePrestataire | null) {
  espace = suite
  abonnes.forEach((f) => f())
}

/** Vrai pour un prestataire connecté avec Google : ses actions vont au serveur. */
export const missionsReelles = () => Boolean(etatConsole().prestataireGoogle) && compteOuvert()

export async function rechargerMissions() {
  const moi = ++tour
  const nom = etatConsole().prestataireGoogle
  if (!espace) changer({ etat: 'chargement', moi: profilVide(nom), missions: [], pieces: [], visites: [] })
  try {
    const r = traduire((await lireMissions()) as Reponse)
    if (moi === tour) changer({ etat: 'pret', ...r })
  } catch (e) {
    if (moi !== tour) return
    const ferme = (e as { message?: string }).message === 'acces_refuse'
    // Une coupure pendant le travail garde les missions à l'écran ; la prochaine relecture rattrape le retard.
    if (ferme || espace?.etat !== 'pret')
      changer({
        etat: ferme ? 'ferme' : 'erreur',
        moi: espace?.moi ?? profilVide(nom),
        missions: espace?.missions ?? [],
        pieces: espace?.pieces ?? [],
        visites: espace?.visites ?? [],
      })
  }
}

export function oublierMissions() {
  tour++
  changer(null)
}

/** Change une mission à l'écran avant la réponse du serveur (cases à cocher). */
function modifier(code: string, changement: Partial<DossierConsole>) {
  if (espace) changer({ ...espace, missions: espace.missions.map((d) => (d.code === code ? { ...d, ...changement } : d)) })
}

const messages: Record<string, string> = {
  etape_invalide: 'Cette mission a changé entre-temps. Elle vient d’être mise à jour.',
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
  motif_requis: 'Indiquez le motif de votre refus (5 caractères au moins).',
  rapport_incomplet: 'Décrivez les travaux réalisés et la durée de l’intervention.',
  signature_requise: 'Faites signer le client, ou cochez « Client absent ou refus » et écrivez la raison (5 caractères au moins).',
  signature_invalide: 'La signature n’a pas pu être lue. Effacez-la et faites signer de nouveau.',
  acces_refuse: 'Votre accès à l’espace prestataire n’est plus ouvert.',
}

/** Rend un message d'erreur, ou une chaîne vide quand l'action est enregistrée. */
export async function agir(code: string, action: ActionMission, valeurs: Record<string, unknown> = {}) {
  if (action === 'taches') modifier(code, { taches: valeurs.taches as [string, boolean][] })
  try {
    await agirMission(code, action, valeurs)
    await rechargerMissions()
    return ''
  } catch (e) {
    await rechargerMissions()
    return messages[(e as { message?: string }).message ?? ''] ?? 'Action impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Pièces posées sur la mission ; le stock de l'atelier suit. Rend '' ou le message d'erreur. */
export async function noterPieces(code: string, pieces: ChoixPiece[]) {
  try {
    await noterPiecesMission(code, pieces)
    return ''
  } catch (e) {
    await rechargerMissions()
    const c = (e as { message?: string }).message ?? ''
    return messagesStock[c] ?? messages[c] ?? 'Enregistrement des pièces impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

export async function compteRenduVisite(visite: string, texte: string) {
  try {
    await envoyerCompteRendu(visite, texte)
    await rechargerMissions()
    return ''
  } catch (e) {
    await rechargerMissions()
    const c = (e as { message?: string }).message ?? ''
    return c === 'compte_rendu_requis'
      ? 'Écrivez un court compte rendu (5 caractères au moins).'
      : (messages[c] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.')
  }
}

export async function changerDisponibilite(dispo: Disponibilite, zones: string[]) {
  try {
    await enregistrerDisponibilite(dispo, zones)
    await rechargerMissions()
    return ''
  } catch {
    return 'Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Les vraies missions, ou null pour le compte de démonstration. */
export function useEspacePrestataire() {
  const { prestataireGoogle } = useConsole()
  const vu = useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => espace,
  )
  if (!prestataireGoogle || !compteOuvert()) return null
  // La lecture est lancée par MiseEnPagePrestataire, à l'ouverture et à chaque changement d'écran.
  return vu ?? { etat: 'chargement' as const, moi: profilVide(prestataireGoogle), missions: [], pieces: [], visites: [] }
}
