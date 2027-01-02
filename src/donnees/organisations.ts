// Migration 0038 : organisations et adresses du client (maquette « Phase 3 · Organisations et adresses »).
// Version simple : une personne responsable par organisation. Réservé aux comptes Google ouverts.
import { useMagasin } from './magasin'
import { useLecture } from './equipements'
import { appeler, compteOuvert } from '../serveur'

export type TypeClient = 'particulier' | 'entreprise'
export type Organisation = { id: string; nom: string; activite: string; facture_mensuelle?: boolean }
export type AdresseClient = { id: string; libelle: string; zone: string; repere: string; organisation: string | null; principale: boolean }
export type MesOrganisations = { type_client: TypeClient; organisations: Organisation[]; adresses: AdresseClient[] }
/** Côté administration : un compte client et ce qu'il a déclaré. */
export type CompteClient = { telephone: string; nom: string; type_client: TypeClient; organisations: Organisation[]; adresses: AdresseClient[] }

export const typesClient: Record<TypeClient, string> = { particulier: 'Particulier', entreprise: 'Entreprise' }

const erreurs: Record<string, string> = {
  connexion_requise: 'Connectez-vous avec Google pour enregistrer vos organisations et adresses.',
  profil_requis: 'Terminez d’abord l’ouverture de votre compte.',
  nom_organisation: 'Donnez un nom d’au moins 2 caractères à l’organisation.',
  libelle_adresse: 'Donnez un nom à l’adresse, par exemple « Boutique » ou « Maison ».',
  zone_requise: 'Choisissez la zone de l’adresse.',
  trop_d_organisations: 'Vous avez atteint 5 organisations.',
  trop_d_adresses: 'Vous avez atteint 10 adresses. Supprimez-en une pour en ajouter une autre.',
  organisation_introuvable: 'Organisation introuvable.',
  adresse_introuvable: 'Adresse introuvable.',
  saisie_invalide: 'Un texte est trop long. Raccourcissez-le.',
}
export const messageOrganisation = (e: unknown) =>
  erreurs[(e as Error).message] ?? 'L’enregistrement n’a pas abouti. Vérifiez votre connexion et réessayez.'

/** Organisations et adresses du compte connecté ; rien hors compte Google. */
export function useMesOrganisations() {
  const { session } = useMagasin()
  const reel = Boolean(session?.google) && compteOuvert()
  return { reel, ...useLecture<MesOrganisations>('compte', 'mes_organisations', reel) }
}

/** Texte d'une adresse sur une ligne : « Boutique · Pikine · près du marché ». */
export const ligneAdresse = (a: AdresseClient) => [a.libelle, a.zone, a.repere].filter(Boolean).join(' · ')

export const enregistrerTypeClient = (type: TypeClient) => appeler<null>('compte', 'enregistrer_type_client', { p_type: type })
export const enregistrerOrganisation = (id: string | null, nom: string, activite: string) =>
  appeler<string>('compte', 'enregistrer_organisation', { p_id: id, p_nom: nom.trim(), p_activite: activite.trim() })
export const supprimerOrganisation = (id: string) => appeler<null>('compte', 'supprimer_organisation', { p_id: id })
export const enregistrerAdresse = (id: string | null, a: Omit<AdresseClient, 'id'>) =>
  appeler<string>('compte', 'enregistrer_adresse', {
    p_id: id,
    p_libelle: a.libelle.trim(),
    p_zone: a.zone,
    p_repere: a.repere.trim(),
    p_organisation: a.organisation,
    p_principale: a.principale,
  })
export const supprimerAdresse = (id: string) => appeler<null>('compte', 'supprimer_adresse', { p_id: id })
