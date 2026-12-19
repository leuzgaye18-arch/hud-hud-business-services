import { History } from 'lucide-react'
import type { FormEvent } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte, Champ, Encart } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { contenuInitial, ecrire, journaliser } from '../../donnees/console'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin } from './commun'

type Cle = keyof typeof contenuInitial

const champs: [Cle, string, boolean?][] = [
  ['slogan', 'Slogan de marque'],
  ['whatsapp', 'Numéro WhatsApp officiel'],
  ['telephone', 'Téléphone accueil'],
  ['courriel', 'Courriel de contact'],
  ['adresse', 'Adresse siège / atelier'],
  ['promotion', 'Promotion bannière principale'],
  ['bandeau', 'Bandeau d’annonce en haut de page', true],
  ['zones', 'Zones desservies (séparées par virgules)', true],
]

/** Figma : « Admin Contenu & Journal » (1325:172110). */
export function Contenu() {
  const { contenu, journal } = useAdmin()
  const notifier = useNotifier()

  function publier(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const saisie = new FormData(e.currentTarget)
    const nouveau = { ...contenu }
    for (const [cle] of champs) nouveau[cle] = String(saisie.get(cle)).trim()
    const changes = champs.filter(([cle]) => nouveau[cle] !== contenu[cle]).map(([, nom]) => nom)
    if (!changes.length) return notifier('Aucun changement', 'Les textes sont déjà à jour.', 'info')
    ecrire({ contenu: nouveau })
    journaliser('CONTENU MODIFIÉ', 'Site public', changes.join(', '))
    notifier('Modifications enregistrées', 'Démonstration : le site public n’est pas modifié.')
  }

  return (
    <PageConsole>
      <EnTeteAdmin>Contenu & Journal</EnTeteAdmin>
      {serveurActif ? (
        <Encart rond={false}>Les textes du site ne se modifient pas encore ici. Le journal ci-dessous est réel.</Encart>
      ) : (
        <Carte grandTitre titre="Gestion du contenu & identité Hud Hud">
          <form className={styles.colonne} onSubmit={publier}>
            <div className={styles.champs}>
              {champs.map(([cle, nom, large]) => (
                <Champ key={cle} label={nom} name={cle} defaultValue={contenu[cle]} large={large} />
              ))}
            </div>
            <Encart ton="attente" rond={false}>
              Démonstration : ces textes sont gardés dans ce navigateur et ne changent pas encore le site public.
            </Encart>
            <div className={styles.groupe}>
              <Bouton type="submit">Publier les modifications</Bouton>
            </div>
          </form>
        </Carte>
      )}
      <Carte className={styles.carteTable}>
        <h2 className={`${styles.h3} ${styles.avecIcone}`}>
          <History size={16} aria-hidden="true" />
          Journal d’activité et traçabilité sécurité
        </h2>
        <table className={listes.tableau}>
          <thead>
            <tr>
              {['Horodatage', 'Acteur', 'Action', 'Cible', 'Détails'].map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {journal.map((j, i) => (
              <tr key={i}>
                <td data-nom="Horodatage" className={styles.petit}>
                  {j.date}
                </td>
                <td data-nom="Acteur">{j.acteur}</td>
                <td data-nom="Action" className={styles.orange}>
                  {j.action}
                </td>
                <td data-nom="Cible" className={styles.etiquette}>
                  {j.cible}
                </td>
                <td data-nom="Détails">{j.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
    </PageConsole>
  )
}
