import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import volume from '../../assets/icones/volume.svg'
import { appareils, type Appareil } from './appareils'
import { useDevis } from './Devis'
import styles from './EtapeAppareil.module.css'
import { LecteurAudio } from './LecteurAudio'

/** Figma : « Client Devis Appareil » (1325:169348). */
export function EtapeAppareil() {
  const { demande, modifier } = useDevis()
  const naviguer = useNavigate()
  const [ecoute, setEcoute] = useState<Appareil>()

  return (
    <section className={styles.champ}>
      <p className={styles.numero}>Champ 1 sur 4</p>
      <h2>Quel appareil souhaitez-vous faire réparer ou installer ?</h2>
      <ul className={styles.cartes}>
        {appareils.map((appareil) => (
          <li key={appareil.id}>
            <button
              type="button"
              className={styles.carte}
              onClick={() => {
                // Autre appareil : le modèle et les pannes choisis avant ne valent plus.
                if (demande.appareil?.id === appareil.id) modifier({ appareil })
                else modifier({ appareil, modele: undefined, pannes: [], autrePanne: '' })
                naviguer('/client/devis/panne')
              }}
            >
              <img src={appareil.photo} alt="" />
              <span className={styles.infos}>
                <span className={styles.nom}>{appareil.carte}</span>
                <span>{appareil.detail}</span>
                <span className={styles.prix}>Dès {appareil.aPartirDe} FCFA</span>
              </span>
            </button>
            <button
              type="button"
              className={styles.ecouter}
              aria-label={`Écouter : ${appareil.carte}`}
              onClick={() => setEcoute(appareil)}
            >
              <img src={volume} alt="" />
            </button>
          </li>
        ))}
      </ul>
      {ecoute && (
        <LecteurAudio
          key={ecoute.id}
          texte={`${ecoute.carte}. ${ecoute.detail}. À partir de ${ecoute.aPartirDe.replace(' ', '')} francs CFA.`}
          onFermer={() => setEcoute(undefined)}
        />
      )}
    </section>
  )
}
