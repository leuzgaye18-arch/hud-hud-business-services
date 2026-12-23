import { Send, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart } from '../../components/ui'
import { envoyerMessage } from '../../donnees/console'
import { contact, lienWhatsapp } from '../../mise-en-page/contact'
import { EnTeteProfil, MOI, useMoi } from './moi'

const charte = [
  'Aucune messagerie directe avec le client final.',
  'Aucun accès au numéro personnel du client sans autorisation du Super Administrateur.',
  'Aucune modification unilatérale des tarifs communiqués.',
  'Aucun engagement financier non validé par la coordination.',
]

/** Figma : « Prestataire Messagerie » (1325:171452). */
export function Messagerie() {
  const { messages, reel, moi } = useMoi()
  const notifier = useNotifier()
  const [params] = useSearchParams()
  const [erreur, setErreur] = useState('')

  function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulaire = e.currentTarget
    const champs = new FormData(formulaire)
    const texte = String(champs.get('texte')).trim()
    if (!texte) return setErreur('Écrivez votre message.')
    const code = String(champs.get('code')).trim().toUpperCase()
    if (reel) {
      // En attendant la messagerie du site : le message part sur le WhatsApp de la coordination.
      window.open(lienWhatsapp(`${moi.nom}, prestataire Hud Hud${code ? ` · ${code}` : ''} :\n${texte}`), '_blank', 'noopener')
      ;(formulaire.elements.namedItem('texte') as HTMLInputElement).value = ''
      return
    }
    envoyerMessage({ prestataire: MOI, de: 'prestataire', code: String(champs.get('code')).trim().toUpperCase() || undefined, texte })
    ;(formulaire.elements.namedItem('texte') as HTMLInputElement).value = ''
    notifier('Message envoyé', 'Votre message a bien été transmis.')
  }

  return (
    <PageConsole>
      <EnTeteProfil page="Messagerie" />
      <div className={styles.principal}>
        <Carte>
          <div>
            <h2 className={styles.h3}>Messagerie interne · Coordination Administration</h2>
            <p className={styles.moyen}>Canal officiel exclusif entre votre profil et la coordination Hud Hud.</p>
          </div>
          {reel && (
            <Encart ton="info" rond={false}>
              Vos messages s’ouvrent dans WhatsApp, adressés à la coordination Hud Hud ({contact.whatsapp}).
            </Encart>
          )}
          {!reel && (
            <div className={styles.fil} aria-live="polite">
              {messages
                .filter((m) => m.prestataire === MOI)
                .map((m, i) => (
                  <div key={i} className={`${styles.bulle} ${m.de === 'prestataire' ? styles.moi : ''}`}>
                    <small>
                      {m.de === 'prestataire' ? 'Vous' : 'Coordination Hud Hud'}
                      {m.code && ` · ${m.code}`}
                    </small>
                    {m.texte}
                  </div>
                ))}
            </div>
          )}
          <form className={styles.envoi} data-code onSubmit={envoyer} onChange={() => setErreur('')} noValidate>
            <Champ
              label="Code mission (facultatif)"
              masquerLabel
              name="code"
              defaultValue={params.get('dossier') ?? ''}
              placeholder="Code HH-2026-0040"
            />
            <Champ
              label="Votre message"
              masquerLabel
              name="texte"
              autoComplete="off"
              erreur={erreur}
              placeholder="Écrire au Super Administrateur Hud Hud..."
            />
            <Bouton type="submit" taille="large">
              <Send size={16} aria-hidden="true" />
              {reel ? 'Envoyer sur WhatsApp' : 'Envoyer'}
            </Bouton>
          </form>
        </Carte>
        <Carte className={styles.colonne}>
          <h2 className={`${styles.fort} ${styles.avecIcone}`}>
            <ShieldCheck size={16} aria-hidden="true" />
            Charte de communication
          </h2>
          {charte.map((regle) => (
            <p key={regle} className={styles.petit}>
              {regle}
            </p>
          ))}
        </Carte>
      </div>
    </PageConsole>
  )
}
