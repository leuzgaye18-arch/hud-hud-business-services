import { useSyncExternalStore } from 'react'
import { clientAdmin, serveurActif } from '../serveur'
import * as demo from './console'
import { moyensFrais, type MoyenFrais } from './console'
import { dateHeure, fcfa } from './format'
import { statutEquipe, statutServeurDe } from './statuts'
import { echeanceContrat, formulesContrat, moyensContrat, preparerContrats, rythmes, type Contrat, type MoyenContrat, type VisiteContrat } from './contrats'
import { relireNonLusAdmin } from './messagerie'
import { appliquerPieces, coutPieces, messagesStock, type ChoixPiece, type Piece } from './stock'
import { messagesCode, netDe, reductionDe, type CodePromo, type ReductionDossier } from './promo'
import { categoriesDepense, messagesDepense, type Depense } from './depenses'
import { messagesEquipe, roles, type Membre, type RoleAdmin } from './equipe'
import { messageCommande, type CommandeFournisseur, type Fournisseur, type StatutCommandeF } from './fournisseurs'
import { messagesCaisse, type Caisse, type MontantsCaisse } from './caisse'
import { messagesObjectif, type Objectif } from './objectifs'
import { messagesConge, type Conge } from './conges'
import { messagesReprise, repriseDepuisServeur, type Reprise } from './reprises'
import { totalLignes, type LigneDevis } from './dossiers'
import { periodeConge } from './conges'
import {
  acompteDuDossier,
  messagesAcompte,
  messagesAttente,
  messagesDepot,
  messagesFactureMensuelle,
  messagesInventaire,
  messagesNote,
  type ClientMensuel,
  type FactureMensuelle,
  type Inventaire,
  type LigneInventaire,
  type NoteDossier,
  type RoleNote,
} from './atelier'
import { bonRestitutionRequis, MAX_OPTIONS, messagesOptions, messagesRelance, messagesRestitution, type OptionDevis, type PointControle, type RelanceImpaye, type Restitution } from './restitution'
import {
  diagnosticDu,
  messagesAttenteClient,
  messagesDiagnostic,
  messagesRecuperee,
  nomOccasion,
  type AttentePieceClient,
  type MoyenDiagnostic,
  type PieceRecuperee,
} from './diagnostic'
import { messagesDevis, type BrouillonDevis, type PropositionDevis } from './devis'
import type { CompteClient } from './organisations'
import type { ContactDirect } from './contactDirect'
import type { AvisEquipe, PropositionPrix } from './droits'
import { actualiserSite, contenuOrigine, type Contenu, type ServicePublie } from './site'
import type {
  Abonnement,
  CommandeConsole,
  DossierConsole,
  EtatConsole,
  Journal,
  Prestataire,
  Reclamation,
  Service,
  Versement,
  StatutCommande,
  StatutPrestataire,
} from './console'

/**
 * Données de l'administration. Avec le serveur : les vraies demandes, réservées aux comptes autorisés.
 * Sans serveur : la démonstration de console.ts. Les deux ne sont jamais mélangées.
 */

type Acces = 'verification' | 'ferme' | 'panne' | 'ouvert'

/** Compte ouvert avec Google par un client ou un prestataire (migration 0005). */
export type CompteGoogle = {
  id: string
  role: 'client' | 'prestataire'
  nom: string
  telephone: string
  courriel: string
  prestataire_id: string | null
  cree_le: string
}
type Etat = EtatConsole & {
  acces: Acces
  nomAdmin: string
  abonnements: Abonnement[]
  /** Faux tant que la migration 0004 n'est pas exécutée. */
  siteInstalle: boolean
  /** Vide tant que la migration 0005 n'est pas exécutée. */
  comptes: CompteGoogle[]
}

const vide: Etat = {
  acces: 'verification',
  nomAdmin: '',
  prestataireConnecte: false,
  prestataireGoogle: '',
  adminConnecte: false,
  alertesLues: [],
  dossiers: [],
  prestataires: [],
  messages: [],
  services: [],
  commandes: [],
  reclamations: [],
  journal: [],
  versements: [],
  pieces: [],
  contrats: [],
  role: 'gerant',
  moiAdmin: '',
  equipe: [],
  codes: [],
  depenses: [],
  rappels: [],
  fournisseurs: [],
  commandesFournisseurs: [],
  caisses: [],
  objectifs: [],
  reprises: [],
  propositionsDevis: [],
  comptesClients: [],
  contactsDirects: [],
  propositionsPrix: [],
  conges: [],
  fidelite: {},
  notes: [],
  inventaires: [],
  clientsMensuels: [],
  facturesMensuelles: [],
  relancesImpayes: [],
  attentesPieces: [],
  piecesRecuperees: [],
  contenu: contenuOrigine,
  horaires: [],
  abonnements: [],
  siteInstalle: false,
  comptes: [],
}

let etat = vide
const abonnes = new Set<() => void>()

function changer(changement: Partial<Etat>) {
  etat = { ...etat, ...changement }
  abonnes.forEach((f) => f())
}

export function useAdmin(): EtatConsole & Partial<Etat> {
  const fictif = demo.useConsole()
  const reel = useSyncExternalStore(
    (f) => {
      abonnes.add(f)
      return () => abonnes.delete(f)
    },
    () => etat,
  )
  return serveurActif ? reel : fictif
}

/* ---------- Du serveur vers les écrans ---------- */

const versPrestataire: Record<string, StatutPrestataire> = {
  recue: 'attente',
  en_etude: 'attente',
  acceptee: 'valide',
  refusee: 'refuse',
  suspendue: 'suspendu',
}
const versCommande: Record<string, StatutCommande> = {
  a_preparer: 'aPreparer',
  preparation: 'preparation',
  prete: 'prete',
  livraison: 'prete',
  livree: 'livree',
  annulee: 'annulee',
}
const retour = <T extends string>(table: Record<string, T>, valeur: T) => Object.keys(table).find((c) => table[c] === valeur)!

/** Métiers des candidatures qui ne portent pas le même nom que les services du devis. */
const serviceDe: Record<string, string> = {
  'Réparation téléphones': 'Réparation de téléphones',
  'Installation réseau': 'Réseau et Wi-Fi',
  'Domotique & sécurité': 'Domotique et sécurité',
}

type Reponse = {
  nom: string
  demandes: {
    code: string
    creee_le: string
    service: string
    appareil: string
    zone: string
    telephone: string
    detail: string
    photo: string
    creneau: string | null
    estimation_min: number
    estimation_max: number
    montant_confirme: number | null
    statut: string
    prestataire_id: string | null
    prestataire_nom?: string | null
    instructions: string
    publication_bloquee: boolean
    restitue: boolean
    note: number | null
    commentaire: string | null
    /** Migration 0008 : ce que le prestataire envoie depuis son espace. */
    en_route?: boolean
    arrivee_le?: string | null
    mode?: DossierConsole['mode']
    pris_en_charge_le?: string | null
    /** Migration 0021. */
    livreur?: string
    frais_livraison_moyen?: MoyenFrais | null
    frais_livraison_payes_le?: string | null
    /** Migration 0022. */
    paiement_moyen?: MoyenFrais | null
    paiement_le?: string | null
    recu_numero?: string | null
    avis_prenom?: string | null
    avis_accord?: boolean | null
    avis_publie?: boolean | null
    /** Migration 0023. */
    rdv_souhait_jour?: string | null
    rdv_souhait_moment?: 'matin' | 'apres_midi' | null
    rdv_le?: string | null
    part_prestataire?: number | null
    garantie_debut?: string | null
    garantie_mois?: number | null
    retour_de?: string | null
    taches?: [string, boolean][]
    rapport?: DossierConsole['rapport'] | null
    rapport_le?: string | null
    /** Migration 0028. */
    devis_reponse?: 'acceptee' | 'refusee' | null
    devis_repondu_le?: string | null
    devis_motif?: string
    devis_rappel?: boolean
    devis_montant?: number | null
    /** Migration 0037. */
    devis_envoye_le?: string | null
    devis_brouillon?: BrouillonDevis | null
    /** Migration 0024. */
    pieces?: { piece: string; nom: string; quantite: number; prix_achat?: number; par: string }[]
    /** Migration 0026. */
    remise_code?: string | null
    remise_type?: ReductionDossier['type'] | null
    remise_valeur?: number | null
    parrain_id?: string | null
    avoir?: number
    /** Migration 0029. */
    devis_lignes?: LigneDevis[] | null
    fidelite?: number
    compte_id?: string | null
    statut_le?: string
    /** Migration 0030. */
    depot?: { etat: string; accessoires: string[]; remarques: string; le: string; par: string } | null
    acompte?: number | null
    acompte_moyen?: MoyenFrais | null
    acompte_le?: string | null
    acompte_du?: number
    /** Migration 0043 : dernière ligne du journal pour ce dossier, même si elle n'est plus envoyée. */
    activite_le?: string | null
    attente_piece_le?: string | null
    attente_piece_note?: string
    attente_commande_id?: string | null
    piece_arrivee_le?: string | null
    facture_mensuelle_id?: string | null
    /** Migration 0031. */
    devis_options?: OptionDevis[] | null
    devis_choix?: number | null
    controle?: PointControle[] | null
    restitution_le?: string | null
    restitution_nom?: string | null
    restitution_refus?: string | null
    restitution_accessoires?: string[] | null
    restitution_par?: string | null
    /** Migration 0032. */
    diagnostic_moyen?: MoyenDiagnostic | null
    diagnostic_montant?: number | null
    diagnostic_le?: string | null
    diagnostic_par?: string | null
    /** Migration 0027. */
    signature_le?: string | null
    signature_nom?: string | null
    signature_refus?: string | null
  }[]
  commandes: {
    numero: string
    facture: string
    nom_client: string
    telephone: string
    mode_reception: string
    zone: string
    adresse: string
    creneau: string
    moyen_paiement: string
    frais_livraison: number
    statut: string
    creee_le: string
    relance_le: string | null
    lignes: { nom: string; prix: number; quantite: number }[] | null
    remise_code?: string | null
    remise?: number
  }[]
  prestataires: {
    id: string
    nom: string
    telephone: string
    specialites: string[]
    zones: string[]
    presentation: string
    statut: string
    dispo?: StatutDispo
    terminees: number
    volume: number
    note: number | null
    part_pourcent?: number
    gagne?: number
    recu?: number
    avis_equipe?: AvisEquipe | null
    note_equipe?: string
    note_equipe_par?: string | null
    note_equipe_le?: string | null
  }[]
  versements?: { id: string; prestataire_id: string; montant: number; moyen: MoyenFrais; note: string; cree_le: string }[]
  /** Migration 0024. */
  pieces?: {
    id: string
    nom: string
    categorie: string
    quantite: number
    prix_achat?: number
    prix_vente: number
    seuil: number
    actif: boolean
    utilisees: number
    fournisseur_id?: string | null
    occasion?: boolean
  }[]
  /** Migration 0029 : congés (équipe), reprises et soldes de fidélité par compte (gérant). */
  conges?: { id: string; prestataire_id: string; du: string; au: string; motif: string; statut: Conge['statut']; note: string; decide_par: string | null }[]
  reprises?: Parameters<typeof repriseDepuisServeur>[0][]
  fidelite?: Record<string, number>
  /** Migration 0030 : notes et inventaires (équipe), entreprises à facture mensuelle (équipe) et leurs factures (gérant). */
  notes?: { id: string; code: string; auteur: string; role: RoleNote; texte: string; le: string; moi: boolean }[]
  inventaires?: {
    id: string
    statut: Inventaire['statut']
    lignes: LigneInventaire[]
    ecarts: number
    note: string
    compte_par: string
    compte_le: string
    decide_par: string | null
    decide_le: string | null
    note_decision: string
  }[]
  clients_mensuels?: ClientMensuel[]
  /** Migration 0031 : relances des impayés (gérant). */
  relances_impayes?: RelanceImpaye[]
  /** Migration 0032 : liste d'attente des pièces et pièces récupérées (équipe). */
  attentes_pieces?: {
    id: string
    piece: string | null
    piece_nom: string | null
    code: string | null
    nom: string
    telephone: string
    note: string
    par: string
    le: string
    disponible_le: string | null
    prevenu_le: string | null
    prevenu_par: string | null
  }[]
  pieces_recuperees?: {
    id: string
    code: string
    appareil: string
    nom: string
    quantite: number
    note: string
    par: string
    role: PieceRecuperee['role']
    le: string
    statut: PieceRecuperee['statut']
    piece: string | null
    decide_par: string | null
    decide_le: string | null
    note_decision: string
  }[]
  /** Migration 0038 : comptes clients avec organisation, adresses ou type entreprise. */
  comptes_clients?: CompteClient[]
  /** Migration 0039 : contact direct des dossiers en cours. */
  contacts_directs?: ContactDirect[]
  /** Migration 0037 : propositions techniques (à l'étude, ou décidées depuis 90 jours). */
  propositions_devis?: {
    id: string
    code: string
    appareil: string
    par: string
    constat: string
    materiel: string
    statut: PropositionDevis['statut']
    note: string
    le: string
    decide_par: string | null
    decide_le: string | null
  }[]
  factures_mensuelles?: {
    id: string
    numero: string
    telephone: string
    entreprise: string
    mois: string
    montant: number
    emise_le: string
    paiement_moyen: MoyenFrais | null
    paiement_le: string | null
    dossiers: string[]
  }[]
  /** Migration 0028 : clôtures de caisse et objectifs des techniciens (gérant). */
  caisses?: { jour: string; attendu: MontantsCaisse; compte: MontantsCaisse; ecart: number; note: string; cloture_par: string; cloture_le: string }[]
  objectifs?: { prestataire_id: string; mois: string; missions: number; note_min: number | string | null; retours_max: number | null }[]
  /** Migration 0027 : rappels faits (tous) ; fournisseurs et commandes (gérant). */
  rappels?: string[]
  fournisseurs?: { id: string; nom: string; whatsapp: string; note: string; actif: boolean }[]
  /** Migration 0041 : commande de la boutique → dossier d'installation. */
  installations?: { numero: string; code: string; statut: string }[]
  /** Migration 0042. */
  propositions_prix?: { id: string; genre: PropositionPrix['genre']; cible: string | null; nom: string; ancien: number | null; nouveau: number; propose_par: string; propose_le: string; statut: PropositionPrix['statut']; decide_par: string | null; decide_le: string | null; motif: string }[]
  commandes_fournisseurs?: {
    id: string
    numero: string
    fournisseur_id: string
    statut: StatutCommandeF
    note: string
    cree_par: string
    cree_le: string
    recue_le: string | null
    total: number
    lignes: { piece: string; nom: string; quantite: number; quantite_recue: number; prix_achat: number }[]
  }[]
  /** Migration 0026 : rôle ; équipe, codes et dépenses pour le gérant seulement. */
  role?: RoleAdmin
  moi?: string
  equipe?: { user_id: string; nom: string; role: RoleAdmin; courriel: string; ajoute_le: string }[]
  codes?: { id: string; code: string; type: CodePromo['type']; valeur: number; cible: CodePromo['cible']; fin: string | null; max_utilisations: number | null; utilisations: number; actif: boolean; note: string }[]
  depenses?: { id: string; le: string; categorie: Depense['categorie']; libelle: string; montant: number; ajoute_par: string; commande_fournisseur_id?: string | null; reprise_id?: string | null }[]
  contrats?: {
    id: string
    formule: string
    entreprise: string
    nom: string
    telephone: string
    statut: Contrat['statut']
    cree_le: string
    debut: string | null
    rythme: Contrat['rythme']
    prix_mensuel: number | null
    visites_mois: number | null
    referent_id: string | null
    adresse: string
    note_contrat: string
    /** Migration 0028. */
    renouvele_jusqu_au?: string | null
    fin_le?: string | null
    visites: {
      id: string
      mois: string
      rang: number
      prevue_le: string | null
      prestataire_id: string | null
      statut: VisiteContrat['statut']
      compte_rendu: string
      faite_le: string | null
      faite_par: string
    }[]
    factures: {
      id: string
      numero: string
      debut: string
      fin: string
      mois: 1 | 3 | 12
      montant: number
      emise_le: string
      paiement_moyen: MoyenContrat | null
      paiement_le: string | null
    }[]
  }[]
  journal: { cree_le: string; acteur: string; action: string; cible: string; details: string }[]
}

type StatutDispo = Prestataire['dispo']

