import { useEffect, useRef, useState, type ReactNode } from 'react'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Encart, Liste } from '../../components/ui'
import { lienPhoto, useAdmin } from '../../donnees/administration'
import { messagesAcompte, messagesFactureMensuelle } from '../../donnees/atelier'
import { messagesRestitution } from '../../donnees/restitution'
import { messagesDroits } from '../../donnees/droits'
import { etatDevis } from '../../donnees/devis'
import { useNonLusAdmin } from '../../donnees/messagerie'
import { lirePhotosDossier, serveurActif, type PhotoIntervention } from '../../serveur'

/** Maquette V2 : la phrase qui explique chaque rubrique, sous son titre. */
const phrases: Record<string, string> = {
  'Supervision dossiers': 'Tous les dossiers, leur étape et qui s’en occupe. Cliquez une ligne pour ouvrir la mission.',
  'Propositions à valider': 'Le technicien propose la réparation sans prix. Vous seul fixez le prix et envoyez le devis ; il reste valable 15 jours.',
  'Planning de l’équipe': 'Le planning prévient le technicien et le client la veille de chaque passage.',
  'Affectation missions': 'Choisissez un technicien disponible dans la bonne zone. Il reçoit les détails du client seulement après avoir accepté.',
  Prestataires: 'Techniciens validés et candidatures. La secrétaire prépare les dossiers, le gérant décide.',
  'Stock de pièces': 'Les pièces en atelier. Le technicien note celles qu’il utilise ; le stock bas déclenche une alerte par pièce.',
  Devis: 'Les 6 états du devis. Valable 15 jours ; seul le gérant fixe et valide le prix.',
  'Catalogue services': 'Les prix de base des services. La secrétaire propose un prix, le gérant décide.',
  'Boutique matériels': 'Les appareils vendus en ligne. Le stock baisse à chaque commande payée.',
  'Inventaire du stock': 'La secrétaire compte les pièces ; le gérant valide la correction du stock.',
  Fournisseurs: 'Géré par le gérant seul. Les commandes partent par WhatsApp, message prêt.',
  'Clients & factures': 'La fiche de chaque client : appareils, dossiers, achats, paiements, fidélité.',
  'Contrats entreprises': 'Formule mensuelle, trimestrielle ou annuelle. Les visites d’entretien se planifient toutes seules.',
  Encaissements: 'Tout l’argent reçu : Wave, Orange Money et espèces.',
  'Caisse du jour': 'Les espèces de l’atelier, du matin à la clôture.',
  'Reprise d’appareils': 'Rachat d’appareils contre de l’argent. Le gérant fixe l’offre.',
  Statistiques: 'L’activité du mois : demandes, délais, chiffre d’affaires et bénéfice.',
  'Paiements prestataires': 'La part de chaque technicien : 70 % par défaut du prix de ses missions.',
  Dépenses: 'Achats, transport, loyer : tout ce qui sort, pour calculer le bénéfice.',
  'Codes promo et parrainage': 'Parrainage : 2 000 FCFA pour le parrain et pour l’ami. Fidélité : 1 % du montant payé.',
  'Avis clients': 'Les avis laissés après chaque intervention. Répondre montre que Hud Hud écoute.',
  'Contenu & Journal': 'Qui a fait quoi, et quand. Le journal ne se modifie pas.',
  'Équipe de l’administration': 'Le gérant décide de tout et ajoute les membres ; la secrétaire prépare et propose.',
}

/** Écrans réservés au gérant : une étiquette le rappelle à côté du titre. */
const reserves = ['Fournisseurs', 'Encaissements', 'Caisse du jour', 'Statistiques', 'Paiements prestataires', 'Dépenses', 'Équipe de l’administration']

/** Maquette V2 : titre de l’écran, phrase d’explication et action principale. Le fil d’Ariane est dans la barre du haut. */
export function EnTeteAdmin({ children, sousTitre, actions }: { children: ReactNode; sousTitre?: ReactNode; actions?: ReactNode }) {
  const { dossiers, prestataires } = useAdmin()
  return (
    <div className={styles.haut}>
      <div>
        <h1>
          {children}
          {typeof children === 'string' && reserves.includes(children) && <span className={styles.reserve}>Réservé au gérant</span>}
        </h1>
        <p>
          {sousTitre ?? (typeof children === 'string' && phrases[children]) ?? (
            <>
              {dossiers.length} dossier{dossiers.length > 1 && 's'} · {prestataires.length} prestataire{prestataires.length > 1 && 's'}
            </>
          )}
        </p>
      </div>
      {actions && <div className={styles.actionsHaut}>{actions}</div>}
    </div>
  )
}

