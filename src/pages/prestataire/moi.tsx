import { BadgeDispo, BadgePrestataire, Portrait } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { experience, useConsole, type DossierConsole } from '../../donnees/console'
import { useEspacePrestataire } from '../../donnees/espacePrestataire'

/** Compte de démonstration (identifiant et mot de passe) : Moussa Diop et ses missions d'exemple. */
export const MOI = 'moussa'

/**
 * Le prestataire et ses missions. Connecté avec Google : ses vraies missions (reel non nul).
 * Sinon : la démonstration de console.ts.
 */
export function useMoi() {
  const etat = useConsole()
  const reel = useEspacePrestataire()
  if (reel) return { ...etat, moi: reel.moi, missions: reel.missions, reel }
  const trouve = etat.prestataires.find((p) => p.id === MOI)!
  const missions = etat.dossiers.filter((d) => d.prestataire === MOI)
  // Démonstration : mêmes calculs que le serveur (part des réparations encaissées, versements notés par l'équipe).
  const versementsRecus = (etat.versements ?? []).filter((v) => v.prestataire === MOI)
  const moi = {
    ...trouve,
    gagne: missions.reduce((s, d) => s + (d.partPrestataire ?? 0), 0),
    recu: versementsRecus.reduce((s, v) => s + v.montant, 0),
    versementsRecus,
  }
  return { ...etat, moi, missions, reel: null }
}

/** « Zone (adresse) » quand l'adresse est connue ; les vraies missions ne donnent que la zone. */
export const lieu = (d: DossierConsole) => (d.adresse ? `${d.adresse}, ${d.zone}` : d.zone)

/** 1 Réponse, 2 Déplacement, 3 Intervention, 4 Rapport. */
export const etapeDe = (d: DossierConsole) =>
  d.statut === 'sollicite' ? 1 : d.statut === 'acceptee' ? 2 : d.statut === 'terminee' ? 4 : 3

/** Figma : en-tête « Moussa Diop · Validé · Disponible », commun à cinq écrans. */
export function EnTeteProfil({ page }: { page: string }) {
  const { moi } = useMoi()
  return (
    <>
      <h1 className="visuellement-cache">{page}</h1>
      <div className={styles.profil}>
        <Portrait photo={moi.photo} nom={moi.nom} taille={44} />
        <div>
          <div className={styles.groupe}>
            <p className={styles.h3}>{moi.nom}</p>
            <BadgePrestataire statut={moi.statut} />
            <BadgeDispo dispo={moi.dispo} />
          </div>
          <p className={styles.moyen}>
            {[moi.specialite, moi.zone, experience(moi)].filter(Boolean).join(' · ')}
          </p>
        </div>
      </div>
      {moi.statut === 'suspendu' && (
        <Encart ton="attente" rond={false}>
          Votre profil est suspendu : vous ne recevez plus de nouvelles missions. Écrivez à la coordination pour en savoir plus.
        </Encart>
      )}
    </>
  )
}
