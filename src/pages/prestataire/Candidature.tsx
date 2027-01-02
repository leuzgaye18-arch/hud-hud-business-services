import {
  Camera,
  Check,
  CircleCheck,
  Clock,
  Cpu,
  Laptop,
  Monitor,
  Printer,
  Router,
  Send,
  ShieldCheck,
  Smartphone,
  Upload,
  User,
  Video,
  WashingMachine,
  Wrench,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, Encart, EnTetePage } from '../../components/ui'
import { ajouterCandidat } from '../../donnees/console'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { deposerCandidatureServeur, ErreurEnvoi, serveurActif } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import { basculer, ChoixZones } from './Disponibilites'

const metiers = [
  [Wrench, 'Réparation informatique', 'PC, Mac, cartes mères, disques'],
  [Smartphone, 'Réparation téléphones', 'Écrans, batteries, connecteurs'],
  [Router, 'Installation réseau', 'Câblage RJ45, Wi-Fi, routeurs'],
  [Cpu, 'Maintenance informatique', 'Optimisation, parc TPE, sauvegarde'],
  [Video, 'Vidéosurveillance', 'Caméras IP, NVR, accès mobile'],
  [ShieldCheck, 'Domotique & sécurité', 'Contrôle d’accès, alarme, onduleur'],
  [Printer, 'Réparation d’imprimantes', 'Jet d’encre, laser, tickets'],
  [WashingMachine, 'Réparation d’électroménagers', 'Froid, lavage, climatisation, cuisson'],
] as const

/** Les mêmes compétences, pour l'ajout d'un technicien par l'équipe (migration 0045). */
export const nomsMetiers: string[] = metiers.map(([, nom]) => nom)

const materiels = [
  [Laptop, 'Ordinateur portable'],
  [Monitor, 'Ordinateur de bureau / Serveur'],
  [Smartphone, 'Téléphone / Tablette'],
  [Router, 'Routeur / Baie réseau'],
  [Video, 'Caméra IP / NVR'],
  [ShieldCheck, 'Onduleur / Sécurité'],
  [Printer, 'Imprimante'],
  [WashingMachine, 'Électroménager'],
] as const

const etapes = [
  ['Photo & Nom', 'Photo + identité', 'Votre photo et votre nom complet'],
  ['Compétences', 'Votre métier', 'Votre domaine de compétence'],
  ['Zones', 'Quartiers couverts', 'Zones géographiques couvertes'],
  ['Appareils', 'Matériel réparé', 'Types d’appareils pris en charge'],
  ['Numéro & Envoi', 'Contact Administration', 'Votre numéro de téléphone'],
] as const

type Dossier = { photo: string; nom: string; competences: string[]; zones: string[]; appareils: string[]; telephone: string }
type Modifier = (changement: Partial<Dossier>) => void

/** Message d'erreur de chaque champ, ou chaîne vide. */
const controles: ((d: Dossier) => string)[] = [
  (d) => (/\S{2,}\s+\S{2,}/.test(d.nom.trim()) ? '' : 'Indiquez votre nom et votre prénom pour continuer.'),
  (d) => (d.competences.length ? '' : 'Choisissez au moins une compétence.'),
  (d) => (d.zones.length ? '' : 'Choisissez au moins une zone.'),
  (d) => (d.appareils.length ? '' : 'Choisissez au moins un type d’appareil.'),
  (d) => {
    const lu = lireNumero(d.telephone)
    return 'erreur' in lu ? lu.erreur : ''
  },
]

function useCandidature() {
  const naviguer = useNavigate()
  const [d, setD] = useState<Dossier>({ photo: '', nom: '', competences: [], zones: [], appareils: [], telephone: '' })
  const [erreurs, setErreurs] = useState<string[]>([])
  const [echec, setEchec] = useState('')
  const [envoi, setEnvoi] = useState(false)

  return {
    d,
    erreurs,
    echec,
    envoi,
    modifier: ((changement) => {
      setD({ ...d, ...changement })
      setErreurs([])
      setEchec('')
    }) as Modifier,
    /** Vérifie les champs demandés ; vrai quand tout est bon. */
    verifier(...numeros: number[]) {
      const liste = controles.map((c, i) => (numeros.includes(i) ? c(d) : ''))
      setErreurs(liste)
      return liste.every((e) => !e)
    },
    async envoyer() {
      if (envoi) return
      const lu = lireNumero(d.telephone)
      if ('erreur' in lu) return
      const nom = d.nom.trim()
      setEnvoi(true)
      try {
        if (serveurActif)
          await deposerCandidatureServeur({
            nom,
            telephone: lu.numero,
            experience: 'Non précisée',
            specialites: d.competences,
            zones: d.zones,
            presentation: `Appareils : ${d.appareils.join(', ')}`,
          })
      } catch (e) {
        setEchec(
          e instanceof ErreurEnvoi ? e.message : 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.',
        )
        setEnvoi(false)
        return
      }
      ajouterCandidat({ ...d, nom, telephone: lu.numero })
      naviguer('/prestataire/candidature/envoyee', { replace: true, state: { nom, transmise: serveurActif } })
    },
  }
}

