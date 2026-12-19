import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import fleche from '../../assets/icones/fleche-marine-16.svg'
import { ChoixImage } from './ChoixImage'
import { useDevis } from './Devis'
import styles from './Champ.module.css'
import { EXEMPLE_NUMERO, lireNumero } from './telephone'

/** Figma : « Client Devis Numéro … » (1325:169404) et son erreur (1325:194591). */
export function EtapeNumero() {
  const { demande, apercu, modifier } = useDevis()
  const naviguer = useNavigate()
  const [saisie, setSaisie] = useState(demande.numero ?? '')
  const [erreur, setErreur] = useState('')
  const [imageRefusee, setImageRefusee] = useState(false)
  const [detailOuvert, setDetailOuvert] = useState(demande.detail !== '')

  const choix = {
    onImage: (photo: File) => {
      setImageRefusee(false)
      modifier({ photo })
    },
    onRefus: () => setImageRefusee(true),
  }

  function envoyer(e: FormEvent) {
    e.preventDefault()
    const resultat = lireNumero(saisie)
    if ('erreur' in resultat) {
      setErreur(resultat.erreur)
      document.getElementById('numero')?.focus()
      return
    }
    // Pas encore de serveur : la demande n'est transmise nulle part.
    modifier({ numero: resultat.numero })
    naviguer('/client/devis/confirmation')
  }

  return (
    <form className={styles.champ} onSubmit={envoyer} noValidate>
      <p className={styles.numero}>Champ 3 sur 3</p>
      <Link to="/client/devis/photo" className={styles.retour}>
        ← Changer la photo
      </Link>

      <div className={styles.fichier}>
        <img src={apercu} alt="Votre photo" />
        <div>
          <strong>Photo validée</strong>
          {imageRefusee ? (
            <p role="alert" className={styles.erreur}>
              Ce fichier n’est pas une image. Choisissez une photo JPG ou PNG.
            </p>
          ) : (
            <p>Image de la panne reçue. Vous pouvez la remplacer.</p>
          )}
          <div className={styles.actionsFichier}>
            <ChoixImage appareilPhoto className={styles.secondaire} {...choix}>
              Remplacer l’image
            </ChoixImage>
            <ChoixImage className={styles.secondaire} {...choix}>
              Choisir une autre photo
            </ChoixImage>
          </div>
        </div>
      </div>

      <h2>Indiquez votre numéro de téléphone pour envoyer la demande</h2>
      <p>Vous recevez immédiatement votre code de suivi, votre code QR et votre estimation.</p>

      <div className={styles.envoi}>
        <div className={styles.saisie}>
          <label htmlFor="numero">Numéro de téléphone (WhatsApp ou Appel) *</label>
          <input
            id="numero"
            type="tel"
            autoComplete="tel"
            required
            placeholder={EXEMPLE_NUMERO}
            value={saisie}
            aria-invalid={erreur !== ''}
            aria-describedby={erreur ? 'numero-erreur' : undefined}
            onChange={(e) => {
              setSaisie(e.target.value)
              setErreur('')
            }}
          />
          {erreur && (
            <p id="numero-erreur" role="alert" className={styles.erreur}>
              {erreur}
            </p>
          )}
        </div>
        <button type="submit" className={styles.envoyer}>
          Envoyer ma demande
          <img src={fleche} alt="" />
        </button>
      </div>

      <hr />

      <div className={styles.detail}>
        <button
          type="button"
          aria-expanded={detailOuvert}
          onClick={() => setDetailOuvert(!detailOuvert)}
        >
          {detailOuvert
            ? '– Masquer le détail'
            : '+ Préciser le quartier ou un détail sur la panne (facultatif)'}
        </button>
        {detailOuvert && (
          <div className={styles.saisie}>
            <label htmlFor="detail">Quartier ou détail sur la panne (facultatif)</label>
            <textarea
              id="detail"
              value={demande.detail}
              onChange={(e) => modifier({ detail: e.target.value })}
            />
          </div>
        )}
      </div>
    </form>
  )
}
