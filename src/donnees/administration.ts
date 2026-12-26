import { useSyncExternalStore } from 'react'
import { clientAdmin, serveurActif } from '../serveur'
import * as demo from './console'
import { moyensFrais, type MoyenFrais } from './console'
import { dateHeure, fcfa } from './format'
import { relireNonLusAdmin } from './messagerie'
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
  StatutDossier,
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

const versStatut: Record<string, StatutDossier> = {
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
  }[]
  versements?: { id: string; prestataire_id: string; montant: number; moyen: MoyenFrais; note: string; cree_le: string }[]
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
    estimation: `${fcfa(d.estimation_min)} – ${fcfa(d.estimation_max)}`,
    tarif: d.montant_confirme ?? undefined,
    instructions: d.instructions,
    prestataire: d.prestataire_id ?? undefined,
    ancienPrestataire: d.prestataire_nom ?? undefined,
    statut: versStatut[d.statut],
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
    arrivee: d.arrivee_le ? heureDe(d.arrivee_le) : undefined,
    rapport: d.rapport ?? undefined,
    rapportEnvoye: Boolean(d.rapport_le),
    depart: d.rapport_le ? heureDe(d.rapport_le) : undefined,
    publicationBloquee: d.publication_bloquee,
    restitue: d.restitue,
    creeLe: d.creee_le,
    activiteLe: derniere.get(d.code) ?? d.creee_le,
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
      justificatifs: 'Justificatifs à demander au prestataire.',
      terminees: p.terminees,
      note: Number(p.note ?? 0),
      volume: fcfa(p.volume),
      part: p.part_pourcent ?? 70,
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
    ],
    paiement: c.moyen_paiement === 'remise' ? 'À la livraison' : c.moyen_paiement,
    creneau: c.creneau,
    statut: versCommande[c.statut],
    relance: c.relance_le ?? undefined,
  }))

  return { nomAdmin: r.nom, dossiers, prestataires, commandes, journal, versements }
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
  if (!serveurActif) return demo.majDossier(code, ch, texte)
  await agir('admin_maj_demande', {
    p_code: code,
    p_changement: {
      statut: ch.statut && retour(versStatut, ch.statut),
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
export async function enregistrerPaiement(d: DossierConsole, moyen: MoyenFrais | '') {
  if (moyen === (d.paiement?.moyen ?? '')) return
  if (!serveurActif) {
    const recu = moyen ? (d.recu ?? demo.prochainRecu()) : d.recu
    const p = demo.etatConsole().prestataires.find((x) => x.id === d.prestataire)
    const part = !moyen || !p ? undefined : d.paiement && d.partPrestataire !== undefined ? d.partPrestataire : demo.partCalculee(d.tarif ?? 0, p.part)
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
      },
      moyen
        ? `Intervention encaissée : ${fcfa(d.tarif ?? 0)} (${moyensFrais[moyen]}). Reçu ${recu}.${part !== undefined ? ` Part du technicien : ${fcfa(part)}.` : ''}`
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
    return demo.journaliser('PART PRESTATAIRE', p.nom, `Part du technicien : ${pourcent} % des réparations encaissées (avant : ${p.part ?? 70} %).`)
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
  if (!serveurActif) return demo.deciderPrestataire(p, statut, motif)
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

export async function enregistrerService(s: Service, nouveau: boolean) {
  if (serveurActif) {
    const { id, ...service } = s
    await agir('admin_enregistrer_service', { p_id: nouveau ? null : id, p_service: service })
    return void actualiserSite()
  }
  const { services } = demo.etatConsole()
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
}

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
