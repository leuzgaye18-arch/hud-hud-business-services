import { Link } from 'react-router-dom'
import adresse from '../assets/icones/adresse.svg'
import courriel from '../assets/icones/courriel.svg'
import facebook from '../assets/icones/facebook.svg'
import instagram from '../assets/icones/instagram.svg'
import linkedin from '../assets/icones/linkedin.svg'
import message from '../assets/icones/message.svg'
import telephone from '../assets/icones/telephone.svg'
import tiktok from '../assets/icones/tiktok.svg'
import logoBlanc from '../assets/logo/horizontal-blanc.svg'
import { InstallerApplication } from '../components/InstallerApplication'
import { Clock } from 'lucide-react'
import { resumeHoraires } from '../donnees/horaires'
import { useHoraires, useOuverture, useSite } from '../donnees/site'
import { contact } from './contact'
import styles from './PiedDePage.module.css'
import { zones } from './zones'

const colonnes = [
  {
    titre: 'Nos services',
    liens: [
      ['Réparation informatique', '/client/devis?service=ordinateur'],
      ['Réparation de téléphones', '/client/devis?service=telephone-tablette'],
      ['Réseau et Wi-Fi', '/client/devis?service=reseau-wifi'],
      ['Caméras de surveillance', '/client/devis?service=camera'],
      ['Domotique et sécurité', '/client/devis?service=domotique-onduleur'],
      ['Maintenance TPE', '/client/devis?service=maintenance-tpe'],
      ['Réparation d’imprimantes', '/client/devis?service=imprimante'],
      ['Réparation d’électroménagers', '/client/devis?service=electromenager'],
    ],
  },
  {
    titre: 'Boutiques et commandes',
    liens: [
      ['Neuf', '/client/boutique?etat=neuf'],
      ['Reconditionné', '/client/boutique?etat=reconditionne'],
      ['Suivi de commande', '/client/commandes'],
      ['Abonnements TPE', '/client/abonnements'],
      ['Faire reprendre un appareil', '/client/reprise'],
    ],
  },
  {
    titre: 'Espaces',
    liens: [
      ['Suivi de dossier', '/client/suivi'],
      ['Mon Espace', '/client/espace'],
      ['Devenir prestataire', '/prestataire/devenir'],
    ],
  },
]

const mentions = [
  ['Coordonnées et zones desservies', '/client/zones'],
  ['Confidentialité et conditions', '/client/conditions'],
  ['Garantie écrite', '/client/garantie'],
  ['Réclamations et assistance', '/client/reclamations'],
]

const reseaux = [linkedin, facebook, instagram, tiktok]

export function PiedDePage() {
  const { contenu } = useSite()
  const horaires = useHoraires()
  const ouverture = useOuverture()
  return (
    <footer className={styles.pied}>
      <div className={styles.colonnes}>
        <div className={styles.marque}>
          <img src={logoBlanc} alt="Hud Hud Business Services" className={styles.logo} />
          <p className={styles.slogan}>{contenu.slogan}</p>
          <p className={styles.presentation}>
            Réparation, maintenance, matériel et sécurité informatique pour particuliers, commerces
            et PME à Dakar et sa région.
          </p>
          <InstallerApplication className={styles.installer} />
        </div>

        {colonnes.map(({ titre, liens }) => (
          <div key={titre} className={styles.colonne}>
            <h2 className={styles.titre}>{titre}</h2>
            <ul>
              {liens.map(([libelle, vers]) => (
                <li key={libelle}>
                  <Link to={vers}>{libelle}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}

        <div className={styles.contact}>
          <h2 className={styles.titre}>Contact</h2>
          <ul>
            <li>
              <img src={adresse} alt="" />
              {contact.adresse}
            </li>
            <li>
              <img src={telephone} alt="" />
              <a href={contact.telephoneLien}>{contact.telephone}</a>
            </li>
            <li>
              <img src={message} alt="" />
              <a href={contact.whatsappLien} target="_blank" rel="noreferrer">
                WhatsApp : {contact.whatsapp}
              </a>
            </li>
            <li>
              <img src={courriel} alt="" />
              <a href={`mailto:${contact.courriel}`}>{contact.courriel}</a>
            </li>
            <li className={styles.horaires}>
              <Clock size={16} aria-hidden="true" />
              <span>
                <span className={ouverture.ouvert ? styles.ouvert : styles.ferme}>{ouverture.texte}</span>
                {resumeHoraires(horaires).map((l) => (
                  <span key={l}>{l}</span>
                ))}
                {horaires.note && <span>{horaires.note}</span>}
              </span>
            </li>
          </ul>
          {/* À transformer en liens : la maquette ne donne pas les adresses des comptes. */}
          <div className={styles.reseaux} aria-hidden="true">
            {reseaux.map((icone) => (
              <span key={icone}>
                <img src={icone} alt="" />
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className={styles.zones}>
        <Link to="/client/zones" className={styles.titre}>
          Zones desservies
        </Link>
        <ul>
          {zones.map((zone) => (
            <li key={zone}>{zone}</li>
          ))}
        </ul>
      </div>

      <div className={styles.legal}>
        <ul>
          {mentions.map(([libelle, vers]) => (
            <li key={vers}>
              <Link to={vers}>{libelle}</Link>
            </li>
          ))}
        </ul>
        <p>Hud Hud Business Services © 2026 · Dakar et sa région</p>
      </div>
    </footer>
  )
}
