import { useEffect, useRef, useState, type ReactNode } from 'react'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { lienPhoto, useAdmin } from '../../donnees/administration'

/** Figma : ligne « Administration / Écran » et compteurs, en haut de chaque écran. */
export function EnTeteAdmin({ children }: { children: ReactNode }) {
  const { dossiers, prestataires } = useAdmin()
  return (
    <div className={styles.haut}>
      <p>
        Administration / <h1>{children}</h1>
      </p>
      <span>
        {dossiers.length} dossier{dossiers.length > 1 && 's'} · {prestataires.length} prestataire{prestataires.length > 1 && 's'}
      </span>
    </div>
  )
}

/** Ce qui attend une décision. La longueur de l'historique rend l'alerte nouvelle après un refus de mission. */
export function useAlertes() {
  const { dossiers, prestataires, alertesLues } = useAdmin()
  const alertes = [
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
  ]
  return { alertes, nonLues: alertes.filter((a) => !alertesLues.includes(a.id)) }
}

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
    } catch {
      notifier('Action non enregistrée', 'Vérifiez votre connexion, puis réessayez.', 'erreur')
      return false
    } finally {
      occupe.current = false
    }
  }
}

/** Photo envoyée avec la demande. Le lien est privé et expire après dix minutes. */
export function PhotoDemande({ nom }: { nom: string }) {
  const [lien, setLien] = useState<string | null>()
  useEffect(() => {
    let actif = true
    lienPhoto(nom).then(
      (l) => actif && setLien(l ?? null),
      () => actif && setLien(null),
    )
    return () => {
      actif = false
    }
  }, [nom])
  if (lien === undefined) return <p className={styles.petit}>Chargement de la photo…</p>
  if (lien === null) return <p className={styles.petit}>La photo ne peut pas être affichée pour le moment.</p>
  return (
    <a href={lien} target="_blank" rel="noreferrer" className={styles.photoDemande}>
      <img src={lien} alt="Appareil photographié par le client" onError={() => setLien(null)} />
      Ouvrir la photo en grand
    </a>
  )
}
