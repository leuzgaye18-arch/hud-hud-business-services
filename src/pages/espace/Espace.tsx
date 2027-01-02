import { Bell, Building2, CalendarCheck, ChevronRight, ClipboardCheck, Settings, Copy, Download, FileText, Gift, MonitorCheck, Receipt, Recycle, RefreshCw, Send, ShieldCheck, ShoppingBag, Star, Wrench } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { CODE_DEMO, PARRAINAGE } from '../../donnees/promo'
import { useNotifier } from '../../components/Notifications'
import { Badge, Carte, Champ, EnTetePage, Encart, EtatVide, Page, Zone } from '../../components/ui'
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
import { connecter, totalCommandeClient, useMagasin } from '../../donnees/magasin'
import { decisionsAttendues, etapesDossier, typesDossier } from '../../donnees/parcoursClient'
import { useSite } from '../../donnees/site'
import { tonDuGroupe } from '../../donnees/statuts'
import { lienWhatsapp } from '../../mise-en-page/contact'
import { deconnecterCompte, envoyerMessageServeur, ErreurEnvoi } from '../../serveur'
import { lireNumero } from '../devis/telephone'
import styles from './Espace.module.css'
import sous from './Organisations.module.css'



/** Compte de démonstration : les dossiers de la maquette. */
const dossiersDemo: DemandeClient[] = dossiers.map((d) => ({ code: d.code, complet: true, groupe: d.statut, badge: d.badge, ton: tonDuGroupe[d.statut], objet: d.objet, resume: d.resume }))

export const etatAbonnement = { demande: ['Demande reçue', 'attente'], actif: ['Actif', 'succes'], resilie: ['Arrêté', 'neutre'] } as const

/** « 16 janvier » : le jour et le mois, sans l'heure. */
export const jourMois = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })

export const dateCourte = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })

/** Données communes aux rubriques de l'espace client. */
export function useDonnees() {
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
  const messages = reel?.messages ?? []
  const reponses = messages.filter((m) => m.reponse)
  // Compte de démonstration : un filleul déjà récompensé.
  const parrainage = espace ? reel?.parrainage : { code: CODE_DEMO, filleuls: 1, gagnes: 1, disponible: PARRAINAGE, enCours: 0 }
  // Migration 0029 : points de fidélité et reprises (démo : des points déjà gagnés, une offre à regarder).
  const fidelite = espace ? reel?.fidelite : { solde: 1250, gagnes: 1250, enCours: 0 }
  const reprises: RepriseClient[] = espace
    ? (reel?.reprises ?? [])
    : etatConsole()
        .reprises.filter((r) => r.telephone === '+221 77 410 33 90')
        .map((r) => ({ code: r.code, modele: r.modele, statut: r.statut, offre: r.offre ?? null, creeLe: r.creeLe }))
  return { session, espace, demandes, actives, anciennes, abonnements, messages, reponses, parrainage, fidelite, reprises }
}

export type Donnees = ReturnType<typeof useDonnees>

