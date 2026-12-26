import { ArrowRight, Store, Truck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import carte from '../../assets/paiement/carte.webp'
import orange from '../../assets/paiement/orange.webp'
import remise from '../../assets/paiement/remise.webp'
import wave from '../../assets/paiement/wave.webp'
import { Bouton } from '../../components/Bouton'
import { Carte, Case, Champ, Encart, EnTetePage, EtapesCommande, Page, PastilleIcone } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { appliquerCodePanier, articlesDuPanier, libelles, lieuDe, remisePanier, totalDe, useMagasin } from '../../donnees/magasin'
import { ChampCode } from '../../components/ChampCode'
import { ErreurEnvoi } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import styles from './commande.module.css'
import { enregistrerCommande, transmise } from './enregistrer'
import { NoteDemo } from './NoteDemo'
import { Recapitulatif } from './Recapitulatif'

type Choix = 'orange' | 'wave' | 'remise'

const intros = {
  domicile: 'Choisissez comment régler votre commande. Le paiement à la livraison ou en boutique reste possible.',
  retrait: 'Choisissez comment régler votre commande. Le paiement en boutique reste possible.',
  installation: 'Choisissez comment régler votre commande. L’installation est réglée à part, après confirmation du tarif.',
}
const nomsRemise = { domicile: 'À la livraison ou en boutique', retrait: 'En boutique, au retrait', installation: 'À la livraison' }

/** Figma : « Client Paiement » (1325:170067), variantes retrait et installation, numéro invalide (1325:194683). */
export function Paiement() {
  const { panier, livraison: l, codePromo } = useMagasin()
  const naviguer = useNavigate()
  const [choix, setChoix] = useState<Choix>('orange')
  const [numero, setNumero] = useState(l.telephone)
  const [erreur, setErreur] = useState('')
  const [accord, setAccord] = useState(false)
  const [erreurAccord, setErreurAccord] = useState(false)
  const [envoi, setEnvoi] = useState(false)
  const [echec, setEchec] = useState('')

  // Le panier se vide à l'enregistrement, juste avant l'ouverture de la confirmation.
  if (!panier.length && !envoi) return <Navigate to="/client/panier" replace />
  if (!l.nom || 'erreur' in lireNumero(l.telephone)) return <Navigate to="/client/commande/livraison" replace />

  const articles = articlesDuPanier(panier)
  const reduction = remisePanier(articles, codePromo)
  const total = fcfa(totalDe(articles, l.mode, reduction))

  async function payer(e: FormEvent) {
    e.preventDefault()
    if (envoi) return
    const lu = lireNumero(numero)
    if (choix === 'orange' && ('erreur' in lu || !/^\+221 7[78]/.test(lu.numero))) {
      setErreur('Numéro Orange Money invalide. Il commence par 77 ou 78.')
      document.getElementById('numero-orange')?.focus()
      return
    }
    if (!accord) {
      setErreurAccord(true)
      document.getElementById('accord')?.focus()
      return
    }
    if (choix !== 'remise') {
      naviguer(`/client/commande/paiement/${choix}`, { state: { numero: 'numero' in lu ? lu.numero : l.telephone } })
      return
    }
    setEnvoi(true)
    setEchec('')
    try {
      const { numero: n } = await enregistrerCommande('remise', l, panier, undefined, codePromo)
      naviguer(`/client/commande/confirmation/${n}`, { replace: true })
    } catch (e) {
      setEnvoi(false)
      setEchec(e instanceof ErreurEnvoi ? e.message : 'La commande n’a pas pu être envoyée. Vérifiez votre connexion et réessayez.')
    }
  }

  const option = (c: Choix, image: string, nom: string, texte: string) => (
    <label className={styles.option}>
      <input type="radio" name="moyen" checked={choix === c} onChange={() => setChoix(c)} />
      <img src={image} alt="" />
      <span>
        <b>{nom}</b>
        {texte}
      </span>
    </label>
  )

  return (
    <Page serre>
      <EnTetePage
        fil={[{ libelle: 'Boutiques', vers: '/client/boutique' }, { libelle: 'Panier', vers: '/client/panier' }, { libelle: 'Paiement' }]}
        titre="Paiement"
      >
        {intros[l.mode]}
      </EnTetePage>
      <EtapesCommande courante={3} />

      <form className={styles.colonnes} onSubmit={payer} noValidate>
        <div className={styles.principal}>
          <Carte titre="Moyen de paiement" grandTitre>
            <div role="radiogroup" aria-label="Moyen de paiement" className={styles.options}>
              {option('orange', orange, 'Orange Money', 'Validation sur votre téléphone')}
              {choix === 'orange' && (
                <div className={styles.numeroOrange}>
                  <Champ
                    id="numero-orange"
                    label="Numéro Orange Money"
                    type="tel"
                    value={numero}
                    erreur={erreur}
                    onChange={(e) => {
                      setNumero(e.target.value)
                      setErreur('')
                    }}
                  />
                  <p>Vous recevrez une demande de validation.</p>
                </div>
              )}
              {option('wave', wave, 'Wave', 'Paiement mobile sécurisé')}
              <label className={`${styles.option} ${styles.indisponible}`}>
                <input type="radio" name="moyen" disabled />
                <img src={carte} alt="" />
                <span>
                  <b>Carte bancaire</b>
                  Visa ou Mastercard · bientôt disponible
                </span>
              </label>
              {option('remise', remise, nomsRemise[l.mode], 'Espèces ou mobile money à la remise')}
            </div>
          </Carte>

          {!transmise(choix === 'remise' ? 'remise' : 'Wave') && <NoteDemo />}

          <Carte className={styles.reception}>
            <PastilleIcone icone={l.mode === 'retrait' ? Store : Truck} taille={44} />
            <p>
              <b>
                {libelles[l.mode].nom} · {libelles[l.mode].frais}
              </b>
              {l.nom} · {lieuDe(l)} · {l.creneau.replace(' · ', ' ')}
            </p>
            <Link to="/client/commande/livraison">Modifier</Link>
          </Carte>

          <div>
            <Case
              id="accord"
              checked={accord}
              aria-invalid={erreurAccord}
              onChange={(e) => {
                setAccord(e.target.checked)
                setErreurAccord(false)
              }}
            >
              J’ai lu et j’accepte les <Link to="/client/conditions">conditions générales de vente</Link> et la{' '}
              <Link to="/client/confidentialite">politique de confidentialité</Link>.
            </Case>
            {erreurAccord && (
              <p role="alert" className={styles.erreur}>
                Acceptez les conditions pour continuer.
              </p>
            )}
          </div>
          {echec && (
            <Encart ton="erreur" rond={false} role="alert">
              {echec}
            </Encart>
          )}

          <div className={styles.suite}>
            <Bouton variante="contour" taille="large" to="/client/commande/livraison">
              Retour à la livraison
            </Bouton>
            <Bouton type="submit" taille="large" chargement={envoi}>
              {envoi ? 'Envoi en cours…' : choix === 'remise' ? `Confirmer la commande · ${total}` : `Confirmer et payer ${total}`}
              <ArrowRight size={16} aria-hidden="true" />
            </Bouton>
          </div>
        </div>
        <div className={styles.cote}>
          <Recapitulatif articles={articles} mode={l.mode} remise={codePromo && { code: codePromo.code, montant: reduction }} />
          <ChampCode cible="boutique" telephone={l.telephone} applique={codePromo} onChange={appliquerCodePanier} />
        </div>
      </form>
    </Page>
  )
}
