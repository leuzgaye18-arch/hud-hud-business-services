import { CircleCheck } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import awa from '../../assets/portraits/awa.webp'
import mariama from '../../assets/portraits/mariama.webp'
import ousmane from '../../assets/portraits/ousmane.webp'
import { Bouton } from '../../components/Bouton'
import { PageConsole, Portrait } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ } from '../../components/ui'
import { lienWhatsappVers, majAbonnement, repondreReclamation, useAdmin, type CompteGoogle } from '../../donnees/administration'
import {
  statutsCommande,
  totalCommande,
  type Abonnement,
  type CommandeConsole,
  type DossierConsole,
  type Reclamation,
} from '../../donnees/console'
import { dateHeure, fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { serveurActif } from '../../serveur'
import { AInstaller, alpha, EnTeteAdmin, Tri, useAction } from './commun'

type Client = {
  nom: string
  photo: string
  societe: string
  telephone: string
  zone: string
  abonne: boolean | 'demande'
  /** Courriel du compte Google, quand le client en a ouvert un. */
  courriel?: string
}

const clientsFictifs: Client[] = [
  { nom: 'Awa Mbaye', photo: awa, societe: 'Cabinet Teranga Conseil', telephone: '+221 77 410 33 90', zone: 'Plateau', abonne: false },
  { nom: 'Ousmane Faye', photo: ousmane, societe: 'Pharmacie Océan Almadies', telephone: '+221 77 892 14 55', zone: 'Almadies - Ngor', abonne: true },
  { nom: 'Mariama Sow', photo: mariama, societe: '', telephone: '+221 76 305 71 22', zone: 'Mermoz - Sacré-Cœur', abonne: false },
]

/** Un client réel est reconnu à son numéro de téléphone. */
function clientsDe(dossiers: DossierConsole[], commandes: CommandeConsole[], abonnements: Abonnement[], comptes: CompteGoogle[]) {
  const parNumero = new Map<string, Client>()
  for (const { client, telephone, zone } of [...dossiers, ...commandes.map((c) => ({ ...c, zone: c.adresse }))])
    if (!parNumero.has(telephone)) parNumero.set(telephone, { nom: client, photo: '', societe: '', telephone, zone, abonne: false })
  for (const a of abonnements) {
    if (a.statut === 'resilie') continue
    const c = parNumero.get(a.telephone) ?? { nom: a.nom || a.entreprise, photo: '', telephone: a.telephone, zone: '', abonne: false }
    parNumero.set(a.telephone, { ...c, societe: a.entreprise, abonne: a.statut === 'actif' || c.abonne === true || 'demande' })
  }
  for (const { role, nom, telephone, courriel } of comptes) {
    if (role !== 'client') continue
    const c = parNumero.get(telephone)
    parNumero.set(
      telephone,
      c
        ? { ...c, courriel, nom: c.nom === 'Nom non renseigné' ? nom : c.nom }
        : { nom, photo: '', societe: '', telephone, zone: '', abonne: false, courriel },
    )
  }
  return [...parNumero.values()]
}

const trisClients = {
  nom: 'Nom (A à Z)',
  nomInverse: 'Nom (Z à A)',
  commune: 'Commune (A à Z)',
  demandes: 'Plus de demandes',
  commandes: 'Plus de commandes',
}
const trisFactures = {
  recentes: 'Plus récentes',
  anciennes: 'Plus anciennes',
  plusCheres: 'Montant le plus élevé',
  moinsCheres: 'Montant le plus bas',
  client: 'Client (A à Z)',
  statut: 'Statut',
}
const trisPlaintes = { ouvertes: 'Ouvertes d’abord', recentes: 'Plus récentes', anciennes: 'Plus anciennes' }

const ordreStatuts = Object.keys(statutsCommande)
const comparerFactures: Record<keyof typeof trisFactures, (a: CommandeConsole, b: CommandeConsole) => number> = {
  recentes: (a, b) => Date.parse(b.date) - Date.parse(a.date),
  anciennes: (a, b) => Date.parse(a.date) - Date.parse(b.date),
  plusCheres: (a, b) => totalCommande(b) - totalCommande(a),
  moinsCheres: (a, b) => totalCommande(a) - totalCommande(b),
  client: (a, b) => alpha(a.client, b.client),
  statut: (a, b) => ordreStatuts.indexOf(a.statut) - ordreStatuts.indexOf(b.statut),
}

/** Figma : « Admin Clients & factures » (1325:171998). */
export function Clients() {
  const { dossiers, commandes, reclamations, abonnements = [], siteInstalle, comptes = [] } = useAdmin()
  const [triClients, setTriClients] = useState<keyof typeof trisClients>('nom')
  const [triFactures, setTriFactures] = useState<keyof typeof trisFactures>('recentes')
  const [triPlaintes, setTriPlaintes] = useState<keyof typeof trisPlaintes>('ouvertes')
  const complet = !serveurActif || siteInstalle
  const meme = (c: Client, x: { client: string; telephone: string }) =>
    serveurActif ? x.telephone === c.telephone : x.client === c.nom
  const colonnes = ['Client', 'Téléphone', 'Commune', 'Demandes', 'Commandes', ...(complet ? ['Abonnement TPE'] : [])]
  const actives = commandes.filter((c) => c.statut !== 'annulee')
  const clients = (serveurActif ? clientsDe(dossiers, commandes, abonnements, comptes) : clientsFictifs)
    .map((c) => ({
      ...c,
      demandes: dossiers.filter((d) => meme(c, d)).length,
      commandes: actives.filter((x) => meme(c, x)).length,
    }))
    .sort((a, b) => {
      if (triClients === 'demandes' || triClients === 'commandes') return b[triClients] - a[triClients] || alpha(a.nom, b.nom)
      if (triClients === 'commune') return Number(!a.zone) - Number(!b.zone) || alpha(a.zone, b.zone) || alpha(a.nom, b.nom)
      return triClients === 'nom' ? alpha(a.nom, b.nom) : alpha(b.nom, a.nom)
    })
  const factures = [...actives].sort(comparerFactures[triFactures])
  // Les messages arrivent du plus récent au plus ancien.
  const plaintes = triPlaintes === 'anciennes' ? [...reclamations].reverse() : [...reclamations]
  if (triPlaintes === 'ouvertes') plaintes.sort((a, b) => Number(!!a.reponse) - Number(!!b.reponse))

  return (
    <PageConsole>
      <EnTeteAdmin>Clients & factures</EnTeteAdmin>
      <Carte className={styles.carteTable}>
        <div className={`${styles.entre} ${styles.enteteTable}`}>
          <h2 className={styles.h3}>Comptes clients & activité ({clients.length})</h2>
          <Tri quoi="les clients" options={trisClients} valeur={triClients} onChange={setTriClients} />
        </div>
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
                      {c.courriel && <small>Google : {c.courriel}</small>}
                    </span>
                  </span>
                </td>
                <td data-nom="Téléphone">{c.telephone}</td>
                <td data-nom="Commune">{c.zone || 'Non renseignée'}</td>
                <td data-nom="Demandes">{c.demandes}</td>
                <td data-nom="Commandes">{c.commandes}</td>
                {complet && (
                  <td data-nom="Abonnement TPE">
                    {c.abonne === 'demande' ? (
                      <Badge ton="attente">Demandé</Badge>
                    ) : c.abonne ? (
                      <Badge ton="succes">Actif</Badge>
                    ) : (
                      'Sans abonnement'
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Carte>
      <div className={styles.duo}>
        <Carte grandTitre titre={`Commandes & factures matériel (${actives.length})`}>
          <Tri quoi="les factures" options={trisFactures} valeur={triFactures} onChange={setTriFactures} />
          {factures.map((c) => (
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
        {complet && (
          <Carte grandTitre titre={`Réclamations clients (${reclamations.filter((r) => !r.reponse).length})`}>
            {reclamations.length > 1 && (
              <Tri quoi="les réclamations" options={trisPlaintes} valeur={triPlaintes} onChange={setTriPlaintes} />
            )}
            {plaintes.map((r) => (
              <Plainte key={r.id} r={r} />
            ))}
            {!reclamations.length && <p className={styles.petit}>Aucun message pour le moment.</p>}
          </Carte>
        )}
      </div>
      {serveurActif && !siteInstalle && <AInstaller />}
      {abonnements.length > 0 && (
        <Carte grandTitre titre={`Abonnements TPE (${abonnements.filter((a) => a.statut !== 'resilie').length})`}>
          {abonnements.map((a) => (
            <LigneAbonnement key={a.id} a={a} />
          ))}
        </Carte>
      )}
    </PageConsole>
  )
}

const etatsAbonnement = {
  demande: { nom: 'À activer', ton: 'attente' },
  actif: { nom: 'Actif', ton: 'succes' },
  resilie: { nom: 'Arrêté', ton: 'neutre' },
} as const

function LigneAbonnement({ a }: { a: Abonnement }) {
  const agir = useAction()
  const changer = (statut: Abonnement['statut'], texte: string) =>
    void agir(() => majAbonnement(a, statut), 'Action enregistrée', `${a.entreprise} : ${texte}`)
  return (
    <div className={`${styles.cadre} ${styles.entre}`}>
      <span>
        <b className={styles.etiquette}>{a.entreprise}</b>
        <br />
        <span className={styles.moyen}>{a.formule}</span>
        <br />
        <span className={styles.petit}>{[a.nom, a.telephone, dateHeure(a.date)].filter(Boolean).join(' · ')}</span>
      </span>
      <span className={styles.groupe}>
        <Badge ton={etatsAbonnement[a.statut].ton}>{etatsAbonnement[a.statut].nom}</Badge>
        {a.statut !== 'actif' && (
          <Bouton variante="succes" onClick={() => changer('actif', 'abonnement activé.')}>
            Activer
          </Bouton>
        )}
        {a.statut !== 'resilie' && (
          <Bouton variante="contour" onClick={() => changer('resilie', 'abonnement arrêté.')}>
            {a.statut === 'actif' ? 'Arrêter' : 'Refuser'}
          </Bouton>
        )}
      </span>
    </div>
  )
}

function Plainte({ r }: { r: Reclamation }) {
  const agir = useAction()
  const [reponse, setReponse] = useState('')
  const [erreur, setErreur] = useState('')

  function resoudre(e: FormEvent) {
    e.preventDefault()
    const texte = reponse.trim()
    if (!texte) return setErreur('Écrivez la réponse au client.')
    // Ouvert pendant le clic, sinon le navigateur bloque la fenêtre.
    if (r.telephone)
      window.open(lienWhatsappVers(r.telephone, `Bonjour, ici Hud Hud Business Services.\n${texte}`), '_blank', 'noopener')
    void agir(
      () => repondreReclamation(r, texte),
      'Action enregistrée',
      r.telephone ? 'Envoyez la réponse préparée dans WhatsApp.' : 'La réclamation est marquée comme résolue.',
    )
  }

  return (
    <div className={styles.cadre}>
      <p className={styles.entre}>
        <b className={styles.etiquette}>{r.titre}</b>
        <Badge ton={r.reponse ? 'succes' : 'orange'}>{r.reponse ? 'Résolue' : 'Ouverte'}</Badge>
      </p>
      <p className={`${styles.petit} ${styles.texteLignes}`}>{r.texte}</p>
      {r.telephone && (
        <p className={styles.petit}>
          {r.telephone} · {dateHeure(r.date!)}
        </p>
      )}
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
            maxLength={1000}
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
