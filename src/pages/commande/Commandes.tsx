import { Package } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { Badge, Carte, Encart, EnTetePage, EtatVide, Filtres, Page, type Ton } from '../../components/ui'
import { dateLongue, fcfa } from '../../donnees/format'
import { useCommandesClient } from '../../donnees/espaceClient'
import { statuts, totalDe, type Commande, type Statut } from '../../donnees/magasin'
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
  return (
    <nav className={styles.onglets} aria-label="Commandes et factures">
      <NavLink to="/client/commandes">Commandes ({commandes.length})</NavLink>
      <NavLink to="/client/factures">Factures ({facturesDe(commandes).length})</NavLink>
    </nav>
  )
}

/** Figma : « Client Mes commandes » (1325:172727). */
export function Commandes() {
  const { commandes } = useCommandesClient()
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
                cellules: [dateLongue(c.date), `${n} article${n > 1 ? 's' : ''}`, fcfa(totalDe(c.articles, c.livraison.mode))],
                badge: [statuts[c.statut].nom, statuts[c.statut].ton],
              }
            })}
          />
        )}
      </div>
      <Encart>Besoin d’aide sur une commande ? Écrivez-nous sur WhatsApp au {contact.whatsapp}.</Encart>
    </Page>
  )
}

type LigneFacture = { numero: string; date: string; reference: string; montant: string; etat: [string, Ton]; vers: string }

const facturesDe = (commandes: Commande[]): LigneFacture[] =>
  [
    ...commandes
      .filter((c) => c.statut !== 'annulee')
      .map((c): LigneFacture => ({
        numero: c.facture,
        date: c.date,
        reference: `Commande ${c.numero}`,
        montant: fcfa(totalDe(c.articles, c.livraison.mode)),
        etat: c.moyen === 'remise' ? ['À régler', 'attente'] : ['Payée', 'succes'],
        vers: `/client/commandes/${c.numero}/facture`,
      })),
    {
      numero: 'FAC-2026-0102',
      date: '2026-11-20T10:00:00',
      reference: 'Dossier HH-2026-0036',
      montant: '28 000 FCFA',
      etat: ['Payée', 'succes'] as [string, Ton],
      vers: '/client/factures/FAC-2026-0102',
    },
  ].sort((a, b) => b.date.localeCompare(a.date))

/** Figma : « Client Mes factures » (1325:172747). */
export function Factures() {
  const { commandes } = useCommandesClient()
  return (
    <Page serre>
      <EnTetePage fil={[{ libelle: 'Mon Espace', vers: '/client/espace' }, { libelle: 'Factures' }]} titre="Mes factures">
        Retrouvez vos factures et garanties écrites au même endroit.
      </EnTetePage>
      <Onglets commandes={commandes} />
      <Tableau
        colonnes={['N° facture', 'Date', 'Référence', 'Montant', 'Statut']}
        lignes={facturesDe(commandes).map((f) => ({
          vers: f.vers,
          action: 'Voir la facture',
          code: f.numero,
          cellules: [dateLongue(f.date), f.reference, f.montant],
          badge: f.etat,
        }))}
      />
      <Encart>
        Chaque facture est accompagnée d’une garantie écrite. Les anciens reçus sont disponibles sur demande.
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
