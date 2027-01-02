import { useEffect, useState } from 'react'
import { fcfa } from '../../donnees/format'
import { nombreZones, useSite } from '../../donnees/site'
import { contact } from '../../mise-en-page/contact'
import { avisPublies, serveurActif } from '../../serveur'
import styles from './Accueil.module.css'
import { Banniere } from './Banniere'
import { CarteReseau } from './CarteReseau'
import { CarteService } from './CarteService'
import { cadrageDe, devisDe, engagements, photoDe, services, temoignages } from './contenu'

/** Figma : « Hud Hud Accueil Espace Client » (1325:169234) et « 01 · Accueil » (1325:196329). */
export function Accueil() {
  const { contenu, services: publies } = useSite()
  const retours = useRetoursClients()
  const cartes = publies.length
    ? publies.map((s, i) => ({
        photo: photoDe(s.nom),
        cadrage: cadrageDe(s.nom),
        meta: `${String(i + 1).padStart(2, '0')}. ${s.delai} · Garantie ${s.garantie}`,
        titre: s.nom,
        texte: s.description,
        prix: fcfa(s.tarif),
        devis: devisDe(s.nom),
      }))
    : services
  return (
    <div className={styles.page}>
      <div className={styles.annonce}>
        {/* Défilement continu : le texte est doublé pour boucler sans saut ; la copie est ignorée des lecteurs d'écran. */}
        <div className={styles.defilement}>
          <div className={styles.piste}>
            <p>{contenu.bandeau}</p>
            <p aria-hidden="true">{contenu.bandeau}</p>
          </div>
        </div>
        <a href={contact.telephoneLien}>{contact.telephone}</a>
      </div>

      <section className={styles.hero}>
        <Banniere />
        <ul className={styles.engagements} aria-label="Nos engagements">
          {engagements.map(({ chiffre, titre, texte }) => (
            <li key={chiffre} className="etat-carte">
              <p className={styles.chiffre}>{chiffre === '11 zones' ? nombreZones() : chiffre}</p>
              <p className={styles.engagementTitre}>{titre}</p>
              <p className={styles.engagementTexte}>{texte}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className={styles.titre}>Ce que nous réparons et installons</h2>
        <p className={styles.intro}>
          Le prix en FCFA est annoncé avant le déplacement. Les pièces sont garanties et Hud Hud
          suit chaque intervention.
        </p>
        <ul className={styles.services}>
          {cartes.map((service) => (
            <CarteService key={service.titre} {...service} />
          ))}
        </ul>
      </section>

      <CarteReseau />

      {retours.length > 0 && (
        <section>
          <h2 className={styles.titreTemoignages}>Retours clients vérifiés</h2>
          <ul className={styles.temoignages}>
            {retours.map(({ citation, auteur, role }, i) => (
              <li key={i} className="etat-carte">
                <blockquote>« {citation} »</blockquote>
                <p>
                  <strong>{auteur}</strong> · {role}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

/**
 * Vrai site : seuls les avis que le client a acceptés et que l'équipe a publiés (migration 0022) ;
 * la section reste cachée tant qu'il n'y en a aucun. Démonstration : les textes d'exemple de la maquette.
 */
function useRetoursClients() {
  const [avis, setAvis] = useState<{ citation: string; auteur: string; role: string }[]>(serveurActif ? [] : temoignages)
  useEffect(() => {
    if (!serveurActif) return
    let actif = true
    void avisPublies().then((liste) => {
      if (!actif) return
      setAvis(
        liste.map((a) => ({
          citation: a.commentaire,
          auteur: `${a.prenom || 'Client Hud Hud'} · ${'★'.repeat(a.note)}`,
          role: `${a.service} (${a.zone})`,
        })),
      )
    })
    return () => {
      actif = false
    }
  }, [])
  return avis
}
