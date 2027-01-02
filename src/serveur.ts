import type { Dossier, LigneDevis, RecuDossier, RemiseDossier, ReponseDevis, SignatureDossier } from './donnees/dossiers'
import { messagesReprise, type RepriseSuivie } from './donnees/reprises'
import { fcfa } from './donnees/format'
import { vueStatut } from './donnees/statuts'
import { photosDeSecours, type Produit } from './donnees/produits'
import type { Livraison, Moyen } from './donnees/magasin'
import { messagesCode, type ApercuCode } from './donnees/promo'
import type { Demande } from './pages/devis/Devis'
import { appareilDe, detailComplet, modeDe, souhaitDe, type ModeRemise } from './pages/devis/services'

const url = import.meta.env.VITE_SUPABASE_URL
const cle = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Faux tant que .env.local n'est pas rempli : le devis part alors par WhatsApp. */
export const serveurActif = Boolean(url && cle)

export class ErreurEnvoi extends Error {}

const messages: Record<string, string> = {
  trop_de_demandes: 'Vous avez déjà envoyé 5 demandes aujourd’hui avec ce numéro.',
  trop_de_commandes: 'Vous avez atteint la limite de 10 commandes aujourd’hui avec ce numéro.',
  trop_de_candidatures: 'Vous avez déjà déposé 3 candidatures aujourd’hui avec ce numéro.',
  trop_de_messages: 'Trop de messages aujourd’hui avec ce numéro. Écrivez-nous sur WhatsApp.',
  trop_d_abonnements: 'Nous avons déjà reçu vos demandes d’abonnement aujourd’hui.',
  stock_insuffisant: 'Un article de votre panier n’a plus assez de stock disponible.',
  ...messagesCode,
}

/** Migration 0026 : vérifie un code avant l'envoi. Rend l'aperçu, null (code vide) ou le code d'erreur. */
export async function verifierCodeServeur(code: string, cible: 'boutique' | 'reparations', telephone: string): Promise<ApercuCode | string | null> {
  const supabase = await clientEnvoi()
  const { data, error } = await supabase.rpc('verifier_code', { p_code: code, p_cible: cible, p_telephone: telephone })
  if (error) return error.code === 'PGRST202' ? 'code_invalide' : messagesCode[error.message] ? error.message : 'code_invalide'
  return (data as ApercuCode | null) ?? null
}

// Chargés seulement à l'appel, pour ne pas alourdir l'ouverture du site.
async function client() {
  const { createClient } = await import('@supabase/supabase-js')
  return createClient(url, cle, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'hudhud-public' } })
}

let administration: ReturnType<typeof ouvrirAdministration> | undefined

async function ouvrirAdministration() {
  const { createClient } = await import('@supabase/supabase-js')
  // sessionStorage : la session de l'équipe se ferme avec l'onglet.
  return createClient(url, cle, { auth: { storage: sessionStorage, storageKey: 'hudhud-admin', detectSessionInUrl: false } })
}

/** Client unique de l'administration : il garde la session ouverte. */
export const clientAdmin = () => (administration ??= ouvrirAdministration())

/** Migration 0029 : proposition de reprise (rachat en argent) avec sa photo ; rend le code de suivi. */
export async function envoyerReprise(r: { type: string; modele: string; etat: string; detail: string; photo: File; nom: string; telephone: string }) {
  const image = await reduire(r.photo)
  const supabase = await clientEnvoi()
  const nom = `${crypto.randomUUID()}.jpg`
  const depot = await supabase.storage.from('photos-demandes').upload(nom, image, { contentType: 'image/jpeg' })
  if (depot.error) throw depot.error
  const { data, error } = await supabase.rpc('creer_reprise', {
    p_type: r.type,
    p_modele: r.modele,
    p_etat: r.etat,
    p_detail: r.detail,
    p_photo: nom,
    p_nom: r.nom,
    p_telephone: r.telephone,
  })
  if (error) throw new ErreurEnvoi(messagesReprise[error.message] ?? 'Votre proposition n’est pas partie. Vérifiez votre connexion et réessayez.')
  return data as string
}

export async function consulterReprise(code: string): Promise<RepriseSuivie | null> {
  const supabase = await client()
  const { data, error } = await supabase.rpc('consulter_reprise', { p_code: code })
  if (error) throw error
  if (!data) return null
  const r = data as { code: string; type: RepriseSuivie['type']; modele: string; etat: RepriseSuivie['etat']; statut: RepriseSuivie['statut']; offre: number | null; note_offre: string | null; offre_le: string | null; reponse_le: string | null; paye_le: string | null; cree_le: string }
  return {
    code: r.code,
    type: r.type,
    modele: r.modele,
    etat: r.etat,
    statut: r.statut,
    offre: r.offre ?? undefined,
    noteOffre: r.note_offre ?? undefined,
    offreLe: r.offre_le ?? undefined,
    reponseLe: r.reponse_le ?? undefined,
    payeLe: r.paye_le ?? undefined,
    creeLe: r.cree_le,
  }
}

