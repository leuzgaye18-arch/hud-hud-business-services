import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { Carte, EnTetePage, Page, PastilleIcone } from '../../components/ui'
import { contact } from '../../mise-en-page/contact'
import { zones } from '../../mise-en-page/zones'
import styles from './informations.module.css'

/** Coordonnées atelier et zones desservies à Dakar et banlieue. */
export function Zones() {
  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Coordonnées et zones desservies' },
        ]}
        titre="Nos coordonnées et zones d’intervention"
      >
        Atelier principal à Pikine-Icotaf Texaco et interventions planifiées sur Dakar, Pikine, Guédiawaye et Rufisque.
      </EnTetePage>

      <div className={styles.canaux}>
        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={MapPin} ton="orange" taille={40} />
            <div>
              <h3>Atelier & retrait</h3>
              <p>{contact.adresse}</p>
            </div>
          </div>
          <div className={styles.canal}>
            <PastilleIcone icone={Clock} ton="info" taille={40} />
            <div>
              <h3>Horaires</h3>
              <p>Lundi – Samedi : 9 h 00 – 19 h 00 · Assistance WhatsApp 7 j/7</p>
            </div>
          </div>
        </Carte>

        <Carte>
          <div className={styles.canal}>
            <PastilleIcone icone={Phone} ton="orange" taille={40} />
            <div>
              <h3>Téléphone</h3>
              <a href={contact.telephoneLien}>{contact.telephone}</a>
            </div>
          </div>
          <div className={styles.canal}>
            <PastilleIcone icone={MessageCircle} ton="succes" taille={40} />
            <div>
              <h3>WhatsApp</h3>
              <a href={contact.whatsappLien} target="_blank" rel="noreferrer">
                {contact.whatsapp}
              </a>
            </div>
          </div>
          <div className={styles.canal}>
            <PastilleIcone icone={Mail} ton="info" taille={40} />
            <div>
              <h3>Courriel</h3>
              <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
            </div>
          </div>
        </Carte>
      </div>

      <Carte titre={`Zones desservies (${zones.length} secteurs)`}>
        <div className={styles.zones}>
          {zones.map((z) => (
            <div key={z} className={styles.zone}>
              <PastilleIcone icone={MapPin} ton="orange" taille={32} />
              <span>{z}</span>
            </div>
          ))}
        </div>
        <div className={styles.actions}>
          <Bouton variante="primaire" taille="large" to="/client/devis">
            Demander un devis dans ma zone
          </Bouton>
          <BoutonExterne href={contact.whatsappLien}>
            <MessageCircle size={16} aria-hidden="true" />
            Vérifier un créneau sur WhatsApp
          </BoutonExterne>
        </div>
      </Carte>
    </Page>
  )
}