const deux = (n: number) => String(n).padStart(2, '0')
/** Même forme que l'espace prestataire : « 14 h 05 ». */
const heureDe = (iso: string) => {
  const d = new Date(iso)
  return `${deux(d.getHours())} h ${deux(d.getMinutes())}`
}

/** +221771234567 -> « +221 77 123 45 67 » */
const numero = (t: string) => t.replace(/^(?:\+|00)?221(\d\d)(\d{3})(\d\d)(\d\d)$/, '+221 $1 $2 $3 $4')

function traduire(r: Reponse) {
  const noms = new Map(r.commandes.map((c) => [c.telephone, c.nom_client]))
  const journal: Journal[] = r.journal.map(({ cree_le, ...j }) => ({ ...j, date: dateHeure(cree_le) }))

  const derniere = new Map<string, string>()
  for (const j of r.journal) if (!derniere.has(j.cible) || j.cree_le > derniere.get(j.cible)!) derniere.set(j.cible, j.cree_le)

  const installationDe = new Map((r.installations ?? []).map((x) => [x.numero, x.code]))
  const commandeDe = new Map((r.installations ?? []).map((x) => [x.code, x.numero]))
  const dossiers: DossierConsole[] = r.demandes.map((d) => ({
    code: d.code,
    client: noms.get(d.telephone) ?? 'Nom non renseigné',
    telephone: numero(d.telephone),
    service: d.service,
    appareil: d.appareil,
    zone: d.zone,
    adresse: '',
    creneau: d.creneau ?? 'À confirmer',
    description: d.detail || 'Le client n’a pas ajouté de précision.',
    // Migration 0041 : une installation n'a pas d'estimation, le gérant fixe le tarif.
    estimation: commandeDe.has(d.code) ? 'Tarif d’installation à fixer' : `${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}`,
    ...(commandeDe.has(d.code) && { commande: commandeDe.get(d.code) }),
    tarif: d.montant_confirme ?? undefined,
    instructions: d.instructions,
    prestataire: d.prestataire_id ?? undefined,
    ancienPrestataire: d.prestataire_nom ?? undefined,
    statut: statutEquipe(d.statut),
    taches: d.taches ?? [],
    enRoute: d.en_route,
    mode: d.mode ?? 'sur_place',
    priseEnCharge: d.pris_en_charge_le ? heureDe(d.pris_en_charge_le) : undefined,
    livreur: d.livreur || undefined,
    fraisLivraison:
      d.frais_livraison_moyen && d.frais_livraison_payes_le
        ? { moyen: d.frais_livraison_moyen, le: dateHeure(d.frais_livraison_payes_le), iso: d.frais_livraison_payes_le }
        : undefined,
    paiement:
      d.paiement_moyen && d.paiement_le ? { moyen: d.paiement_moyen, le: dateHeure(d.paiement_le), iso: d.paiement_le } : undefined,
    recu: d.recu_numero ?? undefined,
    partPrestataire: d.part_prestataire ?? undefined,
    souhait: d.rdv_souhait_jour ? { jour: d.rdv_souhait_jour, moment: d.rdv_souhait_moment ?? undefined } : undefined,
    rdvLe: d.rdv_le ?? undefined,
    garantie: d.garantie_debut ? { debut: d.garantie_debut, mois: d.garantie_mois ?? 0 } : undefined,
    retourDe: d.retour_de ?? undefined,
    pieces: d.pieces?.map((p) => ({ piece: p.piece, nom: p.nom, quantite: p.quantite, prixAchat: p.prix_achat, par: p.par })),
    reduction:
      d.remise_code && d.remise_type && d.remise_valeur
        ? { code: d.remise_code, type: d.remise_type, valeur: d.remise_valeur, parrainage: Boolean(d.parrain_id) }
        : undefined,
    avoir: d.avoir || undefined,
    lignes: d.devis_lignes ?? undefined,
    fidelite: d.fidelite || undefined,
    compteId: d.compte_id ?? undefined,
    statutLe: d.statut_le,
    depot: d.depot ? { etat: d.depot.etat, accessoires: d.depot.accessoires ?? [], remarques: d.depot.remarques, le: d.depot.le, par: d.depot.par } : undefined,
    acompteDu: d.acompte_du ?? 0,
    acompte: d.acompte && d.acompte_moyen && d.acompte_le ? { montant: d.acompte, moyen: d.acompte_moyen, le: d.acompte_le } : undefined,
    attentePiece: d.attente_piece_le
      ? { depuis: d.attente_piece_le, arrivee: d.piece_arrivee_le ?? undefined, note: d.attente_piece_note ?? '', commande: d.attente_commande_id ?? undefined }
      : undefined,
    factureMensuelle: d.facture_mensuelle_id ?? undefined,
    diagnostic:
      d.diagnostic_moyen && d.diagnostic_le
        ? { moyen: d.diagnostic_moyen, montant: d.diagnostic_montant ?? 0, le: d.diagnostic_le, par: d.diagnostic_par ?? undefined }
        : undefined,
    devisOptions: d.devis_options ?? undefined,
    devisChoix: d.devis_choix ?? undefined,
    devisEnvoyeLe: d.devis_envoye_le ?? undefined,
    devisBrouillon: d.devis_brouillon ?? undefined,
    controle: d.controle ?? undefined,
    restitution: d.restitution_le
      ? {
          le: d.restitution_le,
          nom: d.restitution_nom ?? undefined,
          refus: d.restitution_refus ?? undefined,
          accessoires: d.restitution_accessoires ?? [],
          par: d.restitution_par ?? undefined,
        }
      : undefined,
    arrivee: d.arrivee_le ? heureDe(d.arrivee_le) : undefined,
    rapport: d.rapport ?? undefined,
    rapportEnvoye: Boolean(d.rapport_le),
    rapportLe: d.rapport_le ?? undefined,
    reponseDevis:
      d.devis_reponse && d.devis_repondu_le
        ? { reponse: d.devis_reponse, le: d.devis_repondu_le, motif: d.devis_motif ?? '', rappel: Boolean(d.devis_rappel), montant: d.devis_montant ?? undefined }
        : undefined,
    signature:
      d.signature_le || d.signature_refus
        ? { le: d.signature_le ?? undefined, nom: d.signature_nom ?? undefined, refus: d.signature_refus ?? undefined }
        : undefined,
    depart: d.rapport_le ? heureDe(d.rapport_le) : undefined,
    publicationBloquee: d.publication_bloquee,
    restitue: d.restitue,
    creeLe: d.creee_le,
    activiteLe: d.activite_le ?? derniere.get(d.code) ?? d.creee_le,
    photo: d.photo,
    avis: d.note
      ? {
          note: d.note,
          commentaire: d.commentaire ?? '',
          prenom: d.avis_prenom ?? '',
          accord: Boolean(d.avis_accord),
          publie: Boolean(d.avis_publie),
        }
      : undefined,
    historique: [
      { date: dateHeure(d.creee_le), acteur: 'Client', texte: 'Demande envoyée depuis le site.' },
      ...journal
        .filter((j) => j.cible === d.code)
        .map((j) => ({ date: j.date, acteur: j.acteur, texte: j.details }))
        .reverse(),
    ],
  }))

  const occupes = new Set(dossiers.filter((d) => d.statut === 'diagnostic' || d.statut === 'cours').map((d) => d.prestataire))
  const prestataires: Prestataire[] = r.prestataires.map((p) => {
    const statut = versPrestataire[p.statut]
    return {
      id: p.id,
      nom: p.nom,
      photo: '',
      specialite: p.specialites[0],
      services: p.specialites.map((s) => serviceDe[s] ?? s),
      zone: p.zones[0],
      zones: p.zones,
      annees: 0,
      statut,
      // Celle que le prestataire indique (migration 0008), sinon déduite de ses missions.
      dispo:
        statut === 'refuse' || statut === 'suspendu'
          ? 'indisponible'
          : occupes.has(p.id)
            ? 'intervention'
            : p.dispo && p.dispo !== 'intervention'
              ? p.dispo
              : 'disponible',
      telephone: numero(p.telephone),
      competences: p.specialites.join(', '),
      appareils: p.presentation,
      justificatifs: 'Pièces déposées : voir la carte « Justificatifs » plus bas.',
      terminees: p.terminees,
      note: Number(p.note ?? 0),
      volume: fcfa(p.volume),
      part: p.part_pourcent ?? 70,
      ...(p.avis_equipe && { avisEquipe: p.avis_equipe }),
      ...(p.note_equipe && { noteEquipe: p.note_equipe }),
      ...(p.note_equipe_par && { noteEquipePar: p.note_equipe_par, noteEquipeLe: p.note_equipe_le ?? undefined }),
      gagne: p.gagne ?? 0,
      recu: p.recu ?? 0,
    }
  })
  const versements: Versement[] = (r.versements ?? []).map((v) => ({
    id: v.id,
    prestataire: v.prestataire_id,
    montant: v.montant,
    moyen: v.moyen,
    note: v.note,
    le: v.cree_le,
  }))

  const commandes: CommandeConsole[] = r.commandes.map((c) => ({
    numero: c.numero,
    facture: c.facture,
    client: c.nom_client,
    telephone: numero(c.telephone),
    adresse: c.mode_reception === 'retrait' ? 'Retrait en boutique' : [c.adresse, c.zone].filter(Boolean).join(', '),
    date: c.creee_le,
    lignes: [
      ...(c.lignes ?? []).map((l): [string, number] => [`${l.quantite} × ${l.nom}`, l.prix * l.quantite]),
      ...(c.frais_livraison ? [['Livraison', c.frais_livraison] as [string, number]] : []),
      ...(c.remise ? [[`Code ${c.remise_code ?? 'promo'}`, -c.remise] as [string, number]] : []),
    ],
    paiement: c.moyen_paiement === 'remise' ? 'À la livraison' : c.moyen_paiement,
    creneau: c.creneau,
    statut: versCommande[c.statut],
    relance: c.relance_le ?? undefined,
    ...(installationDe.has(c.numero) && { installation: installationDe.get(c.numero) }),
  }))

  const pieces: Piece[] = (r.pieces ?? []).map((p) => ({
    id: p.id,
    nom: p.nom,
    categorie: p.categorie,
    quantite: p.quantite,
    prixAchat: p.prix_achat ?? 0,
    prixVente: p.prix_vente,
    seuil: p.seuil,
    actif: p.actif,
    utilisees: p.utilisees,
    fournisseur: p.fournisseur_id ?? undefined,
    occasion: p.occasion || undefined,
  }))
  const contrats: Contrat[] = (r.contrats ?? []).map((c) => ({
    id: c.id,
    formule: c.formule,
    entreprise: c.entreprise,
    nom: c.nom,
    telephone: numero(c.telephone),
    statut: c.statut,
    date: c.cree_le,
    debut: c.debut ?? undefined,
    rythme: c.rythme,
    prixMensuel: c.prix_mensuel ?? undefined,
    visitesMois: c.visites_mois ?? undefined,
    referent: c.referent_id ?? undefined,
    adresse: c.adresse,
    note: c.note_contrat,
    renouveleJusquAu: c.renouvele_jusqu_au ?? undefined,
    finLe: c.fin_le ?? undefined,
    visites: c.visites.map((v) => ({
      id: v.id,
      mois: v.mois,
      rang: v.rang,
      prevueLe: v.prevue_le ?? undefined,
      prestataire: v.prestataire_id ?? undefined,
      statut: v.statut,
      compteRendu: v.compte_rendu,
      faiteLe: v.faite_le ?? undefined,
      faitePar: v.faite_par || undefined,
    })),
    factures: c.factures.map((f) => ({
      id: f.id,
      numero: f.numero,
      debut: f.debut,
      fin: f.fin,
      mois: f.mois,
      montant: f.montant,
      emiseLe: f.emise_le,
      paiement: f.paiement_moyen && f.paiement_le ? { moyen: f.paiement_moyen, le: f.paiement_le } : undefined,
    })),
  }))

  const equipe: Membre[] = (r.equipe ?? []).map((m) => ({ id: m.user_id, nom: m.nom, courriel: m.courriel, role: m.role, ajouteLe: m.ajoute_le }))
  const codes: CodePromo[] = (r.codes ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    type: c.type,
    valeur: c.valeur,
    cible: c.cible,
    fin: c.fin ?? undefined,
    max: c.max_utilisations ?? undefined,
    utilisations: c.utilisations,
    actif: c.actif,
    note: c.note,
  }))
  const depenses: Depense[] = (r.depenses ?? []).map((x) => ({
    id: x.id,
    le: x.le,
    categorie: x.categorie,
    libelle: x.libelle,
    montant: x.montant,
    par: x.ajoute_par,
    commandeFournisseur: x.commande_fournisseur_id ?? undefined,
    reprise: x.reprise_id ?? undefined,
  }))
  const fournisseurs: Fournisseur[] = r.fournisseurs ?? []
  const commandesFournisseurs: CommandeFournisseur[] = (r.commandes_fournisseurs ?? []).map((c) => ({
    id: c.id,
    numero: c.numero,
    fournisseur: c.fournisseur_id,
    statut: c.statut,
    note: c.note,
    par: c.cree_par,
    creeLe: c.cree_le,
    recueLe: c.recue_le ?? undefined,
    total: c.total,
    lignes: c.lignes.map((l) => ({ piece: l.piece, nom: l.nom, quantite: l.quantite, quantiteRecue: l.quantite_recue, prixAchat: l.prix_achat })),
  }))
  // Sans la migration 0026, le compte est gérant (seul rôle qui existait).
  const role: RoleAdmin = r.role ?? 'gerant'
  return {
    nomAdmin: r.nom,
    dossiers,
    prestataires,
    commandes,
    journal,
    versements,
    pieces,
    contrats,
    role,
    moiAdmin: r.moi ?? '',
    equipe,
    codes,
    depenses,
    rappels: r.rappels ?? [],
    fournisseurs,
    commandesFournisseurs,
    conges: (r.conges ?? []).map((c): Conge => ({
      id: c.id,
      prestataire: c.prestataire_id,
      du: c.du,
      au: c.au,
      motif: c.motif,
      statut: c.statut,
      note: c.note,
      decidePar: c.decide_par ?? undefined,
    })),
    reprises: (r.reprises ?? []).map(repriseDepuisServeur),
    fidelite: r.fidelite ?? {},
    notes: r.notes ?? [],
    inventaires: (r.inventaires ?? []).map((i): Inventaire => ({
      id: i.id,
      statut: i.statut,
      lignes: i.lignes,
      ecarts: i.ecarts,
      note: i.note,
      comptePar: i.compte_par,
      compteLe: i.compte_le,
      decidePar: i.decide_par ?? undefined,
      decideLe: i.decide_le ?? undefined,
      noteDecision: i.note_decision || undefined,
    })),
    clientsMensuels: (r.clients_mensuels ?? []).map((c) => ({ ...c, telephone: numero(c.telephone) })),
    relancesImpayes: r.relances_impayes ?? [],
    attentesPieces: (r.attentes_pieces ?? []).map((a): AttentePieceClient => ({
      id: a.id,
      piece: a.piece ?? undefined,
      pieceNom: a.piece_nom ?? undefined,
      code: a.code ?? undefined,
      nom: a.nom || (dossiers.find((d) => d.code === a.code)?.client.replace('Nom non renseigné', '') ?? ''),
      telephone: numero(a.telephone),
      note: a.note,
      par: a.par,
      le: a.le,
      disponibleLe: a.disponible_le ?? undefined,
      prevenuLe: a.prevenu_le ?? undefined,
      prevenuPar: a.prevenu_par ?? undefined,
    })),
    piecesRecuperees: (r.pieces_recuperees ?? []).map((x): PieceRecuperee => ({
      id: x.id,
      code: x.code,
      appareil: x.appareil,
      nom: x.nom,
      quantite: x.quantite,
      note: x.note,
      par: x.par,
      role: x.role,
      le: x.le,
      statut: x.statut,
      piece: x.piece ?? undefined,
      decidePar: x.decide_par ?? undefined,
      decideLe: x.decide_le ?? undefined,
      noteDecision: x.note_decision || undefined,
    })),
    comptesClients: (r.comptes_clients ?? []).map((c) => ({ ...c, telephone: numero(c.telephone) })),
    contactsDirects: r.contacts_directs ?? [],
    propositionsPrix: (r.propositions_prix ?? []).map((p): PropositionPrix => ({
      id: p.id,
      genre: p.genre,
      ...(p.cible && { cible: p.cible }),
      nom: p.nom,
      ...(p.ancien !== null && { ancien: p.ancien }),
      nouveau: p.nouveau,
      proposePar: p.propose_par,
      proposeLe: p.propose_le,
      statut: p.statut,
      ...(p.decide_par && { decidePar: p.decide_par }),
      ...(p.decide_le && { decideLe: p.decide_le }),
      motif: p.motif,
    })),
    propositionsDevis: (r.propositions_devis ?? []).map((p): PropositionDevis => ({
      id: p.id,
      code: p.code,
      appareil: p.appareil,
      par: p.par,
      constat: p.constat,
      materiel: p.materiel,
      statut: p.statut,
      note: p.note,
      le: p.le,
      decidePar: p.decide_par ?? undefined,
      decideLe: p.decide_le ?? undefined,
    })),
    facturesMensuelles: (r.factures_mensuelles ?? []).map((f): FactureMensuelle => ({
      id: f.id,
      numero: f.numero,
      telephone: numero(f.telephone),
      entreprise: f.entreprise,
      mois: f.mois,
      montant: f.montant,
      emiseLe: f.emise_le,
      paiement: f.paiement_moyen && f.paiement_le ? { moyen: f.paiement_moyen, le: f.paiement_le } : undefined,
      dossiers: f.dossiers,
    })),
    caisses: (r.caisses ?? []).map((c): Caisse => ({ jour: c.jour, attendu: c.attendu, compte: c.compte, ecart: c.ecart, note: c.note, par: c.cloture_par, le: c.cloture_le })),
    objectifs: (r.objectifs ?? []).map((o): Objectif => ({
      prestataire: o.prestataire_id,
      mois: o.mois,
      missions: o.missions,
      noteMin: o.note_min === null ? undefined : Number(o.note_min),
      retoursMax: o.retours_max ?? undefined,
    })),
  }
}

