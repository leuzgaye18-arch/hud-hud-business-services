import { Check } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useDevis } from './Devis'
import styles from './EtapePanne.module.css'
import { diagnosticDe, pannesPour } from './pannes'

/** Champ 2 : le modèle de l'appareil, puis ses pannes (plusieurs choix possibles, ou « autre problème »). */
export function EtapePanne() {
  const { demande, modifier } = useDevis()
  const naviguer = useNavigate()
  const [erreur, setErreur] = useState('')
  const [autreOuvert, setAutreOuvert] = useState(demande.autrePanne !== '')
  const pannesRef = useRef<HTMLFieldSetElement>(null)
  const choisi = useRef(false)
  const diagnostic = diagnosticDe(demande.appareil?.id)
  const pannes = pannesPour(demande.appareil?.id, demande.modele)

  // Une fois le modèle choisi, ses pannes apparaissent : on les amène à l'écran (utile sur téléphone).
  useEffect(() => {
    if (choisi.current && demande.modele) pannesRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [demande.modele])

  // Appareil sans liste de pannes : l'étape n'a pas lieu d'être.
  if (!diagnostic) return <Navigate to="/client/devis/photo" replace />

  function choisirModele(id: string) {
    choisi.current = true
    setErreur('')
    // Les pannes qui ne concernent pas le nouveau modèle sont décochées.
    const valides = new Set(pannesPour(demande.appareil?.id, id).map((p) => p.id))
    modifier({ modele: id, pannes: demande.pannes.filter((p) => valides.has(p)) })
  }

  function basculer(id: string) {
    setErreur('')
    modifier({ pannes: demande.pannes.includes(id) ? demande.pannes.filter((p) => p !== id) : [...demande.pannes, id] })
  }

  function continuer() {
    if (!demande.modele) return setErreur('Choisissez d’abord le modèle de votre appareil.')
    if (!demande.pannes.length && !demande.autrePanne.trim()) {
      setErreur('Cochez au moins une panne, ou décrivez votre problème dans « Autre problème ».')
      return
    }
    naviguer('/client/devis/photo')
  }

  return (
    <section className={styles.champ}>
      <Link to="/client/devis" className={styles.retour}>
        ← Changer d’appareil
      </Link>
      <p className={styles.numero}>Champ 2 sur 4</p>

      <fieldset className={styles.groupe}>
        <legend>
          <h2>{diagnostic.questionModele}</h2>
        </legend>
        <div className={styles.modeles}>
          {diagnostic.modeles.map(({ id, nom, detail, icone: Icone }) => (
            <button
              key={id}
              type="button"
              className={styles.modele}
              aria-pressed={demande.modele === id}
              onClick={() => choisirModele(id)}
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
      </fieldset>

      {demande.modele && (
        <fieldset ref={pannesRef} className={styles.groupe}>
          <legend>
            <h2>{diagnostic.questionPanne}</h2>
            <span className={styles.aide}>Plusieurs choix possibles</span>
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
                  setErreur('')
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
                onChange={(e) => {
                  setErreur('')
                  modifier({ autrePanne: e.target.value })
                }}
                autoFocus
              />
            </div>
          )}
        </fieldset>
      )}

      {erreur && (
        <p role="alert" className={styles.erreur}>
          {erreur}
        </p>
      )}

      <Bouton taille="large" onClick={continuer} className={styles.continuer}>
        Continuer vers la photo
      </Bouton>
    </section>
  )
}
