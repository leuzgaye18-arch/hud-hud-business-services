import { MessageCircleQuestion, PhoneCall } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Zone } from '../../components/ui'
import { dateFr } from '../../donnees/dates'
import { repondreContact, repondrePrecision, useAppel, type ContactClient, type Precision } from '../../donnees/suiviMission'
import styles from './EchangesSuivi.module.css'

/**
 * Migration 0045 : ce que Hud Hud demande au client sur son suivi.
 * 1. Une question (précision) : le client répond par écrit.
 * 2. Une demande de contact direct avec le technicien, pour cette mission : il accepte ou refuse.
 * Le code du dossier suffit, comme pour le devis ; aucun numéro n'est montré ici.
 */
export function EchangesSuivi({ code }: { code: string }) {
  return (
    <>
      <Precisions code={code} />
      <ContactMission code={code} />
    </>
  )
}

function Precisions({ code }: { code: string }) {
  const { donnees: liste, relire } = useAppel<Precision[]>('public', 'precisions_dossier', { p_code: code })
  if (!liste || liste.length === 0) return null
  const attente = liste.filter((p) => !p.reponse).length
  return (
    <Carte titre={attente > 0 ? `Hud Hud a besoin d’une précision (${attente})` : 'Vos précisions'}>
      <div className={styles.bloc}>
        {liste.map((p) => (
          <Question key={p.id} code={code} p={p} onRepondu={() => void relire()} />
        ))}
      </div>
    </Carte>
  )
}

function Question({ code, p, onRepondu }: { code: string; p: Precision; onRepondu: () => void }) {
  const notifier = useNotifier()
  const [texte, setTexte] = useState('')
  const [envoi, setEnvoi] = useState(false)
  const envoyer = async () => {
    setEnvoi(true)
    const probleme = await repondrePrecision(code, p.id, texte)
    setEnvoi(false)
    if (probleme) return notifier('Réponse non envoyée', probleme, 'erreur')
    notifier('Réponse envoyée', 'Merci ! L’équipe Hud Hud la voit tout de suite.')
    onRepondu()
  }
  return (
    <div className={styles.question}>
      <p className={styles.titre}>
        <MessageCircleQuestion size={18} aria-hidden="true" />
        {p.question}
      </p>
      <p className={styles.petit}>Demandé le {dateFr(p.pose_le)}</p>
      {p.reponse ? (
        <p>
          <Badge ton="succes">Répondu</Badge> {p.reponse}
        </p>
      ) : (
        <>
          <Zone label="Votre réponse" rows={2} maxLength={1000} value={texte} onChange={(e) => setTexte(e.target.value)} />
          <div>
            <Bouton variante="marine" onClick={() => void envoyer()} disabled={envoi || texte.trim().length === 0}>
              Envoyer ma réponse
            </Bouton>
          </div>
        </>
      )}
    </div>
  )
}

function ContactMission({ code }: { code: string }) {
  const notifier = useNotifier()
  const { donnees: c, relire } = useAppel<ContactClient | null>('public', 'contact_dossier', { p_code: code })
  const [envoi, setEnvoi] = useState(false)
  if (!c || c.etat === 'termine') return null

  const repondre = async (accepte: boolean) => {
    setEnvoi(true)
    const probleme = await repondreContact(code, accepte)
    setEnvoi(false)
    if (probleme) return notifier('Réponse non enregistrée', probleme, 'erreur')
    notifier(
      accepte ? 'Contact accepté' : 'Contact refusé',
      accepte ? 'Le technicien pourra vous appeler pendant cette mission seulement.' : 'Votre numéro reste caché. Hud Hud reste votre contact.',
    )
    void relire()
  }

  const etat = {
    demande: ['Votre réponse est attendue', 'attente'],
    accepte: [c.general ? 'Accepté d’avance dans votre compte' : 'Vous avez accepté', 'succes'],
    refuse: ['Vous avez refusé', 'neutre'],
    expire: ['Demande terminée', 'neutre'],
  } as const
  const [nom, ton] = etat[c.etat]

  return (
    <Carte titre="Contact direct avec votre technicien">
      <div className={styles.bloc}>
        <p className={styles.titre}>
          <PhoneCall size={18} aria-hidden="true" />
          <Badge ton={ton}>{nom}</Badge>
        </p>
        <p>
          Hud Hud propose que le technicien de cette mission puisse vous appeler ou vous écrire sur WhatsApp. Motif : <b>{c.motif}</b>
        </p>
        {c.etat !== 'expire' && c.jusqu && (
          <p className={styles.petit}>
            Au plus tard jusqu’au {dateFr(c.jusqu)}, et seulement pendant l’intervention. Sans votre accord, votre numéro reste caché.
          </p>
        )}
        {c.etat !== 'expire' && (
          <div className={styles.boutons}>
            {c.etat !== 'accepte' && (
              <Bouton variante="marine" onClick={() => void repondre(true)} disabled={envoi}>
                Accepter pour cette mission
              </Bouton>
            )}
            {c.etat !== 'refuse' && (
              <Bouton variante="contour" onClick={() => void repondre(false)} disabled={envoi}>
                Refuser
              </Bouton>
            )}
          </div>
        )}
      </div>
    </Carte>
  )
}
