import { ArrowRight, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, EnTetePage, Page, PastilleIcone, Zone } from '../../components/ui'
import { contact, lienWhatsapp } from '../../mise-en-page/contact'
import styles from './informations.module.css'

const questions = [
  [
    'Comment passer une commande ?',
    'Ajoutez vos produits au panier, choisissez la livraison ou le retrait, puis réglez en ligne ou à la remise. Vous pouvez aussi commander par WhatsApp.',
  ],
  [
    'Quels sont les délais de livraison ?',
    'À Dakar et en banlieue, le délai indicatif est de 24 h à 48 h, pour 2 500 FCFA. Le retrait en boutique est gratuit, sous 24 h.',
  ],
  [
    'Quels moyens de paiement acceptez-vous ?',
    'Orange Money, Wave, ou le paiement à la livraison ou en boutique. La carte bancaire sera bientôt disponible.',
  ],
  [
    'Quelle garantie sur le matériel ?',
    'Le matériel reconditionné est garanti 6 mois par Hud Hud, le matériel neuf 12 mois par le constructeur. La garantie est remise par écrit avec la facture.',
  ],
  ['Comment suivre ma commande ?', 'Ouvrez Mon Espace, puis Mes commandes : chaque commande affiche son avancement et sa facture.'],
  [
    'Puis-je demander un devis ?',
    'Oui. Choisissez votre appareil, ajoutez sa photo et laissez votre numéro : vous recevez une estimation et un code de suivi.',
  ],
]

const contacts: [typeof MapPin, string, ReactNode][] = [
  [MapPin, 'Adresse', contact.adresse],
  [Phone, 'Téléphone', <a href={contact.telephoneLien}>{contact.telephone}</a>],
  [
    MessageCircle,
    'WhatsApp',
    <a href={contact.whatsappLien} target="_blank" rel="noreferrer">
      {contact.whatsapp}
    </a>,
  ],
  [Mail, 'E-mail', <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>],
  [Clock, 'Horaires', 'Lundi – samedi · 9 h – 22 h\nDimanche : fermé, demandes recueillies'],
]

/** Figma : « Client FAQ et contact » (1325:170320). */
export function Aide() {
  const notifier = useNotifier()
  const [erreur, setErreur] = useState('')

  function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const lire = (c: string) => String(champs.get(c)).trim()
    if (lire('message').length < 5) {
      setErreur('Écrivez votre message en quelques mots.')
      return
    }
    window.open(
      lienWhatsapp([`Bonjour Hud Hud, ${lire('message')}`, [lire('nom'), lire('telephone')].filter(Boolean).join(' · ')].join('\n')),
      '_blank',
      'noreferrer',
    )
    notifier('Message préparé', 'Envoyez-le depuis WhatsApp pour le transmettre à Hud Hud.', 'info')
  }

  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Aide' }, { libelle: 'FAQ et contact' }]} titre="FAQ et contact">
        Les réponses aux questions fréquentes, et un moyen simple de nous joindre.
      </EnTetePage>
      <div className={styles.aide}>
        <div className={styles.pile}>
          <Carte className={styles.faq}>
            {questions.map(([question, reponse], i) => (
              <details key={question} name="faq" open={i === 0}>
                <summary>{question}</summary>
                <p>{reponse}</p>
              </details>
            ))}
          </Carte>
          <Carte titre="Écrivez-nous" grandTitre>
            <form className={styles.formulaire} onSubmit={envoyer} onChange={() => setErreur('')} noValidate>
              <Champ label="Nom complet" name="nom" autoComplete="name" placeholder="Awa Mbaye" />
              <Champ label="Téléphone (WhatsApp)" name="telephone" type="tel" autoComplete="tel" placeholder="+221 77 410 33 90" />
              <Zone large label="Message" name="message" placeholder="Comment pouvons-nous vous aider ?" erreur={erreur} />
              <Bouton type="submit" taille="large">
                Envoyer le message
                <ArrowRight size={16} aria-hidden="true" />
              </Bouton>
            </form>
          </Carte>
        </div>
        <Carte titre="Nous contacter" grandTitre>
          <dl className={styles.contacts}>
            {contacts.map(([icone, nom, valeur]) => (
              <div key={nom}>
                <PastilleIcone icone={icone} />
                <dt>{nom}</dt>
                <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
          <BoutonExterne href={contact.whatsappLien}>
            <MessageCircle size={16} aria-hidden="true" />
            Écrire sur WhatsApp
          </BoutonExterne>
        </Carte>
      </div>
    </Page>
  )
}