type ReponseSite = {
  contenu: Partial<Contenu>
  services: ServicePublie[]
  messages: {
    id: string
    cree_le: string
    nom: string
    telephone: string
    objet: string
    dossier: string
    message: string
    reponse: string | null
  }[]
  abonnements: (Omit<Abonnement, 'date'> & { cree_le: string })[]
}

const traduireSite = (r: ReponseSite): Partial<Etat> => ({
  siteInstalle: true,
  contenu: { ...contenuOrigine, ...r.contenu },
  services: r.services,
  reclamations: r.messages.map((m) => ({
    id: m.id,
    titre: `${m.objet || 'Message'} (${m.nom})`,
    texte: [m.message, m.dossier && `Dossier : ${m.dossier}`].filter(Boolean).join('\n'),
    reponse: m.reponse ?? undefined,
    telephone: numero(m.telephone),
    date: m.cree_le,
  })),
  abonnements: r.abonnements.map(({ cree_le, ...a }) => ({ ...a, telephone: numero(a.telephone), date: cree_le })),
})

/* ---------- Accès ---------- */

const refuse = 'Ce compte n’a pas accès à l’administration.'
let tour = 0

/** Relit tout. Une réponse plus ancienne qu'une autre déjà demandée est ignorée. */
async function charger() {
  const moi = ++tour
  // Messages des prestataires pas encore lus (migration 0014), relus avec le reste.
  relireNonLusAdmin()
  const supabase = await clientAdmin()
  // Visites du mois et factures des échéances arrivées (migration 0024) ; sans elle, le reste se charge quand même.
  await supabase.rpc('admin_preparer_contrats')
  const [{ data, error }, site, comptes] = await Promise.all([
    supabase.rpc('admin_donnees'),
    supabase.rpc('admin_site'),
    supabase.rpc('admin_comptes'),
  ])
  if (error) throw error
  if (moi !== tour) return
  changer({
    ...traduire(data as Reponse),
    // Sans la migration 0004, le reste de l'administration fonctionne quand même.
    ...(!site.error && traduireSite(site.data as ReponseSite)),
    comptes: comptes.error ? [] : (comptes.data as CompteGoogle[]).map((c) => ({ ...c, telephone: numero(c.telephone) })),
    acces: 'ouvert',
    adminConnecte: true,
  })
}

export async function verifierAcces() {
  try {
    const { data } = await (await clientAdmin()).auth.getSession()
    if (!data.session) return changer({ ...vide, acces: 'ferme' })
    await charger()
  } catch (e) {
    if ((e as Error).message === 'acces_refuse') await quitter()
    // Une coupure pendant le travail garde l'écran en place ; la prochaine relecture rattrape le retard.
    else if (etat.acces !== 'ouvert') changer({ acces: 'panne' })
  }
}

/** Rend un message d'erreur, ou une chaîne vide quand l'accès est ouvert. */
export async function connecterAdmin(email: string, password: string) {
  try {
    const { error } = await (await clientAdmin()).auth.signInWithPassword({ email, password })
    if (error)
      return error.code === 'invalid_credentials'
        ? 'Courriel ou mot de passe incorrect.'
        : error.status === 429
          ? 'Trop d’essais. Patientez quelques minutes avant de recommencer.'
          : 'Connexion impossible pour le moment. Vérifiez votre connexion et réessayez.'
    await charger()
    return ''
  } catch (e) {
    await quitter()
    return (e as Error).message === 'acces_refuse' ? refuse : 'Connexion impossible pour le moment. Réessayez.'
  }
}

export async function quitter() {
  if (!serveurActif) return demo.ecrire({ adminConnecte: false })
  tour++
  changer({ ...vide, acces: 'ferme' })
  await (await clientAdmin()).auth.signOut({ scope: 'local' })
}

/** Adresse de la photo, valable dix minutes. */
/** Migration 0031 : image de la signature du bon de restitution. */
export async function lireSignatureRestitution(code: string): Promise<string | null> {
  const { data, error } = await (await clientAdmin()).rpc('admin_signature_restitution', { p_code: code })
  return error ? null : ((data as string | null) ?? null)
}

/** Migration 0027 : image de la signature du client (lue seulement quand la fiche du dossier l'affiche). */
export async function lireSignature(code: string): Promise<string | null> {
  const { data, error } = await (await clientAdmin()).rpc('admin_signature', { p_code: code })
  return error ? null : ((data as string | null) ?? null)
}

export async function lienPhoto(nom: string) {
  const { data } = await (await clientAdmin()).storage.from('photos-demandes').createSignedUrl(nom, 600)
  return data?.signedUrl
}

/* ---------- Actions : chacune échoue avec une erreur si le serveur refuse ---------- */

async function agir(fonction: string, valeurs: Record<string, unknown>) {
  const { error } = await (await clientAdmin()).rpc(fonction, valeurs)
  if (error) throw error
  // L'action est enregistrée : une relecture ratée ne doit pas la faire passer pour un échec.
  await verifierAcces()
}

export async function majDossier(code: string, ch: Partial<DossierConsole>, texte: string) {
  if (!serveurActif) {
    const d = demo.etatConsole().dossiers.find((x) => x.code === code)
    // Comme demandes_exiger_acompte et demandes_fin_attente (0030).
    if (d && ch.statut && ch.statut !== d.statut) {
      const commence = (s: string) => s === 'cours' || s === 'terminee'
      if (commence(ch.statut) && !commence(d.statut) && !d.acompte && acompteDuDossier({ ...d, ...ch }, demo.etatConsole().clientsMensuels, false) > 0)
        throw new Error('acompte_requis')
      if (ch.statut === 'terminee' || ch.statut === 'annulee') ch = { ...ch, attentePiece: undefined }
    }
    // Comme demandes_exiger_restitution et demandes_options_devis (0031).
    if (d && ch.restitue && !d.restitue && bonRestitutionRequis(d) && !d.restitution && !ch.restitution) throw new Error('restitution_requise')
    // Comme demandes_envoi_devis (0037) : seul le gérant change le prix.
    if (d && ch.tarif !== undefined && ch.tarif !== d.tarif && demo.etatConsole().role === 'secretaire') throw new Error('reserve_gerant')
    if (d && ch.tarif !== undefined && ch.tarif !== d.tarif && !('devisOptions' in ch) && !('devisChoix' in ch))
      ch = { ...ch, devisOptions: undefined, devisChoix: undefined }
    return demo.majDossier(code, ch, texte)
  }
  await agir('admin_maj_demande', {
    p_code: code,
    p_changement: {
      statut: ch.statut && statutServeurDe(ch.statut),
      montant: ch.tarif,
      prestataire: 'prestataire' in ch ? (ch.prestataire ?? null) : undefined,
      instructions: ch.instructions,
      publication_bloquee: ch.publicationBloquee,
      restitue: ch.restitue,
    },
    p_texte: texte,
  })
}

/** L'appareil est arrivé à l'atelier : récupéré par le livreur, ou déposé par le client. */
export async function priseEnCharge(d: DossierConsole) {
  const texte = d.mode === 'livraison' ? 'Appareil récupéré par le livreur.' : 'Appareil déposé à l’atelier.'
  if (!serveurActif) return demo.majDossier(d.code, { priseEnCharge: demo.heure() }, texte)
  await agir('admin_prise_en_charge', { p_code: d.code })
}

/** Livreur choisi et encaissement des 2 500 FCFA de la course aller (moyen vide : pas encore encaissés). */
export async function enregistrerLivraison(d: DossierConsole, livreur: string, moyen: MoyenFrais | '') {
  const nom = livreur.trim().slice(0, 80)
  if (!serveurActif) {
    const textes = [
      nom !== (d.livreur ?? '') && (nom ? `Livreur : ${nom}.` : 'Livreur retiré.'),
      moyen !== (d.fraisLivraison?.moyen ?? '') &&
        (moyen ? `Frais de livraison encaissés : 2 500 FCFA (${moyensFrais[moyen]}).` : 'Encaissement des frais de livraison annulé.'),
    ].filter(Boolean)
    if (!textes.length) return
    return demo.majDossier(
      d.code,
      {
        livreur: nom || undefined,
        fraisLivraison: moyen ? (d.fraisLivraison?.moyen ? { ...d.fraisLivraison, moyen } : { moyen, le: dateHeure(new Date().toISOString()) }) : undefined,
      },
      textes.join(' '),
    )
  }
  await agir('admin_livraison', { p_code: d.code, p_livreur: nom, p_moyen: moyen })
}

/** Paiement de la réparation (moyen vide : pas encore encaissé). Un reçu numéroté est créé au premier encaissement. */
export async function enregistrerPaiement(d: DossierConsole, moyen: MoyenFrais | '', viaFacture = false) {
  if (moyen === (d.paiement?.moyen ?? '')) return
  // Migration 0030 : un dossier rangé dans une facture mensuelle se règle avec elle.
  if (d.factureMensuelle && !viaFacture) throw new Error('facture_mensuelle')
  if (!serveurActif) {
    const recu = moyen ? (d.recu ?? demo.prochainRecu()) : d.recu
    const p = demo.etatConsole().prestataires.find((x) => x.id === d.prestataire)
    const garder = d.paiement && d.partPrestataire !== undefined
    const taux = !moyen || !p ? undefined : garder ? d.partTaux : (p.part ?? 70)
    const pieces = coutPieces(d.pieces)
    const part = !moyen || !p ? undefined : garder ? d.partPrestataire : demo.partCalculee(d.tarif ?? 0, taux, pieces)
    return demo.majDossier(
      d.code,
      {
        paiement: moyen
          ? d.paiement
            ? { ...d.paiement, moyen }
            : { moyen, le: dateHeure(new Date().toISOString()), iso: new Date().toISOString() }
          : undefined,
        recu,
        partPrestataire: part,
        partTaux: part === undefined ? undefined : taux,
        ...(moyen && !d.paiement && d.compteId && gagnerPointsDemo(d)),
        ...(!moyen && d.paiement && d.compteId && retirerPointsDemo(d)),
      },
      moyen
        ? `Intervention encaissée : ${fcfa(d.tarif ?? 0)} (${moyensFrais[moyen]}). Reçu ${recu}.${
            part === undefined ? '' : ` Part du technicien : ${fcfa(part)}${pieces > 0 && !garder ? ` (${taux} % après ${fcfa(pieces)} de pièces).` : '.'}`
          }`
        : 'Encaissement de l’intervention annulé.',
    )
  }
  await agir('admin_paiement', { p_code: d.code, p_moyen: moyen })
}

/** Fixe (date ISO) ou retire (vide) le rendez-vous ; le client le voit dans son suivi. */
export async function fixerRendezVous(d: DossierConsole, iso: string) {
  if ((iso || undefined) === d.rdvLe) return
  if (!serveurActif) {
    const texte = !iso
      ? 'Rendez-vous annulé : nous vous recontactons pour en fixer un autre.'
      : d.mode === 'livraison'
        ? `Passage du livreur prévu le ${demo.dateFr(iso).toLowerCase()}.`
        : `Rendez-vous confirmé : ${demo.dateFr(iso).toLowerCase()}.`
    return demo.majDossier(d.code, { rdvLe: iso || undefined, creneau: iso ? demo.dateFr(iso) : 'À confirmer' }, texte)
  }
  await agir('admin_rendez_vous', { p_code: d.code, p_le: iso ? new Date(iso).toISOString() : null })
}

/** Durée de la garantie en mois (0 : sans garantie). */
export async function changerGarantie(d: DossierConsole, mois: number) {
  if (!d.garantie || d.garantie.mois === mois) return
  if (!serveurActif) {
    const fin = demo.finGarantie({ ...d.garantie, mois })
    demo.majDossier(d.code, { garantie: { ...d.garantie, mois } })
    return demo.journaliser('GARANTIE', d.code, fin ? `Garantie : ${mois} mois, jusqu’au ${demo.dateFr(fin, false).toLowerCase()}.` : 'Intervention sans garantie.')
  }
  await agir('admin_garantie', { p_code: d.code, p_mois: mois })
}

/** Pourcentage des réparations encaissées qui revient au technicien. */
export async function changerPart(p: Prestataire, pourcent: number) {
  if ((p.part ?? 70) === pourcent) return
  if (!serveurActif) {
    demo.majPrestataire(p.id, { part: pourcent })
    return demo.journaliser('PART PRESTATAIRE', p.nom, `Part du technicien : ${pourcent} % du prix payé, pièces déduites (avant : ${p.part ?? 70} %).`)
  }
  await agir('admin_part_prestataire', { p_id: p.id, p_pourcent: pourcent })
}

/** Note un versement fait au technicien. */
export async function ajouterVersement(p: Prestataire, montant: number, moyen: MoyenFrais, note: string) {
  const texte = note.trim().slice(0, 200)
  if (!serveurActif) {
    const v: Versement = { id: `v${Date.now()}`, prestataire: p.id, montant, moyen, note: texte, le: new Date().toISOString() }
    demo.ecrire({ versements: [v, ...demo.etatConsole().versements] })
    return demo.journaliser('VERSEMENT', p.nom, `Versement au technicien : ${fcfa(montant)} (${moyensFrais[moyen]}).${texte ? ` ${texte}` : ''}`)
  }
  await agir('admin_versement', { p_id: p.id, p_montant: montant, p_moyen: moyen, p_note: texte })
}

export async function supprimerVersement(v: Versement, nom: string) {
  if (!serveurActif) {
    demo.ecrire({ versements: demo.etatConsole().versements.filter((x) => x.id !== v.id) })
    return demo.journaliser('VERSEMENT', nom, `Versement de ${fcfa(v.montant)} supprimé (saisie erronée).`)
  }
  await agir('admin_supprimer_versement', { p_versement: v.id })
}

/* ---------- Stock de pièces (migration 0024) ---------- */

const echec = (e: unknown, messages: Record<string, string>) =>
  messages[(e as { message?: string }).message ?? ''] ?? 'Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.'

/** Lance l'action ; rend '' quand elle est enregistrée, sinon le message à afficher. */
async function essayer(action: () => Promise<unknown> | unknown, messages: Record<string, string>) {
  try {
    const code = await action()
    return typeof code === 'string' && code ? (messages[code] ?? code) : ''
  } catch (e) {
    return echec(e, messages)
  }
}

export type ValeursPiece = Pick<Piece, 'nom' | 'categorie' | 'quantite' | 'prixAchat' | 'prixVente' | 'seuil' | 'actif'>

