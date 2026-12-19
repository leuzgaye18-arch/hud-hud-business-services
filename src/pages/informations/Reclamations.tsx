import { CheckCircle2, MessageCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart, EnTetePage, Liste, Page, Zone } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import styles from './informations.module.css'

/** Formulaire de réclamation et d'assistance après-vente. */
export function Reclamations() {
  const notifier = useNotifier()
  const [objet, setObjet] = useState('Suivi de dossier')
  const [reference, setReference] = useState('')
  const [telephone, setTelephone] = useState('')
  const [message, setMessage] = useState('')
  const [envoye, setEnvoye] = useState(false)
  const [erreur, setErreur] = useState<string | undefined>()

  function soumettre(e: FormEvent) {
    e.preventDefault()
    if (message.trim().length < 10) {
      setErreur('Décrivez brièvement votre demande (au moins 10 caractères).')
      return
    }
    setErreur(undefined)
    const texte = `Bonjour Hud Hud, réclamation/assistance : ${objet}${reference ? ` (réf. ${reference})` : ''}. Téléphone : ${telephone || 'non précisé'}. Message : ${message.trim()}`
    window.open(`${contact.whatsappLien}?text=${encodeURIComponent(texte)}`, '_blank', 'noreferrer')
    setEnvoye(true)
    notifier('Message préparé sur WhatsApp', objet)
  }

  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Réclamations et assistance' },
        ]}
        titre="Réclamations et assistance"
      >
        Un retard, une question sur une facture ou une activation de garantie ? Notre coordination vous répond rapidement.
      </EnTetePage>

      <div className={styles.grille}>
        <Carte titre="Signaler un problème">
          {envoye ? (
            <div className={styles.bloc}>
              <Encart ton="succes">
                <CheckCircle2 size={16} aria-hidden="true" /> Votre message a été préparé dans WhatsApp. Notre équipe
                vous répondra sous 4 h ouvrées.
              </Encart>
              <Bouton variante="contour" taille="large" onClick={() => { setEnvoye(false); setMessage('') }}>
                Envoyer une autre demande
              </Bouton>
            </div>
          ) : (
            <form className={styles.formulaire} onSubmit={soumettre} noValidate>
              <Liste label="Sujet" value={objet} onChange={(e) => setObjet(e.target.value)}>
                <option value="Suivi de dossier">Suivi de dossier</option>
                <option value="Activation de garantie">Activation de garantie</option>
                <option value="Commande matériel / livraison">Commande matériel / livraison</option>
                <option value="Facture ou paiement">Facture ou paiement</option>
                <option value="Autre demande">Autre demande</option>
              </Liste>
              <Champ
                label="N° de dossier ou de commande (optionnel)"
                placeholder="Ex. HH-2026-0040 ou HH-CMD-2026-0087"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
              <Champ
                label="Votre téléphone (WhatsApp)"
                placeholder="+221 77 410 33 90"
                type="tel"
                value={telephone}
                onChange={(e) => setTelephone(e.target.value)}
              />
              <Zone
                label="Détail de votre demande"
                placeholder="Expliquez la situation pour que notre équipe puisse agir vite…"
                rows={4}
                value={message}
                erreur={erreur}
                onChange={(e) => {
                  setMessage(e.target.value)
                  setErreur(undefined)
                }}
              />
              <Bouton type="submit" variante="succes" taille="large">
                <MessageCircle size={16} aria-hidden="true" />
                Envoyer via WhatsApp
              </Bouton>
            </form>
          )}
        </Carte>

        <Carte titre="Contacts directs">
          <div className={styles.bloc}>
            <p>
              <strong>Téléphone :</strong>{' '}
              <a href={contact.telephoneLien}>{contact.telephone}</a>
            </p>
            <p>
              <strong>WhatsApp :</strong>{' '}
              <a href={contact.whatsappLien} target="_blank" rel="noreferrer">
                {contact.whatsapp}
              </a>
            </p>
            <p>
              <strong>Courriel :</strong>{' '}
              <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
            </p>
            <p>
              <strong>Atelier :</strong> {contact.adresse}
            </p>
          </div>
          <div className={styles.actions}>
            <Bouton variante="contour" taille="large" to="/client/garantie">
              Consulter la garantie écrite
            </Bouton>
            <BoutonExterne href={contact.whatsappLien}>
              <MessageCircle size={16} aria-hidden="true" />
              Ouvrir WhatsApp
            </BoutonExterne>
          </div>
        </Carte>
      </div>
    </Page>
  )
}
