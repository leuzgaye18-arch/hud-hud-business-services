import { Building2, CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import entreprise from '../../assets/abonnements/entreprise.webp'
import essentiel from '../../assets/abonnements/essentiel.webp'
import serenite from '../../assets/abonnements/serenite.webp'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Champ, EnTetePage, Page } from '../../components/ui'
import { useMagasin } from '../../donnees/magasin'
import { useSite } from '../../donnees/site'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { demanderAbonnementServeur, ErreurEnvoi } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import styles from './Abonnements.module.css'

const formules = [
  {
    nom: 'Essentiel Boutique & TPE',
    cible: 'Commerces, pharmacies et cabinets (1 à 5 postes)',
    prix: '45 000 FCFA',
    details: 'Jusqu’à 5 postes · Délai garanti 8h',
    image: essentiel,
    points: [
      '1 visite préventive mensuelle complète sur site',
      'Intervention prioritaire sous 8h ouvrées',
      'Sauvegarde automatisée et contrôle antivirus',
      'Remise de 15% sur les pièces détachées',
    ],
  },
  {
    nom: 'Entreprise PME & Réseau',
    cible: 'Entreprises en croissance et agences (6 à 15 postes)',
    prix: '95 000 FCFA',
    details: 'Jusqu’à 15 postes · Délai garanti 4h',
    image: entreprise,
    vedette: true,
    points: [
      '2 visites préventives mensuelles + contrôle réseau et vidéosurveillance',
      'Intervention garantie sous 4h sur tout Dakar',
      'Supervision Wi-Fi, onduleurs et postes critiques',
      'Prêt d’un ordinateur de secours en cas d’immobilisation',
    ],
  },
  {
    nom: 'Sérénité Multi-Sites',
    cible: 'Cliniques, écoles et réseaux de points de vente',
    prix: '185 000 FCFA',
    details: 'Jusqu’à 35 postes · Délai garanti 2h',
    image: serenite,
    points: [
      'Technicien référent dédié et astreinte 6j/7',
      'Intervention d’urgence sous 2h + support téléphonique',
      'Rapport trimestriel d’état du parc et sécurité',
      'Gestion centralisée des caméras et contrôle d’accès',
    ],
  },
]

type Formule = (typeof formules)[number]

/** Figma : « Client Abonnements » (1325:170304). */
export function Abonnements() {
  const [choix, setChoix] = useState<Formule | null>(null)
  return (
    <Page>
      <EnTetePage titre="Maintenance préventive pour TPE & commerces">
        Évitez les pannes bloquantes grâce à des visites mensuelles planifiées et un délai d’intervention garanti.
      </EnTetePage>
      <div className={styles.grille}>
        {formules.map((f) => (
          <article key={f.nom} className={`${styles.formule} ${f.vedette ? styles.vedette : ''}`}>
            <div className={styles.photo}>
              <img src={f.image} alt="" />
            </div>
            <div className={styles.texte}>
              <p className={styles.cible}>{f.cible}</p>
              <h2>{f.nom}</h2>
              <p className={styles.prix}>
                <strong>{f.prix}</strong> / mois · {f.details}
              </p>
              <ul>
                {f.points.map((p) => (
                  <li key={p}>
                    <CircleCheck size={16} aria-hidden="true" />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <Bouton
              variante={f.vedette ? 'primaire' : 'marine'}
              taille="large"
              aria-label={`Souscrire à la formule ${f.nom}`}
              onClick={() => setChoix(f)}
            >
              Souscrire à cette formule
            </Bouton>
          </article>
        ))}
      </div>
      {choix && <Activation key={choix.nom} formule={choix} onFermer={() => setChoix(null)} />}
    </Page>
  )
}

function Activation({ formule, onFermer }: { formule: Formule; onFermer: () => void }) {
  const { session, livraison } = useMagasin()
  const notifier = useNotifier()
  const { installe } = useSite()
  const [envoi, setEnvoi] = useState(false)
  const [erreurs, setErreurs] = useState<{ entreprise?: string; telephone?: string }>({})
  const telephone = session && !session.contact.includes('@') ? session.contact : livraison.telephone

  async function confirmer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const champs = new FormData(e.currentTarget)
    const societe = String(champs.get('entreprise')).trim()
    const numero = lireNumero(String(champs.get('telephone')))
    if (societe.length < 2 || 'erreur' in numero) {
      setErreurs({
        entreprise: societe.length > 1 ? undefined : 'Indiquez le nom de l’entreprise.',
        telephone: 'erreur' in numero ? numero.erreur : undefined,
      })
      return
    }
    if (installe) {
      setEnvoi(true)
      try {
        await demanderAbonnementServeur({
          formule: formule.nom,
          entreprise: societe,
          nom: String(champs.get('nom')).trim(),
          telephone: numero.numero,
        })
        notifier('Demande envoyée', 'Hud Hud vous rappelle pour activer le contrat.')
        onFermer()
      } catch (cause) {
        setErreurs({
          telephone: cause instanceof ErreurEnvoi ? cause.message : 'La demande n’est pas partie. Réessayez, ou écrivez-nous sur WhatsApp.',
        })
        setEnvoi(false)
      }
      return
    }
    window.open(
      lienWhatsapp(
        `Bonjour Hud Hud, je souhaite souscrire à la formule ${formule.nom} (${formule.prix}/mois).\nEntreprise : ${societe}\nContact : ${String(champs.get('nom')).trim()}\nTéléphone : ${numero.numero}`,
      ),
      '_blank',
      'noreferrer',
    )
    notifier('Demande préparée', 'Envoyez-la depuis WhatsApp : Hud Hud vous rappelle pour activer le contrat.', 'info')
    onFermer()
  }

  return (
    <form
      className={styles.activation}
      onSubmit={confirmer}
      noValidate
      ref={(f) => {
        f?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }}
    >
      <div className={styles.activationHaut}>
        <h2>
          <Building2 size={20} aria-hidden="true" />
          Activation du contrat : {formule.nom} ({formule.prix}/mois)
        </h2>
        <button type="button" onClick={onFermer}>
          Annuler
        </button>
      </div>
      <div className={styles.champs}>
        <Champ
          masquerLabel
          autoFocus
          label="Nom de l’entreprise ou commerce"
          placeholder="Nom de l’entreprise ou commerce *"
          name="entreprise"
          autoComplete="organization"
          erreur={erreurs.entreprise}
        />
        <Champ masquerLabel label="Votre nom" placeholder="Votre nom" name="nom" autoComplete="name" defaultValue={session?.nom ?? livraison.nom} />
        <Champ
          masquerLabel
          label="Téléphone"
          placeholder="+221 77 410 33 90"
          name="telephone"
          type="tel"
          autoComplete="tel"
          defaultValue={telephone}
          erreur={erreurs.telephone}
        />
        <Bouton type="submit" taille="large" chargement={envoi}>
          Confirmer
        </Bouton>
      </div>
    </form>
  )
}
