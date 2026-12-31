import { Package, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Badge, Carte, Encart, EnTetePage, EtatVide, Filtres, Page, type Ton } from '../../components/ui'
import { dateLongue, fcfa } from '../../donnees/format'
import { factureEnRetard, formulesContrat, periodeFr } from '../../donnees/contrats'
import { dateFr } from '../../donnees/dates'
import { dossiers } from '../../donnees/dossiers'
import { useCommandesClient, useEspaceClient, type EspaceClient } from '../../donnees/espaceClient'
import { statuts, totalCommandeClient, type Commande, type Statut } from '../../donnees/magasin'
import { contact } from '../../mise-en-page/contact'
import styles from './listes.module.css'

const filtres = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'preparation', libelle: 'En préparation' },
  { valeur: 'livraison', libelle: 'En livraison' },
  { valeur: 'livree', libelle: 'Livrées' },
] as const

type Filtre = (typeof filtres)[number]['valeur'] & ('toutes' | Statut)

function Onglets({ commandes }: { commandes: Commande[] }) {
  const espace = useEspaceClient()
  const reel = espace ? (espace.etat === 'pret' ? espace.espace : null) : undefined
  return (
    <nav className={styles.onglets} aria-label="Commandes et factures">
      <NavLink to="/client/commandes">Commandes ({commandes.length})</NavLink>
      <NavLink to="/client/factures">Factures ({facturesDe(commandes, reel).length})</NavLink>
    </nav>
  )
}

/** Figma : « Client Mes commandes » (1325:172727). */
export function Commandes() {
  const { commandes } = useCommandesClient()
  const espace = useEspaceClient()
  // Commandes passées avec le numéro avant l'ouverture du compte : listées, sans détail.
  const anciennes = espace?.etat === 'pret' ? espace.espace.anciennesCommandes : []
  const [filtre, setFiltre] = useState<Filtre>('toutes')
  const visibles = commandes.filter((c) => filtre === 'toutes' || c.statut === filtre)

  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Mon Espace', vers: '/client/espace' }, { libelle: 'Commandes' }]} titre="Mes commandes">
        Suivez vos commandes de matériel et retrouvez vos reçus et factures.
      </EnTetePage>
      <Onglets commandes={commandes} />
      <div className={styles.bloc}>
        <Filtres label="Filtrer les commandes" options={filtres} valeur={filtre} onChange={setFiltre} />
        {visibles.length === 0 ? (
          <EtatVide icone={Package} titre="Aucune commande">
            Aucune commande ne correspond à ce filtre pour le moment.
          </EtatVide>
        ) : (
          <Tableau
            colonnes={['N° commande', 'Date', 'Articles', 'Total', 'Statut']}
            lignes={visibles.map((c) => {
              const n = c.articles.reduce((s, a) => s + a.qte, 0)
              return {
                vers: `/client/commandes/${c.numero}`,
                action: 'Voir le suivi',
                code: c.numero,
                cellules: [dateLongue(c.date), `${n} article${n > 1 ? 's' : ''}`, fcfa(totalCommandeClient(c))],
                badge: [statuts[c.statut].nom, statuts[c.statut].ton],
              }
            })}
          />
        )}
      </div>
      {anciennes.length > 0 && (
        <Carte titre={`Commandes passées avant la connexion (${anciennes.length})`}>
          <ul className={styles.anciennes}>
            {anciennes.map((c) => (
              <li key={c.numero}>
                <b>{c.numero}</b>
                <Badge ton={statuts[c.statut].ton}>{statuts[c.statut].nom}</Badge>
                <span>Passée le {dateLongue(c.date)} avec votre numéro, avant la connexion.</span>
              </li>
            ))}
          </ul>
        </Carte>
      )}
      <Encart>Besoin d’aide sur une commande ? Écrivez-nous sur WhatsApp au {contact.whatsapp}.</Encart>
    </Page>
  )
}

type LigneFacture = { numero: string; date: string; reference: string; montant: string; etat: [string, Ton]; vers: string }

/**
 * Factures des commandes, reçus des interventions et factures des contrats (migration 0024).
 * reel : espace du compte Google (null en chargement) ; undefined : compte de démonstration, avec la facture de la maquette.
 */
