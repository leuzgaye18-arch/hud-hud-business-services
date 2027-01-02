import { useEffect, useSyncExternalStore } from 'react'
import { compteOuvert, lireEspace } from '../serveur'
import type { FactureContrat, MoyenContrat, Rythme, StatutVisite } from './contrats'
import type { LigneDevis } from './dossiers'
import type { StatutReprise } from './reprises'
import type { Ton } from '../components/ui'
import { fcfa } from './format'
import { vueStatut } from './statuts'
import { numerosMaquette, useMagasin, type Commande, type Mode, type Moyen, type Statut } from './magasin'

/**
 * Espace réel du client connecté avec Google (migration 0006).
 * « complet » : créé une fois connecté, tout est visible.
 * Sinon : retrouvé par son numéro, seulement le code, l'appareil et le statut.
 */
type DemandeLue = {
  complet: boolean
  code: string
  appareil: string
  statut: string
  creee_le: string
  zone?: string
  estimation_min?: number
  estimation_max?: number
  montant?: number | null
  creneau?: string | null
  /** Migration 0047 : de quoi ranger le dossier et dire ce qui est attendu du client. */
  type?: TypeDossier
  equipement?: string | null
  commande?: string | null
  compatibilite?: Compatibilite | null
  devis?: { etat: EtatDevisClient; montant: number | null; jusqu: string | null; repondu_le: string | null } | null
  rapport_valide?: boolean
  validation?: EtatValidation | null
  fil?: EtatFil
  statut_le?: string
}

/** Migration 0047. */
export type TypeDossier = 'installation' | 'entretien' | 'intervention'
export type Compatibilite = 'a_verifier' | 'compatible' | 'incompatible'
/** Comme devis_etat (0037), vu du client : le brouillon et la proposition du technicien restent « en préparation ». */
export type EtatDevisClient = 'preparation' | 'attente_client' | 'accepte' | 'refuse' | 'expire'
export type EtatValidation = 'attente' | 'confirmee' | 'reserve' | 'auto'
export type EtatFil = 'aucun' | 'propose' | 'ouvert' | 'refuse' | 'ferme'
export type DocumentEquipement = { equipementId: string; equipement: string; type: string; nom: string; le: string }

/** Statuts de la migration 0003 ; le site client n'en connaît que quatre. */
type StatutServeur = Statut | 'a_preparer' | 'prete'

const statutDe = (s: StatutServeur, mode?: Mode): Statut =>
  s === 'a_preparer' ? 'preparation' : s === 'prete' ? (mode && mode !== 'retrait' ? 'livraison' : 'preparation') : s

type CommandeLue =
  | { complet: false; numero: string; statut: StatutServeur; creee_le: string }
  | {
      complet: true
      numero: string
      facture: string
      recu: string
      statut: StatutServeur
      creee_le: string
      nom: string
      telephone: string
      mode: Mode
      zone: string
      adresse: string
      creneau: string
      note: string
      moyen: Moyen
      frais: number
      total: number
      lignes: { nom: string; prix: number; qte: number }[]
      /** Migration 0026. */
      remise?: number
      remise_code?: string | null
    }

/** Migration 0024 : le contrat d'entretien, pour un abonnement relié au compte et activé. */
export type ContratClient = {
  nom: string
  telephone: string
  adresse: string
  debut: string
  rythme: Rythme
  prixMensuel: number
  visitesMois: number
  referent: string | null
  visites: { mois: string; prevueLe?: string; statut: StatutVisite; compteRendu: string; faiteLe?: string }[]
  factures: Omit<FactureContrat, 'id'>[]
}
export type AbonnementClient = {
  complet: boolean
  formule: string
  statut: 'demande' | 'actif' | 'resilie'
  cree_le: string
  entreprise?: string | null
  contrat?: ContratClient | null
}

/** Migration 0024 : intervention terminée du compte, avec son reçu (si encaissée) et sa garantie. */
export type InterventionClient = {
  code: string
  appareil: string
  service: string
  creeLe: string
  recu?: { numero: string; le: string; moyen: string; montant: number }
  garantie?: { mois: number; jusquAu: string; active: boolean }
  retourGarantie: boolean
  remise?: number
  /** Migration 0028 : carnet de l'appareil (fin de l'intervention, pièces posées, bon signé). */
  finLe?: string
  pieces?: { nom: string; quantite: number }[]
  signature?: { le: string; nom: string | null }
  /** Migration 0029 : détail du prix et points de fidélité déduits. */
  lignes?: LigneDevis[]
  fidelite?: number
  /** Migration 0047 : rapport validé par Hud Hud, lisible sur le suivi. */
  rapportValide?: boolean
  rapportLe?: string
}

