import { ArrowRight, Check, Clock, MessageCircle, ShieldCheck, Wrench } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import entrepriseImg from '../../assets/abonnements/entreprise.webp'
import essentielImg from '../../assets/abonnements/essentiel.webp'
import sereniteImg from '../../assets/abonnements/serenite.webp'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import {
  Badge,
  Carte,
  Champ,
  EnTetePage,
  Filtres,
  Liste,
  Modale,
  Page,
  PastilleIcone,
} from '../../components/ui'
import { fcfa } from '../../donnees/format'
import { contact } from '../../mise-en-page/contact'
import { zones } from '../../mise-en-page/zones'
import styles from './Abonnements.module.css'

type Rythme = 'mensuel' | 'annuel'

type Formule = {
  id: string
  nom: string
  cible: string
  mensuel: number
  image: string
  populaire?: boolean
  points: string[]
}

const formules: Formule[] = [
  {
    id: 'essentiel',
    nom: 'Essentiel',
    cible: 'Commerces, boutiques et indépendants (1 à 4 postes)',
    mensuel: 45000,
    image: essentielImg,
    points: [
      '1 visite de maintenance préventive par mois',
      'Nettoyage système, mises à jour et antivirus',
      'Assistance prioritaire par WhatsApp (réponse sous 4 h)',
      'Rapport mensuel remis dans votre suivi',
      '10 % de remise sur le matériel en boutique',
    ],
  },
  {
    id: 'serenite',
    nom: 'Sérénité',
    cible: 'Cabinets, pharmacies et TPE (5 à 12 postes)',
    mensuel: 85000,
    image: sereniteImg,
    populaire: true,
    points: [
      '2 visites planifiées par mois sur site',
      'Suivi réseau Wi-Fi, routeur, onduleurs et caméras IP',
      'Sauvegarde automatisée et contrôle des disques',
      'Dépannage prioritaire sous 4 h à Dakar et sa région',
      'Interlocuteur Hud Hud dédié et facture mensuelle conforme',
      '15 % de remise sur les pièces et la boutique',
    ],
  },
  {
    id: 'entreprise',
    nom: 'Entreprise',
    cible: 'PME multi-postes et agences (13 à 30 postes)',
    mensuel: 150000,
    image: entrepriseImg,
    points: [
      'Audit initial complet du parc, du réseau et de la sécurité',
      'Visites hebdomadaires ou bi-mensuelles selon vos horaires',
      'Prêt de poste de secours en cas de panne bloquante',
      'Gestion des sauvegardes locales & cloud sécurisées',
      'Garantie étendue 12 mois sur les installations réalisées',
      'Rapport de disponibilité et comité trimestriel',
    ],
  },
]

const engagements = [
  {
    icone: Clock,
    titre: 'Intervention sous 4 h',
    texte: 'Priorité absolue pour les commerces et équipes abonnées sur Dakar, Pikine, Guédiawaye et Rufisque.',
  },
  {
    icone: ShieldCheck,
    titre: 'Sans frais cachés',
    texte: 'Tarif mensuel fixe en FCFA, facture conforme et devis préalable avant tout remplacement de pièce.',
  },
  {
    icone: Wrench,
    titre: 'Un seul interlocuteur',
    texte: 'Coordination centrale Hud Hud et traçabilité de chaque visite avec compte rendu.',
  },
]

const questions = [
  [
    'Y a-t-il un engagement de durée ?',
    'En formule mensuelle, le contrat est renouvelable chaque mois avec un préavis simple de 15 jours. La formule annuelle offre 2 mois gratuits.',
  ],
  [
    'Le remplacement des pièces est-il inclus ?',
    'La main-d’œuvre préventive, le diagnostic et l’assistance sont inclus. Les pièces éventuelles sont facturées après accord écrit, avec une remise abonné de 10 % à 15 %.',
  ],
  [
    'Couvrez-vous mon quartier ?',
    'Oui, nos équipes interviennent dans les 11 zones couvertes : Plateau, Mermoz, Almadies, Ngor, Ouakam, Yoff, Parcelles Assainies, Liberté 6, Pikine, Guédiawaye et Rufisque.',
  ],
]