/** Crée (id nul) ou modifie une pièce. La quantité ne compte qu'à la création. */
export const enregistrerPiece = (id: string | null, v: ValeursPiece) =>
  essayer(() => {
    if (serveurActif)
      return agir('admin_piece', {
        p_id: id,
        p_piece: { nom: v.nom, categorie: v.categorie, quantite: v.quantite, prix_achat: v.prixAchat, prix_vente: v.prixVente, seuil: v.seuil, actif: v.actif },
      })
    const { pieces } = demo.etatConsole()
    const nom = v.nom.trim()
    if (nom.length < 2) return 'piece_invalide'
    if (pieces.some((p) => p.nom.toLowerCase() === nom.toLowerCase() && p.id !== id)) return 'piece_existe'
    if (!id) {
      demo.ecrire({ pieces: [...pieces, { ...v, nom, id: `pc${Date.now()}`, utilisees: 0 }] })
      return demo.journaliser('STOCK', nom, `Pièce ajoutée au stock : ${v.quantite} en stock, achat ${fcfa(v.prixAchat)}, vente ${fcfa(v.prixVente)}.`)
    }
    demo.ecrire({ pieces: pieces.map((p) => (p.id === id ? { ...p, ...v, nom, quantite: p.quantite } : p)) })
    demo.journaliser('STOCK', nom, v.actif ? 'Fiche de la pièce modifiée.' : 'Pièce retirée de la liste (plus utilisée).')
  }, messagesStock)

/** Réapprovisionnement (ajout positif) ou correction d'inventaire (négatif). */
export const ajusterStock = (p: Piece, ajout: number, note: string) =>
  essayer(() => {
    if (serveurActif) return agir('admin_stock', { p_id: p.id, p_ajout: ajout, p_note: note.trim().slice(0, 200) })
    if (!Number.isInteger(ajout) || !ajout) return 'quantite_invalide'
    if (p.quantite + ajout < 0) return 'stock_insuffisant'
    demo.ecrire({ pieces: demo.etatConsole().pieces.map((x) => (x.id === p.id ? { ...x, quantite: x.quantite + ajout } : x)) })
    demo.journaliser(
      'STOCK',
      p.nom,
      `${ajout > 0 ? `Réapprovisionnement : +${ajout}` : `Correction du stock : ${ajout}`} (stock : ${p.quantite + ajout}).${note.trim() ? ` ${note.trim()}` : ''}`,
    )
  }, { ...messagesStock, stock_insuffisant: 'Le stock ne peut pas descendre sous zéro.' })

export const supprimerPiece = (p: Piece) =>
  essayer(() => {
    if (serveurActif) return agir('admin_supprimer_piece', { p_id: p.id })
    const { pieces, dossiers } = demo.etatConsole()
    if (p.utilisees > 0 || dossiers.some((d) => d.pieces?.some((x) => x.piece === p.id))) return 'piece_utilisee'
    demo.ecrire({ pieces: pieces.filter((x) => x.id !== p.id) })
    demo.journaliser('STOCK', p.nom, 'Pièce supprimée du stock.')
  }, messagesStock)

/** Remplace les pièces notées sur un dossier ; le stock suit. */
export const changerPiecesDossier = (d: DossierConsole, choix: ChoixPiece[], acteur?: string) =>
  essayer(() => {
    if (serveurActif) return agir('admin_pieces_dossier', { p_code: d.code, p_pieces: choix })
    return appliquerPiecesDemo(d, choix, acteur)
  }, messagesStock)

/** Démonstration : pièces du dossier et stock, comme fixer_pieces (0024). Rend le code d'erreur ou ''. */
export function appliquerPiecesDemo(d: DossierConsole, choix: ChoixPiece[], acteur = 'Administration Hud Hud') {
  const r = appliquerPieces(demo.etatConsole().pieces, d.pieces ?? [], choix, acteur)
  if (typeof r === 'string') return r
  if (!r.texte) return ''
  demo.ecrire({ pieces: r.stock })
  demo.majDossier(d.code, { pieces: r.pieces })
  demo.journaliser('PIÈCES', d.code, r.texte, acteur)
  // Comme le serveur : pièces corrigées après l'encaissement, la part suit avec le pourcentage gardé.
  if (d.paiement && d.partPrestataire !== undefined) {
    const part = demo.partCalculee(d.tarif ?? 0, d.partTaux ?? 70, coutPieces(r.pieces))
    if (part !== d.partPrestataire) {
      demo.majDossier(d.code, { partPrestataire: part })
      demo.journaliser('PART PRESTATAIRE', d.code, `Pièces modifiées après l’encaissement : part du technicien ${fcfa(d.partPrestataire)} → ${fcfa(part)}.`, 'Système')
    }
  }
  return ''
}

/* ---------- Contrats d'entretien (migration 0024) ---------- */

const messagesContrat: Record<string, string> = {
  contrat_invalide: 'Vérifiez les réglages du contrat (date, prix, nombre de visites).',
  prestataire_introuvable: 'Ce technicien n’est plus disponible. Choisissez-en un autre.',
  debut_fixe: 'Une facture a déjà été émise : la date de début ne peut plus changer.',
  date_invalide: 'Choisissez une date dans l’année qui vient.',
  compte_rendu_requis: 'Écrivez un court compte rendu (5 caractères au moins).',
  etape_invalide: 'Cette visite a changé entre-temps. La page vient d’être mise à jour.',
  visite_introuvable: 'Cette visite n’existe plus.',
  moyen_invalide: 'Choisissez un moyen de paiement.',
}

export type ReglagesContrat = Partial<Pick<Contrat, 'statut' | 'debut' | 'rythme' | 'prixMensuel' | 'visitesMois' | 'adresse' | 'note'>> & {
  referent?: string | null
}

const statutsContrat = { actif: 'Contrat activé', resilie: 'Contrat résilié', demande: 'Contrat remis en demande' }

/** Démonstration : rejoue preparer_contrats. */
export const preparerContratsDemo = () => {
  const { contrats } = demo.etatConsole()
  const suite = preparerContrats(contrats)
  if (JSON.stringify(suite) !== JSON.stringify(contrats)) demo.ecrire({ contrats: suite })
}

export const reglerContrat = (c: Contrat, r: ReglagesContrat) =>
  essayer(() => {
    if (serveurActif)
      return agir('admin_contrat', {
        p_id: c.id,
        p_valeurs: {
          statut: r.statut,
          debut: r.debut,
          rythme: r.rythme,
          prix_mensuel: r.prixMensuel,
          visites_mois: r.visitesMois,
          referent: r.referent,
          adresse: r.adresse,
          note: r.note,
        },
      })
    if (r.debut !== undefined && r.debut !== c.debut && c.factures.length) return 'debut_fixe'
    const n: Contrat = {
      ...c,
      ...Object.fromEntries(Object.entries(r).filter(([, x]) => x !== undefined)),
      referent: r.referent === undefined ? c.referent : (r.referent ?? undefined),
    }
    if (n.statut === 'actif') {
      n.debut ??= demo.aujourdhuiIso()
      n.prixMensuel ??= formulesContrat[n.formule]?.prix
      n.visitesMois ??= formulesContrat[n.formule]?.visites
    }
    if (n.referent !== c.referent) n.visites = n.visites.map((v) => (v.statut === 'a_planifier' ? { ...v, prestataire: n.referent } : v))
    const nom = n.referent ? demo.etatConsole().prestataires.find((p) => p.id === n.referent)?.nom : undefined
    const details = [
      n.statut !== c.statut && statutsContrat[n.statut],
      n.debut !== c.debut && n.debut && `début le ${demo.dateFr(n.debut, false).toLowerCase()}`,
      n.rythme !== c.rythme && `paiement ${rythmes[n.rythme].nom.toLowerCase()}${n.rythme === 'annuel' ? ' (un mois offert)' : ''}`,
      n.prixMensuel !== c.prixMensuel && n.prixMensuel !== undefined && `${fcfa(n.prixMensuel)} par mois`,
      n.visitesMois !== c.visitesMois && n.visitesMois !== undefined && `${n.visitesMois} visite(s) par mois`,
      n.referent !== c.referent && (nom ? `référent : ${nom}` : 'sans référent'),
      (n.adresse !== c.adresse || n.note !== c.note) && 'coordonnées du site mises à jour',
    ].filter(Boolean) as string[]
    demo.ecrire({ contrats: preparerContrats(demo.etatConsole().contrats.map((x) => (x.id === c.id ? n : x))) })
    if (details.length) {
      const texte = details.join(', ')
      demo.journaliser('CONTRAT', c.entreprise, `${texte[0].toUpperCase()}${texte.slice(1)}.`)
    }
  }, messagesContrat)

export type ActionVisite = 'planifier' | 'faite' | 'annuler' | 'retablir'

export const agirVisite = (c: Contrat, v: VisiteContrat, action: ActionVisite, valeurs: { le?: string; prestataire?: string; compteRendu?: string } = {}) =>
  essayer(() => {
    if (serveurActif)
      return agir('admin_visite', {
        p_id: v.id,
        p_action: action,
        p_valeurs: { le: valeurs.le ? new Date(valeurs.le).toISOString() : '', prestataire: valeurs.prestataire ?? '', compte_rendu: valeurs.compteRendu ?? '' },
      })
    return visiteDemo(c, v, action, valeurs, 'Administration Hud Hud')
  }, messagesContrat)

/** Démonstration : même règle que admin_visite / prestataire_visite. Rend le code d'erreur ou ''. */
export function visiteDemo(c: Contrat, v: VisiteContrat, action: ActionVisite, valeurs: { le?: string; prestataire?: string; compteRendu?: string }, acteur: string) {
  const ouverte = v.statut === 'a_planifier' || v.statut === 'planifiee'
  let suite: VisiteContrat
  let texte: string
  if (action === 'planifier' && ouverte) {
    const nom = valeurs.prestataire && demo.etatConsole().prestataires.find((p) => p.id === valeurs.prestataire)?.nom
    suite = { ...v, prevueLe: valeurs.le || undefined, prestataire: valeurs.prestataire || undefined, statut: valeurs.le ? 'planifiee' : 'a_planifier' }
    texte = valeurs.le ? `Visite d’entretien prévue le ${demo.dateFr(valeurs.le).toLowerCase()}${nom ? ` avec ${nom}` : ''}.` : 'Visite d’entretien à replanifier.'
  } else if (action === 'faite' && ouverte) {
    const cr = (valeurs.compteRendu ?? '').trim().slice(0, 2000)
    if (cr.length < 5) return 'compte_rendu_requis'
    const maintenant = new Date().toISOString()
    suite = { ...v, statut: 'faite', compteRendu: cr, faiteLe: maintenant, faitePar: acteur, prevueLe: v.prevueLe ?? maintenant }
    texte = `Visite d’entretien faite : ${cr}`
  } else if (action === 'annuler' && ouverte) {
    suite = { ...v, statut: 'annulee' }
    texte = 'Visite d’entretien annulée.'
  } else if (action === 'retablir' && v.statut === 'annulee' && c.statut === 'actif') {
    suite = { ...v, statut: v.prevueLe ? 'planifiee' : 'a_planifier' }
    texte = 'Visite d’entretien rétablie.'
  } else return 'etape_invalide'
  demo.ecrire({
    contrats: demo.etatConsole().contrats.map((x) => (x.id === c.id ? { ...x, visites: x.visites.map((y) => (y.id === v.id ? suite : y)) } : x)),
  })
  demo.journaliser('VISITE', c.entreprise, texte, acteur)
  return ''
}

/** Encaissement d'une facture de contrat (moyen vide : annulé). */
export const encaisserFactureContrat = (c: Contrat, f: Contrat['factures'][number], moyen: MoyenContrat | '') =>
  essayer(() => {
    if (moyen === (f.paiement?.moyen ?? '')) return
    if (serveurActif) return agir('admin_facture_contrat', { p_id: f.id, p_moyen: moyen })
    demo.ecrire({
      contrats: demo.etatConsole().contrats.map((x) =>
        x.id === c.id
          ? {
              ...x,
              factures: x.factures.map((y) =>
                y.id === f.id ? { ...y, paiement: moyen ? { moyen, le: y.paiement?.le ?? new Date().toISOString() } : undefined } : y,
              ),
            }
          : x,
      ),
    })
    demo.journaliser(
      'FACTURE CONTRAT',
      c.entreprise,
      moyen ? `Facture ${f.numero} encaissée : ${fcfa(f.montant)} (${moyensContrat[moyen].toLowerCase()}).` : `Encaissement de la facture ${f.numero} annulé.`,
    )
  }, messagesContrat)

/** Publie ou retire un avis client de la page d'accueil (accord du client exigé pour publier). */
export async function publierAvis(d: DossierConsole, publie: boolean) {
  if (!d.avis || Boolean(d.avis.publie) === publie) return
  if (publie && !d.avis.accord) throw new Error('accord_absent')
  if (!serveurActif) {
    demo.majDossier(d.code, { avis: { ...d.avis, publie } })
    return demo.journaliser('AVIS', d.code, publie ? 'Avis publié sur le site.' : 'Avis retiré du site.')
  }
  await agir('admin_publier_avis', { p_code: d.code, p_publie: publie })
}

/** Note au journal qu'un message WhatsApp de relance a été préparé pour ce dossier. */
export async function noterRelanceDossier(d: DossierConsole, titre: string) {
  if (!serveurActif) return demo.journaliser('RELANCE', d.code, `Message WhatsApp préparé : ${titre}.`)
  await agir('admin_noter_relance', { p_code: d.code, p_titre: titre })
}

export async function affecter(d: DossierConsole, p: Prestataire, instructions: string, tarif?: number) {
  if (!serveurActif) return demo.affecter(d, p, instructions, tarif)
  await majDossier(
    d.code,
    { prestataire: p.id, statut: 'sollicite', instructions, ...(tarif && { tarif }) },
    `Mission proposée au prestataire ${p.nom}.`,
  )
}

export async function deciderPrestataire(p: Prestataire, statut: StatutPrestataire, motif: string) {
  if (!serveurActif) {
    if (demo.etatConsole().role === 'secretaire') throw new Error('reserve_gerant')
    return demo.deciderPrestataire(p, statut, motif)
  }
  await agir('admin_decider_prestataire', { p_id: p.id, p_statut: retour(versPrestataire, statut), p_motif: motif })
}

export async function majCommande(c: CommandeConsole, statut: StatutCommande) {
  if (serveurActif) return agir('admin_maj_commande', { p_numero: c.numero, p_statut: retour(versCommande, statut) })
  demo.majCommande(c.numero, { statut })
  demo.journaliser('MISE À JOUR COMMANDE', c.numero, `Nouveau statut : ${demo.statutsCommande[statut].nom}.`)
}

export async function noterRelance(c: CommandeConsole) {
  if (serveurActif) return agir('admin_maj_commande', { p_numero: c.numero, p_relance: true })
  demo.majCommande(c.numero, { relance: new Date().toISOString() })
  demo.journaliser('RELANCE PAIEMENT', c.facture, `Rappel noté pour ${c.client}.`)
}

/** Migration 0042 : le gérant accepte ou refuse un prix proposé par la secrétaire. */
export async function deciderPrix(p: PropositionPrix, accepter: boolean, motif = '') {
  if (serveurActif) {
    await agir('admin_decider_prix', { p_id: p.id, p_accepter: accepter, p_motif: motif })
    if (p.genre === 'service') void actualiserSite()
    return
  }
  const etat = demo.etatConsole()
  if (etat.role === 'secretaire') throw new Error('reserve_gerant')
  if (accepter && p.genre === 'service' && p.cible)
    demo.ecrire({ services: etat.services.map((s) => (s.id === p.cible ? { ...s, tarif: p.nouveau } : s)) })
  demo.ecrire({
    propositionsPrix: demo.etatConsole().propositionsPrix.map((x) =>
      x.id === p.id ? { ...x, statut: accepter ? 'acceptee' : 'refusee', decidePar: moiDemo().nom, decideLe: new Date().toISOString(), motif } : x,
    ),
  })
  demo.journaliser(accepter ? 'PRIX VALIDÉ' : 'PRIX REFUSÉ', p.nom, `${fcfa(p.nouveau)} proposé par ${p.proposePar}.`)
}

/** Migration 0042 : avis et note de l'équipe sur une candidature (la secrétaire prépare, le gérant décide). */
export async function preparerCandidature(p: Prestataire, avis: AvisEquipe | null, note: string) {
  if (serveurActif) return agir('admin_preparer_candidature', { p_id: p.id, p_avis: avis, p_note: note })
  demo.majPrestataire(p.id, { avisEquipe: avis ?? undefined, noteEquipe: note, noteEquipePar: moiDemo().nom, noteEquipeLe: new Date().toISOString() })
  demo.journaliser('CANDIDATURE PRÉPARÉE', p.nom, note || 'Avis enregistré.')
}