/* ---------- Champs ---------- */

function PhotoEtNom({ d, modifier, erreur }: { d: Dossier; modifier: Modifier; erreur?: string }) {
  const lire = (fichier?: File) => fichier?.type.startsWith('image/') && modifier({ photo: URL.createObjectURL(fichier) })
  return (
    <>
      <div className={styles.groupe}>
        {d.photo ? (
          <img src={d.photo} alt="Votre photo" className={styles.avatar} />
        ) : (
          <span className={styles.avatar} aria-hidden="true">
            <User size={28} />
          </span>
        )}
        <div className={styles.boutonsPhoto}>
          <label className={styles.fichier}>
            <Camera size={16} aria-hidden="true" />
            Prendre photo
            <input type="file" accept="image/*" capture="user" className="visuellement-cache" onChange={(e) => lire(e.target.files?.[0])} />
          </label>
          <label className={styles.fichier}>
            <Upload size={16} aria-hidden="true" />
            Importer
            <input type="file" accept="image/*" className="visuellement-cache" onChange={(e) => lire(e.target.files?.[0])} />
          </label>
        </div>
      </div>
      <p className={styles.petit}>Photo facultative. Elle reste sur cet appareil : l’administration vous la demandera ensuite.</p>
      <Champ
        label="Nom et prénom *"
        autoComplete="name"
        placeholder="Ex : Abdoulaye Diagne"
        maxLength={80}
        value={d.nom}
        erreur={erreur}
        onChange={(e) => modifier({ nom: e.target.value })}
      />
    </>
  )
}

const Erreur = ({ children }: { children?: string }) =>
  children ? (
    <Encart ton="erreur" rond={false} role="alert">
      {children}
    </Encart>
  ) : null

function Corps({ n, d, modifier, erreur }: { n: number; d: Dossier; modifier: Modifier; erreur?: string }) {
  if (n === 0) return <PhotoEtNom d={d} modifier={modifier} erreur={erreur} />
  if (n === 1)
    return (
      <>
        <div className={styles.choix} role="group" aria-label="Compétences">
          {metiers.map(([Icone, nom, texte]) => (
            <button
              key={nom}
              type="button"
              className="etat-choix"
              aria-pressed={d.competences.includes(nom)}
              onClick={() => modifier({ competences: basculer(d.competences, nom) })}
            >
              <Icone size={18} aria-hidden="true" />
              <span>
                {nom}
                <small>{texte}</small>
              </span>
            </button>
          ))}
        </div>
        <Erreur>{erreur}</Erreur>
      </>
    )
  if (n === 2)
    return (
      <>
        <p className={`${styles.etiquette} ${styles.orange}`}>Tout Dakar & Banlieue</p>
        <ChoixZones zones={d.zones} onChange={(zones) => modifier({ zones })} />
        <Erreur>{erreur}</Erreur>
      </>
    )
  if (n === 3)
    return (
      <>
        <div className={styles.choix} role="group" aria-label="Types d’appareils">
          {materiels.map(([Icone, nom]) => (
            <button
              key={nom}
              type="button"
              className="etat-choix"
              aria-pressed={d.appareils.includes(nom)}
              onClick={() => modifier({ appareils: basculer(d.appareils, nom) })}
            >
              <Icone size={18} aria-hidden="true" />
              {nom}
            </button>
          ))}
        </div>
        <Erreur>{erreur}</Erreur>
      </>
    )
  return (
    <Champ
      label="Numéro de téléphone (WhatsApp / Appel) *"
      type="tel"
      autoComplete="tel"
      placeholder="+221 77 123 45 67"
      value={d.telephone}
      erreur={erreur}
      onChange={(e) => modifier({ telephone: e.target.value })}
    />
  )
}

const StatutInitial = () => (
  <p className={`${styles.petit} ${styles.avecIcone}`}>
    <CircleCheck size={16} aria-hidden="true" />
    Statut initial automatique : En attente de validation
  </p>
)

/* ---------- Écrans ---------- */