export function ErreurChargement({ espace }: { espace: Donnees['espace'] }) {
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

/** Note 0047 · Tableau de bord : la décision attendue, les 4 gestes, ce qui avance, les derniers papiers. */
export function Espace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const chargement = d.espace?.etat === 'chargement'
  const enCours = d.demandes.filter((x) => x.groupe !== 'termine' || x.validation === 'attente')
  const decisions = decisionsAttendues(d.demandes)
  const decision = decisions[0]
  const documents = derniersDocuments(d).slice(0, 3)
  const reel = d.espace?.etat === 'pret' ? d.espace.espace : null

  return (
    <Page>
      <header className={styles.salut}>
        <span className={styles.crete} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <div>
          <h1>Bonjour {prenom(d.session.nom)}</h1>
          <p>
            {decisions.length === 0
              ? 'Rien ne vous attend. Vos dossiers avancent.'
              : decisions.length === 1
                ? 'Une décision vous attend. Le reste avance sans vous.'
                : `${decisions.length} décisions vous attendent.`}
          </p>
        </div>
      </header>
      <ErreurChargement espace={d.espace} />

      {decision && (
        <section className={styles.decision} aria-label="Décision attendue">
          <div>
            <p className={styles.surtitre}>{decision.titre}</p>
            <h2>{decision.objet}</h2>
            <p>
              <span className={styles.code}>{decision.code}</span>
              {decision.jusqu && ` · à accepter avant le ${jourMois(decision.jusqu)}`}
              {decisions.length > 1 && ` · ${decisions.length - 1} autre${decisions.length > 2 ? 's' : ''} ensuite`}
            </p>
          </div>
          {decision.montant !== undefined && <p className={styles.montant}>{fcfa(decision.montant)}</p>}
          <Bouton variante="primaire" taille="large" to={`/client/suivi/${decision.code}`}>
            Voir et décider <ChevronRight size={16} aria-hidden="true" />
          </Bouton>
        </section>
      )}

      <nav className={styles.gestes} aria-label="Que voulez-vous faire ?">
        {gestes.map((g) => (
          <Link key={g.vers} to={g.vers} className={styles.geste}>
            <span className={styles.pic}>
              <g.icone size={20} aria-hidden="true" />
            </span>
            <b>{g.titre}</b>
            <span>{g.texte}</span>
          </Link>
        ))}
      </nav>

      <div className={styles.deux}>
        <Carte titre={`En cours (${enCours.length})`} lien={{ vers: '/client/espace/interventions', libelle: 'Voir tous les dossiers' }}>
          {chargement ? (
            <p role="status">Chargement de vos dossiers…</p>
          ) : enCours.length ? (
            <>
              <ul className={styles.compactes}>
                {enCours.slice(0, 3).map((x) => (
                  <LigneCompacte key={x.code} d={x} />
                ))}
              </ul>
            </>
          ) : (
            <EtatVide icone={FileText} titre="Aucun dossier en cours">
              Une panne, une installation, un entretien : choisissez un geste ci-dessus.
            </EtatVide>
          )}
        </Carte>
        <div className={styles.cote}>
          <Carte titre="Derniers documents" lien={{ vers: '/client/espace/documents', libelle: 'Tous', etiquette: 'Tous mes documents' }}>
            {documents.length ? (
              <ul className={styles.docs}>
                {documents.map((x) => (
                  <LigneDocument key={x.cle} x={x} />
                ))}
              </ul>
            ) : (
              <p>{chargement ? 'Chargement…' : 'Vos factures, reçus et rapports validés apparaîtront ici.'}</p>
            )}
          </Carte>
          <Carte titre="Mon parc" lien={{ vers: '/client/parc', libelle: 'Ouvrir', etiquette: 'Ouvrir mon parc' }}>
            <p>
              {reel?.equipements !== undefined ? (
                <>
                  <b className={styles.chiffre}>{reel.equipements}</b> équipement{reel.equipements > 1 ? 's' : ''} suivi{reel.equipements > 1 ? 's' : ''}
                </>
              ) : (
                'Le passeport de chaque appareil : garantie, historique, documents.'
              )}
            </p>
            {reel?.equipements !== undefined && <p>Le passeport de chaque appareil : garantie, historique, documents.</p>}
          </Carte>
        </div>
      </div>
    </Page>
  )
}

const gestes = [
  { vers: '/client/boutique', icone: ShoppingBag, titre: 'Acheter un équipement', texte: 'Neuf ou reconditionné, livré ou posé.' },
  { vers: '/client/espace/installations', icone: MonitorCheck, titre: 'Faire installer', texte: 'Un achat Hud Hud ou un appareil que vous avez déjà.' },
  { vers: '/client/devis', icone: Wrench, titre: 'Signaler une panne', texte: 'Diagnostic, puis devis avant toute réparation.' },
  { vers: '/client/espace/abonnements', icone: CalendarCheck, titre: 'Entretenir', texte: 'Une visite, ou un contrat qui s’en charge.' },
]

const iconesType = { installation: MonitorCheck, entretien: CalendarCheck, intervention: Wrench }

