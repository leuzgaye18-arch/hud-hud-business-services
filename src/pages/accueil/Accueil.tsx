import { contact } from '../../mise-en-page/contact'
import styles from './Accueil.module.css'
import { Banniere } from './Banniere'
import { CarteReseau } from './CarteReseau'
import { CarteService } from './CarteService'
import { engagements, services, temoignages } from './contenu'

/** Figma : « Hud Hud Accueil Espace Client » (1325:169234) et « 01 · Accueil » (1325:196329). */
export function Accueil() {
  return (
    <div className={styles.page}>
      <div className={styles.annonce}>
        <p>
          Diagnostic transparent en FCFA avant intervention · Garantie écrite jusqu’à 12 mois sur
          Dakar & Banlieue
        </p>
        <a href={contact.telephoneLien}>{contact.telephone}</a>
      </div>

      <section className={styles.hero}>
        <Banniere />
        <ul className={styles.engagements} aria-label="Nos engagements">
          {engagements.map(({ chiffre, titre, texte }) => (
            <li key={chiffre} className="etat-carte">
              <p className={styles.chiffre}>{chiffre}</p>
              <p className={styles.engagementTitre}>{titre}</p>
              <p className={styles.engagementTexte}>{texte}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className={styles.titre}>Nos pôles d’intervention certifiés</h2>
        <p className={styles.intro}>
          Tarifs transparents en FCFA avant déplacement, pièces garanties et coordination centrale
          par Hud Hud.
        </p>
        <ul className={styles.services}>
          {services.map((service) => (
            <CarteService key={service.titre} {...service} />
          ))}
        </ul>
      </section>

      <CarteReseau />

      <section>
        <h2 className={styles.titreTemoignages}>Retours clients vérifiés</h2>
        <ul className={styles.temoignages}>
          {temoignages.map(({ citation, auteur, role }) => (
            <li key={auteur} className="etat-carte">
              <blockquote>« {citation} »</blockquote>
              <p>
                <strong>{auteur}</strong> · {role}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