export async function enregistrerService(s: Service, nouveau: boolean) {
  if (serveurActif) {
    const { id, ...service } = s
    await agir('admin_enregistrer_service', { p_id: nouveau ? null : id, p_service: service })
    return void actualiserSite()
  }
  const { services, role, propositionsPrix } = demo.etatConsole()
  const nomAdmin = moiDemo().nom
  // Migration 0042 : la secrétaire propose le prix, le gérant le valide.
  const avant = services.find((x) => x.id === s.id)
  if (role === 'secretaire' && (nouveau || (avant && avant.tarif !== s.tarif))) {
    const proposition: PropositionPrix = { id: `pp${Date.now()}`, genre: 'service', ...(!nouveau && { cible: s.id }), nom: s.nom, ...(avant && { ancien: avant.tarif }), nouveau: s.tarif, proposePar: nomAdmin, proposeLe: new Date().toISOString(), statut: 'en_attente', motif: '' }
    demo.ecrire({ propositionsPrix: [proposition, ...propositionsPrix] })
    if (nouveau) return
    s = { ...s, tarif: avant!.tarif }
  }
  demo.ecrire({ services: nouveau ? [...services, s] : services.map((x) => (x.id === s.id ? s : x)) })
  demo.journaliser(nouveau ? 'SERVICE CRÉÉ' : 'SERVICE MODIFIÉ', s.nom, `Tarif de départ : ${fcfa(s.tarif)}.`)
}

export async function supprimerService(s: Service) {
  if (serveurActif) {
    await agir('admin_supprimer_service', { p_id: s.id })
    return void actualiserSite()
  }
  demo.ecrire({ services: demo.etatConsole().services.filter((x) => x.id !== s.id) })
  demo.journaliser('SERVICE SUPPRIMÉ', s.nom, 'Service retiré du catalogue.')
}

export async function publierContenu(contenu: Contenu, details: string) {
  if (serveurActif) {
    await agir('admin_publier_contenu', { p_contenu: contenu, p_details: details })
    return void actualiserSite()
  }
  demo.ecrire({ contenu })
  demo.journaliser('CONTENU MODIFIÉ', 'Site public', details)
}

export async function repondreReclamation(r: Reclamation, reponse: string) {
  if (serveurActif) return agir('admin_repondre_message', { p_id: r.id, p_reponse: reponse })
  demo.ecrire({ reclamations: demo.etatConsole().reclamations.map((x) => (x.id === r.id ? { ...x, reponse } : x)) })
  demo.journaliser('RÉCLAMATION RÉSOLUE', r.titre, reponse)
}

export const majAbonnement = (a: Abonnement, statut: Abonnement['statut']) =>
  agir('admin_maj_abonnement', { p_id: a.id, p_statut: statut })

export const lireAlertes = (ids: string[]) => (serveurActif ? changer({ alertesLues: ids }) : demo.ecrire({ alertesLues: ids }))

/** Ouvre WhatsApp vers une personne, message déjà rédigé. */
/** Relie un compte Google à un prestataire validé ; null retire l'accès. */
export const autoriserCompte = (compte: CompteGoogle, prestataire: string | null) =>
  agir('admin_autoriser_compte', { p_compte: compte.id, p_prestataire: prestataire })

export const lienWhatsappVers = (telephone: string, texte: string) =>
  `https://wa.me/${telephone.replace(/\D/g, '')}?text=${encodeURIComponent(texte)}`

/* ---------- Boutique : matériels publiés (migration 0007) ---------- */

export type MaterielAdmin = {
  id: string
  nom: string
  nomCourt: string
  sousRubrique: string
  etat: 'Neuf' | 'Reconditionné'
  prix: number
  stock: number
  garantie: string
  detail: string
  detailCourt: string
  qualite: string
  caracteristiques: [string, string][]
  /** Description longue de la fiche ; paragraphes séparés par une ligne vide. */
  description: string
  /** Noms des fichiers dans le bucket photos-produits, ou chemins des photos livrées avec le site. */
  photos: string[]
  actif: boolean
  /** Migration 0029 : à ce stock ou en dessous, le matériel est signalé « à racheter » (2 par défaut). */
  seuil?: number
}

/** Migration 0029 : matériel en vente dont le stock est descendu au seuil d'alerte. */
export const aRacheter = (m: Pick<MaterielAdmin, 'actif' | 'prix' | 'stock' | 'seuil'>) => m.actif && m.prix > 0 && m.stock <= (m.seuil ?? 2)

export async function lireMateriels(): Promise<MaterielAdmin[]> {
  const { data, error } = await (await clientAdmin()).rpc('admin_produits')
  if (error) throw error
  return data as MaterielAdmin[]
}

/** Crée un matériel (id nul) ou modifie celui-ci. Retirer de la boutique = actif à faux. */
export async function enregistrerMateriel(id: string | null, m: Omit<MaterielAdmin, 'id'>) {
  const { data, error } = await (await clientAdmin()).rpc('admin_enregistrer_produit', {
    p_id: id,
    p_nom: m.nom,
    p_nom_court: m.nomCourt,
    p_sous_rubrique: m.sousRubrique,
    p_etat: m.etat,
    p_prix: m.prix,
    p_stock: m.stock,
    p_garantie: m.garantie,
    p_detail: m.detail,
    p_detail_court: m.detailCourt,
    p_qualite: m.qualite,
    p_caracteristiques: m.caracteristiques,
    p_description: m.description,
    p_photos: m.photos,
    p_actif: m.actif,
  })
  if (error) throw error
  // Migration 0042 : une proposition de prix a pu être créée ; l'équipe la voit tout de suite.
  void verifierAcces()
  return data as string
}

/**
 * Supprime définitivement un matériel (migration 0016). Rend un message d'erreur, ou une chaîne vide.
 * Un matériel déjà commandé reste en base pour l'historique : on le retire alors de la boutique.
 */
export async function supprimerMateriel(id: string) {
  const { error } = await (await clientAdmin()).rpc('admin_supprimer_produit', { p_id: id })
  if (!error) return ''
  if (error.message === 'produit_commande')
    return 'Ce matériel figure dans des commandes : il ne peut pas être supprimé. Retirez-le plutôt de la boutique, il ne sera plus visible.'
  if (error.message === 'produit_introuvable') return 'Ce matériel a déjà été supprimé.'
  return 'Suppression impossible pour le moment. Vérifiez votre connexion et réessayez.'
}

/** Dépose une photo de matériel et rend son nom dans le bucket. */
export async function envoyerPhotoMateriel(fichier: File) {
  const extension = fichier.type === 'image/png' ? 'png' : fichier.type === 'image/webp' ? 'webp' : 'jpg'
  const nom = `${crypto.randomUUID()}.${extension}`
  const { error } = await (await clientAdmin()).storage.from('photos-produits').upload(nom, fichier, { contentType: fichier.type })
  if (error) throw error
  return nom
}

/**
 * Supprime définitivement un prestataire (migration 0019). Rend un message d'erreur, ou '' si c'est fait.
 * Refusé tant qu'une de ses missions est ouverte ; ses dossiers passés gardent son nom.
 */
export async function supprimerPrestataire(p: Prestataire) {
  if (!serveurActif) return demo.supprimerPrestataire(p)
  const { error } = await (await clientAdmin()).rpc('admin_supprimer_prestataire', { p_id: p.id })
  if (!error) {
    await verifierAcces()
    return ''
  }
  if (error.message === 'missions_en_cours')
    return `${p.nom} a encore une mission ouverte. Réaffectez-la ou annulez-la dans Supervision dossiers, puis recommencez.`
  if (error.message === 'prestataire_introuvable') return 'Ce prestataire a déjà été supprimé.'
  return 'Suppression impossible pour le moment. Vérifiez votre connexion et réessayez.'
}

/* ---------- Codes promo, dépenses, équipe (migration 0026, gérant) ---------- */

export type ValeursCode = Pick<CodePromo, 'code' | 'type' | 'valeur' | 'cible' | 'fin' | 'max' | 'actif' | 'note'>

const messagesGerant = { ...messagesCode, ...messagesDepense, ...messagesEquipe }

/** Crée (id nul) ou modifie un code promo. */
export const enregistrerCode = (id: string | null, v: ValeursCode) =>
  essayer(() => {
    const code = v.code.trim().toUpperCase()
    if (!/^[A-Z0-9-]{3,20}$/.test(code) || code.startsWith('AMI-')) return 'Le code doit faire 3 à 20 lettres ou chiffres (sans « AMI- » au début).'
    if (v.type === 'pourcent' ? v.valeur < 1 || v.valeur > 90 : v.valeur < 100) return v.type === 'pourcent' ? 'Le pourcentage va de 1 à 90 %.' : 'Le montant est de 100 FCFA au moins.'
    if (serveurActif)
      return agir('admin_code_promo', {
        p_id: id,
        p_valeurs: { code, type: v.type, valeur: v.valeur, cible: v.cible, fin: v.fin ?? '', max_utilisations: v.max ?? '', actif: v.actif, note: v.note },
      })
    const { codes } = demo.etatConsole()
    if (codes.some((c) => c.code === code && c.id !== id)) return 'code_existe'
    const avant = codes.find((c) => c.id === id)
    const neuf: CodePromo = { ...v, code, id: id ?? `cp${Date.now()}`, utilisations: avant?.utilisations ?? 0 }
    demo.ecrire({ codes: avant ? codes.map((c) => (c.id === id ? neuf : c)) : [neuf, ...codes] })
    demo.journaliser('CODE PROMO', code, avant ? 'Code modifié.' : 'Code créé.')
  }, messagesGerant)

export const supprimerCode = (c: CodePromo) =>
  essayer(() => {
    if (serveurActif) return agir('admin_supprimer_code', { p_id: c.id })
    demo.ecrire({ codes: demo.etatConsole().codes.filter((x) => x.id !== c.id) })
    demo.journaliser('CODE PROMO', c.code, 'Code supprimé.')
  }, messagesGerant)

export type ValeursDepense = Pick<Depense, 'le' | 'categorie' | 'libelle' | 'montant'>

export const enregistrerDepense = (id: string | null, v: ValeursDepense) =>
  essayer(() => {
    if (!v.le || !(v.montant > 0)) return 'depense_invalide'
    if (serveurActif) return agir('admin_depense', { p_id: id, p_valeurs: { le: v.le, categorie: v.categorie, libelle: v.libelle.trim(), montant: v.montant } })
    const { depenses } = demo.etatConsole()
    if (id && (depenses.find((d) => d.id === id)?.commandeFournisseur || depenses.find((d) => d.id === id)?.reprise)) return 'depense_liee'
    const neuve: Depense = { ...v, libelle: v.libelle.trim(), id: id ?? `dp${Date.now()}`, par: 'Administration Hud Hud' }
    demo.ecrire({ depenses: id ? depenses.map((d) => (d.id === id ? neuve : d)) : [neuve, ...depenses] })
    demo.journaliser('DÉPENSE', neuve.libelle || categoriesDepense[v.categorie], `${id ? 'Dépense modifiée' : 'Dépense notée'} : ${fcfa(v.montant)}.`)
  }, messagesGerant)

export const supprimerDepense = (d: Depense) =>
  essayer(() => {
    if (serveurActif) return agir('admin_supprimer_depense', { p_id: d.id })
    if (d.commandeFournisseur || d.reprise) return 'depense_liee'
    demo.ecrire({ depenses: demo.etatConsole().depenses.filter((x) => x.id !== d.id) })
    demo.journaliser('DÉPENSE', d.libelle || categoriesDepense[d.categorie], `Dépense de ${fcfa(d.montant)} supprimée.`)
  }, messagesGerant)

/** Ajoute un membre (compte déjà créé dans Supabase) ou change son nom et son rôle. */
export const enregistrerMembre = (courriel: string, nom: string, role: RoleAdmin) =>
  essayer(() => {
    if (!/^\S+@\S+\.\S+$/.test(courriel.trim())) return 'Indiquez le courriel du compte.'
    if (nom.trim().length < 2) return 'nom_invalide'
    if (serveurActif) return agir('admin_equipe', { p_courriel: courriel.trim(), p_nom: nom.trim(), p_role: role })
    const { equipe } = demo.etatConsole()
    const avant = equipe.find((m) => m.courriel.toLowerCase() === courriel.trim().toLowerCase())
    if (avant?.role === 'gerant' && role !== 'gerant' && !equipe.some((m) => m.role === 'gerant' && m.id !== avant.id)) return 'dernier_gerant'
    const membre: Membre = { id: avant?.id ?? `m${Date.now()}`, nom: nom.trim(), courriel: courriel.trim(), role, ajouteLe: avant?.ajouteLe ?? new Date().toISOString() }
    demo.ecrire({ equipe: avant ? equipe.map((m) => (m.id === avant.id ? membre : m)) : [...equipe, membre] })
    demo.journaliser('ÉQUIPE', membre.nom, avant ? `Rôle : ${roles[role].nom.toLowerCase()}.` : `Membre ajouté : ${roles[role].nom.toLowerCase()}.`)
  }, messagesGerant)

export const retirerMembre = (m: Membre) =>
  essayer(() => {
    if (serveurActif) return agir('admin_retirer_membre', { p_user: m.id })
    const { equipe, moiAdmin } = demo.etatConsole()
    if (m.id === moiAdmin) return 'pas_soi_meme'
    if (m.role === 'gerant' && !equipe.some((x) => x.role === 'gerant' && x.id !== m.id)) return 'dernier_gerant'
    demo.ecrire({ equipe: equipe.filter((x) => x.id !== m.id) })
    demo.journaliser('ÉQUIPE', m.nom, 'Membre retiré de l’administration.')
  }, messagesGerant)

/* ---------- Rappels de la veille (migration 0027, toute l'équipe) ---------- */

/** Note le client comme prévenu (ou remet le rappel à faire). Lève une erreur en cas d'échec. */
export async function marquerPrevenu(cle: string, prevenu: boolean) {
  if (serveurActif) return agir('admin_rappel', { p_cle: cle, p_prevenu: prevenu })
  const { rappels } = demo.etatConsole()
  demo.ecrire({ rappels: prevenu ? [...rappels.filter((c) => c !== cle), cle] : rappels.filter((c) => c !== cle) })
}

/* ---------- Fournisseurs et bons de commande (migration 0027, gérant) ---------- */

const messagesFournisseur: Record<string, string> = {
  fournisseur_invalide: 'Indiquez un nom (2 à 80 caractères) et un numéro WhatsApp sénégalais (+221 suivi de 9 chiffres), ou laissez-le vide.',
  fournisseur_existe: 'Un fournisseur porte déjà ce nom.',
  fournisseur_introuvable: 'Ce fournisseur n’existe plus.',
  commande_invalide: 'Vérifiez les quantités (de 1 à 10 000) et les prix.',
  commande_introuvable: 'Ce bon de commande n’existe plus.',
  commande_deja_traitee: 'Ce bon de commande est déjà reçu ou annulé.',
  piece_introuvable: 'Une des pièces n’existe plus dans le stock.',
  reserve_gerant: 'Réservé au gérant.',
}

export type ValeursFournisseur = Omit<Fournisseur, 'id'> & { pieces: string[] }

/** Numéro saisi librement (« 77 000 01 01 ») ramené à +221XXXXXXXXX ; '' si vide ; null si invalide. */
export function numeroWhatsapp(saisie: string) {
  const chiffres = saisie.replace(/\D/g, '')
  if (!chiffres) return ''
  const local = chiffres.startsWith('221') ? chiffres.slice(3) : chiffres
  return /^[0-9]{9}$/.test(local) ? `+221${local}` : null
}

export const enregistrerFournisseur = (id: string | null, v: ValeursFournisseur) =>
  essayer(() => {
    const nom = v.nom.trim()
    const whatsapp = numeroWhatsapp(v.whatsapp)
    if (nom.length < 2 || nom.length > 80 || whatsapp === null) return 'fournisseur_invalide'
    const valeurs = { nom, whatsapp, note: v.note.trim().slice(0, 300), actif: v.actif, pieces: v.pieces }
    if (serveurActif) return agir('admin_fournisseur', { p_id: id, p_valeurs: valeurs })
    const { fournisseurs, pieces } = demo.etatConsole()
    if (fournisseurs.some((f) => f.nom.toLowerCase() === nom.toLowerCase() && f.id !== id)) return 'fournisseur_existe'
    const fid = id ?? `f${Date.now()}`
    const fiche: Fournisseur = { id: fid, nom, whatsapp, note: valeurs.note, actif: v.actif }
    demo.ecrire({
      fournisseurs: id ? fournisseurs.map((f) => (f.id === id ? fiche : f)) : [...fournisseurs, fiche],
      // Comme le serveur : les pièces cochées passent à ce fournisseur, les autres le quittent.
      pieces: pieces.map((p) =>
        v.pieces.includes(p.id) ? { ...p, fournisseur: fid } : p.fournisseur === fid ? { ...p, fournisseur: undefined } : p,
      ),
    })
    demo.journaliser('FOURNISSEUR', nom, id ? 'Fiche modifiée.' : 'Fournisseur ajouté.')
  }, messagesFournisseur)

