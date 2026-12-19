import { CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import awa from '../../assets/portraits/awa.webp'
import mariama from '../../assets/portraits/mariama.webp'
import ousmane from '../../assets/portraits/ousmane.webp'
import { Bouton } from '../../components/Bouton'
import { PageConsole, Portrait } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import {
  ecrire,
  journaliser,
  statutsCommande,
  totalCommande,
  type CommandeConsole,
  type DossierConsole,
  type Reclamation,
} from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin } from './commun'

type Client = { nom: string; photo: string; societe: string; telephone: string; zone: string; abonne: boolean }

const clientsFictifs: Client[] = [
  { nom: 'Awa Mbaye', photo: awa, societe: 'Cabinet Teranga Conseil', telephone: '+221 77 410 33 90', zone: 'Plateau', abonne: false },
  { nom: 'Ousmane Faye', photo: ousmane, societe: 'Pharmacie Océan Almadies', telephone: '+221 77 892 14 55', zone: 'Almadies - Ngor', abonne: true },
  { nom: 'Mariama Sow', photo: mariama, societe: '', telephone: '+221 76 305 71 22', zone: 'Mermoz - Sacré-Cœur', abonne: false },
]

/** Un client réel est reconnu à son numéro de téléphone. */
function clientsDe(dossiers: DossierConsole[], commandes: CommandeConsole[]) {
  const parNumero = new Map<string, Client>()
  for (const { client, telephone, zone } of [...dossiers, ...commandes.map((c) => ({ ...c, zone: c.adresse }))])
    if (!parNumero.has(telephone)) parNumero.set(telephone, { nom: client, photo: '', societe: '', telephone, zone, abonne: false })
  return [...parNumero.values()]
}

/** Figma : « Admin Clients & factures » (1325:171998). */
export function Clients() {
  const { dossiers, commandes, reclamations } = useAdmin()
  const clients = serveurActif ? clientsDe(dossiers, commandes) : clientsFictifs
  const meme = (c: Client, x: { client: string; telephone: string }) =>
    serveurActif ? x.telephone === c.telephone : x.client === c.nom
  const colonnes = ['Client', 'Téléphone', 'Commune', 'Demandes', 'Commandes', ...(serveurActif ? [] : ['Abonnement TPE'])]
  const actives = commandes.filter((c) => c.statut !== 'annulee')

  return (
    <PageConsole>
      <EnTeteAdmin>Clients & factures</EnTeteAdmin>
      <Carte className={styles.carteTable}>
        <h2 className={styles.h3}>Comptes clients & activité ({clients.length})</h2>
        <table className={listes.tableau}>
          <thead>
            <tr>
              {colonnes.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {clients.map((c) => (
              <tr key={c.telephone}>
                <td data-nom="Client">
                  <span className={styles.identite}>
                    <Portrait photo={c.photo} nom={c.nom} taille={32} />
                    <span>
                      <b>{c.nom}</b>
                      {c.societe && <small>{c.societe}</small>}
                    </span>
                  </span>
                </td>
                <td data-nom="Téléphone">{c.telephone}</td>
                <td data-nom="Commune">{c.zone}</td>
                <td data-nom="Demandes">{dossiers.filter((d) => meme(c, d)).length}</td>
                <td data-nom="Commandes">{actives.filter((x) => meme(c, x)).length}</td>
                {!serveurActif && (
                  <td data-nom="Abonnement TPE">{c.abonne ? <Badge ton="succes">Actif</Badge> : 'Sans abonnement'}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
      <div className={styles.duo}>
        <Carte grandTitre titre={`Commandes & factures matériel (${actives.length})`}>
          {actives.map((c) => (
            <Link key={c.numero} to={`/admin/factures/${c.facture}`} className={`${styles.cadre} ${styles.entre}`}>
              <span>
                <b className={styles.etiquette}>
                  {c.facture} · {c.client}
                </b>
                <br />
                <span className={styles.moyen}>{c.lignes[0]?.[0]}</span>
              </span>
              <span>
                <b className={styles.code}>{fcfa(totalCommande(c))}</b>
                <br />
                <Badge ton={statutsCommande[c.statut].ton}>{statutsCommande[c.statut].nom}</Badge>
              </span>
            </Link>
          ))}
          <Bouton to="/admin/commandes" variante="contour">
            Voir toutes les commandes
          </Bouton>
        </Carte>
        {!serveurActif && (
          <Carte grandTitre titre={`Réclamations clients (${reclamations.filter((r) => !r.reponse).length})`}>
            {reclamations.map((r) => (
              <Plainte key={r.id} r={r} />
            ))}
          </Carte>
        )}
      </div>
    </PageConsole>
  )
}

function Plainte({ r }: { r: Reclamation }) {
  const { reclamations } = useAdmin()
  const notifier = useNotifier()
  const [reponse, setReponse] = useState('')
  const [erreur, setErreur] = useState('')

  function resoudre(e: FormEvent) {
    e.preventDefault()
    if (!reponse.trim()) return setErreur('Écrivez la réponse au client.')
    ecrire({ reclamations: reclamations.map((x) => (x.id === r.id ? { ...x, reponse: reponse.trim() } : x)) })
    journaliser('RÉCLAMATION RÉSOLUE', r.titre, reponse.trim())
    notifier('Action enregistrée', 'La réclamation est marquée comme résolue.')
  }

  return (
    <div className={styles.cadre}>
      <p className={styles.entre}>
        <b className={styles.etiquette}>{r.titre}</b>
        <Badge ton={r.reponse ? 'succes' : 'orange'}>{r.reponse ? 'Résolue' : 'Ouverte'}</Badge>
      </p>
      <p className={styles.petit}>{r.texte}</p>
      {r.reponse ? (
        <div className={styles.gris}>
          <p>Réponse de Hud Hud</p>
          <p>{r.reponse}</p>
        </div>
      ) : (
        <form className={styles.envoi} onSubmit={resoudre} noValidate>
          <Champ
            label="Réponse officielle au client"
            masquerLabel
            placeholder="Réponse officielle au client..."
            value={reponse}
            erreur={erreur}
            onChange={(e) => {
              setReponse(e.target.value)
              setErreur('')
            }}
          />
          <Bouton type="submit" variante="succes">
            <CircleCheck size={14} aria-hidden="true" />
            Résoudre
          </Bouton>
        </form>
      )}
    </div>
  )
}