/** Offres de maintenance préventive TPE / PME. */
export function Abonnements() {
  const notifier = useNotifier()
  const [rythme, setRythme] = useState<Rythme>('mensuel')
  const [selection, setSelection] = useState<Formule | null>(null)
  const [entreprise, setEntreprise] = useState('')
  const [telephone, setTelephone] = useState('')
  const [zone, setZone] = useState(zones[0])

  const prixAffiche = (f: Formule) => (rythme === 'annuel' ? Math.round((f.mensuel * 10) / 12) : f.mensuel)

  function envoyer(e: FormEvent) {
    e.preventDefault()
    if (!selection) return
    const message = `Bonjour Hud Hud, je souhaite activer un abonnement ${selection.nom} (${rythme}) pour ${entreprise || 'mon entreprise'} à ${zone}. Contact : ${telephone || 'non précisé'}.`
    window.open(`${contact.whatsappLien}?text=${encodeURIComponent(message)}`, '_blank', 'noreferrer')
    notifier('Demande préparée sur WhatsApp', `Formule ${selection.nom} (${rythme})`)
    setSelection(null)
    setEntreprise('')
    setTelephone('')
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Abonnements TPE' },
        ]}
        titre="Maintenance préventive pour TPE & PME"
        actions={
          <Filtres
            label="Rythme de facturation"
            options={[
              { valeur: 'mensuel', libelle: 'Mensuel' },
              { valeur: 'annuel', libelle: 'Annuel (−2 mois)' },
            ]}
            valeur={rythme}
            onChange={setRythme}
          />
        }
      >
        Évitez les pannes bloquantes grâce à des visites planifiées, un suivi clair et un dépannage prioritaire à Dakar.
      </EnTetePage>

      <div className={styles.grille}>
        {formules.map((f) => {
          const prix = prixAffiche(f)
          const totalAnnuel = f.mensuel * 10
          return (
            <article key={f.id} className={`${styles.formule} ${f.populaire ? styles.populaire : ''}`}>
              <div className={styles.visuel}>
                <img src={f.image} alt={`Formule ${f.nom}`} loading="lazy" />
                {f.populaire && (
                  <div className={styles.etiquette}>
                    <Badge ton="orange">Recommandée</Badge>
                  </div>
                )}
              </div>
              <div className={styles.corps}>
                <div>
                  <h2>{f.nom}</h2>
                  <p className={styles.cible}>{f.cible}</p>
                </div>

                <div>
                  <p className={styles.prix}>
                    <strong>{fcfa(prix)}</strong> / mois
                  </p>
                  {rythme === 'annuel' && (
                    <p className={styles.economie}>
                      Soit {fcfa(totalAnnuel)} / an (2 mois offerts)
                    </p>
                  )}
                </div>

                <ul className={styles.avantages}>
                  {f.points.map((p) => (
                    <li key={p}>
                      <Check size={16} aria-hidden="true" />
                      <span>{p}</span>
                    </li>
                  ))}
                </ul>

                <div className={styles.actions}>
                  <Bouton
                    variante={f.populaire ? 'primaire' : 'marine'}
                    taille="large"
                    onClick={() => setSelection(f)}
                  >
                    Demander cette formule
                    <ArrowRight size={16} aria-hidden="true" />
                  </Bouton>
                </div>
              </div>
            </article>
          )
        })}
      </div>

      <Carte titre="Ce que garantit chaque contrat">
        <div className={styles.engagements}>
          {engagements.map(({ icone, titre, texte }) => (
            <div key={titre} className={styles.engagement}>
              <PastilleIcone icone={icone} ton="orange" taille={40} />
              <div>
                <h3>{titre}</h3>
                <p>{texte}</p>
              </div>
            </div>
          ))}
        </div>
      </Carte>

      <div className={styles.bandeau}>
        <div>
          <h2>Plus de 30 postes ou plusieurs sites ?</h2>
          <p>Nos coordinateurs établissent un audit sur site et un contrat sur mesure en FCFA.</p>
        </div>
        <div className={styles.bandeauActions}>
          <Bouton variante="primaire" taille="large" to="/client/devis">
            Demander un audit
          </Bouton>
          <BoutonExterne
            href={`${contact.whatsappLien}?text=${encodeURIComponent('Bonjour Hud Hud, je souhaite un devis de maintenance multi-sites.')}`}
          >
            <MessageCircle size={16} aria-hidden="true" />
            WhatsApp
          </BoutonExterne>
        </div>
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

      {selection && (
        <Modale
          icone={Wrench}
          titre={`Formule ${selection.nom} (${rythme})`}
          onFermer={() => setSelection(null)}
          actions={
            <>
              <Bouton variante="contour" taille="large" onClick={() => setSelection(null)}>
                Fermer
              </Bouton>
              <Bouton variante="succes" taille="large" type="submit" form="form-abonnement">
                <MessageCircle size={16} aria-hidden="true" />
                Envoyer sur WhatsApp
              </Bouton>
            </>
          }
        >
          <p>
            Tarif estimé : <strong>{fcfa(prixAffiche(selection))} / mois</strong>. Renseignez vos coordonnées pour préparer la demande auprès de notre équipe.
          </p>
          <form id="form-abonnement" onSubmit={envoyer} style={{ display: 'grid', gap: 12, marginTop: 12 }}>
            <Champ
              label="Nom de l’entreprise ou commerce"
              placeholder="Ex. Cabinet Teranga Conseil"
              value={entreprise}
              onChange={(e) => setEntreprise(e.target.value)}
            />
            <Champ
              label="Téléphone (WhatsApp)"
              placeholder="+221 77 410 33 90"
              type="tel"
              value={telephone}
              onChange={(e) => setTelephone(e.target.value)}
            />
            <Liste label="Zone" value={zone} onChange={(e) => setZone(e.target.value)}>
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </Liste>
          </form>
        </Modale>
      )}
    </Page>
  )
}