export const supprimerFournisseur = (f: Fournisseur) =>
  essayer(() => {
    if (serveurActif) return agir('admin_supprimer_fournisseur', { p_id: f.id })
    const { fournisseurs, pieces, commandesFournisseurs } = demo.etatConsole()
    const garde = commandesFournisseurs.some((c) => c.fournisseur === f.id)
    demo.ecrire({
      fournisseurs: garde ? fournisseurs.map((x) => (x.id === f.id ? { ...x, actif: false } : x)) : fournisseurs.filter((x) => x.id !== f.id),
      pieces: pieces.map((p) => (p.fournisseur === f.id ? { ...p, fournisseur: undefined } : p)),
    })
    demo.journaliser('FOURNISSEUR', f.nom, garde ? 'Fournisseur retiré (gardé pour ses anciennes commandes).' : 'Fournisseur supprimé.')
  }, messagesFournisseur)

/** Prépare un bon de commande. Rend { erreur } ou { numero } pour le message WhatsApp. */
export async function creerCommandeFournisseur(f: Fournisseur, lignes: { piece: string; quantite: number }[], note: string) {
  let numero = ''
  const erreur = await essayer(async () => {
    if (!lignes.length || lignes.some((l) => !Number.isInteger(l.quantite) || l.quantite < 1 || l.quantite > 10000)) return 'commande_invalide'
    if (serveurActif) {
      const { data, error } = await (await clientAdmin()).rpc('admin_commande_fournisseur', { p_fournisseur: f.id, p_lignes: lignes, p_note: note.trim().slice(0, 300) })
      if (error) throw error
      numero = (data as { numero: string }).numero
      await verifierAcces()
      return
    }
    const { commandesFournisseurs, pieces } = demo.etatConsole()
    const annee = new Date().getFullYear()
    numero = `BC-${annee}-${String(commandesFournisseurs.length + 1).padStart(4, '0')}`
    const commande: CommandeFournisseur = {
      id: `cf${Date.now()}`,
      numero,
      fournisseur: f.id,
      statut: 'envoyee',
      note: note.trim().slice(0, 300),
      par: 'Administration Hud Hud',
      creeLe: new Date().toISOString(),
      total: 0,
      lignes: lignes.map((l) => {
        const p = pieces.find((x) => x.id === l.piece)
        return { piece: l.piece, nom: p?.nom ?? 'Pièce', quantite: l.quantite, quantiteRecue: 0, prixAchat: p?.prixAchat ?? 0 }
      }),
    }
    demo.ecrire({ commandesFournisseurs: [commande, ...commandesFournisseurs] })
    demo.journaliser('FOURNISSEUR', numero, `Commande préparée pour ${f.nom} (${lignes.length} pièce(s)).`)
  }, messagesFournisseur)
  return { erreur, numero }
}

export const texteCommande = (f: Fournisseur, c: CommandeFournisseur) => messageCommande(f, c.numero, c.lignes, c.note)

/** Réception : quantités reçues et prix payé à l'unité. Le stock et le prix d'achat se mettent à jour ; la dépense « Achats » est créée. */
export const recevoirCommande = (c: CommandeFournisseur, lignes: { piece: string; quantite: number; prixAchat: number }[]) =>
  essayer(() => {
    if (lignes.some((l) => !Number.isInteger(l.quantite) || l.quantite < 0 || l.quantite > 10000 || !Number.isInteger(l.prixAchat) || l.prixAchat < 0))
      return 'commande_invalide'
    if (serveurActif)
      return agir('admin_recevoir_commande', { p_id: c.id, p_lignes: lignes.map((l) => ({ piece: l.piece, quantite: l.quantite, prix_achat: l.prixAchat })) })
    const etat = demo.etatConsole()
    const actuelle = etat.commandesFournisseurs.find((x) => x.id === c.id)
    if (!actuelle) return 'commande_introuvable'
    if (actuelle.statut !== 'envoyee') return 'commande_deja_traitee'
    const recu = (piece: string) => lignes.find((l) => l.piece === piece)
    const nouvelles = actuelle.lignes.map((l) => ({ ...l, quantiteRecue: recu(l.piece)?.quantite ?? 0, prixAchat: recu(l.piece)?.prixAchat ?? l.prixAchat }))
    const total = nouvelles.reduce((s, l) => s + l.quantiteRecue * l.prixAchat, 0)
    const f = etat.fournisseurs.find((x) => x.id === c.fournisseur)
    demo.ecrire({
      commandesFournisseurs: etat.commandesFournisseurs.map((x) => (x.id === c.id ? { ...x, statut: 'recue', recueLe: new Date().toISOString(), total, lignes: nouvelles } : x)),
      pieces: etat.pieces.map((p) => {
        const l = nouvelles.find((x) => x.piece === p.id)
        return l && l.quantiteRecue > 0 ? { ...p, quantite: p.quantite + l.quantiteRecue, prixAchat: l.prixAchat } : p
      }),
      depenses:
        total > 0
          ? [
              {
                id: `dp${Date.now()}`,
                le: demo.aujourdhuiIso(),
                categorie: 'achats',
                libelle: `Pièces · ${f?.nom ?? 'fournisseur'} · ${c.numero}`,
                montant: total,
                par: 'Administration Hud Hud',
                commandeFournisseur: c.id,
              },
              ...etat.depenses,
            ]
          : etat.depenses,
    })
    demo.journaliser('STOCK', c.numero, `Commande reçue de ${f?.nom ?? 'fournisseur'} : ${fcfa(total)}, stock mis à jour.`)
    // Comme commandes_fournisseurs_piece_arrivee (0030).
    for (const d of demo.etatConsole().dossiers)
      if (d.attentePiece?.commande === c.id && !d.attentePiece.arrivee)
        demo.majDossier(d.code, { attentePiece: { ...d.attentePiece, arrivee: new Date().toISOString() } }, `Pièce arrivée avec le bon ${c.numero} : prévenir le client.`, 'Hud Hud')
  }, messagesFournisseur)

export const annulerCommande = (c: CommandeFournisseur) =>
  essayer(() => {
    if (serveurActif) return agir('admin_annuler_commande', { p_id: c.id })
    const { commandesFournisseurs } = demo.etatConsole()
    if (commandesFournisseurs.find((x) => x.id === c.id)?.statut !== 'envoyee') return 'commande_deja_traitee'
    demo.ecrire({ commandesFournisseurs: commandesFournisseurs.map((x) => (x.id === c.id ? { ...x, statut: 'annulee' } : x)) })
    demo.journaliser('FOURNISSEUR', c.numero, 'Commande annulée.')
  }, messagesFournisseur)

/* ---------- Caisse du jour, renouvellement des contrats, objectifs (migration 0028) ---------- */

export const cloturerCaisse = (jour: string, attendu: MontantsCaisse, compte: MontantsCaisse, note: string) =>
  essayer(() => {
    if (Object.values(compte).some((n) => !Number.isInteger(n) || n < 0)) return 'caisse_invalide'
    if (serveurActif) return agir('admin_cloturer_caisse', { p_jour: jour, p_attendu: attendu, p_compte: compte, p_note: note.trim().slice(0, 300) })
    const { caisses } = demo.etatConsole()
    if (caisses.some((c) => c.jour === jour)) return 'caisse_deja_cloturee'
    const ecart = (Object.keys(compte) as (keyof MontantsCaisse)[]).reduce((s, k) => s + compte[k] - attendu[k], 0)
    demo.ecrire({
      caisses: [{ jour, attendu, compte, ecart, note: note.trim().slice(0, 300), par: 'Administration Hud Hud', le: new Date().toISOString() }, ...caisses].sort((a, b) =>
        b.jour.localeCompare(a.jour),
      ),
    })
    demo.journaliser('CAISSE', jour.split('-').reverse().join('/'), `Caisse clôturée, écart : ${ecart > 0 ? '+' : ''}${fcfa(ecart)}.`)
  }, messagesCaisse)

const messagesRenouvellement: Record<string, string> = {
  ...messagesContrat,
  contrat_introuvable: 'Ce contrat n’existe plus.',
  contrat_inactif: 'Seul un contrat actif peut être renouvelé.',
}

/** Renouvelé : une année de plus après l'échéance. Non : le contrat s'arrête à l'échéance. */
export const deciderRenouvellement = (c: Contrat, renouvele: boolean) =>
  essayer(() => {
    if (serveurActif) return agir('admin_renouvellement', { p_id: c.id, p_renouvele: renouvele })
    if (c.statut !== 'actif' || !c.debut) return 'contrat_inactif'
    const echeance = echeanceContrat(c)!
    const [a, m, j] = echeance.split('-')
    const plusUn = `${Number(a) + 1}-${m}-${j}`
    demo.ecrire({
      contrats: demo
        .etatConsole()
        .contrats.map((x) => (x.id === c.id ? (renouvele ? { ...x, renouveleJusquAu: plusUn, finLe: undefined } : { ...x, finLe: echeance }) : x)),
    })
    demo.journaliser(
      'CONTRAT',
      c.entreprise,
      renouvele ? `Contrat renouvelé jusqu’au ${plusUn.split('-').reverse().join('/')}.` : `Le contrat ne sera pas renouvelé : fin le ${echeance.split('-').reverse().join('/')}.`,
    )
  }, messagesRenouvellement)

export type ValeursObjectif = { missions: number; noteMin?: number; retoursMax?: number }

/** Objectif du mois (mois = AAAA-MM-01) ; tout à zéro ou vide le retire. */
export const enregistrerObjectif = (prestataire: string, mois: string, v: ValeursObjectif) =>
  essayer(() => {
    if ([v.missions, v.noteMin ?? 1, v.retoursMax ?? 0].some((n) => !Number.isFinite(n)) || !Number.isInteger(v.missions) || v.missions < 0 || v.missions > 200 || (v.noteMin !== undefined && (v.noteMin < 1 || v.noteMin > 5)) || (v.retoursMax !== undefined && (v.retoursMax < 0 || v.retoursMax > 50)))
      return 'objectif_invalide'
    if (serveurActif)
      return agir('admin_objectif', { p_prestataire: prestataire, p_mois: mois, p_valeurs: { missions: v.missions, note_min: v.noteMin ?? '', retours_max: v.retoursMax ?? '' } })
    const { objectifs } = demo.etatConsole()
    const autres = objectifs.filter((o) => !(o.prestataire === prestataire && o.mois === mois))
    const vide = !v.missions && v.noteMin === undefined && v.retoursMax === undefined
    demo.ecrire({ objectifs: vide ? autres : [...autres, { prestataire, mois, ...v }] })
    demo.journaliser('OBJECTIF', prestataire, vide ? 'Objectif retiré.' : `Objectif : ${v.missions} mission(s).`)
  }, messagesObjectif)

/* ---------- Devis détaillé, fidélité, reprises, seuil boutique, congés (migration 0029) ---------- */

const messagesLignes: Record<string, string> = {
  lignes_invalides: 'Chaque ligne a besoin d’un libellé (2 caractères au moins) et d’un montant ; le total doit dépasser 0.',
  devis_clos: 'Ce dossier est terminé ou payé : son devis ne change plus.',
  dossier_introuvable: 'Ce dossier n’existe plus.',
}

/** Le prix devient la somme des lignes ; liste vide = lignes retirées (le prix reste). */
export const enregistrerLignesDevis = (d: DossierConsole, lignes: LigneDevis[]) =>
  essayer(() => {
    const propres = lignes.map((l) => ({ ...l, libelle: l.libelle.trim() }))
    if (propres.some((l) => l.libelle.length < 2 || !Number.isInteger(l.montant) || l.montant < 0) || (propres.length && totalLignes(propres) <= 0))
      return 'lignes_invalides'
    if (serveurActif) return agir('admin_devis_lignes', { p_code: d.code, p_lignes: propres })
    if (d.statut === 'terminee' || d.statut === 'annulee' || d.paiement) return 'devis_clos'
    if (!propres.length) return demo.majDossier(d.code, { lignes: undefined })
    const total = totalLignes(propres)
    demo.majDossier(
      d.code,
      { lignes: propres, tarif: total },
      total !== d.tarif ? `Tarif confirmé : ${fcfa(total)} (devis détaillé en ${propres.length} ligne${propres.length > 1 ? 's' : ''}).` : undefined,
    )
  }, messagesLignes)

/* Démonstration : 1 % du payé gagné au paiement, retiré si le paiement est annulé. */
const pointsDe = (d: DossierConsole) => Math.floor(netDe(d) / 100)
function gagnerPointsDemo(d: DossierConsole) {
  const f = demo.etatConsole().fidelite
  demo.ecrire({ fidelite: { ...f, [d.compteId!]: (f[d.compteId!] ?? 0) + pointsDe(d) } })
  return {}
}
function retirerPointsDemo(d: DossierConsole) {
  const f = demo.etatConsole().fidelite
  demo.ecrire({ fidelite: { ...f, [d.compteId!]: Math.max(0, (f[d.compteId!] ?? 0) - pointsDe(d)) } })
  return {}
}

const messagesPoints: Record<string, string> = {
  sans_compte: 'Ce client n’a pas de compte : il n’a pas de points de fidélité.',
  points_impossibles: 'Les points se déduisent avant le paiement, sur un dossier chiffré et non annulé.',
  points_invalides: 'Indiquez un nombre de points positif.',
  points_insuffisants: 'Pas assez de points, ou plus que le prix restant à payer.',
  reserve_gerant: 'Réservé au gérant.',
}

/** Gérant : déduit des points (1 point = 1 FCFA) du prix, avant le paiement ; 0 les retire. */
export const poserPoints = (d: DossierConsole, points: number) =>
  essayer(() => {
    if (!Number.isInteger(points) || points < 0) return 'points_invalides'
    if (serveurActif) return agir('admin_points_fidelite', { p_code: d.code, p_points: points })
    if (!d.compteId) return 'sans_compte'
    if (d.paiement || d.statut === 'annulee' || !d.tarif) return 'points_impossibles'
    const f = demo.etatConsole().fidelite
    const dispo = (f[d.compteId] ?? 0) + (d.fidelite ?? 0)
    const autres = reductionDe({ ...d, fidelite: 0 })
    if (points > Math.min(dispo, d.tarif - autres)) return 'points_insuffisants'
    demo.ecrire({ fidelite: { ...f, [d.compteId]: dispo - points } })
    demo.majDossier(d.code, { fidelite: points || undefined })
    demo.journaliser('FIDÉLITÉ', d.code, points ? `${fcfa(points)} de points de fidélité déduits.` : 'Points de fidélité retirés du dossier.')
  }, messagesPoints)

/** Gérant : offre de rachat, rachat payé ou annulation. */
export const agirReprise = (r: Reprise, action: 'offre' | 'payer' | 'annuler', valeurs: { offre?: number; note?: string; moyen?: MoyenFrais } = {}) =>
  essayer(() => {
    if (action === 'offre' && (!valeurs.offre || valeurs.offre < 1000 || valeurs.offre > 5_000_000)) return 'offre_invalide'
    if (serveurActif) return agir('admin_reprise', { p_id: r.id, p_action: action, p_valeurs: valeurs })
    const maintenant = new Date().toISOString()
    let suite: Reprise
    if (action === 'offre') {
      if (!['recue', 'offre', 'refusee'].includes(r.statut)) return 'reprise_close'
      suite = { ...r, statut: 'offre', offre: valeurs.offre, noteOffre: (valeurs.note ?? '').trim(), offreLe: maintenant, reponseLe: undefined }
    } else if (action === 'payer') {
      if (r.statut !== 'acceptee') return 'reprise_non_acceptee'
      if (!valeurs.moyen) return 'moyen_invalide'
      suite = { ...r, statut: 'rachetee', payeMoyen: valeurs.moyen, payeLe: maintenant }
      const { depenses } = demo.etatConsole()
      demo.ecrire({
        depenses: [
          { id: `dp${Date.now()}`, le: maintenant.slice(0, 10), categorie: 'achats', libelle: `Rachat ${r.code} · ${r.modele}`, montant: r.offre ?? 0, par: 'Administration Hud Hud', reprise: r.id },
          ...depenses,
        ],
      })
    } else {
      if (r.statut === 'rachetee' || r.statut === 'annulee') return 'reprise_close'
      suite = { ...r, statut: 'annulee' }
    }
    demo.ecrire({ reprises: demo.etatConsole().reprises.map((x) => (x.id === r.id ? suite : x)) })
    demo.journaliser(
      'REPRISE',
      r.code,
      action === 'offre' ? `Offre de rachat : ${fcfa(valeurs.offre!)}.` : action === 'payer' ? `Appareil racheté ${fcfa(r.offre ?? 0)} (${moyensFrais[valeurs.moyen!]}).` : 'Reprise annulée.',
    )
  }, messagesReprise)

