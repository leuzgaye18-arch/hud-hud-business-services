import { BellRing, Package } from 'lucide-react'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Chronologie, EnTetePage, EtatVide, Filtres, Lignes, LigneTotal, Modale, type Jalon, type Ton } from '../../components/ui'
import {
  journaliser,
  majCommande,
  statutsCommande,
  totalCommande,
  useConsole,
  type CommandeConsole,
  type StatutCommande,
} from '../../donnees/console'
import { dateHeure, dateLongue, fcfa } from '../../donnees/format'
import { Tableau } from '../commande/Commandes'
import { PageIntrouvable } from '../PageIntrouvable'

const cles = Object.keys(statutsCommande) as StatutCommande[]
const aLaRemise = (c: CommandeConsole) => c.paiement === 'À la livraison'

const etatFacture = (c: CommandeConsole): [string, Ton] =>
  c.statut === 'annulee' ? ['Annulée', 'neutre'] : aLaRemise(c) && c.statut !== 'livree' ? ['En attente', 'attente'] : ['Payée', 'succes']

const echeance = (c: CommandeConsole) => {
  const d = new Date(c.date)
  d.setDate(d.getDate() + 3)
  return dateLongue(d.toISOString())
}

/** Figma : « Admin Commandes » (1325:190744) et ses onglets. */
export function CommandesAdmin() {
  const { commandes } = useConsole()
  const [filtre, setFiltre] = useState<'toutes' | StatutCommande>('toutes')
  const visibles = commandes.filter((c) => filtre === 'toutes' || c.statut === filtre)
  const options = [
    { valeur: 'toutes' as const, libelle: `Toutes (${commandes.length})` },
    ...cles.map((s) => ({ valeur: s, libelle: `${statutsCommande[s].filtre} (${commandes.filter((c) => c.statut === s).length})` })),
  ]

  return (
    <PageConsole>
      <EnTetePage fil={[{ libelle: 'Clients & factures', vers: '/admin/clients' }, { libelle: 'Commandes' }]} titre="Commandes matériel">
        Suivez la préparation, la livraison et le paiement des commandes de matériel.
      </EnTetePage>
      <Filtres label="Filtrer les commandes" options={options} valeur={filtre} onChange={setFiltre} />
      {visibles.length === 0 ? (
        <EtatVide icone={Package} titre="Aucune commande">
          Aucune commande ne correspond à ce filtre pour le moment.
        </EtatVide>
      ) : (
        <Tableau
          colonnes={['N° commande', 'Client', 'Total', 'Paiement', 'Statut']}
          lignes={visibles.map((c) => ({
            vers: `/admin/commandes/${c.numero}`,
            action: 'Voir le détail',
            code: c.numero,
            cellules: [c.client, fcfa(totalCommande(c)), c.paiement],
            badge: [statutsCommande[c.statut].nom, statutsCommande[c.statut].ton],
          }))}
        />
      )}
    </PageConsole>
  )
}

const Articles = ({ c, titre }: { c: CommandeConsole; titre: string }) => (
  <Carte titre={titre}>
    <Lignes lignes={c.lignes.map(([nom, prix]) => ({ nom, valeur: fcfa(prix) }))} />
    <LigneTotal>{fcfa(totalCommande(c))}</LigneTotal>
  </Carte>
)

function jalonsDe(c: CommandeConsole): Jalon[] {
  const remise = aLaRemise(c)
  const recue: Jalon = {
    titre: 'Commande reçue',
    texte: remise ? 'Paiement à la livraison choisi' : `Payée par ${c.paiement}`,
    date: dateHeure(c.date),
    etat: 'fait',
  }
  if (c.statut === 'annulee') return [recue, { titre: 'Commande annulée', etat: 'cours' }]
  const rang = { aPreparer: 0, preparation: 0, prete: 1, livree: 3 }[c.statut]
  const etat = (i: number): Jalon['etat'] => (i < rang ? 'fait' : i === rang ? 'cours' : 'attente')
  return [
    recue,
    {
      titre: 'Préparation en atelier',
      texte: c.statut === 'aPreparer' ? 'À lancer par l’équipe Hud Hud' : rang === 0 ? 'En cours' : 'Terminée',
      etat: etat(0),
    },
    { titre: 'Livraison', texte: `Créneau : ${c.creneau}`, etat: etat(1) },
    ...(remise ? [{ titre: 'Paiement encaissé', texte: 'À la remise du matériel', etat: etat(2) }] : []),
  ]
}

const suite: Partial<Record<StatutCommande, [StatutCommande, string]>> = {
  aPreparer: ['prete', 'Marquer comme prête'],
  preparation: ['prete', 'Marquer comme prête'],
  prete: ['livree', 'Marquer comme livrée'],
}

