import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import appareilPhoto from '../../assets/icones/appareil-photo.svg'
import televerser from '../../assets/icones/televerser.svg'
import { ChoixImage } from './ChoixImage'
import { useDevis } from './Devis'
import styles from './Champ.module.css'

/** Figma : « Client Devis Photo … » (1325:169371 et ses 5 déclinaisons). */
export function EtapePhoto() {
  const { demande, modifier } = useDevis()
  const naviguer = useNavigate()
  const [refusee, setRefusee] = useState(false)

  const choix = {
    onImage: (photo: File) => {
      modifier({ photo })
      naviguer('/client/devis/numero')
    },
    onRefus: () => setRefusee(true),
  }

  return (
    <section className={`${styles.champ} ${styles.photo}`}>
      <Link to="/client/devis/panne" className={styles.retour}>
        ← Changer la panne
      </Link>
      <p className={styles.numero}>Champ 3 sur 4</p>
      <h2>
        Prenez une photo ou importez l’image de votre {demande.appareil?.dansPhrase}
      </h2>
      <p>
        Indispensable pour que le technicien évalue la panne avec précision avant déplacement.
      </p>
      <div className={styles.depots}>
        <ChoixImage appareilPhoto className={`${styles.depot} ${styles.prendre}`} {...choix}>
          <span className={styles.icone}>
            <img src={appareilPhoto} alt="" />
          </span>
          <strong>Prendre une photo</strong>
          <span>Ouvre l’appareil photo de votre téléphone ou ordinateur</span>
        </ChoixImage>
        <ChoixImage className={styles.depot} {...choix}>
          <span className={styles.icone}>
            <img src={televerser} alt="" />
          </span>
          <strong>Importer une image</strong>
          <span>Choisir une photo depuis votre galerie (JPG, PNG)</span>
        </ChoixImage>
      </div>
      {refusee && (
        <p role="alert" className={styles.erreur}>
          Ce fichier n’est pas une image. Choisissez une photo JPG ou PNG.
        </p>
      )}
    </section>
  )
}