/** Tableau de bord (maquette V2) : une ligne courte et cliquable par dossier ; le fil d'étapes reste sur le suivi. */
function LigneCompacte({ d }: { d: DemandeClient }) {
  const Icone = iconesType[d.type ?? 'intervention']
  return (
    <li>
      <Link to={`/client/suivi/${d.code}`} className={styles.compacte}>
        <Icone size={18} aria-hidden="true" />
        <span className={styles.compacteTexte}>
          <b>{d.objet}</b>
          <span>
            <span className={styles.code}>{d.code}</span> · {d.resume}
          </span>
        </span>
        <Badge ton={d.ton}>{badgeDossier(d)}</Badge>
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
    </li>
  )
}

const badgeDossier = (d: DemandeClient) =>
  d.validation === 'attente' ? 'À confirmer' : d.devis?.etat === 'attente_client' ? 'Votre accord est attendu' : d.badge

/** Un dossier et son fil d'étapes : passées en marine, celle du moment en orange, à venir en creux. */
export function LigneDossier({ d, resume = false }: { d: DemandeClient; resume?: boolean }) {
  const { etapes, ici } = etapesDossier(d)
  return (
    <li className={styles.dossier}>
      <div>
        <p className={styles.haut}>
          <b className={styles.code}>{d.code}</b>
          <Badge ton={d.ton}>{badgeDossier(d)}</Badge>
        </p>
        <p className={styles.objet}>
          {d.objet}
          {d.type && ` · ${typesDossier[d.type].toLowerCase()}`}
        </p>
        {resume && (d.groupe !== 'termine' || d.validation === 'attente') && <p>{d.resume}</p>}
        {d.groupe !== 'termine' || d.validation === 'attente' ? (
          <ol className={styles.fil} aria-label={`Étape ${Math.min(ici + 1, etapes.length)} sur ${etapes.length} : ${etapes[Math.min(ici, etapes.length - 1)]}`}>
            {etapes.map((e, i) => (
              <li key={e} data-etat={i < ici ? 'fait' : i === ici ? 'ici' : 'apres'}>
                <span>{e}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p>{d.resume}</p>
        )}
      </div>
      <Bouton variante="contour" to={`/client/suivi/${d.code}`} aria-label={`Ouvrir le suivi ${d.code}`}>
        Ouvrir
      </Bouton>
    </li>
  )
}

/** Les papiers du compte, du plus récent au plus ancien. */
export type DocumentListe = { cle: string; sorte: 'facture' | 'recu' | 'rapport' | 'garantie' | 'equipement' | 'contrat'; titre: string; detail: string; le: string; vers: string }

export function derniersDocuments(d: Donnees): DocumentListe[] {
  const reel = d.espace?.etat === 'pret' ? d.espace.espace : null
  const liste: DocumentListe[] = []
  for (const c of d.actives)
    liste.push({ cle: `f-${c.numero}`, sorte: 'facture', titre: `Facture ${c.facture || c.numero}`, detail: `${c.articles.map((a) => a.nom).join(', ')} · ${fcfa(totalCommandeClient(c))}`, le: c.date, vers: `/client/commandes/${c.numero}/facture` })
  for (const i of reel?.interventions ?? []) {
    if (i.recu) liste.push({ cle: `r-${i.code}`, sorte: 'recu', titre: `Reçu ${i.recu.numero}`, detail: `${i.appareil} · ${fcfa(i.recu.montant)}`, le: i.recu.le, vers: `/client/recu/${i.code}` })
    if (i.rapportValide) liste.push({ cle: `p-${i.code}`, sorte: 'rapport', titre: 'Rapport d’intervention', detail: `${i.appareil} · validé par Hud Hud`, le: i.rapportLe ?? i.finLe ?? i.creeLe, vers: `/client/suivi/${i.code}` })
    if (i.garantie) liste.push({ cle: `g-${i.code}`, sorte: 'garantie', titre: `Garantie ${i.garantie.mois} mois`, detail: `${i.appareil} · ${i.garantie.active ? 'jusqu’au' : 'finie le'} ${jourMois(i.garantie.jusquAu)}`, le: i.finLe ?? i.creeLe, vers: `/client/suivi/${i.code}` })
  }
  for (const b of d.abonnements)
    for (const f of b.contrat?.factures ?? [])
      liste.push({ cle: `c-${f.numero}`, sorte: 'contrat', titre: `Facture ${f.numero}`, detail: `${b.formule} · ${fcfa(f.montant)}`, le: f.emiseLe, vers: `/client/factures/contrat/${f.numero}` })
  for (const x of reel?.documentsEquipements ?? [])
    liste.push({ cle: `e-${x.equipementId}-${x.nom}-${x.le}`, sorte: 'equipement', titre: x.nom, detail: x.equipement, le: x.le, vers: `/client/parc/${x.equipementId}` })
  return liste.sort((a, b) => b.le.localeCompare(a.le))
}

const iconesDocument = { facture: Receipt, recu: Receipt, rapport: ClipboardCheck, garantie: ShieldCheck, equipement: FileText, contrat: Receipt }

const nomsSorte = { facture: 'Facture', recu: 'Reçu', rapport: 'Rapport', garantie: 'Garantie', equipement: 'Appareil', contrat: 'Facture' }
/** Ces pages proposent « Télécharger le PDF » ; les autres s'ouvrent simplement. */
const avecPdf = (x: DocumentListe) => x.sorte === 'facture' || x.sorte === 'recu' || x.sorte === 'contrat'

export function LigneDocument({ x, complet = false }: { x: DocumentListe; complet?: boolean }) {
  const Icone = iconesDocument[x.sorte]
  if (complet)
    return (
      <li className={styles.doc}>
        <Icone size={18} aria-hidden="true" className={styles.iconeDoc} />
        <div>
          <Link to={x.vers}>{x.titre}</Link>
          <span>{x.detail}</span>
        </div>
        <span className={styles.sorteDoc}>
          <Badge ton="neutre">{nomsSorte[x.sorte]}</Badge>
        </span>
        <small>{dateCourte(x.le)}</small>
        <Bouton variante="contour" taille="petit" to={x.vers} aria-label={`${avecPdf(x) ? 'PDF de' : 'Ouvrir'} ${x.titre}`}>
          {avecPdf(x) ? (
            <>
              PDF <Download size={14} aria-hidden="true" />
            </>
          ) : (
            'Ouvrir'
          )}
        </Bouton>
      </li>
    )
  return (
    <li className={styles.doc}>
      <span className={styles.pic}>
        <Icone size={16} aria-hidden="true" />
      </span>
      <div>
        <Link to={x.vers}>{x.titre}</Link>
        <span>{x.detail}</span>
      </div>
      <small>{dateCourte(x.le)}</small>
    </li>
  )
}

export function ListeDemandes({ demandes }: { demandes: DemandeClient[] }) {
  return (
    <ul className={styles.liste}>
      {demandes.map((d) => (
        <LigneDossier key={d.code} d={d} resume />
      ))}
    </ul>
  )
}

export function Reponses({ reponses, vide }: { reponses: Donnees['reponses']; vide: string }) {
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
                <Badge ton={x.ton}>{x.badge}</Badge>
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
      <Carte titre="Mon compte">
        <nav className={sous.liens} aria-label="Réglages du compte">
          <Link className={sous.lien} to="/client/espace/profil/organisations">
            <Building2 size={18} aria-hidden="true" />
            <span>
              Organisations et adresses
              <small>Particulier ou entreprise, vos organisations et vos adresses</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
          <Link className={sous.lien} to="/client/espace/profil/parametres">
            <Settings size={18} aria-hidden="true" />
            <span>
              Paramètres du compte
              <small>Langue, notifications et contact direct avec un technicien</small>
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
        </nav>
      </Carte>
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
export function ResumeContrat({ c }: { c: NonNullable<AbonnementClient['contrat']> }) {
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

export function Assistance({ nom, contact, titre = 'Assistance & réclamations', dossier }: { nom: string; contact: string; titre?: string; dossier?: string }) {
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
    <Carte titre={titre}>
      <form className={styles.assistance} onSubmit={envoyer} onChange={() => setErreur('')} noValidate>
        <Champ masquerLabel label="Objet de votre demande" placeholder="Objet de votre demande" name="objet" maxLength={120} />
        <Champ masquerLabel label="Code dossier (optionnel)" placeholder="Code dossier (optionnel)" name="dossier" maxLength={40} defaultValue={dossier} key={dossier} />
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
