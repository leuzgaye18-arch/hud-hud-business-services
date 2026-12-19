import { AlertTriangle, FileText, Package, Receipt, ShoppingCart } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, EnTetePage, EtatVide, Filtres, Lignes, Modale, Page } from '../../components/ui'
import { dateHeure, fcfa } from '../../donnees/format'
import {
  annulerCommande,
  libelles,
  nomMoyen,
  statuts,
  totalDe,
  useMagasin,
  type Statut,
} from '../../donnees/magasin'
import styles from './commande.module.css'

type Filtre = 'toutes' | Statut

const optionsFiltre: { valeur: Filtre; libelle: string }[] = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'preparation', libelle: 'En préparation' },
  { valeur: 'livraison', libelle: 'En livraison' },
  { valeur: 'livree', libelle: 'Livrées' },
  { valeur: 'annulee', libelle: 'Annulées' },
]

/** Historique et suivi des commandes client. */
export function Commandes() {
  const { commandes } = useMagasin()
  const notifier = useNotifier()
  const [filtre, setFiltre] = useState<Filtre>('toutes')
  const [aAnnuler, setAAnnuler] = useState<string | null>(null)

  const visibles = filtre === 'toutes' ? commandes : commandes.filter((c) => c.statut === filtre)

  function confirmerAnnulation() {
    if (!aAnnuler) return
    annulerCommande(aAnnuler)
    notifier('Commande annulée', aAnnuler, 'info')
    setAAnnuler(null)
  }

  return (
    <Page>
      <EnTetePage
        fil={[
          { libelle: 'Accueil', vers: '/client' },
          { libelle: 'Mes commandes' },
        ]}
        titre="Mes commandes"
        actions={
          <Bouton variante="primaire" taille="large" to="/client/materiel">
            <ShoppingCart size={16} aria-hidden="true" />
            Commander du matériel
          </Bouton>
        }
      >
        Retrouvez vos achats, vos reçus et vos factures conformes (données de démonstration stockées dans ce navigateur).
      </EnTetePage>

      <Filtres label="Filtrer les commandes" options={optionsFiltre} valeur={filtre} onChange={setFiltre} />

      {visibles.length === 0 ? (
        <Carte>
          <EtatVide
            icone={Package}
            titre="Aucune commande trouvée"
            action={
              <Bouton variante="contour" taille="large" onClick={() => setFiltre('toutes')}>
                Voir toutes les commandes
              </Bouton>
            }
          >
            Aucune commande ne correspond à ce filtre pour le moment.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.principal}>
          {visibles.map((c) => {
            const statut = statuts[c.statut]
            const total = totalDe(c.articles, c.livraison.mode)
            const resumeArticles = c.articles.map((a) => `${a.qte > 1 ? `${a.qte} × ` : ''}${a.nom}`).join(', ')
            return (
              <Carte key={c.numero}>
                <div className={styles.emetteur}>
                  <p>
                    <Link to={`/client/commandes/${c.numero}/recu`}>{c.numero}</Link>
                  </p>
                  <Badge ton={statut.ton}>{statut.nom}</Badge>
                </div>

                <Lignes
                  lignes={[
                    { nom: 'Date', valeur: dateHeure(c.date) },
                    { nom: 'Articles', valeur: resumeArticles },
                    { nom: 'Réception', valeur: libelles[c.livraison.mode].nom },
                    { nom: 'Paiement', valeur: nomMoyen(c) },
                    { nom: 'Total', valeur: fcfa(total), code: true },
                  ]}
                />

                <div className={styles.boutons}>
                  <Bouton variante="marine" taille="large" to={`/client/commandes/${c.numero}/recu`}>
                    <Receipt size={16} aria-hidden="true" />
                    Reçu & détail
                  </Bouton>
                  <Bouton variante="contour" taille="large" to={`/client/commandes/${c.numero}/facture`}>
                    <FileText size={16} aria-hidden="true" />
                    Facture
                  </Bouton>
                  {c.statut === 'preparation' && (
                    <button
                      type="button"
                      className={styles.retirer}
                      onClick={() => setAAnnuler(c.numero)}
                    >
                      Annuler la commande
                    </button>
                  )}
                </div>
              </Carte>
            )
          })}
        </div>
      )}

      {aAnnuler && (
        <Modale
          icone={AlertTriangle}
          titre={`Annuler ${aAnnuler} ?`}
          onFermer={() => setAAnnuler(null)}
          actions={
            <>
              <Bouton variante="contour" taille="large" onClick={() => setAAnnuler(null)}>
                Garder la commande
              </Bouton>
              <Bouton variante="primaire" taille="large" onClick={confirmerAnnulation}>
                Confirmer l’annulation
              </Bouton>
            </>
          }
        >
          <p>Cette action marquera la commande comme annulée dans votre historique local.</p>
        </Modale>
      )}
    </Page>
  )
}
