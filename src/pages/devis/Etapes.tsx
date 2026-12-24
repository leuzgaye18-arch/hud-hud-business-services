import { Link } from 'react-router-dom'
import coche from '../../assets/icones/coche.svg'
import type { Demande } from './Devis'
import styles from './Etapes.module.css'
import { libellesDiagnostic } from './pannes'

type Props = { courante: 1 | 2 | 3 | 4 | 5; demande: Demande }

/** Les 4 étapes ; courante = 5 quand la demande est envoyée, ou prête à partir sur WhatsApp. */
export function Etapes({ courante, demande }: Props) {
  const terminee = courante === 5
  const { modele, pannes } = libellesDiagnostic(demande.appareil?.id, demande.modele, demande.pannes, demande.autrePanne)
  const etapes = [
    {
      titre: 'Type d’appareil',
      texte: courante > 1 ? demande.appareil?.nom : 'Cliquez sur votre appareil',
      vers: '/client/devis',
    },
    {
      titre: 'Modèle et panne',
      texte:
        courante > 2 && modele
          ? `${modele}${pannes.length > 1 ? ` · ${pannes.length} pannes` : pannes[0] ? ` · ${pannes[0]}` : ''}`
          : 'Choisissez le modèle',
      vers: '/client/devis/panne',
    },
    {
      titre: 'Photo de l’appareil',
      texte: terminee ? (demande.code ? 'Image envoyée' : 'À joindre dans WhatsApp') : courante > 3 ? 'Photo validée' : 'Prendre ou importer',
      vers: '/client/devis/photo',
    },
    {
      titre: 'Votre numéro',
      texte: terminee ? demande.numero : 'Pour préparer l’envoi',
      vers: '',
    },
  ]

  return (
    <ol className={`${styles.etapes} ${terminee ? styles.terminees : ''}`} aria-label="Étapes">
      {etapes.map(({ titre, texte, vers }, i) => {
        const faite = i + 1 < courante
        const textes = (
          <>
            <span className={styles.titre}>{titre}</span>
            <span>{texte}</span>
          </>
        )
        return (
          <li
            key={titre}
            className={faite ? styles.faite : i + 1 === courante ? styles.courante : undefined}
            aria-current={i + 1 === courante ? 'step' : undefined}
          >
            <span className={styles.pastille}>
              {faite ? <img src={coche} alt="Terminée :" /> : i + 1}
            </span>
            {faite && !terminee ? (
              <Link to={vers} className={styles.textes}>
                {textes}
              </Link>
            ) : (
              <span className={styles.textes}>{textes}</span>
            )}
          </li>
        )
      })}
    </ol>
  )
}
