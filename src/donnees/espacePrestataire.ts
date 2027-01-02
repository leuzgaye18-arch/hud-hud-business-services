import { useSyncExternalStore } from 'react'
import { agirMission, compteOuvert, enregistrerDisponibilite, prestataireConge, prestataireNote, prestataireProposerDevis, prestataireRecuperee, prestataireRetirerRecuperee, envoyerCompteRendu, lireMissions, noterPiecesMission, type ActionMission } from '../serveur'
import { etatConsole, tachesDe, useConsole, type Disponibilite, type DossierConsole, type Prestataire } from './console'
import { dateFr } from './dates'
import { fcfa } from './format'
import { statutEquipe } from './statuts'
import { messagesStock, type ChoixPiece, type PieceAtelier } from './stock'
import type { ObjectifTechnicien } from './objectifs'
import { messagesConge, type Conge } from './conges'
import { envoyerPhotosEnAttente } from './photosEnAttente'
import { messagesAcompte, messagesNote, type NoteDossier, type RoleNote } from './atelier'
import { messagesControle, type PointControle } from './restitution'
import { messagesRecuperee, type PieceRecuperee } from './diagnostic'
import { messagesDevis, type PropositionMission } from './devis'
import type { CreneauMission, DifficulteMission } from './missionExterne'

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
  /** Migration 0028 : objectif du mois en cours, fixé par le gérant. */
  objectif?: {
    mois: string
    missions: number
    note_min: number | string | null
    retours_max: number | null
    faites: number
    note: number | string | null
    retours: number
  } | null
  /** Migration 0029. */
  conges?: { id: string; du: string; au: string; motif: string; statut: Conge['statut']; note: string }[]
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
    /** Migration 0042 : plus de prix ni d'estimation ; sa part et « prix confirmé ». Anciens champs gardés avant la note. */
    estimation_min?: number
    estimation_max?: number
    montant_confirme?: number | null
    prix_confirme?: boolean
    ma_part?: number | null
    statut: string
    instructions: string
    en_route: boolean
    arrivee_le: string | null
    mode?: DossierConsole['mode']
    pris_en_charge_le?: string | null
    taches: [string, boolean][]
    rapport: DossierConsole['rapport'] | null
    rapport_le: string | null
    /** Migration 0028. */
    devis_reponse?: 'acceptee' | 'refusee' | null
    devis_repondu_le?: string | null
    note: number | null
    commentaire: string | null
    pieces?: { piece: string; nom: string; quantite: number }[]
    /** Migration 0030 : fiche de dépôt, attente de pièce, acompte attendu, notes internes du dossier. */
    depot?: { etat: string; accessoires: string[]; remarques?: string; le: string } | null
    attente_piece?: { depuis: string; arrivee: string | null; note: string } | null
    acompte_attendu?: boolean
    notes?: { id: string; auteur: string; role: RoleNote; texte: string; le: string; moi: boolean }[]
    /** Migration 0031 : option du devis choisie par le client, options encore sans réponse, contrôle déjà envoyé. */
    option_choisie?: string | null
    options_en_attente?: boolean
    controle?: PointControle[] | null
    /** Migration 0032 : pièces récupérables notées par le technicien et décision du gérant. */
    pieces_recuperees?: { id: string; nom: string; quantite: number; note: string; statut: PieceRecuperee['statut']; le: string }[]
    /** Migration 0037 : ses propositions techniques et la réponse de Hud Hud (sans prix). */
    /** Migration 0039 : numéro du client, seulement quand le contact direct est ouvert. */
    telephone_client?: string
    propositions?: { id: string; constat: string; materiel: string; statut: PropositionMission['statut']; note: string; le: string; decide_le: string | null }[]
    /** Migration 0046 : détails du client masqués, contrôle du rapport, difficultés et créneaux. */
    infos_masquees?: 'avant_acceptation' | 'mission_close' | null
    rapport_controle?: 'valide' | 'a_completer' | null
    difficultes?: DifficulteMission[]
    creneaux?: CreneauMission[]
  }[]
}