export async function repondreReprise(code: string, accepte: boolean) {
  const supabase = await client()
  const { error } = await supabase.rpc('repondre_reprise', { p_code: code, p_accepte: accepte })
  if (error) throw new ErreurEnvoi(messagesReprise[error.message] ?? 'Votre réponse n’est pas partie. Vérifiez votre connexion et réessayez.')
}

/** Enregistre la demande avec sa photo et rend le code de suivi. */
export async function envoyerDemande(demande: Demande) {
  const { zone, numero, photo } = demande
  const image = await reduire(photo!)
  const supabase = await clientEnvoi()

  const nom = `${crypto.randomUUID()}.jpg`
  const depot = await supabase.storage
    .from('photos-demandes')
    .upload(nom, image, { contentType: 'image/jpeg' })
  if (depot.error) throw depot.error

  const champs = {
    p_appareil: appareilDe(demande)!.id,
    p_zone: zone,
    p_telephone: numero,
    p_detail: detailComplet(demande),
    p_photo: nom,
  }
  const mode = modeDe(demande)
  const souhait = demande.jour && mode !== 'depot' ? { p_jour: demande.jour, p_moment: demande.moment ?? '' } : {}
  const code = demande.codePromo ? { p_code: demande.codePromo.code } : {}
  let { data, error } = await supabase.rpc('creer_demande', { ...champs, p_mode: mode, ...souhait, ...code })
  // Base sans la migration 0026 : la demande part sans le code (il reste écrit dans le détail).
  if (error?.code === 'PGRST202' && demande.codePromo) {
    const detail = `${champs.p_detail}\nCode : ${demande.codePromo.code}`.slice(0, 1000)
    ;({ data, error } = await supabase.rpc('creer_demande', { ...champs, p_detail: detail, p_mode: mode, ...souhait }))
  }
  // Base sans la migration 0023 : le moment souhaité reste écrit dans le détail.
  if (error?.code === 'PGRST202' && demande.jour) {
    const detail = `${champs.p_detail}\nMoment souhaité : ${souhaitDe(demande)}`.slice(0, 1000)
    ;({ data, error } = await supabase.rpc('creer_demande', { ...champs, p_detail: detail, p_mode: mode }))
  }
  // Base sans la migration 0020 : le mode reste écrit dans le détail.
  if (error?.code === 'PGRST202') ({ data, error } = await supabase.rpc('creer_demande', champs))
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
  await rattacherEquipement(data as string)
  return data as string
}

type DossierServeur = {
  code: string
  statut: 'recue' | 'attente' | 'sollicite' | 'affectee' | 'diagnostic' | 'en_cours' | 'suspendue' | 'terminee' | 'annulee'
  mode?: ModeRemise
  pris_en_charge?: boolean
  restitue?: boolean
  zone: string
  creneau: string
  service: string
  appareil: string
  estimation_min: number
  estimation_max: number
  /** Migration 0041 : numéro de la commande de la boutique, pour une installation. */
  commande?: string
  montant_confirme: number | null
  journal: { date: string; etape: number; texte: string }[]
  note: number | null
  /** Migration 0022 : absent avant, null tant que la réparation n'est pas encaissée. */
  recu?: {
    numero: string
    le: string
    moyen: RecuDossier['moyen']
    montant: number
    frais_livraison: { montant: number; moyen: RecuDossier['moyen']; le: string } | null
  } | null
  /** Migration 0023. */
  rdv_le?: string | null
  garantie?: { mois: number; jusqu_au: string; active: boolean } | null
  retour_garantie?: boolean
  retour_ouvert?: string | null
  /** Migration 0026. */
  remise?: RemiseDossier | null
  /** Migration 0029. */
  lignes?: LigneDevis[] | null
  /** Migration 0027. */
  signature?: SignatureDossier | null
  /** Migration 0028. */
  devis?: ReponseDevis | null
  /** Migration 0030. */
  acompte?: { montant: number; le: string | null; moyen: RecuDossier['moyen'] | null } | null
  depot?: { le: string; etat: string; accessoires: string[] } | null
  attente_piece?: { depuis: string; arrivee: string | null } | null
  /** Migration 0031. */
  devis_options?: { libelle: string; montant: number; lignes?: LigneDevis[] }[] | null
  devis_choix?: number | null
  controle?: { point: string; etat: 'ok' | 'nv'; note: string }[] | null
  restitution?: { le: string; nom: string | null; refus: boolean; accessoires: string[] } | null
  /** Migration 0032. */
  diagnostic?: { montant: number; du: boolean; regle_le: string | null; offert: boolean } | null
  liste_attente?: { le: string; prevenu: boolean } | null
  /** Migration 0037 : état du devis vu par le client (jamais le brouillon) et date limite de réponse. */
  devis_etat?: 'attente_client' | 'accepte' | 'refuse' | 'expire' | null
  devis_valable_jusqu?: string | null
}

