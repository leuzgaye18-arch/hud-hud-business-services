import { Bell, Copy, FileText, Gift, Recycle, RefreshCw, Send, Star } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { CODE_DEMO, PARRAINAGE } from '../../donnees/promo'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, EnTetePage, Encart, EtatVide, Filtres, Page, Zone } from '../../components/ui'
import { factureEnRetard, rythmes } from '../../donnees/contrats'
import { dateFr } from '../../donnees/dates'
import { dossiers } from '../../donnees/dossiers'
import {
  oublierEspace,
  rafraichirEspace,
  rechargerEspace,
  useCommandesClient,
  useEspaceClient,
  type AbonnementClient,
  type DemandeClient,
  type FideliteClient,
  type ParrainageClient,
  type RepriseClient,
} from '../../donnees/espaceClient'
import { statutsReprise } from '../../donnees/reprises'
import { etatConsole } from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import { connecter, useMagasin } from '../../donnees/magasin'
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

/** Compte de démonstration : les dossiers de la maquette. */
const dossiersDemo: DemandeClient[] = dossiers.map((d) => ({ code: d.code, complet: true, groupe: d.statut, badge: d.badge, objet: d.objet, resume: d.resume }))

const etatAbonnement = { demande: ['Demande reçue', 'attente'], actif: ['Actif', 'succes'], resilie: ['Arrêté', 'neutre'] } as const

const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })

/** Données communes aux rubriques de l'espace client. */
function useDonnees() {
  const { session } = useMagasin()
  const espace = useEspaceClient()
  const { commandes } = useCommandesClient()
  const actif = espace !== null
  // Statuts à jour à chaque visite de l'espace.
  useEffect(() => {
    if (actif) rafraichirEspace()
  }, [actif])

  // espace nul : compte de démonstration. Sinon les vraies données du compte Google.
  const reel = espace?.etat === 'pret' ? espace.espace : null
  const demandes = espace ? (reel?.demandes ?? []) : dossiersDemo
  const actives = commandes.filter((c) => c.statut !== 'annulee')
  const anciennes = reel?.anciennesCommandes ?? []
  const abonnements = reel?.abonnements ?? []
  const reponses = (reel?.messages ?? []).filter((m) => m.reponse)
  // Compte de démonstration : un filleul déjà récompensé.
  const parrainage = espace ? reel?.parrainage : { code: CODE_DEMO, filleuls: 1, gagnes: 1, disponible: PARRAINAGE, enCours: 0 }
  // Migration 0029 : points de fidélité et reprises (démo : des points déjà gagnés, une offre à regarder).
  const fidelite = espace ? reel?.fidelite : { solde: 1250, gagnes: 1250, enCours: 0 }
  const reprises: RepriseClient[] = espace
    ? (reel?.reprises ?? [])
    : etatConsole()
        .reprises.filter((r) => r.telephone === '+221 77 410 33 90')
        .map((r) => ({ code: r.code, modele: r.modele, statut: r.statut, offre: r.offre ?? null, creeLe: r.creeLe }))
  return { session, espace, demandes, actives, anciennes, abonnements, reponses, parrainage, fidelite, reprises }
}

type Donnees = ReturnType<typeof useDonnees>

function ErreurChargement({ espace }: { espace: Donnees['espace'] }) {
  if (espace?.etat !== 'erreur') return null
  return (
    <Encart ton="erreur" rond={false} role="alert">
      Vos données n’ont pas pu être chargées.{' '}
      <button type="button" className={styles.relire} onClick={() => void rechargerEspace()}>
        <RefreshCw size={14} aria-hidden="true" />
        Réessayer
      </button>
    </Encart>
  )
}

const prenom = (nom: string) => nom.trim().split(/\s+/)[0] ?? ''

