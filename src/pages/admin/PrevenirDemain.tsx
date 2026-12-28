import { CalendarCheck, Check, Undo2 } from 'lucide-react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte } from '../../components/ui'
import { lienWhatsappVers, marquerPrevenu, useAdmin } from '../../donnees/administration'
import { campagneClim, entretiensAProposer, rappelsDemain, type Rappel } from '../../donnees/rappels'
import { serveurActif } from '../../serveur'
import { useAction } from './commun'

/** Migration 0027 : clients à prévenir la veille de leur rendez-vous ou de leur visite d'entretien. */
export function PrevenirDemain() {
  const { dossiers, commandes, contrats = [], prestataires, rappels = [] } = useAdmin()
  const notifier = useNotifier()
  const agir = useAction()
  const demain = rappelsDemain(dossiers, contrats, (id) => prestataires.find((p) => p.id === id)?.nom)
  // Migration 0028 : entretiens à proposer six mois après l'intervention.
  const entretiens = entretiensAProposer(dossiers)
  // Migration 0034 : en mars, les clients qui ont une clim, pour le nettoyage avant la chaleur.
  const clims = campagneClim(dossiers, commandes)
  const liste: Rappel[] = [...demain, ...entretiens, ...clims]
  const restants = liste.filter((r) => !rappels.includes(r.cle)).length
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <CalendarCheck size={18} aria-hidden="true" />
        À prévenir ({restants})
      </h2>
      {liste.length === 0 ? (
        <p className={styles.discret}>Aucun rendez-vous ni visite d’entretien demain, aucun entretien ni nettoyage de clim à proposer.</p>
      ) : (
        <ul className={styles.relances}>
          {liste.map((r) => {
            const fait = rappels.includes(r.cle)
            return (
              <li key={r.cle} data-prevenu={fait || undefined}>
                <div>
                  <p className={styles.fort}>
                    {r.titre}
                    {fait && <span className={styles.vert}> · Prévenu</span>}
                  </p>
                  <p className={styles.discret}>{r.detail}</p>
                </div>
                <div className={styles.boutonsLigne}>
                  {!fait &&
                    (serveurActif ? (
                      <BoutonExterne href={lienWhatsappVers(r.telephone, r.message)}>Message WhatsApp</BoutonExterne>
                    ) : (
                      <Bouton variante="succes" onClick={() => notifier('Démonstration', `Numéro fictif ${r.telephone} : le rappel n’est pas envoyé.`, 'info')}>
                        Message WhatsApp
                      </Bouton>
                    ))}
                  <Bouton
                    variante="contour"
                    onClick={() => void agir(() => marquerPrevenu(r.cle, !fait), fait ? 'Rappel remis à faire' : 'Client prévenu', r.titre)}
                  >
                    {fait ? <Undo2 size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
                    {fait ? 'Annuler' : 'Prévenu'}
                  </Bouton>
                  <Bouton variante="contour" to={r.vers}>
                    Ouvrir
                  </Bouton>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Carte>
  )
}
