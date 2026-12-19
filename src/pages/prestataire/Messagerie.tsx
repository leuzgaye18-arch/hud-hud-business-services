import { Send, ShieldCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ } from '../../components/ui'
import { envoyerMessage } from '../../donnees/console'
import { EnTeteProfil, MOI, useMoi } from './moi'

const charte = [
  'Aucune messagerie directe avec le client final.',
  'Aucun accès au numéro personnel du client sans autorisation du Super Administrateur.',
  'Aucune modification unilatérale des tarifs communiqués.',
  'Aucun engagement financier non validé par la coordination.',
]

/** Figma : « Prestataire Messagerie » (1325:171452). */
export function Messagerie() {
  const { messages } = useMoi()
  const notifier = useNotifier()
  const [params] = useSearchParams()
  const [erreur, setErreur] = useState('')

  function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formulaire = e.currentTarget
    const champs = new FormData(formulaire)
    const texte = String(champs.get('texte')).trim()
    if (!texte) return setErreur('Écrivez votre message.')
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
              Envoyer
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