/** Consulte un dossier réel par son code public sans exposer le numéro du client. */
export async function consulterDossier(code: string): Promise<{ dossier: Dossier; note: number | null } | null> {
  if (!serveurActif) return null
  const supabase = await client()
  const { data, error } = await supabase.rpc('consulter_dossier', { p_code: code })
  if (error || !data) return null
  const d = data as DossierServeur
  // Même nom, même étape et même couleur que dans l'espace client (statuts.ts).
  const v = vueStatut(d.statut)
  const m = {
    statut: (d.statut === 'terminee' ? 'termine' : d.statut === 'diagnostic' || d.statut === 'en_cours' ? 'cours' : 'attente') as Dossier['statut'],
    badge: v.client,
    etape: v.etape,
  }
  const estimation = `${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}`
  return {
    dossier: {
      code: d.code,
      statut: m.statut,
      badge: m.badge,
      ton: v.ton,
      annule: d.statut === 'annulee',
      lieu: `${d.zone} · ${d.creneau}`,
      objet: `${d.service} · ${d.appareil}`,
      devis: d.retour_garantie ? 'Sans frais · garantie' : d.commande ? 'Tarif d’installation à confirmer' : estimation,
      confirme: d.montant_confirme !== null ? fcfa(d.montant_confirme) : undefined,
      etape: m.etape,
      resume: d.retour_garantie
        ? `${d.zone} · Retour sous garantie, sans frais`
        : d.commande
          ? `${d.zone} · Installation de la commande ${d.commande}`
          : `${d.zone} · Estimation ${estimation}`,
      ...(d.commande && { commande: d.commande }),
      journal: d.journal,
      mode: d.mode ?? 'sur_place',
      recu: d.recu
        ? {
            numero: d.recu.numero,
            le: d.recu.le,
            moyen: d.recu.moyen,
            montant: d.recu.montant,
            fraisLivraison: d.recu.frais_livraison ?? undefined,
          }
        : undefined,
      rdv: d.rdv_le ?? undefined,
      garantie: d.garantie ? { jusquAu: d.garantie.jusqu_au, mois: d.garantie.mois, active: d.garantie.active } : undefined,
      retourGarantie: d.retour_garantie,
      retourOuvert: d.retour_ouvert ?? undefined,
      remise: d.remise ?? undefined,
      signature: d.signature ?? undefined,
      reponseDevis: d.devis ?? undefined,
      lignes: d.lignes ?? undefined,
      acompte: d.acompte ? { montant: d.acompte.montant, le: d.acompte.le ?? undefined, moyen: d.acompte.moyen ?? undefined } : undefined,
      depot: d.depot ?? undefined,
      attentePiece: d.attente_piece ? { depuis: d.attente_piece.depuis, arrivee: d.attente_piece.arrivee ?? undefined } : undefined,
      devisOptions: d.devis_options ?? undefined,
      devisChoix: d.devis_choix ?? undefined,
      controle: d.controle ?? undefined,
      restitution: d.restitution ?? undefined,
      diagnostic: d.diagnostic && !d.commande
        ? { montant: d.diagnostic.montant, du: d.diagnostic.du, regleLe: d.diagnostic.regle_le ?? undefined, offert: d.diagnostic.offert }
        : undefined,
      listeAttente: d.liste_attente ?? undefined,
      devisExpire: d.devis_etat === 'expire',
      devisValableJusqu: d.devis_valable_jusqu ?? undefined,
    },
    note: d.note,
  }
}

const refusDevis: Record<string, string> = {
  choix_requis: 'Choisissez une des options proposées.',
  choix_invalide: 'Cette option n’existe plus. Rechargez la page.',
  pas_d_options: 'Les options ont été retirées. Rechargez la page.',
  devis_deja_repondu: 'Vous avez déjà répondu à ce devis. Rechargez la page.',
  devis_clos: 'Ce dossier est terminé ou annulé : le devis ne peut plus changer.',
  pas_de_devis: 'Le prix n’est pas encore confirmé par notre équipe.',
  devis_expire: 'Ce devis a expiré. Contactez-nous pour recevoir un prix à jour.',
}

/** Migration 0028 : le client accepte ou refuse le prix confirmé, depuis son suivi. */
export async function repondreDevis(code: string, reponse: 'acceptee' | 'refusee', motif = '', rappel = false) {
  const supabase = await client()
  const { error } = await supabase.rpc('repondre_devis', { p_code: code, p_reponse: reponse, p_motif: motif, p_rappel: rappel })
  if (error) throw new ErreurEnvoi(refusDevis[error.message] ?? 'Votre réponse n’est pas partie. Vérifiez votre connexion et réessayez.')
}

