import { BadgeDispo, BadgePrestataire, Portrait } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { experience, useConsole, type DossierConsole } from '../../donnees/console'

/** Compte d'essai de l'espace Prestataire, tant qu'il n'y a pas de vrais comptes. */
export const MOI = 'moussa'

export function useMoi() {
  const etat = useConsole()
  const moi = etat.prestataires.find((p) => p.id === MOI)!
  return { ...etat, moi, missions: etat.dossiers.filter((d) => d.prestataire === MOI) }
}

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
            {moi.specialite} · {moi.zone} · {experience(moi)}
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