/** Figma : « Phase 3 · Tableau de bord » (1983:26771). Ce qui attend une action, puis les raccourcis. */
export function Espace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const enCours = d.demandes.filter((x) => x.groupe !== 'termine')
  const prochaine = enCours.find((x) => x.groupe === 'attente') ?? enCours[0]
  const chargement = d.espace?.etat === 'chargement'

  return (
    <Page>
      <EnTetePage titre="Tableau de bord">
        Bonjour {prenom(d.session.nom)}. Voici ce qui attend une action.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />

      <section className={styles.prochaine} aria-label="Prochaine étape">
        {prochaine ? (
          <>
            <p className={styles.surtitre}>Prochaine étape · {prochaine.badge}</p>
            <p className={styles.action}>
              Suivre le dossier <span className={styles.code}>{prochaine.code}</span> · {prochaine.objet}
            </p>
            <Bouton variante="primaire" to={`/client/suivi/${prochaine.code}`}>
              Voir le suivi
            </Bouton>
          </>
        ) : (
          <>
            <p className={styles.surtitre}>Prochaine étape</p>
            <p className={styles.action}>{chargement ? 'Chargement de vos dossiers…' : 'Aucune action en attente. Un appareil à réparer ?'}</p>
            <Bouton variante="primaire" to="/client/devis">
              Demander un devis
            </Bouton>
          </>
        )}
      </section>

      <Carte titre={`Demandes en cours (${enCours.length})`}>
        {enCours.length ? (
          <ListeDemandes demandes={enCours.slice(0, 3)} />
        ) : (
          <p>{chargement ? 'Chargement de vos demandes…' : 'Aucune demande en cours.'}</p>
        )}
        {enCours.length > 3 && (
          <p>
            <Link to="/client/espace/demandes">Voir toutes les demandes</Link>
          </p>
        )}
      </Carte>

      <section className={styles.raccourcis} aria-labelledby="mon-materiel">
        <h2 id="mon-materiel">Mon matériel</h2>
        <div>
          <Bouton variante="contour" to="/client/parc">
            Mes équipements
          </Bouton>
          <Bouton variante="primaire" to="/client/devis">
            Demander un dépannage
          </Bouton>
          <Bouton variante="contour" to="/client/abonnements">
            Contrats de maintenance
          </Bouton>
        </div>
      </section>

      <section className={styles.raccourcis} aria-labelledby="suivre-aussi">
        <h2 id="suivre-aussi">Suivre aussi</h2>
        <div>
          <Bouton variante="contour" to="/client/espace/garanties">
            Garanties et abonnements
          </Bouton>
          <Bouton variante="contour" to="/client/carnet">
            Historique des réparations
          </Bouton>
          <Bouton variante="contour" to="/client/espace/notifications">
            Notifications
          </Bouton>
          <Bouton variante="contour" to="/client/commandes">
            Mes commandes
          </Bouton>
        </div>
      </section>
    </Page>
  )
}

function ListeDemandes({ demandes }: { demandes: DemandeClient[] }) {
  return (
    <ul className={styles.liste}>
      {demandes.map((d) => (
        <li key={d.code} className={styles.dossier}>
          <div>
            <p className={styles.haut}>
              <b className={styles.code}>{d.code}</b>
              <Badge ton={d.badge === 'Annulée' ? 'neutre' : tonDossier[d.groupe]}>{d.badge}</Badge>
            </p>
            <p className={styles.objet}>{d.objet}</p>
            <p>{d.resume}</p>
          </div>
          <Bouton variante="contour" to={`/client/suivi/${d.code}`} aria-label={`Ouvrir le suivi ${d.code}`}>
            Ouvrir
          </Bouton>
        </li>
      ))}
    </ul>
  )
}

