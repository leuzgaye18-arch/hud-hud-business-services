import { CheckCircle2, FileText, Package, Receipt, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import {
  Badge,
  Carte,
  EnTetePage,
  EtatVide,
  Filtres,
  Lignes,
  Liste,
  Page,
  PastilleIcone,
} from '../../components/ui'
import { journaliserFacturation } from '../../donnees/admin'
import { dateHeure, fcfa } from '../../donnees/format'
import {
  changerStatutCommande,
  nomMoyen,
  statuts,
  totalDe,
  useMagasin,
  type Statut,
} from '../../donnees/magasin'
import styles from './admin.module.css'

type Filtre = 'toutes' | Statut

const filtres: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'preparation', libelle: 'En préparation' },
  { valeur: 'livraison', libelle: 'En livraison' },
  { valeur: 'livree', libelle: 'Livrées' },
  { valeur: 'annulee', libelle: 'Annulées' },
]

/** Supervision de la facturation et des commandes boutique. */
export function Facturation() {
  const { commandes } = useMagasin()
  const notifier = useNotifier()
  const [filtre, setFiltre] = useState<Filtre>('toutes')

  const visibles = filtre === 'toutes' ? commandes : commandes.filter((c) => c.statut === filtre)
  const encaisse = commandes
    .filter((c) => c.statut === 'livree')
    .reduce((s, c) => s + totalDe(c.articles, c.livraison.mode), 0)
  const enCours = commandes
    .filter((c) => c.statut === 'preparation' || c.statut === 'livraison')
    .reduce((s, c) => s + totalDe(c.articles, c.livraison.mode), 0)

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Admin', vers: '/admin' },
          { libelle: 'Facturation' },
        ]}
        titre="Facturation & commandes"
      >
        Suivez les commandes boutique, mettez à jour leur statut et ouvrez les reçus ou factures conformes.
      </EnTetePage>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <PastilleIcone icone={Receipt} ton="info" taille={42} />
          <div>
            <strong>{commandes.length}</strong>
            <span>Facture(s) émise(s)</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={CheckCircle2} ton="succes" taille={42} />
          <div>
            <strong>{fcfa(encaisse)}</strong>
            <span>Commandes livrées</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Package} ton="orange" taille={42} />
          <div>
            <strong>{fcfa(enCours)}</strong>
            <span>En cours de traitement</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Wallet} ton="attente" taille={42} />
          <div>
            <strong>{commandes.filter((c) => c.statut === 'annulee').length}</strong>
            <span>Annulée(s)</span>
          </div>
        </div>
      </div>

      <Filtres label="Filtrer les factures" options={filtres} valeur={filtre} onChange={setFiltre} />

      {visibles.length === 0 ? (
        <Carte>
          <EtatVide icone={Receipt} titre="Aucune commande pour ce filtre">
            Essayez un autre statut pour consulter l’historique de facturation.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.liste}>
          {visibles.map((c) => {
            const st = statuts[c.statut]
            const total = totalDe(c.articles, c.livraison.mode)
            return (
              <Carte key={c.numero}>
                <div className={styles.ligneHaut}>
                  <div className={styles.titreLigne}>
                    <h2>{c.facture}</h2>
                    <Badge ton={st.ton}>{st.nom}</Badge>
                  </div>
                  <strong className={styles.montant}>{fcfa(total)}</strong>
                </div>

                <Lignes
                  lignes={[
                    { nom: 'Commande', valeur: c.numero, code: true },
                    { nom: 'Client', valeur: c.livraison.nom || 'Client Hud Hud' },
                    { nom: 'Date', valeur: dateHeure(c.date) },
                    { nom: 'Paiement', valeur: nomMoyen(c) },
                  ]}
                />

                <div className={styles.controlesLigne}>
                  <Liste
                    label="Mettre à jour le statut"
                    value={c.statut}
                    onChange={(e) => {
                      const next = e.target.value as Statut
                      changerStatutCommande(c.numero, next)
                      journaliserFacturation(
                        `Commande ${c.numero} (${c.facture}) passée à « ${statuts[next].nom} ».`,
                      )
                      notifier('Statut commande modifié', `${c.numero} → ${statuts[next].nom}`)
                    }}
                  >
                    {(Object.keys(statuts) as Statut[]).map((cle) => (
                      <option key={cle} value={cle}>
                        {statuts[cle].nom}
                      </option>
                    ))}
                  </Liste>

                  <Bouton variante="contour" taille="large" to={`/client/commandes/${c.numero}/recu`}>
                    <Receipt size={16} aria-hidden="true" />
                    Reçu
                  </Bouton>

                  <Bouton variante="marine" taille="large" to={`/client/commandes/${c.numero}/facture`}>
                    <FileText size={16} aria-hidden="true" />
                    Facture
                  </Bouton>
                </div>
              </Carte>
            )
          })}
        </div>
      )}
    </Page>
  )
}