/** Ce qui attend une décision. La longueur de l'historique rend l'alerte nouvelle après un refus de mission. */
export function useAlertes() {
  const { dossiers, prestataires, reclamations, abonnements = [], alertesLues, role, propositionsDevis = [] } = useAdmin()
  const messages = useNonLusAdmin()
  // Migration 0037 : le gérant seul fixe les prix ; il est prévenu des propositions et des devis expirés.
  const gerant = role !== 'secretaire'
  const alertes = [
    ...(gerant ? propositionsDevis : [])
      .filter((p) => p.statut === 'attente')
      .map((p) => ({
        id: `proposition-${p.id}-${p.le}`,
        titre: 'Proposition à valider',
        texte: `${p.code} : ${p.par} attend votre prix.`,
        vers: `/admin/propositions?id=${p.id}`,
      })),
    ...(gerant ? dossiers : [])
      .filter((d) => etatDevis(d, propositionsDevis) === 'expire')
      .map((d) => ({
        id: `devis-expire-${d.code}-${d.devisEnvoyeLe ?? ''}`,
        titre: 'Devis expiré',
        texte: `${d.code} (${d.client}) : relancez le client, le message WhatsApp est prêt.`,
        vers: '/admin/devis?etat=expire',
      })),
    ...dossiers
      .filter((d) => d.statut === 'attente' || d.statut === 'nouvelle')
      .map((d) => ({
        id: `${d.code}-${d.historique.length}`,
        titre: 'Nouvelle demande client',
        texte: `Dossier ${d.code} (${d.zone} · ${d.service}) en attente d’affectation.`,
        vers: `/admin/affectations?dossier=${d.code}`,
      })),
    ...prestataires
      .filter((p) => p.statut === 'attente')
      .map((p) => ({
        id: p.id,
        titre: 'Nouvelle candidature',
        texte: `${p.nom} (${p.specialite}) en attente de validation.`,
        vers: `/admin/prestataires?profil=${p.id}`,
      })),
    ...(serveurActif ? reclamations : [])
      .filter((r) => !r.reponse)
      .map((r) => ({ id: r.id, titre: 'Message client', texte: `${r.titre} attend une réponse.`, vers: '/admin/clients' })),
    ...abonnements
      .filter((a) => a.statut === 'demande')
      .map((a) => ({ id: a.id, titre: 'Demande d’abonnement', texte: `${a.entreprise} : ${a.formule}.`, vers: '/admin/clients' })),
    ...Object.entries(messages).map(([id, n]) => ({
      // Le nombre dans l'identifiant rend l'alerte nouvelle à chaque message.
      id: `message-${id}-${n}`,
      titre: 'Message prestataire',
      texte: `${prestataires.find((p) => p.id === id)?.nom ?? 'Un prestataire'} : ${n} message${n > 1 ? 's' : ''} non lu${n > 1 ? 's' : ''}.`,
      vers: `/admin/prestataires?profil=${id}`,
    })),
  ]
  return { alertes, nonLues: alertes.filter((a) => !alertesLues.includes(a.id)) }
}

/** Choix de l'ordre d'une liste. Absent de la maquette, demandé par le client. */
export function Tri<T extends string>({
  quoi,
  options,
  valeur,
  onChange,
}: {
  quoi: string
  options: Record<T, string>
  valeur: T
  onChange: (valeur: T) => void
}) {
  return (
    <div className={styles.tri}>
      <span aria-hidden="true">Trier par</span>
      <Liste masquerLabel label={`Trier ${quoi}`} value={valeur} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.keys(options) as T[]).map((cle) => (
          <option key={cle} value={cle}>
            {options[cle]}
          </option>
        ))}
      </Liste>
    </div>
  )
}

export const alpha = (a: string, b: string) => a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true })

export const AInstaller = () => (
  <Encart ton="attente" rond={false}>
    À activer une fois : dans Supabase, ouvrez SQL Editor, collez le fichier 0004_contenu.sql, puis cliquez sur Run. Le site
    garde ses textes actuels en attendant.
  </Encart>
)

