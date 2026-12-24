import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import appareilPhoto from '../../assets/icones/appareil-photo.svg'
import televerser from '../../assets/icones/televerser.svg'
import { Bouton } from '../../components/Bouton'
import champ from './Champ.module.css'
import { ChoixImage } from './ChoixImage'
import { useDevis } from './Devis'
import styles from './EtapePanne.module.css'
import { modeleComplet, pannesPour, serviceDe } from './services'

/**
 * Étape 2, sur une seule page et dans cet ordre :
 * A. le modèle (et pour l'ordinateur, portable ou de bureau) ;
 * B. les problèmes possibles de ce modèle : facultatifs, plusieurs choix ou « autre problème » ;
 * C. la photo de la panne : obligatoire.
 */
export function EtapePanne() {
  const { demande, apercu, modifier } = useDevis()
  const naviguer = useNavigate()
  const [erreur, setErreur] = useState('')
  const [imageRefusee, setImageRefusee] = useState(false)
  const [autreOuvert, setAutreOuvert] = useState(demande.autrePanne !== '')
  const pannesRef = useRef<HTMLFieldSetElement>(null)
  const choisi = useRef(false)
  const service = serviceDe(demande.service)
  const pannes = pannesPour(demande.service, demande.modele, demande.format)
  const pret = modeleComplet(demande)

  // Une fois le modèle (et le format) choisi, ses problèmes apparaissent : on les amène à l'écran.
  useEffect(() => {
    if (choisi.current && pret) pannesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [pret, demande.modele])

  if (!service) return <Navigate to="/client/devis" replace />

  // Les problèmes qui ne concernent pas le nouveau modèle ou format sont décochés.
  function choisir(changement: { modele?: string; format?: string }) {
    choisi.current = true
    setErreur('')
    const modele = changement.modele ?? demande.modele
    const format = changement.format ?? demande.format
    const valides = new Set(pannesPour(demande.service, modele, format).map((p) => p.id))
    modifier({ ...changement, pannes: demande.pannes.filter((p) => valides.has(p)) })
  }

  function basculer(id: string) {
    modifier({ pannes: demande.pannes.includes(id) ? demande.pannes.filter((p) => p !== id) : [...demande.pannes, id] })
  }

  const photo = {
    onImage: (fichier: File) => {
      setImageRefusee(false)
      setErreur('')
      modifier({ photo: fichier })
    },
    onRefus: () => setImageRefusee(true),
  }

  function continuer() {
    if (!demande.modele) return setErreur('Choisissez d’abord le modèle de votre appareil.')
    if (!pret) return setErreur('Indiquez si votre ordinateur est portable ou de bureau.')
    if (!demande.photo) {
      setErreur('Ajoutez une photo de la panne pour continuer.')
      document.getElementById('photo-panne')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    naviguer('/client/devis/numero')
  }

  return (
    <section className={styles.champ}>
      <Link to="/client/devis" className={styles.retour}>
        ← Changer de service
      </Link>
      <p className={styles.numero}>Étape 2 sur 3 · {service.carte}</p>

      <fieldset className={styles.groupe}>
        <legend>
          <h2>{service.questionModele}</h2>
        </legend>
        <div className={styles.modeles}>
          {service.modeles.map(({ id, nom, detail, icone: Icone }) => (
            <button
              key={id}
              type="button"
              className={styles.modele}
              aria-pressed={demande.modele === id}
              onClick={() => choisir({ modele: id })}
            >
              <span className={styles.icone} aria-hidden="true">
                <Icone size={22} />
              </span>
              <span className={styles.textes}>
                <strong>{nom}</strong>
                <span>{detail}</span>
              </span>
              {demande.modele === id && <Check size={18} className={styles.coche} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {service.formats && demande.modele && (
          <div className={styles.formats} role="group" aria-labelledby="question-format">
            <p id="question-format">{service.questionFormat}</p>
            <div>
              {service.formats.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={styles.format}
                  aria-pressed={demande.format === f.id}
                  onClick={() => choisir({ format: f.id })}
                >
                  {f.nom}
                </button>
              ))}
            </div>
          </div>
        )}
      </fieldset>

      {pret && (
        <>
          <fieldset ref={pannesRef} className={styles.groupe}>
            <legend>
              <h2>{service.questionPanne}</h2>
              <span className={styles.aide}>Facultatif · plusieurs choix possibles</span>
            </legend>
            <div className={styles.pannes}>
              {pannes.map((p) => (
                <label key={p.id} className={styles.panne}>
                  <input type="checkbox" checked={demande.pannes.includes(p.id)} onChange={() => basculer(p.id)} />
                  <span>{p.nom}</span>
                </label>
              ))}
              <label className={styles.panne}>
                <input
                  type="checkbox"
                  checked={autreOuvert}
                  onChange={() => {
                    if (autreOuvert) modifier({ autrePanne: '' })
                    setAutreOuvert(!autreOuvert)
                  }}
                />
                <span>Autre problème</span>
              </label>
            </div>
            {autreOuvert && (
              <div className={styles.autre}>
                <label htmlFor="autre-panne">Décrivez le problème</label>
                <input
                  id="autre-panne"
                  type="text"
                  maxLength={200}
                  autoComplete="off"
                  placeholder="Ex. : l’appareil redémarre tout seul"
                  value={demande.autrePanne}
                  onChange={(e) => modifier({ autrePanne: e.target.value })}
                  autoFocus
                />
              </div>
            )}
          </fieldset>

          <fieldset id="photo-panne" className={styles.groupe}>
            <legend>
              <h2>Photo de la panne</h2>
              <span className={styles.aide}>Obligatoire</span>
            </legend>
            <p className={styles.consigne}>
              Prenez en photo votre {service.dansPhrase} : le technicien évalue la panne avant de se déplacer.
            </p>
            {demande.photo ? (
              <div className={champ.fichier}>
                <img src={apercu} alt="Votre photo" />
                <div>
                  <strong>Photo ajoutée</strong>
                  <p>Image de la panne reçue. Vous pouvez la remplacer.</p>
                  <div className={champ.actionsFichier}>
                    <ChoixImage appareilPhoto className={champ.secondaire} {...photo}>
                      Reprendre une photo
                    </ChoixImage>
                    <ChoixImage className={champ.secondaire} {...photo}>
                      Choisir une autre photo
                    </ChoixImage>
                  </div>
                </div>
              </div>
            ) : (
              <div className={champ.depots}>
                <ChoixImage appareilPhoto className={`${champ.depot} ${champ.prendre}`} {...photo}>
                  <span className={champ.icone}>
                    <img src={appareilPhoto} alt="" />
                  </span>
                  <strong>Prendre une photo</strong>
                  <span>Ouvre l’appareil photo de votre téléphone ou ordinateur</span>
                </ChoixImage>
                <ChoixImage className={champ.depot} {...photo}>
                  <span className={champ.icone}>
                    <img src={televerser} alt="" />
                  </span>
                  <strong>Choisir une photo</strong>
                  <span>Depuis votre galerie (JPG, PNG)</span>
                </ChoixImage>
              </div>
            )}
            {imageRefusee && (
              <p role="alert" className={styles.erreur}>
                Ce fichier n’est pas une image. Choisissez une photo JPG ou PNG.
              </p>
            )}
          </fieldset>
        </>
      )}

      {erreur && (
        <p role="alert" className={styles.erreur}>
          {erreur}
        </p>
      )}

      <Bouton taille="large" onClick={continuer} className={styles.continuer}>
        Continuer
      </Bouton>
    </section>
  )
}