/** Migration 0031 : le client choisit une option (1 à 3) ; le devis est accepté à ce prix. */
export async function choisirDevis(code: string, choix: number) {
  const supabase = await client()
  const { error } = await supabase.rpc('choisir_devis', { p_code: code, p_choix: choix })
  if (error) throw new ErreurEnvoi(refusDevis[error.message] ?? 'Votre choix n’est pas parti. Vérifiez votre connexion et réessayez.')
}

const refusAttente: Record<string, string> = {
  pas_en_attente: 'Votre dossier n’attend plus de pièce. Rechargez la page.',
  piece_deja_arrivee: 'La pièce est déjà arrivée : la réparation reprend. Rechargez la page.',
}

/** Migration 0032 : le client demande à être prévenu sur WhatsApp à l'arrivée de la pièce attendue. */
export async function inscrireAttentePiece(code: string) {
  const supabase = await client()
  const { error } = await supabase.rpc('inscrire_attente_piece', { p_code: code })
  if (error) throw new ErreurEnvoi(refusAttente[error.message] ?? 'Votre demande n’est pas partie. Vérifiez votre connexion et réessayez.')
}

const refusGarantie: Record<string, string> = {
  hors_garantie: 'La garantie de cette intervention est terminée. Faites une nouvelle demande de devis.',
  retour_deja_ouvert: 'Un retour sous garantie est déjà ouvert pour ce dossier.',
  detail_trop_court: 'Décrivez le problème en quelques mots.',
}

/** Problème pendant la garantie : crée un dossier lié, sans frais, et rend son code de suivi. */
export async function signalerGarantie(code: string, detail: string) {
  const supabase = await client()
  const { data, error } = await supabase.rpc('signaler_garantie', { p_code: code, p_detail: detail })
  if (error) throw new ErreurEnvoi(refusGarantie[error.message] ?? 'Le signalement n’est pas parti. Vérifiez votre connexion et réessayez.')
  return data as string
}

/** Enregistre la note d'un dossier terminé côté serveur. */
export async function noterDossierServeur(code: string, note: number, commentaire = '', accord = false, prenom = '') {
  if (!serveurActif) return
  const supabase = await client()
  const { error } = await supabase.rpc('noter_dossier', {
    p_code: code,
    p_note: note,
    p_commentaire: commentaire,
    p_accord: accord,
    p_prenom: prenom,
  })
  if (error) throw error
}

export type AvisPublie = { note: number; commentaire: string; prenom: string; zone: string; service: string; date: string }

/** Avis acceptés par le client et publiés par l'équipe (migration 0022). Vide si la base n'est pas à jour. */
export async function avisPublies(): Promise<AvisPublie[]> {
  if (!serveurActif) return []
  const supabase = await client()
  const { data, error } = await supabase.rpc('avis_publies')
  return error || !Array.isArray(data) ? [] : (data as AvisPublie[])
}

/** Enregistre une commande boutique côté serveur (prix et stock vérifiés en base). */
export async function creerCommandeServeur(
  livraison: Livraison,
  moyen: Moyen,
  articles: { id: string; qte: number }[],
  code = '',
) {
  const supabase = await clientEnvoi()
  const { data, error } = await supabase.rpc('creer_commande', {
    ...(code && { p_code: code }),
    p_nom: livraison.nom,
    p_telephone: livraison.telephone,
    p_mode: livraison.mode,
    p_zone: livraison.zone,
    p_adresse: livraison.adresse,
    p_creneau: livraison.creneau,
    p_note: livraison.note,
    p_moyen: moyen,
    p_articles: articles,
  })
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
  return data as { numero: string; facture: string; recu: string; total_ttc: number; remise?: number; installation?: string }
}

/** Enregistre une candidature prestataire côté serveur. */
export async function deposerCandidatureServeur(candidature: {
  nom: string
  telephone: string
  experience: string
  specialites: string[]
  zones: string[]
  presentation: string
}) {
  const supabase = await client()
  const { data, error } = await supabase.rpc('deposer_candidature', {
    p_nom: candidature.nom,
    p_telephone: candidature.telephone,
    p_experience: candidature.experience,
    p_specialites: candidature.specialites,
    p_zones: candidature.zones,
    p_presentation: candidature.presentation,
  })
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
  return data as string
}

/** Transmet un message ou une réclamation à l'administration. */
export async function envoyerMessageServeur(m: { nom: string; telephone: string; message: string; objet?: string; dossier?: string }) {
  const supabase = await clientEnvoi()
  const { error } = await supabase.rpc('envoyer_message', {
    p_nom: m.nom,
    p_telephone: m.telephone,
    p_message: m.message,
    p_objet: m.objet ?? '',
    p_dossier: m.dossier ?? '',
  })
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
}