/** Seuil d'alerte de rachat d'un matériel de la boutique (serveur seulement, comme le catalogue). */
export const reglerSeuil = (id: string, seuil: number) =>
  essayer(() => (Number.isInteger(seuil) && seuil >= 0 && seuil <= 1000 ? agir('admin_seuil_produit', { p_id: id, p_seuil: seuil }) : 'seuil_invalide'), {
    seuil_invalide: 'Le seuil va de 0 à 1 000.',
  })

/** Gérant ou secrétaire : accepter ou refuser une demande de congé. */
export const deciderConge = (c: Conge, accepte: boolean, note = '') =>
  essayer(() => {
    if (serveurActif) return agir('admin_conge', { p_id: c.id, p_accepte: accepte, p_note: note.trim().slice(0, 200) })
    if (c.statut !== 'demande' && c.statut !== 'acceptee') return 'conge_clos'
    demo.ecrire({
      conges: demo.etatConsole().conges.map((x) =>
        x.id === c.id ? { ...x, statut: accepte ? 'acceptee' : 'refusee', note: note.trim(), decidePar: 'Administration Hud Hud' } : x,
      ),
    })
    const nom = demo.etatConsole().prestataires.find((p) => p.id === c.prestataire)?.nom ?? 'Technicien'
    demo.journaliser('CONGÉ', nom, `${accepte ? 'Congé accepté' : 'Congé refusé'} ${periodeConge(c)}.`)
  }, messagesConge)

/* ---------- Dépôt, acompte, facture mensuelle, attente de pièce, notes, inventaire (migration 0030) ---------- */

/** Nom et rôle du compte connecté en démonstration. */
const moiDemo = () => {
  const { equipe, moiAdmin, role } = demo.etatConsole()
  return { nom: equipe.find((m) => m.id === moiAdmin)?.nom ?? 'Administration Hud Hud', role }
}

/** Acompte demandé pour ce dossier (0 : aucun). */
export const acompteDemande = (d: DossierConsole, mensuels: ClientMensuel[]) => acompteDuDossier(d, mensuels, serveurActif)

/** Fiche de dépôt : état et accessoires laissés ; null la retire. */
export const remplirDepot = (d: DossierConsole, v: { etat: string; accessoires: string[]; remarques: string } | null) =>
  essayer(() => {
    const propre = v && { etat: v.etat.trim(), accessoires: v.accessoires.map((a) => a.trim()).filter(Boolean), remarques: v.remarques.trim() }
    if (propre && (propre.etat.length < 2 || propre.etat.length > 300 || propre.accessoires.length > 12 || propre.accessoires.some((a) => a.length > 60) || propre.remarques.length > 500))
      return 'depot_invalide'
    if (serveurActif) return agir('admin_depot', { p_code: d.code, p_valeurs: propre })
    if (d.statut === 'annulee' || d.restitue) return 'depot_clos'
    const { nom } = moiDemo()
    demo.majDossier(
      d.code,
      { depot: propre ? { ...propre, le: d.depot?.le ?? new Date().toISOString(), par: nom } : undefined },
      propre
        ? `${d.depot ? 'Fiche de dépôt modifiée' : 'Fiche de dépôt remplie'}${propre.accessoires.length ? ` (accessoires : ${propre.accessoires.join(', ')}).` : ' (sans accessoire).'}`
        : 'Fiche de dépôt retirée.',
      nom,
    )
  }, messagesDepot)

/** Gérant : acompte reçu (moyen), moyen corrigé, ou annulé / remboursé (vide). */
export const enregistrerAcompte = (d: DossierConsole, moyen: MoyenFrais | '') =>
  essayer(() => {
    if (serveurActif) return agir('admin_acompte', { p_code: d.code, p_moyen: moyen || null })
    if (d.paiement) return 'dossier_paye'
    if (!moyen) {
      if (!d.acompte) return
      return demo.majDossier(
        d.code,
        { acompte: undefined },
        `${d.statut === 'annulee' ? 'Acompte remboursé au client' : 'Acompte annulé'} : ${fcfa(d.acompte.montant)}.`,
      )
    }
    if (d.acompte) return d.acompte.moyen === moyen ? undefined : demo.majDossier(d.code, { acompte: { ...d.acompte, moyen } }, 'Moyen de l’acompte corrigé.')
    if (d.statut === 'annulee') return 'dossier_annule'
    const du = acompteDemande(d, demo.etatConsole().clientsMensuels)
    if (!du) return 'acompte_inutile'
    demo.majDossier(d.code, { acompte: { montant: du, moyen, le: new Date().toISOString() } }, `Acompte reçu : ${fcfa(du)} (${moyensFrais[moyen]}).`)
  }, messagesAcompte)

/** Démonstration : rejoue preparer_factures_mensuelles (mois écoulés, montants des factures pas encore réglées). */
export function preparerFacturesDemo() {
  const etat = demo.etatConsole()
  const debut = new Date()
  debut.setDate(1)
  debut.setHours(0, 0, 0, 0)
  const factures = etat.facturesMensuelles.map((f) => ({ ...f }))
  let dossiers = etat.dossiers
  for (const d of etat.dossiers) {
    const client = etat.clientsMensuels.find((c) => c.actif && c.telephone === d.telephone)
    if (!client || d.statut !== 'terminee' || d.paiement || d.factureMensuelle || d.retourDe || !d.tarif || !d.statutLe) continue
    const fin = new Date(d.statutLe)
    if (fin >= debut) continue
    const mois = `${fin.getFullYear()}-${String(fin.getMonth() + 1).padStart(2, '0')}-01`
    let f = factures.find((x) => x.telephone === d.telephone && x.mois === mois)
    if (!f) {
      const annee = mois.slice(0, 4)
      const rang = factures.filter((x) => x.numero.startsWith(`FM-${annee}-`)).length + 1
      f = { id: `fm${Date.now()}${factures.length}`, numero: `FM-${annee}-${String(rang).padStart(4, '0')}`, telephone: d.telephone, entreprise: client.entreprise, mois, montant: 0, emiseLe: new Date().toISOString(), dossiers: [] }
      factures.push(f)
    }
    if (f.paiement) continue
    dossiers = dossiers.map((x) => (x.code === d.code ? { ...x, factureMensuelle: f.id } : x))
  }
  for (const f of factures) {
    f.dossiers = dossiers.filter((x) => x.factureMensuelle === f.id).map((x) => x.code)
    if (!f.paiement) f.montant = dossiers.filter((x) => x.factureMensuelle === f.id).reduce((s, x) => s + netDe(x), 0)
  }
  if (JSON.stringify(factures) !== JSON.stringify(etat.facturesMensuelles) || dossiers !== etat.dossiers) demo.ecrire({ facturesMensuelles: factures, dossiers })
}

/** Gérant : coche (ou décoche) une entreprise pour la facture mensuelle. */
export const cocherClientMensuel = (telephone: string, entreprise: string, actif: boolean) =>
  essayer(() => {
    if (actif && entreprise.trim().length < 2) return 'entreprise_requise'
    if (serveurActif) return agir('admin_client_mensuel', { p_telephone: telephone, p_entreprise: entreprise.trim(), p_actif: actif })
    const { clientsMensuels } = demo.etatConsole()
    const avant = clientsMensuels.find((c) => c.telephone === telephone)
    const suite = { telephone, entreprise: entreprise.trim() || avant?.entreprise || 'Entreprise', actif }
    demo.ecrire({ clientsMensuels: avant ? clientsMensuels.map((c) => (c.telephone === telephone ? suite : c)) : [...clientsMensuels, suite] })
    demo.journaliser('FACTURE MENSUELLE', telephone, actif ? `Facture mensuelle activée pour ${suite.entreprise}.` : 'Facture mensuelle arrêtée.')
  }, messagesFactureMensuelle)

/** Gérant : facture réglée (chaque dossier reçoit son reçu) ou règlement annulé (vide). */
export const reglerFactureMensuelle = (f: FactureMensuelle, moyen: MoyenFrais | '') =>
  essayer(async () => {
    if (serveurActif) return agir('admin_facture_mensuelle', { p_id: f.id, p_moyen: moyen || null })
    if ((f.paiement?.moyen ?? '') === moyen) return
    const etat = demo.etatConsole()
    const siens = etat.dossiers.filter((d) => d.factureMensuelle === f.id)
    if (!siens.length) return 'facture_vide'
    for (const d of siens) await enregistrerPaiement(demo.etatConsole().dossiers.find((x) => x.code === d.code)!, moyen, true)
    demo.ecrire({
      facturesMensuelles: demo.etatConsole().facturesMensuelles.map((x) =>
        x.id === f.id ? { ...x, paiement: moyen ? { moyen, le: x.paiement?.le ?? new Date().toISOString() } : undefined } : x,
      ),
    })
    demo.journaliser('FACTURE MENSUELLE', f.numero, moyen ? `Facture réglée : ${fcfa(f.montant)} (${moyensFrais[moyen]}).` : 'Règlement de la facture annulé.')
  }, messagesFactureMensuelle)

/** Dossier en attente d'une pièce : attendre (note, bon de commande du gérant), pièce arrivée, ou fin de l'attente. */
export const attentePiece = (d: DossierConsole, action: 'attendre' | 'arrivee' | 'fin', valeurs: { note?: string; commande?: string } = {}) =>
  essayer(() => {
    const note = (valeurs.note ?? '').trim()
    if (note.length > 200) return 'attente_invalide'
    if (serveurActif) return agir('admin_attente_piece', { p_code: d.code, p_action: action, p_valeurs: { note, commande: valeurs.commande ?? null } })
    const { commandesFournisseurs, role } = demo.etatConsole()
    if (action === 'attendre') {
      if (d.statut === 'terminee' || d.statut === 'annulee') return 'dossier_clos'
      if (valeurs.commande && role !== 'gerant') return 'reserve_gerant'
      const commande = valeurs.commande ?? (role !== 'gerant' ? d.attentePiece?.commande : undefined)
      const c = commandesFournisseurs.find((x) => x.id === commande)
      if (valeurs.commande && (!c || c.statut === 'annulee')) return 'commande_invalide'
      return demo.majDossier(
        d.code,
        {
          attentePiece: {
            depuis: d.attentePiece?.depuis ?? new Date().toISOString(),
            note,
            commande,
            arrivee: c?.statut === 'recue' ? (d.attentePiece?.arrivee ?? new Date().toISOString()) : undefined,
          },
        },
        `En attente de pièce${note ? ` : ${note}` : ''}${c ? ` (bon ${c.numero}).` : '.'}`,
      )
    }
    if (!d.attentePiece) return action === 'fin' ? undefined : 'pas_en_attente'
    if (action === 'arrivee')
      return d.attentePiece.arrivee ? undefined : demo.majDossier(d.code, { attentePiece: { ...d.attentePiece, arrivee: new Date().toISOString() } }, 'Pièce arrivée.')
    demo.majDossier(d.code, { attentePiece: undefined }, 'Attente de pièce terminée.')
  }, messagesAttente)

/** Note interne sur un dossier (jamais montrée au client). */
export const ecrireNote = (code: string, texte: string) =>
  essayer(() => {
    const t = texte.trim()
    if (t.length < 2 || t.length > 1000) return 'note_invalide'
    if (serveurActif) return agir('admin_note', { p_code: code, p_texte: t })
    const { nom, role } = moiDemo()
    const { notes } = demo.etatConsole()
    demo.ecrire({ notes: [...notes, { id: `n${Date.now()}`, code, auteur: nom, role, texte: t, le: new Date().toISOString(), moi: true }] })
  }, messagesNote)

/** Le gérant retire n'importe quelle note ; la secrétaire, seulement les siennes. */
export const supprimerNote = (n: NoteDossier) =>
  essayer(() => {
    if (serveurActif) return agir('admin_supprimer_note', { p_id: n.id })
    const { notes, role } = demo.etatConsole()
    if (role !== 'gerant' && !n.moi) return 'reserve_gerant'
    demo.ecrire({ notes: notes.filter((x) => x.id !== n.id) })
  }, messagesNote)

/** Comptage du stock : [{type, id, compte}]. Le stock ne change qu'à la validation du gérant. */
export const enregistrerInventaire = (lignes: { type: 'piece' | 'produit'; id: string; nom: string; attendu: number; compte: number }[], note: string) =>
  essayer(() => {
    if (!lignes.length || lignes.some((l) => !Number.isInteger(l.compte) || l.compte < 0 || l.compte > 100000) || note.trim().length > 300)
      return 'inventaire_invalide'
    if (serveurActif)
      return agir('admin_inventaire', { p_lignes: lignes.map(({ type, id, compte }) => ({ type, id, compte })), p_note: note.trim() })
    const { inventaires, pieces } = demo.etatConsole()
    if (inventaires.some((i) => i.statut === 'a_valider')) return 'inventaire_en_cours'
    const propres = lignes.map((l) => ({ ...l, attendu: pieces.find((p) => p.id === l.id)?.quantite ?? l.attendu }))
    const ecarts = propres.filter((l) => l.compte !== l.attendu).length
    const { nom } = moiDemo()
    demo.ecrire({
      inventaires: [{ id: `inv${Date.now()}`, statut: 'a_valider', lignes: propres, ecarts, note: note.trim(), comptePar: nom, compteLe: new Date().toISOString() }, ...inventaires],
    })
    demo.journaliser('INVENTAIRE', 'Stock', `Comptage enregistré : ${propres.length} article(s), ${ecarts} écart(s). En attente de la validation du gérant.`, nom)
  }, messagesInventaire)

/** Gérant : valider (le stock est corrigé de l'écart compté) ou refuser un comptage. */
export const deciderInventaire = (i: Inventaire, accepte: boolean, note = '') =>
  essayer(() => {
    if (serveurActif) return agir('admin_decider_inventaire', { p_id: i.id, p_accepte: accepte, p_note: note.trim().slice(0, 300) })
    const etat = demo.etatConsole()
    if (etat.role !== 'gerant') return 'reserve_gerant'
    if (etat.inventaires.find((x) => x.id === i.id)?.statut !== 'a_valider') return 'inventaire_clos'
    const ecarts = i.lignes.filter((l) => l.compte !== l.attendu)
    demo.ecrire({
      pieces: accepte
        ? etat.pieces.map((p) => {
            const l = ecarts.find((x) => x.type === 'piece' && x.id === p.id)
            return l ? { ...p, quantite: Math.max(0, p.quantite + l.compte - l.attendu) } : p
          })
        : etat.pieces,
      inventaires: etat.inventaires.map((x) =>
        x.id === i.id ? { ...x, statut: accepte ? 'valide' : 'refuse', decidePar: 'Administration Hud Hud', decideLe: new Date().toISOString(), noteDecision: note.trim() || undefined } : x,
      ),
    })
    demo.journaliser('INVENTAIRE', 'Stock', accepte ? `Inventaire validé : ${ecarts.length} correction(s) du stock.` : 'Inventaire refusé.')
  }, messagesInventaire)

/** Retire un comptage pas encore validé (pour le refaire). */
export const retirerInventaire = (i: Inventaire) =>
  essayer(() => {
    if (serveurActif) return agir('admin_retirer_inventaire', { p_id: i.id })
    const etat = demo.etatConsole()
    if (etat.inventaires.find((x) => x.id === i.id)?.statut !== 'a_valider') return 'inventaire_clos'
    if (etat.role !== 'gerant' && i.comptePar !== moiDemo().nom) return 'reserve_gerant'
    demo.ecrire({ inventaires: etat.inventaires.filter((x) => x.id !== i.id) })
    demo.journaliser('INVENTAIRE', 'Stock', 'Comptage retiré.')
  }, messagesInventaire)

/* ---------- Devis à plusieurs choix, bon de restitution, relance des impayés (migration 0031) ---------- */

