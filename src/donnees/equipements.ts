// Passeport des équipements (migration 0035). Aucune donnée de démonstration : sans serveur, la page le dit.
import { useCallback, useEffect, useState } from 'react'
import type { Ton } from '../components/ui'
import { appeler } from '../serveur'

export const categories = {
  informatique: 'Informatique',
  telephone: 'Téléphone et tablette',
  reseau: 'Réseau et Wi-Fi',
  securite: 'Sécurité et caméras',
  domotique: 'Domotique',
  energie: 'Onduleur et énergie',
  climatisation: 'Climatisation',
  electromenager: 'Électroménager',
  autre: 'Autre',
} as const
export type Categorie = keyof typeof categories

export const typesOperation = {
  installation: 'Installation',
  entretien: 'Entretien préventif',
  diagnostic: 'Diagnostic',
  reparation: 'Réparation',
  pieces: 'Remplacement de pièces',
  configuration: 'Mise à jour ou configuration',
  intervention: 'Intervention technique',
  incident: 'Incident signalé',
} as const
type TypeOperation = keyof typeof typesOperation

export const statutsOperation = { prevue: 'Prévue', en_cours: 'En cours', terminee: 'Terminée', annulee: 'Annulée' } as const

export const typesDocument = {
  facture: 'Facture',
  devis: 'Devis',
  garantie: 'Certificat de garantie',
  rapport: 'Rapport d’intervention',
  notice: 'Notice technique',
  photo_avant: 'Photo avant réparation',
  photo_apres: 'Photo après réparation',
  configuration: 'Document de configuration',
} as const
export type TypeDocument = keyof typeof typesDocument

export const statuts = {
  a_verifier: 'À vérifier par Hud Hud',
  actif: 'Actif',
  a_controler: 'À contrôler',
  en_reparation: 'En réparation',
  hors_service: 'Hors service',
  archive: 'Archivé',
} as const
export type StatutEquipement = keyof typeof statuts

export type Operation = {
  id: string
  type: TypeOperation
  statut: keyof typeof statutsOperation
  le: string
  description: string
  technicien: string
  code: string | null
}

type Document = { id: string; type: TypeDocument; nom: string; chemin: string; source: 'client' | 'hudhud'; cree_le: string }

export type Equipement = {
  id: string
  jeton: string
  compte_id: string | null
  nom: string
  categorie: Categorie
  marque: string
  modele: string
  numero_serie: string
  photo: string | null
  origine: 'hudhud' | 'ailleurs'
  fournisseur: string
  acquis_le: string | null
  prix_achat: number | null
  reference_achat: string
  site: string
  emplacement: string
  installe_le: string | null
  technicien: string
  configuration: string
  accessoires: string
  garantie_debut: string | null
  garantie_fin: string | null
  garantie_conditions: string
  garantie_source: 'client' | 'hudhud'
  statut: StatutEquipement
  prochaine_maintenance: string | null
  abonnement_id: string | null
  operations: Operation[]
  documents: Document[]
  contrat: { formule: string; statut: string } | null
  /** Administration seulement. */
  client?: { nom: string; telephone: string } | null
}

export type Proposition = { ligne: string; unite: number; nom: string; commande: string; le: string }
export type Parc = { equipements: Equipement[]; propositions: Proposition[]; contrats: { id: string; formule: string }[] }

const erreurs: Record<string, string> = {
  nom_requis: 'Donnez un nom d’au moins 2 caractères à l’équipement.',
  serie_en_double: 'Cet équipement, ou ce numéro de série, est déjà enregistré dans le parc.',
  saisie_invalide: 'Une valeur n’est pas acceptée. Vérifiez les dates, le prix et la longueur des textes.',
  equipement_introuvable: 'Équipement introuvable.',
  dossier_introuvable: 'Dossier introuvable, ou déjà rattaché à un équipement.',
  autre_client: 'Ce dossier appartient à un autre client : il ne peut pas rejoindre ce passeport.',
  achat_introuvable: 'Cet achat ne peut pas être enregistré.',
  statut_reserve: 'Ce statut est géré par l’équipe Hud Hud. Un appareil déclaré attend d’abord sa vérification.',
  deja_verifie: 'Cet appareil a déjà été vérifié.',
  motif_requis: 'Écrivez le motif du refus (5 caractères au moins) : il est noté au journal.',
  decision_invalide: 'Décision non reconnue.',
  contrat_introuvable: 'Ce contrat n’est pas actif sur votre compte.',
  fichier_refuse: 'Fichier refusé : JPEG, PNG ou PDF de 5 Mo au plus.',
  fichier_absent: 'Le fichier n’est pas arrivé. Réessayez.',
  trop_de_documents: 'Limite de 50 documents atteinte pour cet équipement.',
  document_introuvable: 'Ce document ne peut pas être retiré : seuls les documents que vous avez ajoutés peuvent l’être.',
  trop_d_equipements: 'Limite d’équipements atteinte pour ce compte.',
  acces_refuse: 'Accès refusé.',
  transfert_interdit: 'Ce passeport appartient déjà à un client. Créez un nouveau passeport pour le nouveau propriétaire.',
}