/** Enregistre une demande d'abonnement ; l'équipe l'active ensuite. */
export async function demanderAbonnementServeur(a: { formule: string; entreprise: string; nom: string; telephone: string }) {
  const supabase = await clientEnvoi()
  const { error } = await supabase.rpc('demander_abonnement', {
    p_formule: a.formule,
    p_entreprise: a.entreprise,
    p_nom: a.nom,
    p_telephone: a.telephone,
  })
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
}

/** JPEG de 1600 px au plus : envoi rapide, et la position GPS de la photo est effacée. */
async function reduire(photo: File) {
  const image = await createImageBitmap(photo).catch(() => {
    throw new ErreurEnvoi('Cette photo ne peut pas être lue. Choisissez une image JPG ou PNG.')
  })
  const echelle = Math.min(1, 1600 / Math.max(image.width, image.height))
  const toile = document.createElement('canvas')
  toile.width = Math.round(image.width * echelle)
  toile.height = Math.round(image.height * echelle)
  const dessin = toile.getContext('2d')!
  dessin.fillStyle = '#ffffff'
  dessin.fillRect(0, 0, toile.width, toile.height)
  dessin.drawImage(image, 0, 0, toile.width, toile.height)
  return new Promise<Blob>((ok, echec) =>
    toile.toBlob((b) => (b ? ok(b) : echec(new Error('Conversion impossible'))), 'image/jpeg', 0.82),
  )
}

/* ---------- Comptes Google des clients et des prestataires ---------- */

export type Role = 'client' | 'prestataire'
export type Profil = {
  role: Role
  nom: string
  telephone: string
  courriel: string
  acces_prestataire: boolean
  prestataire: string | null
}

let compte: ReturnType<typeof ouvrirCompte> | undefined

async function ouvrirCompte() {
  const { createClient } = await import('@supabase/supabase-js')
  // PKCE : Google renvoie un code à usage unique, échangé une seule fois par la page de retour.
  return createClient(url, cle, { auth: { storageKey: 'hudhud-compte', flowType: 'pkce', detectSessionInUrl: false } })
}

const clientCompte = () => (compte ??= ouvrirCompte())

/** Vrai quand une session Google a été ouverte sur cet appareil (sans la vérifier). */
export const compteOuvert = () => serveurActif && Boolean(localStorage.getItem('hudhud-compte'))

/**
 * Client des envois publics. Avec une session Google valide, la demande, la commande, le message ou
 * l'abonnement est relié au compte (migration 0006) ; sinon l'envoi part sans compte, comme avant.
 */
async function clientEnvoi() {
  if (compteOuvert()) {
    const supabase = await clientCompte()
    const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }))
    if (data.session) return supabase
  }
  return client()
}

let google: Promise<boolean> | undefined

/** Vrai seulement quand Google est activé dans Supabase : sinon le bouton n'apparaît pas. */
export const googleDisponible = () =>
  (google ??= !serveurActif
    ? Promise.resolve(false)
    : fetch(`${url}/auth/v1/settings`, { headers: { apikey: cle } })
        .then((r) => (r.ok ? r.json() : {}))
        .then((r: { external?: { google?: boolean } }) => Boolean(r.external?.google))
        .catch(() => false))