/** 2 ou 3 options ; le prix devient celui de la 1re en attendant le choix du client. Liste vide : options retirées. */
export const proposerOptions = (d: DossierConsole, options: OptionDevis[]) =>
  essayer(() => {
    const propres = options.map((o) => ({ libelle: o.libelle.trim(), montant: o.montant, lignes: o.lignes?.length ? o.lignes : null }))
    if (propres.length && (propres.length < 2 || propres.length > MAX_OPTIONS || propres.some((o) => o.libelle.length < 2 || o.libelle.length > 60 || !Number.isInteger(o.montant) || o.montant < 1)))
      return 'options_invalides'
    if (serveurActif) return agir('admin_devis_options', { p_code: d.code, p_options: propres })
    if (d.statut === 'terminee' || d.statut === 'annulee' || d.paiement || d.retourDe) return 'devis_clos'
    if (!propres.length) return demo.majDossier(d.code, { devisOptions: undefined, devisChoix: undefined }, 'Options du devis retirées.')
    demo.majDossier(
      d.code,
      { devisOptions: propres.map((o) => ({ libelle: o.libelle, montant: o.montant, lignes: o.lignes ?? undefined })), devisChoix: undefined, tarif: propres[0].montant, lignes: propres[0].lignes ?? undefined, reponseDevis: undefined },
      `Devis à ${propres.length} choix : ${propres.map((o) => `${o.libelle} ${fcfa(o.montant)}`).join(' · ')}.`,
    )
  }, messagesOptions)

/** Bon de restitution : signature (ou refus écrit) et accessoires rendus ; l'appareil passe « rendu au client ». */
export const restituer = (d: DossierConsole, v: { signature?: string; signataire?: string; sansSignature?: string; accessoires: string[] }) =>
  essayer(() => {
    if (!v.signature && (v.sansSignature ?? '').trim().length < 5) return 'signature_requise'
    if (serveurActif)
      return agir('admin_restitution', {
        p_code: d.code,
        p_valeurs: { signature: v.signature ?? '', signataire: v.signataire ?? '', sans_signature: v.sansSignature ?? '', accessoires: v.accessoires },
      })
    if (d.restitue) return 'deja_restitue'
    if (d.statut !== 'terminee' && d.statut !== 'annulee') return 'pas_termine'
    const restitution: Restitution = {
      le: new Date().toISOString(),
      nom: v.signature ? v.signataire?.trim() || undefined : undefined,
      refus: v.signature ? undefined : v.sansSignature?.trim(),
      accessoires: v.accessoires,
      par: moiDemo().nom,
      image: v.signature,
    }
    demo.majDossier(
      d.code,
      { restitue: true, restitution },
      v.signature ? 'Appareil rendu au client, bon de restitution signé.' : `Appareil rendu sans signature : ${restitution.refus}`,
    )
  }, messagesRestitution)

/** Gérant : note la relance d'un impayé (« dossier:CODE » ou « facture:FM-… »), ou l'efface. */
export const relancerImpaye = (cle: string, relance = true) =>
  essayer(() => {
    if (serveurActif) return agir('admin_relance_impaye', { p_cle: cle, p_relance: relance })
    const { relancesImpayes, role } = demo.etatConsole()
    if (role === 'secretaire') return 'reserve_gerant'
    const avant = relancesImpayes.find((r) => r.cle === cle)
    demo.ecrire({
      relancesImpayes: relance
        ? [...relancesImpayes.filter((r) => r.cle !== cle), { cle, le: new Date().toISOString(), par: moiDemo().nom, fois: (avant?.fois ?? 0) + 1 }]
        : relancesImpayes.filter((r) => r.cle !== cle),
    })
    if (relance) demo.journaliser('RELANCE', cle.split(':')[1], 'Client relancé pour un impayé.')
  }, messagesRelance)

/* ---------- Frais de diagnostic, liste d'attente des pièces, pièces récupérées (migration 0032) ---------- */

/** Gérant : diagnostic encaissé (moyen), offert, ou encaissement annulé (''). */
export const encaisserDiagnostic = (d: DossierConsole, moyen: MoyenDiagnostic | '') =>
  essayer(() => {
    if (serveurActif) return agir('admin_diagnostic', { p_code: d.code, p_moyen: moyen })
    if (demo.etatConsole().role === 'secretaire') return 'reserve_gerant'
    if ((d.diagnostic?.moyen ?? '') === moyen) return
    const du = diagnosticDu(d)
    if (moyen && !du) return 'diagnostic_non_du'
    demo.majDossier(
      d.code,
      { diagnostic: moyen ? { moyen, montant: du, le: new Date().toISOString(), par: moiDemo().nom } : undefined },
      !moyen
        ? 'Encaissement du diagnostic annulé.'
        : moyen === 'offert'
          ? 'Frais de diagnostic offerts.'
          : `Frais de diagnostic encaissés : ${fcfa(du)} (${moyensFrais[moyen]}).`,
    )
  }, messagesDiagnostic)

/** « 77 111 22 33 », « +221771112233 »… vers « +221 77 111 22 33 » ; vide si le numéro n'est pas sénégalais. */
const numeroSenegal = (t: string) => {
  const c = t.replace(/\D/g, '').replace(/^(00)?221/, '')
  return /^(7[05-8]|3[03])\d{7}$/.test(c) ? numero(`221${c}`) : ''
}

/** Équipe : inscrit un client sur la liste d'attente d'une pièce (dossier facultatif : son numéro est repris). */
export const ajouterAttente = (v: { piece: string; nom: string; telephone: string; note: string; dossier?: string }) =>
  essayer(() => {
    const nom = v.nom.trim()
    const note = v.note.trim()
    const dossier = v.dossier?.trim().toUpperCase() || undefined
    if (serveurActif)
      return agir('admin_attente_client', { p_action: 'ajouter', p_valeurs: { piece: v.piece, nom, telephone: v.telephone, note, dossier: dossier ?? '' } })
    const etat = demo.etatConsole()
    const p = etat.pieces.find((x) => x.id === v.piece && x.actif)
    if (!p) return 'piece_introuvable'
    const d = dossier ? etat.dossiers.find((x) => x.code === dossier) : undefined
    if (dossier && !d) return 'dossier_introuvable'
    const telephone = numeroSenegal(v.telephone) || (d ? d.telephone : '')
    if (nom.length < 2 || nom.length > 80 || !telephone || note.length > 200) return 'attente_client_invalide'
    if (d && etat.attentesPieces.some((a) => a.code === d.code && !a.prevenuLe)) return 'deja_inscrit'
    const le = new Date().toISOString()
    demo.ecrire({
      attentesPieces: [
        ...etat.attentesPieces,
        { id: `at${Date.now()}`, piece: p.id, pieceNom: p.nom, code: d?.code, nom, telephone, note, par: moiDemo().nom, le, disponibleLe: p.quantite > 0 ? le : undefined },
      ],
    })
    demo.journaliser('LISTE D’ATTENTE', p.nom, `${nom} attend cette pièce${d ? ` (dossier ${d.code})` : ''}.`)
  }, messagesAttenteClient)

/** Équipe : client prévenu (après le message WhatsApp), ou retiré de la liste. */
export const majAttente = (a: AttentePieceClient, action: 'prevenu' | 'retirer') =>
  essayer(() => {
    if (serveurActif) return agir('admin_attente_client', { p_action: action, p_valeurs: { id: a.id } })
    const etat = demo.etatConsole()
    if (!etat.attentesPieces.some((x) => x.id === a.id)) return 'attente_introuvable'
    const le = new Date().toISOString()
    demo.ecrire({
      attentesPieces:
        action === 'retirer'
          ? etat.attentesPieces.filter((x) => x.id !== a.id)
          : etat.attentesPieces.map((x) => (x.id === a.id ? { ...x, prevenuLe: le, prevenuPar: moiDemo().nom, disponibleLe: x.disponibleLe ?? le } : x)),
    })
    demo.journaliser(
      'LISTE D’ATTENTE',
      a.pieceNom ?? a.code ?? 'Pièce',
      action === 'retirer' ? `${a.nom || 'Client'} retiré de la liste d’attente.` : `${a.nom || 'Client'} prévenu de l’arrivée de la pièce.`,
    )
  }, messagesAttenteClient)

/** Équipe : note une pièce encore bonne sur un appareil (à valider par le gérant). */
export const proposerRecuperee = (d: DossierConsole, v: { nom: string; quantite: number; note: string }) =>
  essayer(() => {
    const nom = v.nom.trim()
    const note = v.note.trim()
    if (nom.length < 2 || nom.length > 80 || !Number.isInteger(v.quantite) || v.quantite < 1 || v.quantite > 20 || note.length > 300) return 'recuperee_invalide'
    if (serveurActif) return agir('admin_proposer_recuperee', { p_code: d.code, p_nom: nom, p_quantite: v.quantite, p_note: note })
    const etat = demo.etatConsole()
    if (etat.piecesRecuperees.filter((r) => r.code === d.code).length >= 20) return 'trop_de_pieces'
    const par = moiDemo().nom
    demo.ecrire({
      piecesRecuperees: [
        { id: `rc${Date.now()}`, code: d.code, appareil: d.appareil, nom, quantite: v.quantite, note, par, role: 'equipe', le: new Date().toISOString(), statut: 'proposee' },
        ...etat.piecesRecuperees,
      ],
    })
    demo.journaliser('PIÈCE RÉCUPÉRÉE', d.code, `${v.quantite} × ${nom} récupérable(s), à valider par le gérant.`, par)
  }, messagesRecuperee)

/**
 * Gérant : accepte (ajoutée à une pièce existante, ou à « nom (occasion) » créée au besoin, prix d'achat 0)
 * ou refuse une pièce récupérée.
 */
export const deciderRecuperee = (r: PieceRecuperee, accepte: boolean, v: { piece?: string; prixVente?: number; categorie?: string; note?: string } = {}) =>
  essayer(() => {
    const note = (v.note ?? '').trim().slice(0, 300)
    if (accepte && !v.piece && (!Number.isInteger(v.prixVente ?? 0) || (v.prixVente ?? 0) < 0 || (v.prixVente ?? 0) > 10_000_000)) return 'piece_invalide'
    if (serveurActif)
      return agir('admin_decider_recuperee', {
        p_id: r.id,
        p_accepte: accepte,
        p_valeurs: { piece: v.piece ?? '', prix_vente: v.prixVente ?? 0, categorie: v.categorie ?? '', note },
      })
    const etat = demo.etatConsole()
    if (etat.role === 'secretaire') return 'reserve_gerant'
    const actuelle = etat.piecesRecuperees.find((x) => x.id === r.id)
    if (!actuelle) return 'recuperee_introuvable'
    if (actuelle.statut !== 'proposee') return 'recuperee_decidee'
    const decision = { decidePar: moiDemo().nom, decideLe: new Date().toISOString(), noteDecision: note || undefined }
    if (!accepte) {
      demo.ecrire({ piecesRecuperees: etat.piecesRecuperees.map((x) => (x.id === r.id ? { ...x, statut: 'refusee', ...decision } : x)) })
      return demo.journaliser('PIÈCE RÉCUPÉRÉE', r.code, `${r.nom} refusée${note ? ` : ${note}` : '.'}`)
    }
    let pieces = etat.pieces
    let cible = v.piece ? pieces.find((p) => p.id === v.piece) : pieces.find((p) => p.nom.toLowerCase() === nomOccasion(r.nom).toLowerCase())
    if (v.piece && !cible) return 'piece_introuvable'
    if (cible) {
      const id = cible.id
      pieces = pieces.map((p) =>
        p.id === id ? { ...p, quantite: p.quantite + r.quantite, actif: true, prixVente: !v.piece && v.prixVente ? v.prixVente : p.prixVente } : p,
      )
    } else {
      cible = {
        id: `pc${Date.now()}`,
        nom: nomOccasion(r.nom),
        categorie: v.categorie?.trim().slice(0, 60) || 'Occasion',
        quantite: r.quantite,
        prixAchat: 0,
        prixVente: v.prixVente ?? 0,
        seuil: 0,
        actif: true,
        utilisees: 0,
        occasion: true,
      }
      pieces = [...pieces, cible]
    }
    const id = cible.id
    demo.ecrire({ pieces, piecesRecuperees: etat.piecesRecuperees.map((x) => (x.id === r.id ? { ...x, statut: 'acceptee', piece: id, ...decision } : x)) })
    demo.journaliser('STOCK', cible.nom, `Pièce récupérée sur ${r.code} : +${r.quantite} (prix d’achat 0).`)
  }, messagesRecuperee)

/* ---------- Devis en six états (migration 0037) ---------- */

/* Migration 0045 : le contact direct par mission passe par suiviMission.ts (motif, durée, réponse du client). */

/** Gérant : valide la proposition du technicien (le prix part au client), demande une correction ou refuse. */
export const deciderProposition = (p: PropositionDevis, decision: 'valider' | 'corriger' | 'refuser', v: { note?: string; montant?: number } = {}) =>
  essayer(() => {
    const note = (v.note ?? '').trim().slice(0, 500)
    const montant = v.montant ?? 0
    if (decision === 'valider' && (!Number.isInteger(montant) || montant < 1 || montant > 10_000_000)) return 'montant_requis'
    if (decision === 'corriger' && note.length < 3) return 'note_requise'
    if (serveurActif)
      return agir('admin_decider_proposition', { p_id: p.id, p_decision: decision, p_note: note, p_montant: decision === 'valider' ? montant : null })
    const etat = demo.etatConsole()
    if (etat.role === 'secretaire') return 'reserve_gerant'
    const actuelle = (etat.propositionsDevis ?? []).find((x) => x.id === p.id)
    if (!actuelle) return 'proposition_introuvable'
    if (actuelle.statut !== 'attente') return 'proposition_deja_traitee'
    const statut = decision === 'valider' ? 'validee' : decision === 'corriger' ? 'correction' : 'refusee'
    demo.ecrire({
      propositionsDevis: etat.propositionsDevis.map((x) => (x.id === p.id ? { ...x, statut, note, decidePar: moiDemo().nom, decideLe: new Date().toISOString() } : x)),
    })
    if (decision === 'valider') envoiDemo(p.code, montant, 'Devis validé et envoyé au client')
    else demo.journaliser('PROPOSITION DEVIS', p.code, decision === 'corriger' ? 'Correction demandée au technicien.' : 'Proposition refusée.')
  }, messagesDevis)

/** Comme admin_maj_demande après 0037 : nouvel envoi, même au même prix (15 jours, nouvelle réponse attendue). */
function envoiDemo(code: string, montant: number, texte: string) {
  const d = demo.etatConsole().dossiers.find((x) => x.code === code)
  if (!d) return
  demo.majDossier(
    code,
    {
      tarif: montant,
      devisOptions: undefined,
      devisChoix: undefined,
      lignes: d.tarif === montant ? d.lignes : undefined,
      devisEnvoyeLe: new Date().toISOString(),
      devisBrouillon: undefined,
      reponseDevis: undefined,
    },
    `${texte} : ${fcfa(montant)}.`,
  )
}

/** Gérant : prépare le prix sans l'envoyer (le client ne le voit pas). Montant null : brouillon effacé. */
export const preparerBrouillon = (d: DossierConsole, montant: number | null, note = '') =>
  essayer(() => {
    const propre = note.trim().slice(0, 300)
    if (montant !== null && (!Number.isInteger(montant) || montant < 1 || montant > 10_000_000)) return 'montant_requis'
    if (serveurActif) return agir('admin_devis_brouillon', { p_code: d.code, p_montant: montant, p_note: propre })
    if (demo.etatConsole().role === 'secretaire') return 'reserve_gerant'
    if (d.statut === 'terminee' || d.statut === 'annulee') return 'devis_clos'
    demo.majDossier(
      d.code,
      { devisBrouillon: montant === null ? undefined : { montant, note: propre, par: moiDemo().nom, le: new Date().toISOString() } },
      montant === null ? 'Brouillon de devis effacé.' : `Brouillon de devis enregistré : ${fcfa(montant)}.`,
    )
  }, messagesDevis)

/** Gérant : envoie le brouillon au client, valable 15 jours. */
export const envoyerBrouillon = (d: DossierConsole) =>
  essayer(() => {
    if (serveurActif) return agir('admin_envoyer_devis', { p_code: d.code })
    if (demo.etatConsole().role === 'secretaire') return 'reserve_gerant'
    if (!d.devisBrouillon) return 'pas_de_brouillon'
    if (d.statut === 'terminee' || d.statut === 'annulee') return 'devis_clos'
    envoiDemo(d.code, d.devisBrouillon.montant, 'Devis envoyé au client')
  }, messagesDevis)
