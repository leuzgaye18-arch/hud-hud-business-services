import { ArrowLeft, ArrowRight, Check, ShoppingCart, Smartphone, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import carteImg from '../../assets/paiement/carte.webp'
import orangeImg from '../../assets/paiement/orange.webp'
import remiseImg from '../../assets/paiement/remise.webp'
import waveImg from '../../assets/paiement/wave.webp'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Case, Champ, Encart, EnTetePage, EtapesCommande, EtatVide, Page } from '../../components/ui'
import { fcfa } from '../../donnees/format'
import {
  articlesDuPanier,
  libelles,
  lieuDe,
  passerCommande,
  totalDe,
  useMagasin,
  type Moyen,
} from '../../donnees/magasin'
import { lireNumero } from '../devis/telephone'
import { creerCommandeServeur, ErreurEnvoi, serveurActif } from '../../serveur'
import styles from './commande.module.css'
import { Recapitulatif } from './Recapitulatif'

type Phase = 'choix' | 'attente' | 'erreur' | 'succes'

function genererReference(prefixe: 'OM' | 'WV'): string {
  const maintenant = new Date()
  const date = [
    maintenant.getFullYear(),
    String(maintenant.getMonth() + 1).padStart(2, '0'),
    String(maintenant.getDate()).padStart(2, '0'),
  ].join('')
  const code = String(Math.floor(1000 + Math.random() * 9000))
  return `${prefixe}-${date}-${code}`
}

