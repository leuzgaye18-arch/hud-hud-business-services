import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import orange from '../../assets/paiement/orange.webp'
import wave from '../../assets/paiement/wave.webp'
import { Bouton } from '../../components/Bouton'
import { Carte, Champ, Chronologie, Encart, EnTetePage, EtapesCommande, Lignes, Page } from '../../components/ui'
import { dateHeure, fcfa } from '../../donnees/format'
import { articlesDuPanier, passerCommande, remisePanier, totalCommandeClient, totalDe, useMagasin, type Commande } from '../../donnees/magasin'
import { ErreurEnvoi } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import styles from './commande.module.css'
import { enregistrerCommande, transmise } from './enregistrer'
import { NoteDemo } from './NoteDemo'
import { Recapitulatif } from './Recapitulatif'

const moyens = {
  orange: { nom: 'Orange Money', logo: orange, prefixe: 'OM' },
  wave: { nom: 'Wave', logo: wave, prefixe: 'WV' },
} as const

type Etape = 'saisie' | 'attente' | 'echec'

/** Figma : section « 05 · Paiement et reçu », Orange Money et Wave (attente, confirmé, échoué). */
export function PaiementMobile() {
  const { moyen = '' } = useParams()
  const { state } = useLocation()
  const naviguer = useNavigate()
  const { panier, livraison: l, codePromo } = useMagasin()
  const [etape, setEtape] = useState<Etape>(moyen === 'wave' ? 'saisie' : 'attente')
  const [numero, setNumero] = useState<string>(state?.numero ?? l.telephone)
  const [erreur, setErreur] = useState('')
  const [depuis, setDepuis] = useState(() => new Date().toISOString())
  const [envoi, setEnvoi] = useState(false)
  const [payee, setPayee] = useState<Commande>()
  const [reference] = useState(
    () => `${new Date().toISOString().slice(0, 10).replaceAll('-', '')}-${Math.floor(1000 + Math.random() * 9000)}`,
  )

  if (moyen !== 'orange' && moyen !== 'wave') return <Navigate to="/client/commande/paiement" replace />
  if (!payee && !envoi && !panier.length) return <Navigate to="/client/panier" replace />

  const { nom, logo, prefixe } = moyens[moyen]
  const ref = `${prefixe}-${reference}`
  const articles = payee?.articles ?? articlesDuPanier(panier)
  const mode = (payee?.livraison ?? l).mode
  const remise = payee ? payee.remise : codePromo && { code: codePromo.code, montant: remisePanier(articles, codePromo) }
  const total = fcfa(payee ? totalCommandeClient(payee) : totalDe(articles, mode, remise?.montant))

  async function payerALaRemise() {
    setEnvoi(true)
    setErreur('')
    try {
      const { numero: n } = await enregistrerCommande('remise', l, panier, undefined, codePromo)
      naviguer(`/client/commande/confirmation/${n}`, { replace: true })
    } catch (e) {
      setEnvoi(false)
      setErreur(e instanceof ErreurEnvoi ? e.message : 'La commande n’a pas pu être envoyée. Vérifiez votre connexion et réessayez.')
    }
  }

  const envoyer = () => {
    const lu = lireNumero(numero)
    if ('erreur' in lu) {
      setErreur(lu.erreur)
      document.getElementById('numero-wave')?.focus()
      return
    }
    setNumero(lu.numero)
    setDepuis(new Date().toISOString())
    setEtape('attente')
  }

  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Boutiques', vers: '/client/boutique' }, { libelle: 'Paiement' }]} titre="Paiement">
        {payee ? `Étape 4 sur 4 · Paiement reçu avec ${nom}` : `Étape 3 sur 4 · Paiement sécurisé avec ${nom}`}
      </EnTetePage>
      <EtapesCommande courante={payee ? 4 : 3} />

      <div className={styles.colonnes}>
        <Carte className={styles.mobile}>
          <p className={`${styles.marque} ${moyen === 'wave' ? styles.marqueWave : ''}`}>
            <img src={logo} alt="" />
            {nom}
          </p>
          {!(etape === 'echec' && transmise('remise')) && <NoteDemo />}

          {payee ? (
            <div className={styles.etat} role="status">
              <span className={`${styles.rond} ${styles.rondSucces}`}>✓</span>
              <h2>Paiement confirmé</h2>
              <p>
                Merci {payee.livraison.nom.split(' ')[0]}, nous avons bien reçu {total} via {nom}.
              </p>
              <hr />
              <Lignes
                lignes={[
                  { nom: 'Référence', valeur: ref, code: true },
                  { nom: 'Montant', valeur: total },
                  { nom: 'Date', valeur: dateHeure(payee.date) },
                ]}
              />
              <Encart ton="succes">Votre reçu est disponible.</Encart>
              <div className={styles.boutons}>
                <Bouton taille="large" to={`/client/commandes/${payee.numero}/recu`}>
                  Voir le reçu
                </Bouton>
                <Bouton variante="contour" taille="large" to={`/client/commande/confirmation/${payee.numero}`}>
                  Continuer
                </Bouton>
              </div>
            </div>
          ) : etape === 'saisie' ? (
            <form
              className={styles.saisieWave}
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                envoyer()
              }}
            >
              <h2>Payer avec Wave</h2>
              <Champ
                id="numero-wave"
                label="Numéro Wave"
                type="tel"
                value={numero}
                erreur={erreur}
                onChange={(e) => {
                  setNumero(e.target.value)
                  setErreur('')
                }}
              />
              <Encart>Vous recevrez une demande de paiement dans l’application Wave.</Encart>
              <div className={styles.boutons}>
                <Bouton type="submit" taille="large">
                  Payer {total}
                </Bouton>
                <Bouton variante="contour" taille="large" to="/client/commande/paiement">
                  Changer de moyen de paiement
                </Bouton>
              </div>
            </form>
          ) : etape === 'attente' ? (
            <div className={styles.etat} role="status">
              <span className={`${styles.rond} ${moyen === 'wave' ? styles.rondWave : ''}`}>…</span>
              <h2>En attente de votre validation</h2>
              <p>
                {moyen === 'wave'
                  ? `Ouvrez l’application Wave, scannez le code ou validez la demande reçue pour ${total}.`
                  : `Composez #144# ou ouvrez l’application Orange Money pour valider le paiement de ${total}.`}
              </p>
              {moyen === 'wave' && (
                <div className={styles.qr}>
                  <QRCodeSVG value="Hud Hud : code de démonstration, aucun paiement." size={116} fgColor="#0b2545" title="Code QR de démonstration" />
                </div>
              )}
              <Chronologie
                jalons={[
                  { titre: 'Demande envoyée', texte: `Sur le ${numero}`, date: dateHeure(depuis), etat: 'fait' },
                  { titre: 'Validation sur votre téléphone', texte: 'Saisissez votre code secret', etat: 'cours' },
                  { titre: 'Paiement confirmé', etat: 'attente' },
                ]}
              />
              <hr />
              <Lignes
                lignes={[
                  { nom: 'Montant', valeur: total },
                  { nom: 'Référence', valeur: ref, code: true },
                ]}
              />
              <Encart ton="attente">Cette demande expire dans 10 minutes.</Encart>
              <div className={styles.boutons}>
                <Bouton taille="large" onClick={() => setPayee(passerCommande(nom, ref))}>
                  J’ai validé le paiement
                </Bouton>
                <Bouton variante="contour" taille="large" to="/client/commande/paiement">
                  Annuler
                </Bouton>
                <Bouton variante="contour" taille="large" onClick={() => setEtape('echec')}>
                  Le paiement n’a pas abouti
                </Bouton>
              </div>
            </div>
          ) : (
            <div className={styles.etat} role="alert">
              <span className={`${styles.rond} ${styles.rondErreur}`}>!</span>
              <h2>Paiement non abouti</h2>
              <p>Le paiement n’a pas pu être validé. Aucun montant n’a été débité.</p>
              <hr />
              <Lignes
                lignes={[
                  { nom: 'Référence', valeur: ref, code: true },
                  { nom: 'Montant', valeur: total },
                ]}
              />
              <Encart ton="erreur">Vérifiez votre solde ou votre code secret, puis réessayez.</Encart>
              <div className={styles.boutons}>
                <Bouton taille="large" onClick={envoyer}>
                  Réessayer
                </Bouton>
                <Bouton variante="contour" taille="large" to="/client/commande/paiement">
                  Choisir un autre moyen
                </Bouton>
                <Bouton
                  variante="contour"
                  taille="large"
                  chargement={envoi}
                  onClick={payerALaRemise}
                >
                  {mode === 'retrait' ? 'Payer en boutique' : 'Payer à la livraison'}
                </Bouton>
                {erreur && (
                  <p role="alert" className={styles.erreur}>
                    {erreur}
                  </p>
                )}
              </div>
            </div>
          )}
        </Carte>
        <Recapitulatif articles={articles} mode={mode} compact remise={remise} />
      </div>
    </Page>
  )
}