const facturesDe = (commandes: Commande[], reel?: EspaceClient | null): LigneFacture[] =>
  [
    ...commandes
      .filter((c) => c.statut !== 'annulee')
      .map((c): LigneFacture => ({
        numero: c.facture,
        date: c.date,
        reference: `Commande ${c.numero}`,
        montant: fcfa(totalCommandeClient(c)),
        etat: c.moyen === 'remise' ? ['À régler', 'attente'] : ['Payée', 'succes'],
        vers: `/client/commandes/${c.numero}/facture`,
      })),
    ...(reel === undefined
      ? [
          {
            numero: 'FAC-2026-0102',
            date: '2026-11-20T10:00:00',
            reference: 'Dossier HH-2026-0036',
            montant: '28 000 FCFA',
            etat: ['Payée', 'succes'] as [string, Ton],
            vers: '/client/factures/FAC-2026-0102',
          },
        ]
      : []),
    ...(reel?.interventions ?? []).flatMap((i): LigneFacture[] =>
      i.recu
        ? [
            {
              numero: i.recu.numero,
              date: i.recu.le,
              reference: `Intervention ${i.code} · ${i.appareil}`,
              montant: fcfa(i.recu.montant),
              etat: ['Reçu · payé', 'succes'],
              vers: `/client/recu/${i.code}`,
            },
          ]
        : [],
    ),
    ...(reel?.abonnements ?? []).flatMap((b) =>
      (b.contrat?.factures ?? []).map(
        (f): LigneFacture => ({
          numero: f.numero,
          date: f.emiseLe,
          reference: `Contrat ${formulesContrat[b.formule]?.court ?? b.formule} · ${periodeFr(f)}`,
          montant: fcfa(f.montant),
          etat: f.paiement ? ['Payée', 'succes'] : factureEnRetard(f) ? ['En retard', 'erreur'] : ['À régler', 'attente'],
          vers: `/client/factures/contrat/${f.numero}`,
        }),
      ),
    ),
  ].sort((a, b) => b.date.localeCompare(a.date))

type Garantie = { code: string; appareil: string; jusquAu: string; mois: number; active: boolean }

/** Figma : « Client Mes factures » (1325:172747). */
export function Factures() {
  const { commandes } = useCommandesClient()
  const espace = useEspaceClient()
  const reel = espace ? (espace.etat === 'pret' ? espace.espace : null) : undefined
  const lignes = facturesDe(commandes, reel)
  const garanties: Garantie[] =
    reel === undefined
      ? dossiers.flatMap((d) => (d.garantie ? [{ code: d.code, appareil: d.objet, ...d.garantie }] : []))
      : (reel?.interventions ?? []).flatMap((i) => (i.garantie && !i.retourGarantie ? [{ code: i.code, appareil: i.appareil, ...i.garantie }] : []))
  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Mon Espace', vers: '/client/espace' }, { libelle: 'Factures' }]} titre="Mes factures">
        Retrouvez vos factures et garanties écrites au même endroit.
      </EnTetePage>
      <Onglets commandes={commandes} />
      {lignes.length ? (
        <Tableau
          colonnes={['N° facture', 'Date', 'Référence', 'Montant', 'Statut']}
          lignes={lignes.map((f) => ({
            vers: f.vers,
            action: f.numero.startsWith('REC-') ? 'Voir le reçu' : 'Voir la facture',
            code: f.numero,
            cellules: [dateLongue(f.date), f.reference, f.montant],
            badge: f.etat,
          }))}
        />
      ) : (
        <EtatVide icone={Package} titre="Aucune facture pour le moment">
          Vos factures de commande, reçus d’intervention et factures de contrat apparaîtront ici.
        </EtatVide>
      )}
      {garanties.length > 0 && (
        <Carte titre="Garanties de vos appareils">
          <ul className={styles.garanties}>
            {garanties.map((g) => (
              <li key={g.code}>
                <ShieldCheck size={18} aria-hidden="true" />
                <div>
                  <b>{g.appareil}</b>
                  <p>
                    {g.active ? 'Garantie jusqu’au' : 'Garantie terminée le'} {dateFr(g.jusquAu, false).toLowerCase()} · {g.mois} mois ·
                    dossier {g.code}
                  </p>
                </div>
                {g.active ? (
                  <Link to={`/client/suivi/${g.code}`}>Signaler un problème</Link>
                ) : (
                  <Badge ton="neutre">Terminée</Badge>
                )}
              </li>
            ))}
          </ul>
        </Carte>
      )}
      <Encart>
        Chaque intervention est couverte par une garantie écrite. Un souci pendant la garantie ? Signalez-le depuis le suivi du
        dossier : le retour est sans frais.
      </Encart>
    </Page>
  )
}

type Ligne = { vers: string; action: string; code: string; cellules: string[]; badge: [string, Ton] }

/** Tableau sur ordinateur, cartes empilées sur mobile. */
export function Tableau({ colonnes, lignes }: { colonnes: string[]; lignes: Ligne[] }) {
  return (
    <Carte className={styles.carte}>
      <table className={styles.tableau}>
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th key={c}>{c}</th>
            ))}
            <th>
              <span className="visuellement-cache">Action</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {lignes.map(({ vers, action, code, cellules, badge: [nom, ton] }) => (
            <tr key={code}>
              <td data-nom={colonnes[0]}>
                <Link to={vers} className={styles.code}>
                  {code}
                </Link>
              </td>
              {cellules.map((c, i) => (
                <td key={colonnes[i + 1]} data-nom={colonnes[i + 1]}>
                  {c}
                </td>
              ))}
              <td data-nom={colonnes[cellules.length + 1]}>
                <Badge ton={ton}>{nom}</Badge>
              </td>
              <td>
                <Link to={vers} className={styles.action} aria-label={`${action} ${code}`}>
                  {action}
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Carte>
  )
}