/** Étape 3/4 du tunnel de commande : Paiement (Orange Money, Wave ou à la remise). */
export function Paiement() {
  const { panier, livraison } = useMagasin()
  const naviguer = useNavigate()
  const notifier = useNotifier()
  const articles = articlesDuPanier(panier)
  const total = totalDe(articles, livraison.mode)

  const [moyen, setMoyen] = useState<Moyen>('Orange Money')
  const [numeroOrange, setNumeroOrange] = useState(livraison.telephone)
  const [erreurNumero, setErreurNumero] = useState<string | undefined>()
  const [accepte, setAccepte] = useState(false)
  const [erreurConditions, setErreurConditions] = useState<string | undefined>()
  const [phase, setPhase] = useState<Phase>('choix')
  const [reference, setReference] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const [erreurServeur, setErreurServeur] = useState<string | undefined>()

  const retrait = livraison.mode === 'retrait'

  function soumettre(e: FormEvent) {
    e.preventDefault()
    if (!accepte) {
      setErreurConditions('Acceptez les conditions générales de vente pour continuer.')
      return
    }
    setErreurConditions(undefined)

    if (moyen === 'Orange Money') {
      const res = lireNumero(numeroOrange)
      if ('erreur' in res) {
        setErreurNumero(res.erreur)
        return
      }
      setErreurNumero(undefined)
      setNumeroOrange(res.numero)
      setReference(genererReference('OM'))
      setPhase('attente')
      return
    }

    if (moyen === 'Wave') {
      setReference(genererReference('WV'))
      setPhase('attente')
      return
    }

    void finaliser(moyen)
  }

  async function finaliser(modePaiement: Moyen, ref?: string) {
    if (envoi) return
    setErreurServeur(undefined)

    if (!serveurActif) {
      const cmd = passerCommande(modePaiement, ref)
      notifier('Commande enregistrée', cmd.numero)
      naviguer(`/client/commande/confirmation/${cmd.numero}`, { replace: true })
      return
    }

    setEnvoi(true)
    try {
      const res = await creerCommandeServeur(livraison, modePaiement, panier)
      const cmd = passerCommande(modePaiement, ref, {
        numero: res.numero,
        facture: res.facture,
        recu: res.recu,
      })
      notifier('Commande enregistrée', cmd.numero)
      naviguer(`/client/commande/confirmation/${cmd.numero}`, { replace: true })
    } catch (err) {
      setErreurServeur(
        err instanceof ErreurEnvoi
          ? err.message
          : 'Enregistrement impossible pour le moment. Vérifiez votre connexion et réessayez.',
      )
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Matériel', vers: '/client/materiel' },
          { libelle: 'Panier', vers: '/client/panier' },
          { libelle: 'Livraison', vers: '/client/commande/livraison' },
          { libelle: 'Paiement' },
        ]}
        titre="Paiement sécurisé"
      >
        Réglez par mobile money ou à la remise du matériel. Mode démonstration tant que les paiements en ligne ne sont pas branchés.
      </EnTetePage>

      <EtapesCommande courante={3} />

      {articles.length === 0 ? (
        <Carte>
          <EtatVide
            icone={ShoppingCart}
            titre="Votre panier est vide"
            action={
              <Bouton variante="primaire" taille="large" to="/client/materiel">
                Parcourir le matériel
              </Bouton>
            }
          >
            Ajoutez au moins un article pour accéder au paiement.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.colonnes}>
          <div className={styles.principal}>
            <Carte className={styles.reception}>
              <p>
                <b>{libelles[livraison.mode].nom}</b>
                {livraison.nom ? `${livraison.nom} · ` : ''}
                {lieuDe(livraison)} · {livraison.creneau}
              </p>
              <Link to="/client/commande/livraison">Modifier</Link>
            </Carte>

            {phase === 'choix' && (
              <form className={styles.principal} onSubmit={soumettre} noValidate>
                <Carte titre="Choisir un moyen de paiement">
                  <div className={styles.options}>
                    <label className={styles.option}>
                      <input
                        type="radio"
                        name="moyen"
                        value="Orange Money"
                        checked={moyen === 'Orange Money'}
                        onChange={() => setMoyen('Orange Money')}
                      />
                      <img src={orangeImg} alt="" />
                      <span>
                        <b>Orange Money</b>
                        Validation rapide via votre numéro Orange Money (#144#).
                      </span>
                    </label>

                    {moyen === 'Orange Money' && (
                      <div className={styles.numeroOrange}>
                        <Champ
                          label="Numéro Orange Money"
                          placeholder="+221 77 410 33 90"
                          type="tel"
                          autoComplete="tel"
                          value={numeroOrange}
                          erreur={erreurNumero}
                          onChange={(e) => {
                            setNumeroOrange(e.target.value)
                            setErreurNumero(undefined)
                          }}
                        />
                        <p>Vous confirmerez la demande de paiement depuis votre téléphone.</p>
                      </div>
                    )}

                    <label className={styles.option}>
                      <input
                        type="radio"
                        name="moyen"
                        value="Wave"
                        checked={moyen === 'Wave'}
                        onChange={() => setMoyen('Wave')}
                      />
                      <img src={waveImg} alt="" />
                      <span>
                        <b>Wave</b>
                        Scannez le code QR depuis l’application Wave.
                      </span>
                    </label>

                    <label className={styles.option}>
                      <input
                        type="radio"
                        name="moyen"
                        value="remise"
                        checked={moyen === 'remise'}
                        onChange={() => setMoyen('remise')}
                      />
                      <img src={remiseImg} alt="" />
                      <span>
                        <b>{retrait ? 'Paiement en boutique' : 'Paiement à la livraison'}</b>
                        Espèces ou mobile money lors de la remise du matériel.
                      </span>
                    </label>

                    <div className={`${styles.option} ${styles.indisponible}`} aria-disabled="true">
                      <input type="radio" name="moyen" value="carte" disabled />
                      <img src={carteImg} alt="" />
                      <span>
                        <b>Carte bancaire (bientôt disponible)</b>
                        Visa et Mastercard seront activés prochainement.
                      </span>
                    </div>
                  </div>
                </Carte>

                <Carte>
                  <Case
                    checked={accepte}
                    onChange={(e) => {
                      setAccepte(e.target.checked)
                      setErreurConditions(undefined)
                    }}
                  >
                    J’accepte les <Link to="/client/confidentialite">conditions générales</Link> et la{' '}
                    <Link to="/client/garantie">garantie écrite Hud Hud</Link>.
                  </Case>
                  {erreurConditions && (
                    <p role="alert" className={styles.erreur}>
                      {erreurConditions}
                    </p>
                  )}
                </Carte>

                {erreurServeur && <Encart ton="erreur" role="alert">{erreurServeur}</Encart>}

                <div className={styles.suite}>
                  <Link to="/client/commande/livraison" className={styles.retour}>
                    <ArrowLeft size={16} aria-hidden="true" />
                    Retour à la livraison
                  </Link>
                  <Bouton type="submit" taille="large" disabled={envoi}>
                    {envoi
                      ? 'Enregistrement…'
                      : moyen === 'remise'
                        ? 'Confirmer la commande'
                        : `Payer ${fcfa(total)}`}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Bouton>
                </div>
              </form>
            )}

            {phase === 'attente' && (
              <Carte className={styles.etat}>
                <div className={`${styles.marque} ${moyen === 'Wave' ? styles.marqueWave : ''}`}>
                  <img src={moyen === 'Wave' ? waveImg : orangeImg} alt={moyen} />
                  <span>{moyen} · {fcfa(total)}</span>
                </div>

                <div className={`${styles.rond} ${moyen === 'Wave' ? styles.rondWave : ''}`} aria-hidden="true">
                  <Smartphone size={28} />
                </div>

                <h2>{moyen === 'Wave' ? 'Scannez avec Wave' : 'Validation sur votre téléphone'}</h2>
                <p>
                  {moyen === 'Wave'
                    ? 'Ouvrez l’application Wave et scannez ce code de démonstration pour simuler la confirmation.'
                    : `Une demande de débit de ${fcfa(total)} a été simulée vers le ${numeroOrange}.`}
                </p>

                {moyen === 'Wave' && (
                  <div className={styles.qr}>
                    <QRCodeSVG
                      value={`hudhud-demo-wave:${reference}:${total}`}
                      size={168}
                      fgColor="#0b2545"
                      title={`Code QR Wave de démonstration ${reference}`}
                    />
                  </div>
                )}

                <Encart ton="attente">
                  Mode démonstration : aucun débit réel n’est effectué. Référence simulée : <b>{reference}</b>.
                </Encart>

                <div className={styles.boutons}>
                  <Bouton taille="large" onClick={() => setPhase('succes')}>
                    <Check size={16} aria-hidden="true" />
                    Simuler un paiement réussi
                  </Bouton>
                  <Bouton variante="contour" taille="large" onClick={() => setPhase('erreur')}>
                    Simuler un refus
                  </Bouton>
                  <Bouton variante="contour" taille="large" onClick={() => setPhase('choix')}>
                    Changer de moyen
                  </Bouton>
                </div>
              </Carte>
            )}

            {phase === 'erreur' && (
              <Carte className={styles.etat}>
                <div className={`${styles.rond} ${styles.rondErreur}`} aria-hidden="true">
                  <X size={28} />
                </div>
                <h2>Paiement non confirmé</h2>
                <p>La transaction simulée a été refusée ou expirée. Aucun montant n’a été prélevé.</p>
                <div className={styles.boutons}>
                  <Bouton taille="large" onClick={() => setPhase('attente')}>
                    Réessayer
                  </Bouton>
                  <Bouton variante="contour" taille="large" onClick={() => setPhase('choix')}>
                    Choisir un autre moyen
                  </Bouton>
                </div>
              </Carte>
            )}

            {phase === 'succes' && (
              <Carte className={styles.etat}>
                <div className={`${styles.rond} ${styles.rondSucces}`} aria-hidden="true">
                  <Check size={28} />
                </div>
                <h2>Paiement simulé validé</h2>
                <p>
                  Référence : <b>{reference}</b> · Montant : <b>{fcfa(total)}</b>
                </p>
                {erreurServeur && <Encart ton="erreur" role="alert">{erreurServeur}</Encart>}
                <div className={styles.boutons}>
                  <Bouton taille="large" disabled={envoi} onClick={() => void finaliser(moyen, reference)}>
                    {envoi ? 'Enregistrement…' : 'Voir la confirmation de commande'}
                    <ArrowRight size={16} aria-hidden="true" />
                  </Bouton>
                </div>
              </Carte>
            )}
          </div>

          <Recapitulatif articles={articles} mode={livraison.mode} />
        </div>
      )}
    </Page>
  )
}
