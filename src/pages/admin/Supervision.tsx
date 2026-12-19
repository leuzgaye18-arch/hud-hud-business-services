import {
  ArrowRight,
  ClipboardList,
  Receipt,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react'
import adminImg from '../../assets/portraits/admin.webp'
import { Bouton } from '../../components/Bouton'
import { Badge, Carte, EnTetePage, Page, PastilleIcone } from '../../components/ui'
import {
  categoriesJournal,
  statutsDemande,
  techniciens,
  useAdmin,
} from '../../donnees/admin'
import { dateHeure, fcfa } from '../../donnees/format'
import { totalDe, useMagasin } from '../../donnees/magasin'
import styles from './admin.module.css'

/** Console d'administration : vue globale de supervision. */
export function Supervision() {
  const { demandes, journal } = useAdmin()
  const { commandes } = useMagasin()

  const nouvelles = demandes.filter((d) => d.statut === 'nouvelle')
  const actives = demandes.filter((d) => d.statut !== 'terminee').length
  const dispos = techniciens.filter((t) => t.dispo).length
  const caCommandes = commandes
    .filter((c) => c.statut !== 'annulee')
    .reduce((s, c) => s + totalDe(c.articles, c.livraison.mode), 0)

  return (
    <Page>
      <EnTetePage
        titre="Console d’administration"
        actions={
          <Bouton variante="primaire" taille="large" to="/admin/affectations">
            Gérer les affectations
            <ArrowRight size={16} aria-hidden="true" />
          </Bouton>
        }
      >
        Supervision des demandes, des techniciens, du catalogue boutique et de la facturation (démonstration locale).
      </EnTetePage>

      <Carte>
        <div className={styles.profil}>
          <div className={styles.identite}>
            <img src={adminImg} alt="" />
            <div>
              <h2>Coordination centrale</h2>
              <p>Hud Hud Business Services · Dakar & banlieue</p>
            </div>
          </div>
          <Badge ton="succes">Supervision active</Badge>
        </div>
      </Carte>

      <div className={styles.stats}>
        <div className={styles.stat}>
          <PastilleIcone icone={ClipboardList} ton="attente" taille={42} />
          <div>
            <strong>{actives}</strong>
            <span>Dossier(s) actif(s)</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Users} ton="info" taille={42} />
          <div>
            <strong>{dispos}/{techniciens.length}</strong>
            <span>Technicien(s) dispo</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Receipt} ton="orange" taille={42} />
          <div>
            <strong>{commandes.length}</strong>
            <span>Commande(s) boutique</span>
          </div>
        </div>
        <div className={styles.stat}>
          <PastilleIcone icone={Wallet} ton="succes" taille={42} />
          <div>
            <strong>{fcfa(caCommandes)}</strong>
            <span>CA boutique (hors annulées)</span>
          </div>
        </div>
      </div>

      <div className={styles.colonnes}>
        <Carte titre={`Demandes à affecter (${nouvelles.length})`}>
          {nouvelles.length === 0 ? (
            <p>Toutes les demandes récentes sont affectées à un technicien.</p>
          ) : (
            <div className={styles.liste}>
              {nouvelles.map((d) => (
                <Carte key={d.code}>
                  <div className={styles.ligneHaut}>
                    <div className={styles.titreLigne}>
                      <h3>{d.code}</h3>
                      <Badge ton={statutsDemande[d.statut].ton}>{statutsDemande[d.statut].nom}</Badge>
                    </div>
                    <span>{d.estimation}</span>
                  </div>
                  <p>
                    <strong>{d.service}</strong> — {d.client} ({d.zone})
                  </p>
                  <div className={styles.actions}>
                    <Bouton variante="marine" taille="petit" to="/admin/affectations">
                      <Wrench size={14} aria-hidden="true" />
                      Affecter un technicien
                    </Bouton>
                  </div>
                </Carte>
              ))}
            </div>
          )}
        </Carte>

        <Carte titre="Équipe terrain">
          <div className={styles.liste}>
            {techniciens.map((t) => (
              <div key={t.id} className={styles.tech}>
                <img src={t.photo} alt="" />
                <div>
                  <strong>{t.nom}</strong>
                  <p>{t.specialite} · {t.zone}</p>
                </div>
                <Badge ton={t.dispo ? 'succes' : 'neutre'}>
                  {t.dispo ? 'Dispo' : 'Occupé'}
                </Badge>
              </div>
            ))}
          </div>
        </Carte>
      </div>

      <Carte titre="Dernières opérations du journal">
        <div className={styles.liste}>
          {journal.slice(0, 4).map((e) => (
            <div key={e.id} className={styles.entree}>
              <div className={styles.entreeMeta}>
                <Badge ton={categoriesJournal[e.categorie].ton}>{categoriesJournal[e.categorie].nom}</Badge>
                <span>{dateHeure(e.date)}</span>
                <span>· {e.acteur}</span>
              </div>
              <p>{e.message}</p>
            </div>
          ))}
        </div>
        <div className={styles.actions}>
          <Bouton variante="contour" taille="large" to="/admin/journal">
            Voir tout le journal
          </Bouton>
          <Bouton variante="contour" taille="large" to="/admin/catalogue">
            Gérer le catalogue
          </Bouton>
          <Bouton variante="contour" taille="large" to="/admin/facturation">
            Voir la facturation
          </Bouton>
        </div>
      </Carte>
    </Page>
  )
}
