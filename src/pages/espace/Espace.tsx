import { Bell, FileText, Printer, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, EnTetePage, EtatVide, Filtres, Page, Zone } from '../../components/ui'
import { dossiers } from '../../donnees/dossiers'
import { fcfa } from '../../donnees/format'
import { connecter, statuts, totalDe, useMagasin } from '../../donnees/magasin'
import { useSite } from '../../donnees/site'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { deconnecterCompte, envoyerMessageServeur, ErreurEnvoi } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import styles from './Espace.module.css'

const filtres = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'attente', libelle: 'En attente' },
  { valeur: 'cours', libelle: 'En cours' },
  { valeur: 'termine', libelle: 'Terminées' },
] as const

const tonDossier = { attente: 'attente', cours: 'orange', termine: 'succes' } as const

/** Figma : « Client Mon Espace » (1325:170284). */
export function Espace() {
  const { session, commandes } = useMagasin()
  const [filtre, setFiltre] = useState<(typeof filtres)[number]['valeur']>('toutes')
  if (!session) return <Navigate to="/client/connexion" replace />

  const visibles = dossiers.filter((d) => filtre === 'toutes' || d.statut === filtre)
  const actives = commandes.filter((c) => c.statut !== 'annulee')

  return (
    <Page>
      <EnTetePage
        titre="Mon espace client & historique"
        actions={
          <Bouton variante="contour" taille="large" onClick={() => {
            connecter(null)
            void deconnecterCompte()
          }}>
            Se déconnecter
          </Bouton>
        }
      >
        <span className={styles.compte}>
          Compte actif : <b>{session.nom}</b>
        </span>
      </EnTetePage>

      <Carte
        titre={
          <span className={styles.titre}>
            <Bell size={16} aria-hidden="true" />
            Notifications d’intervention
          </span>
        }
      >
        <p>Aucune notification récente.</p>
      </Carte>

      <div className={styles.colonnes}>
        <Carte titre={`Mes demandes de réparation (${dossiers.length})`}>
          <Filtres label="Filtrer les demandes" options={filtres} valeur={filtre} onChange={setFiltre} />
          {visibles.length === 0 ? (
            <EtatVide icone={FileText} titre="Aucune demande">
              Aucune demande ne correspond à ce filtre.
            </EtatVide>
          ) : (
            <ul className={styles.liste}>
              {visibles.map((d) => (
                <li key={d.code} className={styles.dossier}>
                  <div>
                    <p className={styles.haut}>
                      <b className={styles.code}>{d.code}</b>
                      <Badge ton={tonDossier[d.statut]}>{d.badge}</Badge>
                    </p>
                    <p className={styles.objet}>{d.objet}</p>
                    <p>{d.resume}</p>
                  </div>
                  <Bouton variante="marine" to={`/client/suivi/${d.code}`} aria-label={`Ouvrir le suivi ${d.code}`}>
                    Ouvrir suivi
                  </Bouton>
                </li>
              ))}
            </ul>
          )}
        </Carte>

        <div className={styles.cote}>
          <Carte
            titre={
              <Link to="/client/commandes" className={styles.titre}>
                <FileText size={16} aria-hidden="true" />
                Commandes & factures ({actives.length})
              </Link>
            }
          >
            {actives.slice(0, 2).map((c) => {
              const livree = c.statut === 'livree'
              const n = c.articles.reduce((s, a) => s + a.qte, 0)
              return (
                <div key={c.numero} className={styles.commande}>
                  <p>
                    <b>{livree ? c.facture : c.numero}</b>
                    <span className={livree ? styles.livree : styles.encours}>{statuts[c.statut].nom}</span>
                  </p>
                  <p>
                    {n} article{n > 1 ? 's' : ''} · {c.articles.map((a) => a.nom).join(', ')}
                  </p>
                  <p>
                    <b className={styles.code}>{fcfa(totalDe(c.articles, c.livraison.mode))}</b>
                    <Link to={`/client/commandes/${c.numero}${livree ? '/facture' : ''}`}>
                      <Printer size={14} aria-hidden="true" />
                      {livree ? 'Facture' : 'Détail'}
                    </Link>
                  </p>
                </div>
              )
            })}
          </Carte>
          <Carte titre="Abonnements maintenance (0)">
            <p>
              Aucun abonnement TPE actif sur ce compte. <Link to="/client/abonnements">Voir les formules</Link>
            </p>
          </Carte>
        </div>
      </div>

      <Assistance nom={session.nom} contact={session.contact} />
    </Page>
  )
}

function Assistance({ nom, contact }: { nom: string; contact: string }) {
  const notifier = useNotifier()
  const { installe } = useSite()
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  async function envoyer(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const champs = new FormData(form)
    const lire = (c: string) => String(champs.get(c)).trim()
    if (lire('message').length < 5) {
      setErreur('Expliquez votre besoin en quelques mots.')
      return
    }
    const numero = lireNumero(contact)
    // Un compte ouvert avec un courriel n'a pas de numéro où répondre : il passe par WhatsApp.
    if (installe && 'numero' in numero) {
      setEnvoi(true)
      try {
        await envoyerMessageServeur({
          nom,
          telephone: numero.numero,
          message: lire('message'),
          objet: lire('objet'),
          dossier: lire('dossier'),
        })
        notifier('Message envoyé', 'Votre message a bien été transmis à l’équipe Hud Hud.')
        form.reset()
      } catch (cause) {
        setErreur(cause instanceof ErreurEnvoi ? cause.message : 'Le message n’est pas parti. Réessayez, ou écrivez-nous sur WhatsApp.')
      }
      return setEnvoi(false)
    }
    const texte = [
      `Bonjour Hud Hud, je suis ${nom} (${contact}).`,
      lire('objet') && `Objet : ${lire('objet')}`,
      lire('dossier') && `Dossier : ${lire('dossier')}`,
      lire('message'),
    ]
      .filter(Boolean)
      .join('\n')
    window.open(lienWhatsapp(texte), '_blank', 'noreferrer')
    notifier('Message préparé', 'Envoyez-le depuis WhatsApp pour le transmettre à Hud Hud.', 'info')
    form.reset()
  }

  return (
    <Carte titre="Assistance & réclamations">
      <form className={styles.assistance} onSubmit={envoyer} onChange={() => setErreur('')} noValidate>
        <Champ masquerLabel label="Objet de votre demande" placeholder="Objet de votre demande" name="objet" maxLength={120} />
        <Champ masquerLabel label="Code dossier (optionnel)" placeholder="Code dossier (optionnel)" name="dossier" maxLength={40} />
        <Zone
          masquerLabel
          label="Expliquez votre besoin à l’équipe Hud Hud"
          placeholder="Expliquez votre besoin à l’équipe Hud Hud..."
          name="message"
          maxLength={2000}
          erreur={erreur}
        />
        <Bouton type="submit" variante="marine" taille="large" chargement={envoi}>
          <Send size={16} aria-hidden="true" />
          Envoyer
        </Bouton>
      </form>
    </Carte>
  )
}