/** Migration 0029 : points de fidélité (1 % des réparations payées, 1 point = 1 FCFA). */
export type FideliteClient = { solde: number; gagnes: number; enCours: number }
export type RepriseClient = { code: string; modele: string; statut: StatutReprise; offre: number | null; creeLe: string }

type ContratLu = {
  nom: string
  telephone: string
  adresse: string
  debut: string
  rythme: Rythme
  prix_mensuel: number
  visites_mois: number
  referent: string | null
  visites: { mois: string; prevue_le: string | null; statut: StatutVisite; compte_rendu: string; faite_le: string | null }[]
  factures: {
    numero: string
    debut: string
    fin: string
    mois: 1 | 3 | 12
    montant: number
    emise_le: string
    paiement_moyen: MoyenContrat | null
    paiement_le: string | null
  }[]
}
type InterventionLue = {
  code: string
  appareil: string
  service: string
  creee_le: string
  recu: { numero: string; le: string; moyen: string; montant: number } | null
  garantie: { mois: number; jusqu_au: string; active: boolean } | null
  retour_garantie: boolean
  /** Migration 0026 : remise déjà déduite de recu.montant. */
  remise?: number
  /** Migration 0028. */
  fin_le?: string | null
  pieces?: { nom: string; quantite: number }[]
  signature?: { le: string; nom: string | null } | null
  lignes?: LigneDevis[]
  fidelite?: number
  rapport_valide?: boolean
  rapport_le?: string | null
}

/** Migration 0026 : code de parrainage du client et avoirs gagnés (2 000 FCFA par filleul). */
export type ParrainageClient = { code: string; filleuls: number; gagnes: number; disponible: number; enCours: number }
export type MessageClient = { objet: string; dossier: string; message: string; cree_le: string; reponse: string | null; repondu_le: string | null }

export type DemandeClient = {
  code: string
  complet: boolean
  groupe: 'attente' | 'cours' | 'termine'
  badge: string
  /** Couleur du badge : la même que sur la page de suivi (statuts.ts). */
  ton: Ton
  objet: string
  resume: string
  /** Migration 0047 (absents en démonstration et pour les demandes faites avant la connexion). */
  statut?: string
  type?: TypeDossier
  equipement?: string
  commande?: string
  compatibilite?: Compatibilite
  devis?: { etat: EtatDevisClient; montant?: number; jusqu?: string; reponduLe?: string }
  rapportValide?: boolean
  validation?: EtatValidation
  fil?: EtatFil
  creeLe?: string
  statutLe?: string
}

export type ResumeCommande = { numero: string; statut: Statut; date: string }

export type EspaceClient = {
  demandes: DemandeClient[]
  commandes: Commande[]
  anciennesCommandes: ResumeCommande[]
  abonnements: AbonnementClient[]
  messages: MessageClient[]
  interventions: InterventionClient[]
  parrainage?: ParrainageClient
  fidelite?: FideliteClient
  reprises: RepriseClient[]
  /** Migration 0047. */
  documentsEquipements: DocumentEquipement[]
  equipements?: number
}


const jour = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })

function demande(d: DemandeLue): DemandeClient {
  // Noms communs à l'espace client et à la page de suivi (statuts.ts).
  const { groupe, client: badge, ton } = vueStatut(d.statut)
  const prix =
    d.montant != null
      ? `Montant confirmé ${fcfa(d.montant)}`
      : d.estimation_max === 0
        ? 'Tarif à confirmer par Hud Hud'
        : d.estimation_min != null && d.estimation_max != null
        ? `Estimation ${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}`
        : ''
  const resume = d.complet
    ? [d.zone, d.creneau || 'Créneau à confirmer', prix].filter(Boolean).join(' · ')
    : `Demande du ${jour(d.creee_le)}, faite avec votre numéro avant la connexion.`
  return {
    code: d.code,
    complet: d.complet,
    groupe,
    badge,
    ton,
    objet: d.appareil,
    resume,
    statut: d.statut,
    creeLe: d.creee_le,
    ...(d.type && { type: d.type }),
    ...(d.equipement && { equipement: d.equipement }),
    ...(d.commande && { commande: d.commande }),
    ...(d.compatibilite && { compatibilite: d.compatibilite }),
    ...(d.devis && {
      devis: {
        etat: d.devis.etat,
        ...(d.devis.montant != null && { montant: d.devis.montant }),
        ...(d.devis.jusqu && { jusqu: d.devis.jusqu }),
        ...(d.devis.repondu_le && { reponduLe: d.devis.repondu_le }),
      },
    }),
    ...(d.rapport_valide !== undefined && { rapportValide: d.rapport_valide }),
    ...(d.validation && { validation: d.validation }),
    ...(d.fil && { fil: d.fil }),
    ...(d.statut_le && { statutLe: d.statut_le }),
  }
}

