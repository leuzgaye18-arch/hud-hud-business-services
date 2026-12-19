import { useEffect, useState } from 'react'
import cadreSombre from '../../assets/banniere/cadre-sombre.svg'
import cadre from '../../assets/banniere/cadre.svg'
import cocheSombre from '../../assets/banniere/coche-sombre.svg'
import coche from '../../assets/banniere/coche.svg'
import motifSombre from '../../assets/banniere/motif-sombre.svg'
import motif from '../../assets/banniere/motif.svg'
import puce from '../../assets/banniere/puce.svg'
import rond from '../../assets/banniere/rond.svg'
import traitMobile from '../../assets/banniere/trait-mobile.svg'
import trait from '../../assets/banniere/trait.svg'
import vagueSombre from '../../assets/banniere/vague-sombre.svg'
import vague from '../../assets/banniere/vague.svg'
import fleche from '../../assets/icones/fleche-marine-16.svg'
import { Bouton } from '../../components/Bouton'
import { ImageTheme } from '../../theme/ImageTheme'
import styles from './Banniere.module.css'
import { diapos } from './contenu'

const DUREE = 15_000

export function Banniere() {
  const [active, setActive] = useState(0)
  const [pause, setPause] = useState(false)
  // Les photos suivantes attendent la première, pour ne pas ralentir l'ouverture du site.
  const [premiereChargee, setPremiereChargee] = useState(false)

  useEffect(() => {
    if (pause || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const minuteur = setTimeout(() => setActive((i) => (i + 1) % diapos.length), DUREE)
    return () => clearTimeout(minuteur)
  }, [active, pause])

  const etat = (i: number) => (i === active ? styles.active : styles.inactive)

  return (
    <div
      className={styles.banniere}
      onMouseEnter={() => setPause(true)}
      onMouseLeave={() => setPause(false)}
      onFocus={() => setPause(true)}
      onBlur={() => setPause(false)}
    >
      <div className={styles.decor} aria-hidden="true">
        <ImageTheme clair={vague} sombre={vagueSombre} />
        <img src={trait} alt="" />
        <ImageTheme clair={cadre} sombre={cadreSombre} />
      </div>

      <div className={styles.contenu}>
        <div className={styles.pile}>
          {diapos.map((d, i) => (
            <div key={d.surtitre} className={`${styles.diapo} ${etat(i)}`}>
              <p className={styles.surtitre}>{d.surtitre}</p>
              {/* Un seul h1 par page : les autres diapos sont des paragraphes. */}
              <Titre principal={i === 0}>
                {d.titre[0]}
                <em>{d.titre[1]}</em>,<br />
                {d.titre[2]}
              </Titre>
              <p className={styles.texte}>{d.texte}</p>
              <ul className={styles.points}>
                {d.points.map((point) => (
                  <li key={point}>
                    <img src={puce} alt="" />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <Bouton to="/client/devis" className={styles.bouton}>
          Demander un devis gratuit
          <img src={fleche} alt="" />
        </Bouton>
      </div>

      <div className={styles.photos}>
        {diapos.map((d, i) => (
          <picture key={d.surtitre} className={etat(i)}>
            {(i === 0 || premiereChargee) && (
              <>
                <source media="(min-width: 1104px)" srcSet={d.photo} />
                <img
                  src={d.photoMobile}
                  alt=""
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  onLoad={() => setPremiereChargee(true)}
                  onError={() => setPremiereChargee(true)}
                />
              </>
            )}
          </picture>
        ))}
        <img src={traitMobile} alt="" className={styles.traitMobile} />
      </div>

      <div className={styles.motif} aria-hidden="true">
        <ImageTheme clair={motif} sombre={motifSombre} />
      </div>

      <div className={styles.progression}>
        <div className={styles.pile}>
          {diapos.map((d, i) => (
            <p key={d.surtitre} className={etat(i)}>
              {d.progression.libelle}
              <strong>{d.progression.valeur}</strong>
            </p>
          ))}
        </div>
        <div className={styles.piste}>
          <div style={{ width: `${diapos[active].progression.part}%` }} />
        </div>
      </div>

      <div className={styles.validation}>
        <span className={styles.rond}>
          <img src={rond} alt="" />
          <ImageTheme clair={coche} sombre={cocheSombre} className={styles.coche} />
        </span>
        <div className={styles.pile}>
          {diapos.map((d, i) => (
            <p key={d.surtitre} className={etat(i)}>
              {d.validation.titre}
              <small>{d.validation.texte}</small>
            </p>
          ))}
        </div>
      </div>
    </div>
  )
}

function Titre({ principal, children }: { principal: boolean; children: React.ReactNode }) {
  const Balise = principal ? 'h1' : 'p'
  return <Balise className={styles.titre}>{children}</Balise>
}
