import { Clock } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Case, Champ, Encart } from '../../components/ui'
import { publierContenu, useAdmin } from '../../donnees/administration'
import {
  ecrireHoraires,
  etatOuverture,
  lireHoraires,
  NOMS_JOURS,
  resumeHoraires,
  verifierHoraires,
  type Jour,
} from '../../donnees/horaires'
import { serveurActif } from '../../serveur'
import { useAction } from './commun'

/**
 * Horaires d'ouverture affichés sur le site (pied de page, aide, devis, commandes).
 * Publiés avec les autres textes du site (clé « horaires », migration 0018).
 */
export function HorairesAdmin() {
  const { contenu } = useAdmin()
  const notifier = useNotifier()
  const agir = useAction()
  const publies = ecrireHoraires(lireHoraires(contenu.horaires))
  const [h, setH] = useState(() => lireHoraires(contenu.horaires))
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const changer = (i: number, changement: Partial<Jour>) => {
    setErreur('')
    setH({ ...h, jours: h.jours.map((j, k) => (k === i ? { ...j, ...changement } : j)) })
  }

  async function publier() {
    const probleme = verifierHoraires(h)
    setErreur(probleme)
    if (probleme) return
    const texte = ecrireHoraires(h)
    if (texte === publies) return notifier('Aucun changement', 'Les horaires sont déjà à jour.', 'info')
    setEnvoi(true)
    await agir(
      () => publierContenu({ ...contenu, horaires: texte }, `Horaires d’ouverture : ${resumeHoraires(h).join(' ; ')}`),
      'Horaires enregistrés',
      serveurActif ? 'Le site public affiche les nouveaux horaires.' : 'Démonstration : le site public n’est pas modifié.',
    )
    setEnvoi(false)
  }

  const etat = etatOuverture(h)
  return (
    <Carte
      titre={
        <span className={styles.avecIcone}>
          <Clock size={16} aria-hidden="true" />
          Horaires d’ouverture
        </span>
      }
    >
      <div className={styles.colonne}>
        <p className={styles.petit}>
          Affichés dans le pied de page, la page Aide, la demande de devis et la confirmation de commande. Heure de Dakar.
        </p>
        {h.jours.map(({ ouvert, debut, fin }, i) => (
          <div key={NOMS_JOURS[i]} className={`${styles.jour} ${styles.jourSemaine}`}>
            <Case checked={ouvert} onChange={() => changer(i, { ouvert: !ouvert })}>
              <b>{NOMS_JOURS[i]}</b>
            </Case>
            {ouvert ? (
              <div>
                <input
                  type="time"
                  aria-label={`${NOMS_JOURS[i]}, ouverture`}
                  value={debut}
                  onChange={(e) => changer(i, { debut: e.target.value })}
                />
                –
                <input
                  type="time"
                  aria-label={`${NOMS_JOURS[i]}, fermeture`}
                  value={fin}
                  onChange={(e) => changer(i, { fin: e.target.value })}
                />
              </div>
            ) : (
              <div className={styles.petit}>Fermé</div>
            )}
          </div>
        ))}
        <Champ
          label="Note affichée sous les horaires (facultatif)"
          large
          maxLength={160}
          placeholder="Ex. : Fermé le jour de la Tabaski."
          value={h.note}
          onChange={(e) => {
            setErreur('')
            setH({ ...h, note: e.target.value })
          }}
        />
        <Encart ton="info" rond={false}>
          <strong>Aperçu :</strong> {resumeHoraires(h).join(' · ')}
          {h.note.trim() && ` · ${h.note.trim()}`}
          <br />
          En ce moment : {etat.texte}
        </Encart>
        {erreur && (
          <Encart ton="erreur" rond={false} role="alert">
            {erreur}
          </Encart>
        )}
        <div className={styles.groupe}>
          <Bouton chargement={envoi} onClick={publier}>
            Publier les horaires
          </Bouton>
        </div>
      </div>
    </Carte>
  )
}