function commande(c: Extract<CommandeLue, { complet: true }>): Commande {
  return {
    numero: c.numero,
    facture: c.facture,
    recu: c.recu,
    date: c.creee_le,
    articles: c.lignes.map((l) => ({ nom: l.nom, detail: '', prix: l.prix, qte: l.qte })),
    livraison: { mode: c.mode, nom: c.nom, telephone: c.telephone.replace(/^\+221(\d{2})(\d{3})(\d{2})(\d{2})$/, '+221 $1 $2 $3 $4'), zone: c.zone, adresse: c.adresse, creneau: c.creneau, note: c.note },
    moyen: c.moyen,
    statut: statutDe(c.statut, c.mode),
    transmise: true,
    ...(c.remise ? { remise: { code: c.remise_code ?? 'Code promo', montant: c.remise } } : {}),
  }
}

function lire(brut: unknown): EspaceClient {
  const r = (brut ?? {}) as {
    demandes?: DemandeLue[]
    commandes?: CommandeLue[]
    abonnements?: (Omit<AbonnementClient, 'contrat'> & { contrat?: ContratLu | null })[]
    messages?: MessageClient[]
    interventions?: InterventionLue[]
    parrainage?: { code: string; filleuls: number; gagnes: number; disponible: number; en_cours: number }
    fidelite?: { solde: number; gagnes: number; en_cours: number }
    reprises?: { code: string; modele: string; statut: StatutReprise; offre: number | null; cree_le: string }[]
    /** Migration 0041 : commande de la boutique → dossier d'installation. */
    installations?: { numero: string; code: string; statut: string }[]
    /** Migration 0047. */
    documents_equipements?: { equipement_id: string; equipement: string; type: string; nom: string; le: string }[]
    equipements?: number
  }
  const commandes = r.commandes ?? []
  const installationDe = new Map((r.installations ?? []).map((x) => [x.numero, x.code]))
  return {
    demandes: (r.demandes ?? []).map(demande),
    commandes: commandes.flatMap((c) => {
      if (!c.complet) return []
      const code = installationDe.get(c.numero)
      return [{ ...commande(c), ...(code && { installation: code }) }]
    }),
    anciennesCommandes: commandes.flatMap((c) => (c.complet ? [] : [{ numero: c.numero, statut: statutDe(c.statut), date: c.creee_le }])),
    abonnements: (r.abonnements ?? []).map((b) => ({ ...b, contrat: b.contrat ? contrat(b.contrat) : null })),
    messages: r.messages ?? [],
    interventions: (r.interventions ?? []).map((i) => ({
      code: i.code,
      appareil: i.appareil,
      service: i.service,
      creeLe: i.creee_le,
      recu: i.recu ?? undefined,
      garantie: i.garantie ? { mois: i.garantie.mois, jusquAu: i.garantie.jusqu_au, active: i.garantie.active } : undefined,
      retourGarantie: i.retour_garantie,
      remise: i.remise,
      finLe: i.fin_le ?? undefined,
      pieces: i.pieces ?? [],
      signature: i.signature ?? undefined,
      lignes: i.lignes,
      fidelite: i.fidelite,
      ...(i.rapport_valide && { rapportValide: true }),
      ...(i.rapport_le && { rapportLe: i.rapport_le }),
    })),
    fidelite: r.fidelite ? { solde: r.fidelite.solde, gagnes: r.fidelite.gagnes, enCours: r.fidelite.en_cours } : undefined,
    reprises: (r.reprises ?? []).map((x) => ({ code: x.code, modele: x.modele, statut: x.statut, offre: x.offre, creeLe: x.cree_le })),
    documentsEquipements: (r.documents_equipements ?? []).map((x) => ({ equipementId: x.equipement_id, equipement: x.equipement, type: x.type, nom: x.nom, le: x.le })),
    ...(r.equipements !== undefined && { equipements: r.equipements }),
    parrainage: r.parrainage
      ? { code: r.parrainage.code, filleuls: r.parrainage.filleuls, gagnes: r.parrainage.gagnes, disponible: r.parrainage.disponible, enCours: r.parrainage.en_cours }
      : undefined,
  }
}

