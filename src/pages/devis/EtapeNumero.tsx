import { Building, Check, Store, Truck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import fleche from '../../assets/icones/fleche-marine-16.svg'
import { useSite } from '../../donnees/site'
import { zones } from '../../mise-en-page/zones'
import { envoyerDemande, ErreurEnvoi, serveurActif } from '../../serveur'
import { jourIso, type Moment } from '../../donnees/dates'
import { useDevis } from './Devis'
import styles from './Champ.module.css'
import cartes from './EtapePanne.module.css'
import { detailMode, modeDe, modesPour, modesRemise, type ModeRemise } from './services'
import { lienDemande } from './messageWhatsapp'
import { EXEMPLE_NUMERO, lireNumero } from './telephone'
import { ChampCode } from '../../components/ChampCode'
import { ChoixAdresse } from '../espace/ChoixAdresse'
import type { AdresseClient } from '../../donnees/organisations'

const AUTRE_ZONE = 'Autre quartier'
const moments: [Moment, string][] = [
  ['matin', 'Matin'],
  ['apres_midi', 'Après-midi'],
]
const icones = { livraison: Truck, depot: Store, sur_place: Building } satisfies Record<ModeRemise, unknown>

/** Figma : « Client Devis Numéro … » (1325:169404) et son erreur (1325:194591). */
export function EtapeNumero() {
  useSite()
  const { demande, modifier } = useDevis()
  const naviguer = useNavigate()
  const [saisie, setSaisie] = useState(demande.numero ?? '')
  const [erreur, setErreur] = useState('')
  const [erreurZone, setErreurZone] = useState(false)
  const [envoiEnCours, setEnvoiEnCours] = useState(false)
  const [echec, setEchec] = useState('')
  const [detailOuvert, setDetailOuvert] = useState(demande.detail !== '')
  const aujourdhui = jourIso()
  const demain = jourIso(1)
  const [autreJour, setAutreJour] = useState(Boolean(demande.jour && demande.jour !== aujourdhui && demande.jour !== demain))
  // Migration 0034 : le nettoyage de clim se fait sur place, sans autre choix.
  const modesClient: ModeRemise[] = demande.pannes.includes('nettoyage_clim') ? ['sur_place'] : modesPour(demande.service)
  // Migration 0038 : une adresse enregistrée donne la zone ; son repère rejoint le détail pour le technicien.
  const prendreAdresse = (a: AdresseClient) => {
    const ligne = `Adresse : ${[a.libelle, a.repere].filter(Boolean).join(' · ')}`
    // Une seule ligne d'adresse : choisir une autre adresse remplace la précédente.
    const reste = demande.detail.split('\n').filter((l) => !l.startsWith('Adresse : ')).join('\n').trim()
    const detail = [reste, ligne].filter(Boolean).join('\n')
    modifier({ zone: zones.includes(a.zone) ? a.zone : AUTRE_ZONE, detail })
    setErreurZone(false)
    setDetailOuvert(true)
  }
  const choisirJour = (jour?: string) => modifier({ jour, ...(!jour && { moment: undefined }) })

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
    const mode = modeDe(demande)
    // Le dépôt se fait aux heures d'ouverture : pas de moment souhaité.
    const sansMoment = mode === 'depot' || !demande.jour || demande.jour < aujourdhui
    const complete = {
      ...demande,
      mode,
      numero: resultat.numero,
      code: undefined,
      ...(sansMoment && { jour: undefined, moment: undefined }),
    }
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
      <p className={styles.numero}>Étape 3 sur 3</p>
      <Link to="/client/devis/panne" className={styles.retour}>
        ← Changer la panne ou la photo
      </Link>

      {modesClient.length > 1 && (
        <fieldset className={cartes.groupe}>
          <legend>
            <h2>Comment souhaitez-vous nous confier votre appareil&nbsp;?</h2>
          </legend>
          <div className={cartes.modeles}>
            {modesClient.map((m) => {
              const Icone = icones[m]
              const choisi = modeDe(demande) === m
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={choisi}
                  className={cartes.modele}
                  onClick={() => modifier({ mode: m })}
                >
                  <span className={cartes.icone} aria-hidden="true">
                    <Icone size={22} />
                  </span>
                  <span className={cartes.textes}>
                    <strong>{modesRemise[m].nom}</strong>
                    <span>{detailMode(demande.service, m)}</span>
                  </span>
                  {choisi && <Check size={18} className={cartes.coche} aria-hidden="true" />}
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      {modeDe(demande) !== 'depot' && (
        <fieldset className={cartes.groupe}>
          <legend>
            <h2>{modeDe(demande) === 'livraison' ? 'Quand le livreur peut-il passer\u00a0?' : 'Quand souhaitez-vous l’intervention\u00a0?'}</h2>
            <span className={cartes.aide}>Facultatif · nous confirmons l’heure exacte avec vous</span>
          </legend>
          <div className={styles.quand} role="group" aria-label="Jour souhaité">
            {(
              [
                ['Aujourd’hui', aujourdhui],
                ['Demain', demain],
              ] as const
            ).map(([nom, jour]) => (
              <button
                key={nom}
                type="button"
                className={cartes.format}
                aria-pressed={!autreJour && demande.jour === jour}
                onClick={() => {
                  setAutreJour(false)
                  choisirJour(!autreJour && demande.jour === jour ? undefined : jour)
                }}
              >
                {nom}
              </button>
            ))}
            <button
              type="button"
              className={cartes.format}
              aria-pressed={autreJour}
              onClick={() => {
                setAutreJour(!autreJour)
                choisirJour(undefined)
              }}
            >
              Autre jour
            </button>
          </div>
          {autreJour && (
            <div className={styles.saisie}>
              <label htmlFor="jour">Jour souhaité</label>
              <input
                id="jour"
                type="date"
                min={aujourdhui}
                max={jourIso(60)}
                value={demande.jour ?? ''}
                onChange={(e) => choisirJour(e.target.value || undefined)}
              />
            </div>
          )}
          {demande.jour && (
            <div className={styles.quand} role="group" aria-label="Moment de la journée">
              {moments.map(([m, nom]) => (
                <button
                  key={m}
                  type="button"
                  className={cartes.format}
                  aria-pressed={demande.moment === m}
                  onClick={() => modifier({ moment: demande.moment === m ? undefined : m })}
                >
                  {nom}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      <h2>Indiquez votre zone et votre numéro pour envoyer la demande</h2>
      <p>
        {serveurActif
          ? 'Vous recevez immédiatement votre code de suivi et votre estimation.'
          : 'WhatsApp s’ouvre avec votre demande déjà écrite : ajoutez votre photo, puis envoyez le message.'}
      </p>

      <ChoixAdresse id="mes-adresses" classe={styles.saisie} vide={!demande.zone} choisir={prendreAdresse} />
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

      <ChampCode
        cible="reparations"
        telephone={saisie}
        applique={demande.codePromo}
        onChange={(codePromo) => {
          modifier({ codePromo })
          setEchec('')
        }}
      />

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
