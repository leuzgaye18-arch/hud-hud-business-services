import bouclier from '../../assets/icones/bouclier.svg'
import cocheCercle from '../../assets/icones/coche-cercle.svg'
import horloge from '../../assets/icones/horloge.svg'
import repereClair from '../../assets/icones/repere-clair.svg'
import repere from '../../assets/icones/repere.svg'
import photo from '../../assets/photos/reseau-large.png'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './CarteReseau.module.css'

const atouts = [
  {
    icone: bouclier,
    titre: 'Techniciens vérifiés',
    texte: 'Compétences et diplômes contrôlés avant toute mission.',
  },
  {
    icone: horloge,
    titre: 'Délais maîtrisés',
    texte: 'Réaffectation immédiate en cas d’indisponibilité terrain.',
  },
  {
    icone: cocheCercle,
    titre: 'Rapport & facture',
    texte: 'Compte rendu photo avant/après archivé sur votre espace.',
  },
]

export function CarteReseau() {
  return (
    <section className={styles.carte}>
      <img src={photo} alt="" className={styles.photo} loading="lazy" />
      <div className={styles.contenu}>
        <div>
          <h2>Pourquoi les particuliers et PME à Dakar choisissent Hud Hud</h2>
          <p className={styles.texte}>
            Hud Hud n’est pas un simple annuaire de techniciens : notre coordination centrale valide
            chaque prestataire, vérifie chaque diagnostic et reste votre interlocuteur unique du
            premier devis jusqu’à la facture finale.
          </p>
          <ul className={styles.atouts}>
            {atouts.map(({ icone, titre, texte }) => (
              <li key={titre}>
                <h3>
                  <img src={icone} alt="" />
                  {titre}
                </h3>
                <p>{texte}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.zones}>
          <h3>
            <span className={styles.repereMobile}>
              <ImageTheme clair={repereClair} sombre={repere} />
            </span>
            <img src={repere} alt="" className={styles.repereBureau} />
            Zones couvertes en intervention rapide
          </h3>
          <p>
            Plateau · Mermoz - Sacré-Cœur · Almadies - Ngor · Ouakam · Yoff · Parcelles Assainies ·
            Liberté 6 - Sicap · Pikine · Guédiawaye · Rufisque
          </p>
        </div>
      </div>
    </section>
  )
}