export const messageErreur = (e: unknown) =>
  erreurs[(e as Error).message] ?? 'L’action n’a pas abouti. Vérifiez votre connexion et réessayez.'

/* ---------- États et alertes, calculés à partir des seules dates enregistrées ---------- */

const JOUR = 86_400_000
export const joursRestants = (date: string) => Math.ceil((new Date(`${date}T23:59:59`).getTime() - Date.now()) / JOUR)

export const sousGarantie = (e: Equipement) => e.garantie_fin !== null && joursRestants(e.garantie_fin) > 0
export const maintenanceAPrevoir = (e: Equipement) =>
  e.statut !== 'archive' && e.prochaine_maintenance !== null && joursRestants(e.prochaine_maintenance) <= 30

/** Pastilles d'état : toujours un libellé, jamais la couleur seule. */
export function etats(e: Equipement): { libelle: string; ton: Ton }[] {
  const tons: Record<StatutEquipement, Ton> = { a_verifier: 'info', actif: 'succes', a_controler: 'attente', en_reparation: 'orange', hors_service: 'erreur', archive: 'neutre' }
  const liste: { libelle: string; ton: Ton }[] = [{ libelle: statuts[e.statut], ton: tons[e.statut] }]
  if (e.statut === 'archive') return liste
  if (sousGarantie(e)) liste.push({ libelle: e.garantie_source === 'hudhud' ? 'Sous garantie Hud Hud' : 'Sous garantie (déclarée)', ton: 'info' })
  if (maintenanceAPrevoir(e)) liste.push({ libelle: 'Maintenance à prévoir', ton: 'attente' })
  return liste
}

type Alerte = { id: string; equipement: Equipement; texte: string }

export function alertesParc(liste: Equipement[]): Alerte[] {
  return liste
    .filter((e) => e.statut !== 'archive')
    .flatMap((e) => {
      const a: string[] = []
      if (e.garantie_fin) {
        const j = joursRestants(e.garantie_fin)
        if (j > 0 && j <= 30) a.push(`Garantie : plus que ${j} jour${j > 1 ? 's' : ''}.`)
      }
      if (e.prochaine_maintenance && maintenanceAPrevoir(e))
        a.push(joursRestants(e.prochaine_maintenance) <= 0 ? 'Maintenance préventive en retard.' : 'Maintenance préventive à programmer.')
      if (e.statut === 'a_controler') a.push('Équipement à contrôler.')
      for (const o of e.operations) {
        if (o.statut === 'prevue') a.push(`Opération prévue : ${typesOperation[o.type].toLowerCase()}.`)
        // Rapport récent : intervention terminée depuis 14 jours au plus.
        if (o.statut === 'terminee' && o.code && joursRestants(o.le) > -14) a.push(`Rapport disponible (dossier ${o.code}).`)
      }
      return a.map((texte, i) => ({ id: `${e.id}-${i}`, equipement: e, texte }))
    })
}

export const lienPublic = (jeton: string) => `${location.origin}/client/e/${jeton}`

/** Lecture avec état de chargement et relecture après une action. */
export function useLecture<T>(qui: 'compte' | 'admin', fonction: string, active: boolean) {
  const [donnees, setDonnees] = useState<T | null>(null)
  const [erreur, setErreur] = useState(false)
  const relire = useCallback(async () => {
    try {
      setDonnees(await appeler<T>(qui, fonction))
      setErreur(false)
    } catch {
      setErreur(true)
    }
  }, [qui, fonction])
  useEffect(() => {
    if (active) void relire()
  }, [active, relire])
  return { donnees, erreur, relire }
}