type Contenu = { moi: Prestataire; missions: DossierConsole[]; pieces: PieceAtelier[]; visites: VisiteTechnicien[]; objectif?: ObjectifTechnicien; conges?: Conge[] }
export type EspacePrestataire = ({ etat: 'chargement' | 'erreur' | 'ferme' } & Contenu) | ({ etat: 'pret' } & Contenu)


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
    // Le prestataire ne reçoit ni le nom, ni l'adresse du client. Son numéro seulement avec le contact direct (0039).
    client: 'Client Hud Hud',
    telephone: m.telephone_client ? m.telephone_client.replace(/^\+221(\d\d)(\d{3})(\d\d)(\d\d)$/, '+221 $1 $2 $3 $4') : '',
    telephoneAutorise: Boolean(m.telephone_client),
    service: m.service,
    appareil: m.appareil,
    zone: m.zone,
    adresse: '',
    creneau: m.rdv_le ? dateFr(m.rdv_le) : (m.creneau ?? 'À confirmer'),
    rdvLe: m.rdv_le ?? undefined,
    partPrestataire: m.part_prestataire ?? undefined,
    retourDe: m.retour_garantie ? 'intervention précédente' : undefined,
    description: m.infos_masquees ? '' : m.detail || 'Le client n’a pas ajouté de précision.',
    infosMasquees: m.infos_masquees ?? undefined,
    rapportControle: m.rapport_controle ?? undefined,
    difficultes: m.difficultes ?? [],
    creneauxProposes: m.creneaux ?? [],
    estimation: '',
    prixConfirme: m.prix_confirme ?? m.montant_confirme != null,
    ...(m.ma_part != null && { maPart: m.ma_part }),
    instructions: m.instructions || undefined,
    prestataire: p.id,
    statut: statutEquipe(m.statut),
    enRoute: m.en_route,
    mode: m.mode ?? 'sur_place',
    priseEnCharge: m.pris_en_charge_le ? heureDe(m.pris_en_charge_le) : undefined,
    arrivee: m.arrivee_le ? heureDe(m.arrivee_le) : undefined,
    taches: m.taches.length ? m.taches : tachesDe(m.appareil),
    rapport: m.rapport ?? undefined,
    rapportEnvoye: Boolean(m.rapport_le),
    rapportLe: m.rapport_le ?? undefined,
    depart: m.rapport_le ? heureDe(m.rapport_le) : undefined,
    reponseDevis:
      m.devis_reponse && m.devis_repondu_le ? { reponse: m.devis_reponse, le: m.devis_repondu_le, motif: '', rappel: false } : undefined,
    creeLe: m.creee_le,
    avis: m.note ? { note: m.note, commentaire: m.commentaire ?? '' } : undefined,
    pieces: m.pieces,
    depot: m.depot ?? undefined,
    attentePiece: m.attente_piece ? { depuis: m.attente_piece.depuis, arrivee: m.attente_piece.arrivee ?? undefined, note: m.attente_piece.note } : undefined,
    acompteAttendu: m.acompte_attendu || undefined,
    notes: (m.notes ?? []).map((n): NoteDossier => ({ ...n, code: m.code })),
    optionChoisie: m.option_choisie ?? undefined,
    optionsEnAttente: m.options_en_attente || undefined,
    controle: m.controle ?? undefined,
    recuperees: m.pieces_recuperees ?? [],
    propositions: (m.propositions ?? []).map((p): PropositionMission => ({ id: p.id, constat: p.constat, materiel: p.materiel, statut: p.statut, note: p.note, le: p.le, decideLe: p.decide_le ?? undefined })),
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
  const o = r.objectif
  const objectif: ObjectifTechnicien | undefined = o
    ? {
        mois: o.mois,
        missions: o.missions,
        noteMin: o.note_min === null ? undefined : Number(o.note_min),
        retoursMax: o.retours_max ?? undefined,
        faites: o.faites,
        note: o.note === null ? undefined : Number(o.note),
        retours: o.retours,
      }
    : undefined
  const conges: Conge[] = (r.conges ?? []).map((c) => ({ ...c, prestataire: moi.id }))
  return { moi, missions, pieces: r.pieces ?? [], visites, objectif, conges }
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
        objectif: espace?.objectif,
        conges: espace?.conges,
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
  ...messagesNote,
  ...messagesControle,
  acompte_requis: messagesAcompte.acompte_requis,
  etape_invalide: 'Cette mission a changé entre-temps. Elle vient d’être mise à jour.',
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
  motif_requis: 'Indiquez le motif de votre refus (5 caractères au moins).',
  rapport_incomplet: 'Décrivez les travaux réalisés et la durée de l’intervention.',
  complementaire_requis: 'Précisez la réparation complémentaire conseillée (5 caractères au moins).',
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

