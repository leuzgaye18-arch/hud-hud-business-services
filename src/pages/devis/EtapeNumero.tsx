import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import fleche from '../../assets/icones/fleche-marine-16.svg'
import { useSite } from '../../donnees/site'
import { zones } from '../../mise-en-page/zones'
import { envoyerDemande, ErreurEnvoi, serveurActif } from '../../serveur'
import { ChoixImage } from './ChoixImage'
import { useDevis } from './Devis'
import styles from './Champ.module.css'
import { lienDemande } from './messageWhatsapp'
import { EXEMPLE_NUMERO, lireNumero } from './telephone'

const AUTRE_ZONE = 'Autre quartier'

/** Figma : « Client Devis Numéro … » (1325:169404) et son erreur (1325:194591). */
export function EtapeNumero() {
  useSite()
  const { demande, apercu, modifier } = useDevis()
  const naviguer = useNavigate()
  const [saisie, setSaisie] = useState(demande.numero ?? '')
  const [erreur, setErreur] = useState('')
  const [erreurZone, setErreurZone] = useState(false)
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const [echec, setEchec] = useState('')
  const [imageRefusee, setImageRefusee] = useState(false)
  const [detailOuvert, setDetailOuvert] = useState(demande.detail !== '')

  const choix = {
    onImage: (photo: File) => {
      setImageRefusee(false)
      modifier({ photo })
    },
    onRefus: () => setImageRefusee(true),
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault()
    if (envoiEnCours) return
    const resultat = lireNumero(saisie)
    const numeroRefuse = 'erreur' in resultat
    setErreur(numeroRefuse ? resultat.erreur : '')
    setErreurZone(!demande.zone)
    if (numeroRefuse || !demande.zone) {
      document.getElementById(demande.zone ? 'numero' : 'zone')?.focus()
      return
    }
    const complete = { ...demande, numero: resultat.numero, code: undefined }
    modifier(complete)
    if (!serveurActif) {
      window.open(lienDemande(complete), '_blank', 'noopener')
      naviguer('/client/devis/confirmation')
      return
    }
    setEchec('')
    setEnvoiEnCours(true)
    try {
      modifier({ code: await envoyerDemande(complete) })
      naviguer('/client/devis/confirmation')
    } catch (cause) {
      setEchec(
        cause instanceof ErreurEnvoi
          ? cause.message
          : 'La demande n’est pas partie. Vérifiez votre connexion et réessayez.',
      )
      setEnvoiEnCours(false)
    }
  }

  return (
    <form className={styles.champ} onSubmit={envoyer} noValidate>
      <p className={styles.numero}>Champ 4 sur 4</p>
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

      <h2>Indiquez votre zone et votre numéro pour envoyer la demande</h2>
      <p>
        {serveurActif
          ? 'Vous recevez immédiatement votre code de suivi et votre estimation.'
          : 'WhatsApp s’ouvre avec votre demande déjà écrite : ajoutez votre photo, puis envoyez le message.'}
      </p>

      <div className={styles.saisie}>
        <label htmlFor="zone">Zone d’intervention *</label>
        <select
          id="zone"
          required
          value={demande.zone ?? ''}
          aria-invalid={erreurZone}
          aria-describedby={erreurZone ? 'zone-erreur' : undefined}
          onChange={(e) => {
            modifier({ zone: e.target.value })
            setErreurZone(false)
            if (e.target.value === AUTRE_ZONE) setDetailOuvert(true)
          }}
        >
          <option value="" disabled>
            Choisissez votre zone
          </option>
          {[...zones, AUTRE_ZONE].map((zone) => (
            <option key={zone}>{zone}</option>
          ))}
        </select>
        {erreurZone && (
          <p id="zone-erreur" role="alert" className={styles.erreur}>
            Choisissez votre zone d’intervention.
          </p>
        )}
      </div>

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
        <Bouton type="submit" className={styles.envoyer} chargement={envoiEnCours}>
          {envoiEnCours
            ? 'Envoi en cours…'
            : serveurActif
              ? 'Envoyer ma demande'
              : 'Envoyer sur WhatsApp'}
          <img src={fleche} alt="" />
        </Bouton>
      </div>

      {echec && (
        <p role="alert" className={styles.erreur}>
          {echec}{' '}
          <a href={lienDemande(demande)} target="_blank" rel="noreferrer">
            Envoyer plutôt par WhatsApp
          </a>
        </p>
      )}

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