/** Figma : « Prestataire Candidature étape 1/5 » à « 5/5 » (1325:170369 à 171066). */
export function Candidature() {
  const { d, erreurs, echec, envoi, modifier, verifier, envoyer } = useCandidature()
  const [n, setN] = useState(0)
  const derniere = n === 4

  // Accolades nécessaires : scrollTo renvoie une promesse dans les navigateurs récents.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [n])

  function suivant(e: FormEvent) {
    e.preventDefault()
    if (!verifier(n)) return
    if (derniere) void envoyer()
    else setN(n + 1)
  }

  return (
    <PageConsole>
      <EnTetePage titre="Nouvelle candidature prestataire">
        5 étapes simples. Votre profil est ensuite transmis au Super Administrateur avec le statut En attente de validation.
      </EnTetePage>
      <div>
        <ol className={styles.progression}>
          {etapes.map(([nom, texte], i) => (
            <li key={nom} data-etat={i < n ? 'faite' : i === n ? 'active' : undefined} aria-current={i === n ? 'step' : undefined}>
              <span>{i + 1}</span>
              <span>
                <b className={styles.etiquette}>{nom}</b>
                <br />
                {texte}
              </span>
            </li>
          ))}
        </ol>
        <p className={styles.legendeEtape}>
          Étape {n + 1} sur 5 · {etapes[n][0]}
        </p>
      </div>
      <form className={styles.colonne} onSubmit={suivant} noValidate>
        <Carte grandTitre titre={`Champ ${n + 1} sur 5 · ${etapes[n][2]}`}>
          {derniere && (
            <p>
              Permet au Super Administrateur Hud Hud de vous appeler pour valider votre profil ou vous confier une mission.
            </p>
          )}
          <Corps n={n} d={d} modifier={modifier} erreur={erreurs[n]} />
          {derniere && <StatutInitial />}
          <Erreur>{echec}</Erreur>
        </Carte>
        <div className={styles.actions}>
          <Bouton type="submit" taille="large" chargement={envoi}>
            {derniere ? (envoi ? 'Envoi en cours…' : 'Soumettre ma candidature') : 'Continuer'}
          </Bouton>
          {n > 0 && (
            <Bouton variante="contour" taille="large" onClick={() => setN(n - 1)}>
              Étape précédente
            </Bouton>
          )}
        </div>
      </form>
    </PageConsole>
  )
}

/** Figma : « Prestataire Candidature » (1325:190962), tout le formulaire sur une page. */
export function DevenirPrestataire() {
  const { d, erreurs, echec, envoi, modifier, verifier, envoyer } = useCandidature()

  function soumettre(e: FormEvent) {
    e.preventDefault()
    if (verifier(0, 1, 2, 3, 4)) void envoyer()
    else requestAnimationFrame(() => document.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' }))
  }

  return (
    <PageConsole>
      <EnTetePage titre="Devenir prestataire">
        5 informations suffisent. Votre dossier est transmis au Super Administrateur avec le statut En attente de validation.
      </EnTetePage>
      <form className={styles.colonne} onSubmit={soumettre} noValidate>
        {etapes.map(([nom, , titre], i) => (
          <Carte key={nom} grandTitre titre={`Champ ${i + 1} sur 5 · ${titre}`}>
            <Corps n={i} d={d} modifier={modifier} erreur={erreurs[i]} />
          </Carte>
        ))}
        <StatutInitial />
        <Erreur>{echec}</Erreur>
        <div className={styles.groupe}>
          <Bouton type="submit" taille="large" chargement={envoi}>
            <Send size={16} aria-hidden="true" />
            {envoi ? 'Envoi en cours…' : 'Soumettre ma candidature'}
          </Bouton>
          <Bouton to="/prestataire/connexion" variante="contour" taille="large">
            J’ai déjà un compte
          </Bouton>
        </div>
      </form>
    </PageConsole>
  )
}

/** Figma : « Prestataire Candidature envoyée » (1325:171160). */
export function CandidatureEnvoyee() {
  const { state } = useLocation()
  if (!state) return <Navigate to="/prestataire/candidature" replace />
  return (
    <div className={styles.centre}>
      <section className={styles.envoyee}>
        <span className={styles.coche} aria-hidden="true">
          <CircleCheck size={32} />
        </span>
        <h1>Candidature envoyée</h1>
        <Badge ton="attente">En attente de validation</Badge>
        <p>
          Merci pour votre candidature. L’administration Hud Hud vérifie votre profil, vos compétences et vos justificatifs.
          Vous serez prévenu par téléphone dès qu’une décision est prise.
        </p>
        {!state.transmise && (
          <Encart ton="attente" rond={false}>
            Démonstration : cette candidature reste dans ce navigateur.
          </Encart>
        )}
        <ol>
          <li>
            <Check size={20} className={styles.orange} aria-hidden="true" />
            <span>
              <b>Candidature reçue</b>
              Votre dossier est bien enregistré.
            </span>
          </li>
          <li>
            <Clock size={20} className={styles.orange} aria-hidden="true" />
            <span>
              <b>Vérification du profil et des justificatifs</b>
              Traitement par l’administration.
            </span>
          </li>
          <li>
            <User size={20} aria-hidden="true" />
            <span>
              <b>Décision et activation du compte</b>
              Vous recevrez vos identifiants de connexion.
            </span>
          </li>
        </ol>
        <div className={styles.groupe}>
          <Bouton to="/prestataire/connexion" variante="marine" taille="large">
            Retour à la connexion
          </Bouton>
          <BoutonExterne
            variante="contour"
            href={lienWhatsapp(`Bonjour Hud Hud, je viens de déposer ma candidature de prestataire. Nom : ${state.nom}.`)}
          >
            Contacter l’administration
          </BoutonExterne>
        </div>
      </section>
    </div>
  )
}
