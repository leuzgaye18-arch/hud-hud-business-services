import { Link } from 'react-router-dom'
import coche from '../../assets/icones/coche.svg'
import type { Demande } from './Devis'
import styles from './Etapes.module.css'
import { libelles } from './services'

type Props = { courante: 1 | 2 | 3 | 4; demande: Demande }

/** Les 3 étapes ; courante = 4 quand la demande est envoyée, ou prête à partir sur WhatsApp. */
export function Etapes({ courante, demande }: Props) {
  const terminee = courante === 4
  const { service, modele, pannes } = libelles(demande)
  const photo = terminee ? (demande.code ? 'photo envoyée' : 'photo à joindre') : 'photo ajoutée'
  const etapes = [
    {
      titre: 'Votre service',
      texte: courante > 1 ? service : 'Cliquez sur le service',
      vers: '/client/devis',
    },
    {
      titre: 'Appareil, panne et photo',
      texte:
        courante > 2 && modele
          ? `${modele}${pannes.length ? ` · ${pannes.length} problème${pannes.length > 1 ? 's' : ''}` : ''} · ${photo}`
          : 'Modèle, problème, photo',
      vers: '/client/devis/panne',
    },
    {
      titre: 'Zone et numéro',
      texte: terminee ? `${demande.zone} · ${demande.numero}` : 'Pour envoyer la demande',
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
