import { Mail, MessageCircle, Phone, Search, ShieldCheck, Wrench } from 'lucide-react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Carte, EnTetePage, Page, PastilleIcone } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import styles from './informations.module.css'

const questions = [
  [
    'Comment obtenir une estimation avant déplacement ?',
    'Passez par le parcours Demander un devis : en 3 étapes rapides vous recevez une fourchette claire en FCFA et un code de suivi.',
  ],
  [
    'Comment suivre ma réparation ou installation ?',
    'Rendez-vous dans la rubrique Suivi et saisissez votre code HH-2026-0000 (ou scannez le QR code de votre reçu).',
  ],
  [
    'Quels moyens de paiement acceptez-vous ?',
    'Orange Money, Wave et paiement à la remise (espèces ou mobile money). Le règlement par carte bancaire arrive prochainement.',
  ],
  [
    'Quelle est la durée de garantie ?',
    '3 mois sur les réparations, 6 mois sur le matériel reconditionné et les réseaux, 12 mois sur le matériel neuf et les installations caméras/domotique.',
  ],
]

/** Centre d'aide et contact rapide. */
export function Aide() {
  return (
    <Page serre>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Aide & contact' },
        ]}
        titre="Comment pouvons-nous vous aider ?"
      >
        Consultez les réponses rapides ou contactez directement notre coordination à Dakar.
      </EnTetePage>

      <div className={styles.canaux}>
        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={MessageCircle} ton="succes" taille={40} />
            <div>
              <h3>WhatsApp 7 j/7</h3>
              <p>Réponse rapide pour les devis, créneaux et urgences.</p>
              <a href={contact.whatsappLien} target="_blank" rel="noreferrer">
                {contact.whatsapp}
              </a>
            </div>
          </div>
        </Carte>
        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={Phone} ton="orange" taille={40} />
            <div>
              <h3>Ligne directe</h3>
              <p>Lundi au samedi, de 9 h à 19 h.</p>
              <a href={contact.telephoneLien}>{contact.telephone}</a>
            </div>
          </div>
        </Carte>
        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={Mail} ton="info" taille={40} />
            <div>
              <h3>Courriel</h3>
              <p>Pour les demandes entreprises, factures et contrats.</p>
              <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
            </div>
          </div>
        </Carte>
        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={ShieldCheck} ton="succes" taille={40} />
            <div>
              <h3>Garantie & réclamations</h3>
              <p>Déclarez un souci ou vérifiez votre couverture.</p>
              <Bouton variante="contour" taille="petit" to="/client/reclamations">
                Ouvrir le formulaire
              </Bouton>
            </div>
          </div>
        </Carte>
      </div>

      <Carte titre="Questions fréquentes">
        <div className={styles.faq}>
          {questions.map(([q, r]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p>{r}</p>
            </details>
          ))}
        </div>
      </Carte>

      <div className={styles.actions}>
        <Bouton variante="primaire" taille="large" to="/client/devis">
          <Wrench size={16} aria-hidden="true" />
          Demander un devis
        </Bouton>
        <Bouton variante="marine" taille="large" to="/client/suivi">
          <Search size={16} aria-hidden="true" />
          Suivre un dossier
        </Bouton>
        <BoutonExterne href={contact.whatsappLien}>
          <MessageCircle size={16} aria-hidden="true" />
          Écrire sur WhatsApp
        </BoutonExterne>
      </div>
    </Page>
  )
}