/** Rubrique « Demandes » : toutes les demandes de réparation, avec filtre. */
export function DemandesEspace() {
  const d = useDonnees()
  const [filtre, setFiltre] = useState<(typeof filtres)[number]['valeur']>('toutes')
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const visibles = d.demandes.filter((x) => filtre === 'toutes' || x.groupe === filtre)
  return (
    <Page>
      <EnTetePage
        titre="Mes demandes"
        actions={
          <Bouton variante="primaire" taille="large" to="/client/devis">
            Demander un devis
          </Bouton>
        }
      >
        Chaque demande garde son code de suivi.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Carte titre={`Mes demandes de réparation (${d.demandes.length})`}>
        <Filtres label="Filtrer les demandes" options={filtres} valeur={filtre} onChange={setFiltre} />
        {d.espace?.etat === 'chargement' ? (
          <p className={styles.attente}>Chargement de vos demandes…</p>
        ) : visibles.length === 0 ? (
          d.demandes.length === 0 ? (
            <EtatVide
              icone={FileText}
              titre="Aucune demande pour l’instant"
              action={
                <Bouton variante="marine" to="/client/devis">
                  Demander un devis
                </Bouton>
              }
            >
              Vos demandes de réparation apparaîtront ici avec leur code de suivi.
            </EtatVide>
          ) : (
            <EtatVide icone={FileText} titre="Aucune demande">
              Aucune demande ne correspond à ce filtre.
            </EtatVide>
          )
        ) : (
          <ListeDemandes demandes={visibles} />
        )}
      </Carte>
    </Page>
  )
}

/** Rubrique « Garanties et abonnements » : contrats de maintenance ; les garanties sont sur chaque passeport. */
export function GarantiesEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  return (
    <Page>
      <EnTetePage
        titre="Garanties et abonnements"
        actions={
          <Bouton variante="contour" taille="large" to="/client/abonnements">
            Voir les formules
          </Bouton>
        }
      >
        La garantie de chaque appareil est écrite sur son passeport, dans Mes équipements.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Carte titre={`Abonnements maintenance (${d.abonnements.filter((b) => b.statut === 'actif').length})`}>
        {d.abonnements.length ? (
          d.abonnements.map((b) => {
            const [nom, ton] = etatAbonnement[b.statut]
            return (
              <div key={b.cree_le} className={styles.commande}>
                <p>
                  <b>{b.formule}</b>
                  <Badge ton={ton}>{nom}</Badge>
                </p>
                <p>
                  {b.entreprise ? `${b.entreprise} · ` : ''}Demandé le {dateCourte(b.cree_le)}
                </p>
                {b.contrat && <ResumeContrat c={b.contrat} />}
              </div>
            )
          })
        ) : (
          <p>
            Aucun abonnement TPE actif sur ce compte. <Link to="/client/abonnements">Voir les formules</Link>
          </p>
        )}
      </Carte>
      <Carte titre="Garanties de mes appareils">
        <p>
          Dates de début et de fin, conditions et qui les a saisies : tout est sur le passeport de l’appareil.{' '}
          <Link to="/client/parc">Ouvrir mes équipements</Link> · <Link to="/client/carnet">Carnet des interventions</Link>
        </p>
      </Carte>
    </Page>
  )
}

function Reponses({ reponses, vide }: { reponses: Donnees['reponses']; vide: string }) {
  return reponses.length ? (
    <ul className={styles.reponses}>
      {reponses.map((m) => (
        <li key={m.cree_le}>
          <b>Réponse de l’équipe{m.objet ? ` · ${m.objet}` : ''}</b>
          <span>{m.reponse}</span>
          {m.repondu_le && <small>{dateCourte(m.repondu_le)}</small>}
        </li>
      ))}
    </ul>
  ) : (
    <p>{vide}</p>
  )
}

/** Rubrique « Messages » : écrire à l'équipe et lire ses réponses. */
export function MessagesEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  return (
    <Page>
      <EnTetePage titre="Messages">Une question, une réclamation : l’équipe Hud Hud vous répond ici.</EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Assistance nom={d.session.nom} contact={d.session.contact} />
      <Carte titre="Réponses de l’équipe">
        <Reponses reponses={d.reponses} vide={d.espace?.etat === 'chargement' ? 'Chargement…' : 'Aucune réponse pour l’instant.'} />
      </Carte>
    </Page>
  )
}