const contrat = (c: ContratLu): ContratClient => ({
  nom: c.nom,
  telephone: c.telephone.replace(/^\+221(\d{2})(\d{3})(\d{2})(\d{2})$/, '+221 $1 $2 $3 $4'),
  adresse: c.adresse,
  debut: c.debut,
  rythme: c.rythme,
  prixMensuel: c.prix_mensuel,
  visitesMois: c.visites_mois,
  referent: c.referent,
  visites: c.visites.map((v) => ({
    mois: v.mois,
    prevueLe: v.prevue_le ?? undefined,
    statut: v.statut,
    compteRendu: v.compte_rendu,
    faiteLe: v.faite_le ?? undefined,
  })),
  factures: c.factures.map((f) => ({
    numero: f.numero,
    debut: f.debut,
    fin: f.fin,
    mois: f.mois,
    montant: f.montant,
    emiseLe: f.emise_le,
    paiement: f.paiement_moyen && f.paiement_le ? { moyen: f.paiement_moyen, le: f.paiement_le } : undefined,
  })),
})

/* ---------- Mémoire partagée par l'espace et les pages de commandes ---------- */

type Etat = { etat: 'chargement' } | { etat: 'pret'; espace: EspaceClient } | { etat: 'erreur' }

let etat: Etat = { etat: 'chargement' }
let enCours: Promise<void> | undefined
const abonnes = new Set<() => void>()
const publier = (e: Etat) => {
  etat = e
  abonnes.forEach((f) => f())
}

/** Relit l'espace sur le serveur ; les pages abonnées se mettent à jour. */
export function rechargerEspace() {
  enCours = lireEspace()
    .then((brut) => publier({ etat: 'pret', espace: lire(brut) }))
    .catch(() => publier({ etat: 'erreur' }))
  return enCours
}

/** À chaque retour sur l'espace : relit seulement si une lecture a déjà eu lieu. */
export function rafraichirEspace() {
  if (etat.etat !== 'chargement') void rechargerEspace()
}

/** À la connexion et à la déconnexion : rien de l'ancien compte ne reste affiché. */
export function oublierEspace() {
  enCours = undefined
  publier({ etat: 'chargement' })
}

/** null pour un compte de démonstration ; sinon l'état de l'espace réel. */
export function useEspaceClient(): Etat | null {
  const google = Boolean(useMagasin().session?.google)
  const actif = google && compteOuvert()
  const lu = useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )
  useEffect(() => {
    if (actif && !enCours) void rechargerEspace()
  }, [actif])
  return actif ? lu : null
}

/**
 * Commandes à montrer au client. Compte Google : celles du serveur, plus les commandes de ce navigateur
 * que le serveur ne connaît pas (paiement mobile de démonstration), sans les exemples de la maquette.
 */
export function useCommandesClient(): { commandes: Commande[]; chargement: boolean } {
  const { commandes: locales } = useMagasin()
  const espace = useEspaceClient()
  if (!espace) return { commandes: locales, chargement: false }
  if (espace.etat !== 'pret') return { commandes: locales.filter((c) => !numerosMaquette.has(c.numero)), chargement: espace.etat === 'chargement' }
  const serveur = espace.espace.commandes.map((c) => {
    // Même commande passée dans ce navigateur : on garde ses photos, le serveur donne le statut.
    const ici = locales.find((l) => l.numero === c.numero)
    return ici ? { ...ici, statut: c.statut, transmise: true } : c
  })
  const connus = new Set(serveur.map((c) => c.numero))
  const autres = locales.filter((c) => !connus.has(c.numero) && !numerosMaquette.has(c.numero))
  return { commandes: [...serveur, ...autres].sort((a, b) => b.date.localeCompare(a.date)), chargement: false }
}