/** Migration 0030 : note interne sur une de ses missions (vue par l'équipe, jamais par le client). Rend '' ou le message d'erreur. */
export async function noteMission(code: string, texte: string) {
  try {
    await prestataireNote(code, texte.trim())
    await rechargerMissions()
    return ''
  } catch (e) {
    const c = (e as { message?: string }).message ?? ''
    return messages[c] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Migration 0032 : propose une pièce récupérable (nom, quantité) ou retire sa proposition. Rend '' ou le message d'erreur. */
export async function recupereeMission(action: { code: string; nom: string; quantite: number; note: string } | { retirer: string }) {
  try {
    if ('retirer' in action) await prestataireRetirerRecuperee(action.retirer)
    else await prestataireRecuperee(action.code, action.nom.trim(), action.quantite, action.note.trim())
    await rechargerMissions()
    return ''
  } catch (e) {
    const c = (e as { message?: string }).message ?? ''
    return messagesRecuperee[c] ?? messages[c] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Migration 0037 : proposition technique sans prix. Rend '' ou le message d'erreur. */
export async function proposerDevisMission(code: string, constat: string, materiel: string) {
  try {
    await prestataireProposerDevis(code, constat.trim(), materiel.trim())
    await rechargerMissions()
    return ''
  } catch (e) {
    const c = (e as { message?: string }).message ?? ''
    return messagesDevis[c] ?? messages[c] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Migration 0029 : demander ou annuler un congé. Rend '' ou le message d'erreur. */
export async function demanderConge(action: 'demander' | 'annuler', valeurs: Record<string, unknown>) {
  try {
    await prestataireConge(action, valeurs)
    await rechargerMissions()
    return ''
  } catch (e) {
    const c = (e as { message?: string }).message ?? ''
    return messagesConge[c] ?? messages[c] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.'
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

/* ---------- Rapport sans réseau (migration 0028, côté téléphone) ---------- */

/** Rapport final gardé sur le téléphone quand le réseau manque ; il part dès que le réseau revient. */
export type RapportEnAttente = { code: string; pieces?: ChoixPiece[]; valeurs: Record<string, unknown>; depuis: string; erreur?: string }

const CLE_FILE = 'hudhud-rapports-en-attente-v1'
const abonnesFile = new Set<() => void>()
let file: RapportEnAttente[] = (() => {
  try {
    return JSON.parse(localStorage.getItem(CLE_FILE) ?? '[]') as RapportEnAttente[]
  } catch {
    return []
  }
})()

function changerFile(suite: RapportEnAttente[]) {
  file = suite
  try {
    localStorage.setItem(CLE_FILE, JSON.stringify(suite))
  } catch {
    // Mémoire du téléphone pleine : la file reste en mémoire tant que la page est ouverte.
  }
  abonnesFile.forEach((f) => f())
}

export function useRapportsEnAttente() {
  return useSyncExternalStore(
    (f) => {
      abonnesFile.add(f)
      return () => abonnesFile.delete(f)
    },
    () => file,
  )
}

/** Vrai quand l'erreur vient d'une coupure (pas de réseau, serveur injoignable), pas d'un refus du serveur. */
export const coupureReseau = (e: unknown) =>
  (typeof navigator !== 'undefined' && !navigator.onLine) ||
  /failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout/i.test(String((e as { message?: string })?.message ?? e))

/**
 * Pièces puis clôture de la mission. Rend '' (envoyé), 'attente' (gardé sur le téléphone faute de réseau)
 * ou le message d'erreur du serveur.
 */
export async function terminerMission(code: string, pieces: ChoixPiece[] | undefined, valeurs: Record<string, unknown>) {
  let restantes = pieces
  try {
    // Migration 0029 : les photos gardées sans réseau partent avant le rapport.
    await photosAvantRapport(code)
    if (restantes) await noterPiecesMission(code, restantes)
    restantes = undefined
    await agirMission(code, 'terminer', valeurs)
    await rechargerMissions()
    return ''
  } catch (e) {
    if (coupureReseau(e)) {
      changerFile([...file.filter((x) => x.code !== code), { code, pieces: restantes, valeurs, depuis: new Date().toISOString() }])
      return 'attente'
    }
    await rechargerMissions()
    const c = (e as { message?: string }).message ?? ''
    return messagesStock[c] ?? messages[c] ?? 'Action impossible pour le moment. Vérifiez votre connexion et réessayez.'
  }
}

/** Envoie les photos gardées de la mission ; s'il en reste faute de réseau, le rapport attend aussi. */
async function photosAvantRapport(code: string) {
  const reste = await envoyerPhotosEnAttente(code, coupureReseau)
  if (reste > 0) throw new Error('network request failed (photos en attente)')
}

let envoiEnCours = false

/** Renvoie les rapports gardés. Rend le nombre de rapports partis. */
export async function envoyerRapportsEnAttente() {
  if (envoiEnCours || !file.length || !missionsReelles()) return 0
  envoiEnCours = true
  let partis = 0
  try {
    for (const r of [...file]) {
      try {
        await photosAvantRapport(r.code)
        if (r.pieces) {
          await noterPiecesMission(r.code, r.pieces)
          changerFile(file.map((x) => (x.code === r.code ? { ...x, pieces: undefined } : x)))
        }
        await agirMission(r.code, 'terminer', r.valeurs)
        changerFile(file.filter((x) => x.code !== r.code))
        partis++
      } catch (e) {
        if (coupureReseau(e)) break
        const c = (e as { message?: string }).message ?? ''
        // Déjà clôturée (envoi précédent arrivé malgré la coupure) : rien à refaire.
        await rechargerMissions()
        const deja = c === 'etape_invalide' && espace?.missions.find((m) => m.code === r.code)?.statut === 'terminee'
        if (deja) {
          changerFile(file.filter((x) => x.code !== r.code))
          partis++
        } else changerFile(file.map((x) => (x.code === r.code ? { ...x, erreur: messagesStock[c] ?? messages[c] ?? 'Envoi refusé par le serveur.' } : x)))
      }
    }
  } finally {
    envoiEnCours = false
  }
  if (partis) await rechargerMissions()
  return partis
}

/** Retire un rapport bloqué (refusé par le serveur), pour le refaire depuis la mission. */
export const oublierRapport = (code: string) => changerFile(file.filter((x) => x.code !== code))
