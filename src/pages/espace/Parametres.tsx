import { Bell, Languages, LogOut, MoonStar, MousePointer2, PhoneCall, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, EnTetePage, EtatVide, Interrupteur, Page } from '../../components/ui'
import { enregistrerContactDirect, useMesParametres } from '../../donnees/contactDirect'
import { dateLongue } from '../../donnees/format'
import { connecter, useMagasin } from '../../donnees/magasin'
import { oublierEspace } from '../../donnees/espaceClient'
import { deconnecterCompte } from '../../serveur'
import { useRepereCurseur } from '../../experience/Experience'
import styles from './Organisations.module.css'

/** Figma : « Phase 3 · Paramètres du compte » (bureau 1983:27111, mobile 1983:29298). */
export function ParametresEspace() {
  const { session } = useMagasin()
  const { reel, donnees, erreur, relire } = useMesParametres()
  const notifier = useNotifier()
  const [envoi, setEnvoi] = useState(false)
  const [repere, basculerRepere] = useRepereCurseur()
  if (!session) return <Navigate to="/client/connexion" replace />

  async function changer(accord: boolean) {
    setEnvoi(true)
    try {
      await enregistrerContactDirect(accord)
      await relire()
      notifier(
        accord ? 'Contact direct accepté' : 'Contact direct retiré',
        accord
          ? 'Hud Hud peut maintenant autoriser le technicien de votre dossier à vous appeler.'
          : 'Aucun technicien ne voit plus votre numéro. Hud Hud reste votre seul contact.',
      )
    } catch {
      notifier('Enregistrement impossible', 'Vérifiez votre connexion et réessayez.', 'erreur')
    } finally {
      setEnvoi(false)
    }
  }

  const accord = donnees?.contact_direct ?? false
  return (
    <Page>
      <EnTetePage
        fil={[{ libelle: 'Mon profil', vers: '/client/espace/profil' }, { libelle: 'Paramètres du compte' }]}
        titre="Paramètres du compte"
        actions={
          <Bouton variante="contour" taille="large" to="/client/espace/profil">
            Retour au profil
          </Bouton>
        }
      >
        Langue, notifications et contact avec les techniciens.
      </EnTetePage>

      <div className={styles.colonnes}>
        <Carte grandTitre titre="Contact direct avec un technicien">
          <div className={styles.ligne}>
            <span className={styles.icone} aria-hidden="true">
              <PhoneCall size={18} />
            </span>
            <div className={styles.texte}>
              <b>
                {accord ? 'Accepté' : 'Désactivé'}{' '}
                <Badge ton={accord ? 'succes' : 'neutre'}>{accord ? 'Votre accord est donné' : 'Hud Hud reste votre seul contact'}</Badge>
              </b>
              <span>
                Hud Hud vous demande votre accord pour chaque mission, sur le suivi du dossier. Cochez ici pour l’accepter d’avance : vous pourrez
                toujours refuser pour une mission. Le technicien voit votre numéro pendant son intervention seulement, puis il ne le voit plus.
              </span>
              {accord && donnees?.contact_direct_le && <span>Accord donné le {dateLongue(donnees.contact_direct_le)}.</span>}
            </div>
          </div>
          {!reel ? (
            <EtatVide
              icone={ShieldCheck}
              titre="Connexion Google nécessaire"
              action={
                <Bouton variante="marine" to="/client/connexion">
                  Se connecter
                </Bouton>
              }
            >
              Votre accord est enregistré sur votre compte. Il n’existe pas en compte de démonstration.
            </EtatVide>
          ) : erreur ? (
            <Bouton onClick={() => void relire()}>Réessayer le chargement</Bouton>
          ) : (
            <Interrupteur checked={accord} disabled={!donnees || envoi} onChange={(e) => void changer(e.target.checked)}>
              J’accepte qu’un technicien autorisé par Hud Hud m’appelle ou m’écrive sur WhatsApp pendant son intervention
            </Interrupteur>
          )}
        </Carte>

        <Carte grandTitre titre="Préférences">
          <ul className={styles.liste}>
            <li className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <Languages size={18} />
              </span>
              <div className={styles.texte}>
                <b>Langue</b>
                <span>Français</span>
              </div>
            </li>
            <li className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <MoonStar size={18} />
              </span>
              <div className={styles.texte}>
                <b>Thème</b>
                <span>Clair ou sombre : bouton lune en haut de l’écran.</span>
              </div>
            </li>
            <li className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <Bell size={18} />
              </span>
              <div className={styles.texte}>
                <b>Notifications</b>
                <span>WhatsApp et dans votre espace.</span>
              </div>
            </li>
            <li className={styles.ligne}>
              <span className={styles.icone} aria-hidden="true">
                <MousePointer2 size={18} />
              </span>
              <div className={styles.texte}>
                <b>Repère de souris</b>
                <span>Un contour noir et blanc suit la souris et change de forme sur les liens et les champs. Utile si vous distinguez mal les couleurs. Sur ordinateur seulement.</span>
                <Interrupteur checked={repere} onChange={basculerRepere}>
                  Afficher le repère de souris
                </Interrupteur>
              </div>
            </li>
          </ul>
          <Bouton
            variante="contour"
            taille="large"
            onClick={() => {
              connecter(null)
              oublierEspace()
              void deconnecterCompte()
            }}
          >
            <LogOut size={16} aria-hidden="true" /> Se déconnecter
          </Bouton>
        </Carte>
      </div>
    </Page>
  )
}