/** Enregistre, puis annonce le résultat. Un second clic pendant l'envoi est ignoré. */
export function useAction() {
  const notifier = useNotifier()
  const occupe = useRef(false)
  return async (action: () => Promise<void>, titre: string, texte: string) => {
    if (occupe.current) return false
    occupe.current = true
    try {
      await action()
      notifier(titre, texte)
      return true
    } catch (e) {
      // Migration 0030 : un refus attendu (acompte pas reçu, facture mensuelle) s'explique en clair.
      const code = (e as { message?: string }).message ?? ''
      const connu =
        code === 'acompte_requis' || code === 'facture_mensuelle' || code === 'restitution_requise'
          ? { ...messagesAcompte, ...messagesFactureMensuelle, ...messagesRestitution }[code]
          : messagesDroits[code]
      notifier('Action non enregistrée', connu ?? 'Vérifiez votre connexion, puis réessayez.', 'erreur')
      return false
    } finally {
      occupe.current = false
    }
  }
}

/** Comme useAction, pour les actions qui rendent leur propre message d'erreur ('' : enregistrée). */
export function useEssai() {
  const notifier = useNotifier()
  const occupe = useRef(false)
  return async (action: () => Promise<string>, titre: string, texte: string) => {
    if (occupe.current) return false
    occupe.current = true
    try {
      const probleme = await action()
      if (probleme) notifier('Action non enregistrée', probleme, 'erreur')
      else notifier(titre, texte)
      return !probleme
    } finally {
      occupe.current = false
    }
  }
}

/** Photos envoyées par le prestataire pendant la mission (migration 0015). Réservées à l'équipe. */
export function PhotosIntervention({ code }: { code: string }) {
  const [photos, setPhotos] = useState<PhotoIntervention[] | null>()
  useEffect(() => {
    let actif = true
    lirePhotosDossier(code).then(
      (p) => actif && setPhotos(p),
      () => actif && setPhotos(null),
    )
    return () => {
      actif = false
    }
  }, [code])
  if (photos === undefined) return <p className={styles.petit}>Chargement des photos…</p>
  if (photos === null) return <p className={styles.petit}>Les photos ne peuvent pas être affichées pour le moment.</p>
  if (!photos.length) return <p className={styles.petit}>Le prestataire n’a pas encore envoyé de photo.</p>
  return (
    <>
      <div className={styles.photos}>
        {photos.map((p, i) =>
          p.lien ? (
            <a key={p.chemin} href={p.lien} target="_blank" rel="noreferrer" className={styles.photoEnvoyee}>
              <img src={p.lien} alt={`Photo ${i + 1} de l’intervention`} />
            </a>
          ) : (
            <span key={p.chemin}>Photo {i + 1}</span>
          ),
        )}
      </div>
      <p className={styles.petit}>
        {photos.length} photo{photos.length > 1 ? 's' : ''} de {photos[0].prestataire ?? 'du prestataire'}. Visibles par l’équipe
        seulement.
      </p>
    </>
  )
}

/** Photo envoyée avec la demande. Le lien est privé et expire après dix minutes. */
export function PhotoDemande({ nom }: { nom: string }) {
  const [lien, setLien] = useState<string | null>()
  // Retour sous garantie ou installation d'une commande : pas de photo, un simple repère.
  const sansPhoto = nom.startsWith('garantie/') || nom.startsWith('installation/')
  useEffect(() => {
    if (sansPhoto) return
    let actif = true
    lienPhoto(nom).then(
      (l) => actif && setLien(l ?? null),
      () => actif && setLien(null),
    )
    return () => {
      actif = false
    }
  }, [nom, sansPhoto])
  if (sansPhoto)
    return <p className={styles.petit}>{nom.startsWith('garantie/') ? 'Retour sous garantie : pas de photo.' : 'Installation d’une commande de la boutique : pas de photo.'}</p>
  if (lien === undefined) return <p className={styles.petit}>Chargement de la photo…</p>
  if (lien === null) return <p className={styles.petit}>La photo ne peut pas être affichée pour le moment.</p>
  return (
    <a href={lien} target="_blank" rel="noreferrer" className={styles.photoDemande}>
      <img src={lien} alt="Appareil photographié par le client" onError={() => setLien(null)} />
      Ouvrir la photo en grand
    </a>
  )
}
