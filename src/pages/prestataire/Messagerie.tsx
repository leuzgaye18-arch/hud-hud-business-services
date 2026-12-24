import { Send, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { FilMessages, PageConsole, type Bulle } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart } from '../../components/ui'
import { envoyerMessage } from '../../donnees/console'
import { heureMessage, useFilPrestataire } from '../../donnees/messagerie'
import { contact } from '../../mise-en-page/contact'
import { EnTeteProfil, MOI, useMoi } from './moi'

const charte = [
  'Aucune messagerie directe avec le client final.',
  'Aucun accès au numéro personnel du client sans autorisation du Super Administrateur.',
  'Aucune modification unilatérale des tarifs communiqués.',
  'Aucun engagement financier non validé par la coordination.',
]

/** Figma : « Prestataire Messagerie » (1325:171452). */
export function Messagerie() {
  const { messages, reel } = useMoi()
  const notifier = useNotifier()
  const [params] = useSearchParams()
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const fil = useFilPrestataire(Boolean(reel))

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulaire = e.currentTarget
    const champs = new FormData(formulaire)
    const texte = String(champs.get('texte')).trim()
    if (!texte) return setErreur('Écrivez votre message.')
    const code = String(champs.get('code')).trim().toUpperCase()
    const vider = () => ((formulaire.elements.namedItem('texte') as HTMLInputElement).value = '')
    if (reel) {
      setEnvoi(true)
      const probleme = await fil.envoyer(texte, code)
      setEnvoi(false)
      if (probleme) return setErreur(probleme)
      vider()
      return
    }
    envoyerMessage({ prestataire: MOI, de: 'prestataire', code: code || undefined, texte })
    vider()
    notifier('Message envoyé', 'Votre message a bien été transmis.')
  }

  const bulles: Bulle[] = reel
    ? fil.messages.map((m) => ({
        cle: m.id,
        moi: m.de === 'prestataire',
        qui: m.de === 'prestataire' ? 'Vous' : 'Coordination Hud Hud',
        code: m.code,
        quand: heureMessage(m.cree_le),
        texte: m.texte,
      }))
    : messages
        .filter((m) => m.prestataire === MOI)
        .map((m, i) => ({
          cle: i,
          moi: m.de === 'prestataire',
          qui: m.de === 'prestataire' ? 'Vous' : 'Coordination Hud Hud',
          code: m.code,
          texte: m.texte,
        }))

  return (
    <PageConsole>
      <EnTeteProfil page="Messagerie" />
      <div className={styles.principal}>
        <Carte>
          <div>
            <h2 className={styles.h3}>Messagerie interne · Coordination Administration</h2>
            <p className={styles.moyen}>Canal officiel exclusif entre votre profil et la coordination Hud Hud.</p>
          </div>
          {reel && fil.etat === 'erreur' && (
            <Encart ton="erreur" rond={false}>
              Messages indisponibles pour le moment. Vérifiez votre connexion ; en cas d’urgence, appelez la coordination
              au {contact.whatsapp}.
            </Encart>
          )}
          {reel && fil.etat === 'chargement' ? (
            <p className={styles.moyen}>Chargement des messages…</p>
          ) : (
            <FilMessages bulles={bulles} vide="Aucun message pour le moment. Écrivez à la coordination ci-dessous." />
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
              maxLength={2000}
              erreur={erreur}
              placeholder="Écrire au Super Administrateur Hud Hud..."
            />
            <Bouton type="submit" taille="large" disabled={envoi}>
              <Send size={16} aria-hidden="true" />
              {envoi ? 'Envoi…' : 'Envoyer'}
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