/** Figma : « Admin Détail commande » (1325:190809). */
export function DetailCommandeAdmin() {
  const { numero = '' } = useParams()
  const c = useConsole().commandes.find((x) => x.numero === numero)
  const notifier = useNotifier()
  if (!c) return <PageIntrouvable />
  const prochain = suite[c.statut]
  const [facture, tonFacture] = etatFacture(c)

  return (
    <PageConsole>
      <EnTetePage fil={[{ libelle: 'Commandes', vers: '/admin/commandes' }, { libelle: c.numero }]} titre={`Commande ${c.numero}`}>
        <p>
          Passée le {dateLongue(c.date)} par {c.client}
        </p>
        <Badge ton={statutsCommande[c.statut].ton}>{statutsCommande[c.statut].nom}</Badge>
      </EnTetePage>
      <div className={styles.principal}>
        <div className={styles.colonne}>
          <Carte titre="Suivi de la commande">
            <Chronologie jalons={jalonsDe(c)} />
          </Carte>
          <Articles c={c} titre="Articles" />
        </div>
        <div className={styles.colonne}>
          <Carte titre="Client">
            <Lignes
              lignes={[
                { nom: 'Nom', valeur: c.client },
                { nom: 'Téléphone', valeur: c.telephone },
                { nom: 'Adresse', valeur: c.adresse },
              ]}
            />
          </Carte>
          <Carte titre="Facture">
            <Lignes
              lignes={[
                { nom: 'Numéro', valeur: c.facture, code: true },
                { nom: 'Montant', valeur: fcfa(totalCommande(c)) },
                { nom: 'Statut', valeur: <Badge ton={tonFacture}>{facture}</Badge> },
              ]}
            />
          </Carte>
          <Carte>
            <div className={styles.actions}>
              {prochain && (
                <Bouton
                  taille="large"
                  onClick={() => {
                    const nom = statutsCommande[prochain[0]].nom
                    majCommande(c.numero, { statut: prochain[0] })
                    journaliser('MISE À JOUR COMMANDE', c.numero, `Nouveau statut : ${nom}.`)
                    notifier('Action enregistrée', `${c.numero} : ${nom}.`)
                  }}
                >
                  {prochain[1]}
                </Bouton>
              )}
              <Bouton to={`/admin/factures/${c.facture}`} variante="contour" taille="large">
                Voir la facture
              </Bouton>
              <Bouton
                variante="succes"
                taille="large"
                onClick={() => notifier('Démonstration', `Numéro fictif ${c.telephone} : aucun message n’est envoyé.`, 'info')}
              >
                Écrire au client sur WhatsApp
              </Bouton>
            </div>
          </Carte>
        </div>
      </div>
    </PageConsole>
  )
}

/** Figma : « Admin Détail facture » (1325:173424) et la modale de relance (1325:173480). */
export function DetailFactureAdmin() {
  const { numero = '' } = useParams()
  const c = useConsole().commandes.find((x) => x.facture === numero)
  const notifier = useNotifier()
  const [relance, setRelance] = useState(false)
  if (!c) return <PageIntrouvable />
  const [etat, ton] = etatFacture(c)
  const due = etat === 'En attente'
  const jalons: Jalon[] = [
    { titre: 'Facture émise', texte: 'Envoyée par WhatsApp au client', date: dateHeure(c.date), etat: 'fait' },
    ...(etat === 'Annulée'
      ? [{ titre: 'Facture annulée', etat: 'cours' } as Jalon]
      : ([
          due
            ? { titre: 'Paiement attendu', texte: `À la livraison ou avant le ${echeance(c)}`, etat: 'cours' }
            : { titre: 'Paiement reçu', texte: c.paiement, etat: 'fait' },
          { titre: 'Facture soldée', etat: due ? 'attente' : 'fait' },
        ] satisfies Jalon[])),
  ]

  return (
    <PageConsole>
      <EnTetePage
        fil={[
          { libelle: 'Commandes', vers: '/admin/commandes' },
          { libelle: c.numero, vers: `/admin/commandes/${c.numero}` },
          { libelle: 'Facture' },
        ]}
        titre={`Facture ${c.facture}`}
      >
        <p>
          Émise le {dateLongue(c.date)}
          {due && ` · Échéance le ${echeance(c)}`}
        </p>
        <Badge ton={ton}>{due ? 'En attente de paiement' : etat}</Badge>
      </EnTetePage>
      <div className={styles.principal}>
        <div className={styles.colonne}>
          <Articles c={c} titre="Lignes de la facture" />
          <Carte titre="Historique">
            <Chronologie jalons={jalons} />
          </Carte>
        </div>
        <div className={styles.colonne}>
          <Carte titre="Client">
            <Lignes
              lignes={[
                { nom: 'Nom', valeur: c.client },
                { nom: 'Téléphone', valeur: c.telephone },
              ]}
            />
          </Carte>
          <Carte titre="Paiement">
            <Lignes
              lignes={[
                { nom: due ? 'Moyen prévu' : 'Moyen', valeur: c.paiement },
                ...(due ? [{ nom: 'Échéance', valeur: echeance(c) }] : []),
                { nom: 'Dernière relance', valeur: c.relance ? dateHeure(c.relance) : 'Aucune' },
              ]}
            />
          </Carte>
          <Carte>
            <div className={styles.actions}>
              {due && (
                <Bouton taille="large" onClick={() => setRelance(true)}>
                  Relancer le client
                </Bouton>
              )}
              <Bouton variante="contour" taille="large" onClick={() => window.print()}>
                Télécharger le PDF
              </Bouton>
              <Bouton to="/admin/commandes" variante="contour" taille="large">
                Retour aux commandes
              </Bouton>
            </div>
          </Carte>
        </div>
      </div>
      {relance && (
        <Modale
          icone={BellRing}
          titre="Relancer le client ?"
          onFermer={() => setRelance(false)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setRelance(false)}>
                Annuler
              </Bouton>
              <Bouton
                onClick={() => {
                  majCommande(c.numero, { relance: new Date().toISOString() })
                  journaliser('RELANCE PAIEMENT', c.facture, `Rappel noté pour ${c.client}.`)
                  setRelance(false)
                  notifier('Relance enregistrée', 'Démonstration : aucun message WhatsApp n’est envoyé.')
                }}
              >
                Envoyer la relance
              </Bouton>
            </>
          }
        >
          <p>
            Un rappel de paiement pour la facture {c.facture} sera envoyé par WhatsApp à {c.client} ({c.telephone}).
          </p>
        </Modale>
      )}
    </PageConsole>
  )
}