/** Rubrique « Notifications » : dernières réponses et état des dossiers ouverts. */
export function NotificationsEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const ouvertes = d.demandes.filter((x) => x.groupe !== 'termine')
  return (
    <Page>
      <EnTetePage titre="Notifications">Ce qui a changé sur vos dossiers et les messages de l’équipe.</EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Carte
        titre={
          <span className={styles.titre}>
            <Bell size={16} aria-hidden="true" />
            Notifications d’intervention
          </span>
        }
      >
        <Reponses
          reponses={d.reponses.slice(0, 10)}
          vide={d.espace?.etat === 'chargement' ? 'Chargement de vos données…' : 'Aucune notification récente.'}
        />
      </Carte>
      {ouvertes.length > 0 && (
        <Carte titre="Dossiers ouverts">
          <ul className={styles.etatsDossiers}>
            {ouvertes.map((x) => (
              <li key={x.code}>
                <Link to={`/client/suivi/${x.code}`} className={styles.code}>
                  {x.code}
                </Link>
                <Badge ton={tonDossier[x.groupe]}>{x.badge}</Badge>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </Page>
  )
}

/** Rubrique « Mon profil » : compte, avantages (fidélité, parrainage, reprises) et déconnexion. */
export function ProfilEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  return (
    <Page>
      <EnTetePage
        titre="Mon profil"
        actions={
          <Bouton
            variante="contour"
            taille="large"
            onClick={() => {
              connecter(null)
              oublierEspace()
              void deconnecterCompte()
            }}
          >
            Se déconnecter
          </Bouton>
        }
      >
        <span className={styles.compte}>
          Compte actif : <b>{d.session.nom}</b> · {d.session.contact}
        </span>
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <div className={styles.avantages}>
        {d.fidelite && <CarteFidelite f={d.fidelite} />}
        {d.parrainage && <CarteParrainage p={d.parrainage} />}
        <CarteReprises reprises={d.reprises} />
      </div>
    </Page>
  )
}

function CarteFidelite({ f }: { f: FideliteClient }) {
  return (
    <Carte
      titre={
        <span className={styles.titre}>
          <Star size={16} aria-hidden="true" />
          Mes points de fidélité
        </span>
      }
    >
      <p className={styles.codeParrainage}>
        <b>{f.solde.toLocaleString('fr-FR')} points</b>
        <span>soit {fcfa(f.solde)} de remise</span>
      </p>
      <p>Chaque réparation payée vous rapporte 1 % de son montant. Demandez à les utiliser au moment de payer votre prochaine réparation.</p>
      <p className={styles.discret}>
        {f.gagnes.toLocaleString('fr-FR')} points gagnés en tout
        {f.enCours > 0 && ` · ${f.enCours.toLocaleString('fr-FR')} déjà déduits d’une réparation en cours`}
      </p>
    </Carte>
  )
}

/** Migration 0029 : propositions de reprise faites avec ce compte. */
function CarteReprises({ reprises }: { reprises: RepriseClient[] }) {
  return (
    <Carte
      titre={
        <span className={styles.titre}>
          <Recycle size={16} aria-hidden="true" />
          Faire reprendre un appareil
        </span>
      }
    >
      {reprises.length ? (
        <ul className={styles.listeReprises}>
          {reprises.map((r) => (
            <li key={r.code}>
              <Link to={`/client/reprise/${r.code}`}>{r.modele}</Link>
              <Badge ton={statutsReprise[r.statut].ton}>{statutsReprise[r.statut].nom}</Badge>
              {r.offre ? <span>Offre : {fcfa(r.offre)}</span> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p>Vendez-nous votre ancien téléphone, ordinateur ou tablette : nous vous faisons une offre en argent.</p>
      )}
      <Bouton variante="contour" to="/client/reprise">
        Proposer un appareil
      </Bouton>
    </Carte>
  )
}

/** Migration 0026 : code de parrainage à partager ; 2 000 FCFA pour le filleul et pour le parrain. */
function CarteParrainage({ p }: { p: ParrainageClient }) {
  const notifier = useNotifier()
  const message = `Je fais réparer mes appareils chez Hud Hud. Avec mon code ${p.code}, tu as ${fcfa(PARRAINAGE)} de remise sur ta première réparation : ${location.origin}/client/devis`
  return (
    <Carte
      titre={
        <span className={styles.titre}>
          <Gift size={16} aria-hidden="true" />
          Parrainez vos proches
        </span>
      }
    >
      <p>
        Votre proche a {fcfa(PARRAINAGE)} de remise sur sa première réparation. Vous recevez {fcfa(PARRAINAGE)} sur votre prochaine
        réparation dès que la sienne est payée.
      </p>
      <p className={styles.codeParrainage}>
        <b>{p.code}</b>
        <button
          type="button"
          onClick={() =>
            void navigator.clipboard?.writeText(p.code).then(
              () => notifier('Code copié', 'Collez-le dans votre message.'),
              () => notifier('Copie impossible', 'Notez le code à la main.'),
            )
          }
        >
          <Copy size={14} aria-hidden="true" /> Copier
        </button>
      </p>
      <BoutonExterne href={`https://wa.me/?text=${encodeURIComponent(message)}`}>Partager sur WhatsApp</BoutonExterne>
      <p className={styles.discret}>
        {p.filleuls === 0
          ? 'Aucun proche parrainé pour l’instant.'
          : `${p.filleuls} proche${p.filleuls > 1 ? 's' : ''} parrainé${p.filleuls > 1 ? 's' : ''} · ${p.gagnes} récompense${p.gagnes > 1 ? 's' : ''} gagnée${p.gagnes > 1 ? 's' : ''}`}
        {p.disponible > 0 && ` · ${fcfa(p.disponible)} à utiliser sur votre prochaine demande`}
        {p.enCours > 0 && ` · ${fcfa(p.enCours)} déjà réservés sur une réparation en cours`}
      </p>
    </Carte>
  )
}

/** Migration 0024 : prochaine visite, dernier compte rendu et factures du contrat d'entretien. */
function ResumeContrat({ c }: { c: NonNullable<AbonnementClient['contrat']> }) {
  const prochaine = c.visites
    .filter((v) => v.statut === 'a_planifier' || v.statut === 'planifiee')
    .sort((a, b) => (a.prevueLe ?? `${a.mois}T99`).localeCompare(b.prevueLe ?? `${b.mois}T99`))[0]
  const derniere = c.visites.filter((v) => v.statut === 'faite').sort((a, b) => (b.faiteLe ?? '').localeCompare(a.faiteLe ?? ''))[0]
  const aRegler = c.factures.filter((f) => !f.paiement)
  return (
    <>
      <p>
        {fcfa(c.prixMensuel)}/mois · paiement {rythmes[c.rythme].nom.toLowerCase()} · {c.visitesMois} visite{c.visitesMois > 1 && 's'}/mois
        {c.referent && ` · technicien : ${c.referent}`}
      </p>
      <p>
        Prochaine visite :{' '}
        {prochaine ? (prochaine.prevueLe ? dateFr(prochaine.prevueLe) : 'date bientôt fixée par notre équipe') : 'aucune pour le moment'}
      </p>
      {derniere && (
        <p>
          Dernière visite{derniere.faiteLe && ` (${dateFr(derniere.faiteLe, false).toLowerCase()})`} : {derniere.compteRendu}
        </p>
      )}
      <p>
        <Link to="/client/factures">
          {aRegler.length
            ? `${aRegler.length} facture${aRegler.length > 1 ? 's' : ''} à régler${aRegler.some((f) => factureEnRetard(f)) ? ' (en retard)' : ''}`
            : 'Factures du contrat'}
        </Link>
      </p>
    </>
  )
}

function Assistance({ nom, contact }: { nom: string; contact: string }) {
  const notifier = useNotifier()
  const { installe } = useSite()
  const espaceActif = useEspaceClient() !== null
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
        if (espaceActif) void rechargerEspace()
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