/** Part vers Google ; le retour arrive sur /client/google ou /prestataire/google. */
export async function connecterGoogle(role: Role) {
  const supabase = await clientCompte()
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/${role}/google`, queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
}

/** Termine le retour de Google. Rend le nom et le courriel du compte, ou null sans session. */
export async function terminerGoogle(code: string | null) {
  const supabase = await clientCompte()
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    // Un code déjà utilisé (page rechargée) n'empêche pas une session déjà ouverte.
    if (error && !(await supabase.auth.getSession()).data.session) throw error
  }
  const { data } = await supabase.auth.getSession()
  const u = data.session?.user
  if (!u) return null
  const nom = String(u.user_metadata?.full_name ?? u.user_metadata?.name ?? '')
  return { nom, courriel: u.email ?? '' }
}

export async function lireProfil() {
  const { data, error } = await (await clientCompte()).rpc('mon_profil')
  if (error) throw error
  return (data as Profil | null) ?? null
}

export async function enregistrerProfil(role: Role, nom: string, telephone: string) {
  const { data, error } = await (await clientCompte()).rpc('enregistrer_profil', {
    p_role: role,
    p_nom: nom,
    p_telephone: telephone,
  })
  if (error) throw error
  return data as Profil
}

/** Ferme la session Google sur cet appareil (sans effet si elle n'existe pas). */
export async function deconnecterCompte() {
  if (!serveurActif || !localStorage.getItem('hudhud-compte')) return
  await (await clientCompte()).auth.signOut({ scope: 'local' }).catch(() => {})
}

/** Demandes, commandes, abonnements et réponses du client connecté (migration 0006). */
export async function lireEspace() {
  const { data, error } = await (await clientCompte()).rpc('mon_espace')
  if (error) throw error
  return data as unknown
}

/** Profil et missions du prestataire connecté (migration 0008). */
export async function lireMissions() {
  const { data, error } = await (await clientCompte()).rpc('mes_missions')
  if (error) throw error
  return data as unknown
}

export type ActionMission = 'accepter' | 'refuser' | 'en_route' | 'arrivee' | 'commencer' | 'taches' | 'brouillon' | 'terminer'

export async function agirMission(code: string, action: ActionMission, valeurs: Record<string, unknown> = {}) {
  const { error } = await (await clientCompte()).rpc('prestataire_agir', { p_code: code, p_action: action, p_valeurs: valeurs })
  if (error) throw error
}

/** Pièces du stock posées sur la mission (migration 0024). */
export async function noterPiecesMission(code: string, pieces: { piece: string; quantite: number }[]) {
  const { error } = await (await clientCompte()).rpc('prestataire_pieces', { p_code: code, p_pieces: pieces })
  if (error) throw error
}

/** Compte rendu d'une visite d'entretien (migration 0024). */
export async function envoyerCompteRendu(visite: string, texte: string) {
  const { error } = await (await clientCompte()).rpc('prestataire_visite', { p_id: visite, p_compte_rendu: texte })
  if (error) throw error
}

export async function enregistrerDisponibilite(dispo: string, zones: string[]) {
  const { error } = await (await clientCompte()).rpc('prestataire_disponibilite', { p_dispo: dispo, p_zones: zones })
  if (error) throw error
}

/**
 * Migration 0040 : historique commun d'un dossier. L'équipe lit tout ; le technicien lit sa mission,
 * sans les lignes d'argent ni les actions d'un autre technicien (le serveur fait le tri).
 */
export async function historiqueDossier(code: string, qui: 'equipe' | 'technicien') {
  const supabase = await (qui === 'equipe' ? clientAdmin() : clientCompte())
  const { data, error } = await supabase.rpc('historique_dossier', { p_code: code })
  if (error) throw error
  return (data ?? []) as unknown[]
}

/** Migration 0030 : note interne du technicien sur une de ses missions. */
export async function prestataireNote(code: string, texte: string) {
  const { error } = await (await clientCompte()).rpc('prestataire_note', { p_code: code, p_texte: texte })
  if (error) throw error
}

/** Migration 0032 : le technicien note une pièce encore bonne sur sa mission, ou retire sa proposition. */
export async function prestataireRecuperee(code: string, nom: string, quantite: number, note: string) {
  const { error } = await (await clientCompte()).rpc('prestataire_piece_recuperee', { p_code: code, p_nom: nom, p_quantite: quantite, p_note: note })
  if (error) throw error
}
export async function prestataireRetirerRecuperee(id: string) {
  const { error } = await (await clientCompte()).rpc('prestataire_retirer_recuperee', { p_id: id })
  if (error) throw error
}

/** Migration 0037 : le technicien envoie à Hud Hud sa proposition technique (constat, matériel), sans prix. */
export async function prestataireProposerDevis(code: string, constat: string, materiel: string) {
  const { error } = await (await clientCompte()).rpc('prestataire_proposer_devis', { p_code: code, p_constat: constat, p_materiel: materiel })
  if (error) throw error
}

/** Migration 0029 : le technicien demande ou annule un congé. */
export async function prestataireConge(action: 'demander' | 'annuler', valeurs: Record<string, unknown>) {
  const { error } = await (await clientCompte()).rpc('prestataire_conge', { p_action: action, p_valeurs: valeurs })
  if (error) throw error
}

/* ---------- Messagerie coordination ↔ prestataires (migration 0014) ---------- */

export type MessageFil = {
  id: number
  de: 'coordination' | 'prestataire'
  auteur: string
  code: string | null
  texte: string
  cree_le: string
  lu_le: string | null
}

/** Fil du prestataire connecté ; les messages de la coordination passent en « lus ». */
export async function lireMesMessages() {
  const { data, error } = await (await clientCompte()).rpc('mes_messages')
  if (error) throw error
  return (data ?? []) as MessageFil[]
}

export async function compterMesNonLus() {
  const { data, error } = await (await clientCompte()).rpc('mes_messages_non_lus')
  if (error) throw error
  return Number(data ?? 0)
}

export async function ecrireCoordination(texte: string, code: string) {
  const { data, error } = await (await clientCompte()).rpc('prestataire_ecrire', { p_texte: texte, p_code: code || null })
  if (error) throw error
  return data as MessageFil
}

/** Fil d'un prestataire vu par l'équipe ; ses messages passent en « lus ». */
export async function lireMessagesPrestataire(prestataire: string) {
  const { data, error } = await (await clientAdmin()).rpc('admin_messages_prestataire', { p_prestataire: prestataire })
  if (error) throw error
  return (data ?? []) as MessageFil[]
}

/** Messages des prestataires pas encore lus par l'équipe : { idPrestataire: nombre }. */
export async function compterNonLusAdmin() {
  const { data, error } = await (await clientAdmin()).rpc('admin_messages_non_lus')
  if (error) throw error
  return (data ?? {}) as Record<string, number>
}

export async function ecrirePrestataire(prestataire: string, texte: string, code: string) {
  const { data, error } = await (await clientAdmin()).rpc('admin_ecrire_prestataire', {
    p_prestataire: prestataire,
    p_texte: texte,
    p_code: code || null,
  })
  if (error) throw error
  return data as MessageFil
}

/* ---------- Photos d'intervention (migration 0015) : vues par l'équipe seulement ---------- */

export type PhotoIntervention = { chemin: string; lien: string | null; prestataire?: string; cree_le?: string }

const BUCKET_INTERVENTIONS = 'photos-interventions'

/** Liens temporaires (10 minutes) pour afficher des photos privées. */
async function liensTemporaires(supabase: Awaited<ReturnType<typeof clientAdmin>>, chemins: string[]) {
  if (!chemins.length) return new Map<string, string>()
  const { data } = await supabase.storage.from(BUCKET_INTERVENTIONS).createSignedUrls(chemins, 600)
  return new Map((data ?? []).filter((l) => l.signedUrl && l.path).map((l) => [l.path!, l.signedUrl]))
}

/** Photos d'une mission du prestataire connecté. */
export async function lirePhotosMission(code: string): Promise<PhotoIntervention[]> {
  const supabase = await clientCompte()
  const { data, error } = await supabase.rpc('photos_mission', { p_code: code })
  if (error) throw error
  const chemins = (data ?? []) as string[]
  const liens = await liensTemporaires(supabase, chemins)
  return chemins.map((chemin) => ({ chemin, lien: liens.get(chemin) ?? null }))
}

/** Réduit la photo (1600 px, sans position GPS), la dépose puis l'enregistre sur la mission. */
export async function envoyerPhotoMission(code: string, photo: File) {
  const image = await reduire(photo)
  const supabase = await clientCompte()
  const chemin = `${code}/${crypto.randomUUID()}.jpg`
  const depot = await supabase.storage.from(BUCKET_INTERVENTIONS).upload(chemin, image, { contentType: 'image/jpeg' })
  if (depot.error) throw depot.error
  const { error } = await supabase.rpc('prestataire_ajouter_photo', { p_code: code, p_chemin: chemin })
  if (error) {
    // Photo refusée (mission close, limite atteinte) : le fichier déposé ne doit pas rester.
    await supabase.storage.from(BUCKET_INTERVENTIONS).remove([chemin])
    throw error
  }
}

export async function retirerPhotoMission(chemin: string) {
  const supabase = await clientCompte()
  const { error } = await supabase.rpc('prestataire_retirer_photo', { p_chemin: chemin })
  if (error) throw error
  await supabase.storage.from(BUCKET_INTERVENTIONS).remove([chemin])
}

/** Photos d'intervention d'un dossier, pour l'équipe. */
export async function lirePhotosDossier(code: string): Promise<PhotoIntervention[]> {
  const supabase = await clientAdmin()
  const { data, error } = await supabase.rpc('admin_photos_dossier', { p_code: code })
  if (error) throw error
  const photos = (data ?? []) as { chemin: string; prestataire: string; cree_le: string }[]
  const liens = await liensTemporaires(supabase, photos.map((p) => p.chemin))
  return photos.map((p) => ({ ...p, lien: liens.get(p.chemin) ?? null }))
}

/** Adresse publique d'une photo de matériel (bucket photos-produits, migration 0007). */
/** Nom d'un fichier du bucket photos-produits, ou chemin d'une photo livrée avec le site (« /produits/… »). */
export const urlPhotoProduit = (nom: string) =>
  /^(\/|https?:)/.test(nom) ? nom : `${url}/storage/v1/object/public/photos-produits/${nom}`

type MaterielPublic = Omit<Produit, 'photos' | 'description'> & { photos: string[]; description?: string | null }

/**
 * Matériels publiés depuis l'administration. Rend null si Supabase ne répond pas : le site garde alors sa liste de secours.
 * Les matériels d'origine sans photo ajoutée gardent les photos du code.
 */
export async function chargerBoutique(): Promise<Produit[] | null> {
  if (!serveurActif) return null
  const supabase = await client()
  const { data, error } = await supabase.rpc('boutique_public')
  if (error || !Array.isArray(data)) return null
  return (data as MaterielPublic[]).map((m) => ({
    ...m,
    photos: m.photos.length ? m.photos.map(urlPhotoProduit) : (photosDeSecours[m.id] ?? []),
    description: m.description ?? undefined,
  }))
}

/* ---------- Passeport des équipements (migration 0035) ---------- */

type QuiAppelle = 'compte' | 'admin' | 'public'

const clientDe = (qui: QuiAppelle) => (qui === 'compte' ? clientCompte() : qui === 'admin' ? clientAdmin() : client())

/** Appelle une fonction de la base avec la session voulue ; l'erreur garde le code du serveur dans `message`. */
export async function appeler<T>(qui: QuiAppelle, nom: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await (await clientDe(qui)).rpc(nom, args)
  if (error) throw new Error(error.message)
  return data as T
}

const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

/** Dépose un fichier privé d'un équipement ; les photos sont réduites (position GPS effacée). */
export async function deposerFichierEquipement(qui: 'compte' | 'admin', equipement: string, fichier: File) {
  const image = fichier.type.startsWith('image/')
  const contenu = image ? await reduire(fichier) : fichier
  const type = image ? 'image/jpeg' : fichier.type
  if (!extensions[type] || contenu.size > 5 * 1024 * 1024) throw new Error('fichier_refuse')
  const chemin = `${equipement}/${crypto.randomUUID()}.${extensions[type]}`
  const { error } = await (await clientDe(qui)).storage.from('equipements').upload(chemin, contenu, { contentType: type })
  if (error) throw new Error('fichier_refuse')
  return chemin
}

/** Efface un fichier d'équipement déjà retiré de la liste (migration 0044). Un échec laisse seulement un fichier privé orphelin. */
export async function effacerFichierEquipement(qui: 'compte' | 'admin', chemin: string) {
  await (await clientDe(qui)).storage.from('equipements').remove([chemin])
}

/** Lien privé valable 10 minutes. */
export async function lienFichierEquipement(qui: 'compte' | 'admin', chemin: string) {
  const { data } = await (await clientDe(qui)).storage.from('equipements').createSignedUrl(chemin, 600)
  return data?.signedUrl ?? null
}

/** Migration 0045 : justificatif d'un technicien (pièce d'identité, diplôme…), stockage privé de l'équipe. */
export async function deposerJustificatif(prestataire: string, fichier: File) {
  const image = fichier.type.startsWith('image/')
  const contenu = image ? await reduire(fichier) : fichier
  const type = image ? 'image/jpeg' : fichier.type
  if (!extensions[type] || contenu.size > 5 * 1024 * 1024) throw new Error('fichier_refuse')
  const chemin = `${prestataire}/${crypto.randomUUID()}.${extensions[type]}`
  const { error } = await (await clientAdmin()).storage.from('prestataires').upload(chemin, contenu, { contentType: type })
  if (error) throw new Error('fichier_refuse')
  return chemin
}

export async function lienJustificatif(chemin: string) {
  const { data } = await (await clientAdmin()).storage.from('prestataires').createSignedUrl(chemin, 600)
  return data?.signedUrl ?? null
}

export async function effacerJustificatif(chemin: string) {
  await (await clientAdmin()).storage.from('prestataires').remove([chemin])
}

const CLE_EQUIPEMENT = 'hudhud-equipement'

type EquipementChoisi = { id: string; nom: string; le: number }

/** Équipement choisi depuis son passeport : la prochaine demande de devis lui sera rattachée. */
export function choisirEquipement(e: { id: string; nom: string } | null) {
  if (e) sessionStorage.setItem(CLE_EQUIPEMENT, JSON.stringify({ id: e.id, nom: e.nom, le: Date.now() }))
  else sessionStorage.removeItem(CLE_EQUIPEMENT)
}

export function equipementChoisi(): EquipementChoisi | null {
  const lu = sessionStorage.getItem(CLE_EQUIPEMENT)
  const e = lu ? (JSON.parse(lu) as EquipementChoisi) : null
  // Au bout d'une heure, le choix est oublié : il ne doit pas suivre une demande sans rapport.
  return e && Date.now() - e.le < 3_600_000 ? e : null
}

/** Après l'envoi d'une demande : la rattache à l'équipement choisi. Un échec ne bloque pas la demande. */
async function rattacherEquipement(code: string) {
  const e = equipementChoisi()
  if (!e || !compteOuvert()) return
  try {
    await appeler('compte', 'lier_demande_equipement', { p_code: code, p_equipement: e.id })
    choisirEquipement(null)
  } catch {
    // La demande est partie ; le client peut la rattacher depuis le passeport.
  }
}
