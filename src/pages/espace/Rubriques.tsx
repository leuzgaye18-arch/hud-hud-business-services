import { CalendarCheck, ChevronRight, FileText, Search, LifeBuoy, MessageCircle, MonitorCheck, MonitorSmartphone, Plus, Receipt, ShieldCheck, Wrench } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { decouper, Pagination } from '../../components/hh'
import { Badge, Carte, Champ, EnTetePage, EtatVide, Filtres, Page } from '../../components/ui'
import { typesDossier } from '../../donnees/parcoursClient'
import { sansAccent } from '../../donnees/format'
import { categories, sousGarantie, useLecture, type Parc } from '../../donnees/equipements'
import type { DemandeClient } from '../../donnees/espaceClient'
import { fcfa } from '../../donnees/format'
import { compteOuvert } from '../../serveur'
import { lienWhatsapp } from '../../mise-en-page/contact'
import {
  Assistance,
  dateCourte,
  derniersDocuments,
  ErreurChargement,
  jourMois,
  etatAbonnement,
  LigneDocument,
  ListeDemandes,
  ResumeContrat,
  useDonnees,
  type DocumentListe,
} from './Espace'
import { FilMessages, type Bulle } from '../../components/espaces'
import { rechargerEspace } from '../../donnees/espaceClient'
import { Conversation } from '../suivi/ParcoursSuivi'
import styles from './Espace.module.css'

/**
 * Note 0047 · les rubriques de l'espace client. Chacune a son état de chargement, d'erreur et son état vide,
 * et renvoie vers le geste qui la remplit.
 */

const Chargement = ({ children }: { children: string }) => (
  <p role="status" className={styles.attente}>
    {children}
  </p>
)

/* ---------- Mes devis ---------- */

const etatsDevis = {
  preparation: ['En préparation chez Hud Hud', 'info'],
  attente_client: ['Votre accord est attendu', 'attente'],
  accepte: ['Accepté', 'succes'],
  refuse: ['Refusé', 'neutre'],
  expire: ['Expiré', 'neutre'],
} as const

export function DevisEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const avecDevis = d.demandes.filter((x) => x.devis)
  const attente = avecDevis.filter((x) => x.devis?.etat === 'attente_client')
  const autres = avecDevis.filter((x) => x.devis?.etat !== 'attente_client')
  return (
    <Page>
      <EnTetePage
        titre="Mes devis"
        actions={
          <Bouton taille="large" to="/client/devis">
            <Wrench size={16} aria-hidden="true" /> Signaler une panne
          </Bouton>
        }
      >
        Aucune réparation ne commence sans votre accord. Chaque devis garde son prix pendant 15 jours.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      {d.espace?.etat === 'chargement' ? (
        <Chargement>Chargement de vos devis…</Chargement>
      ) : avecDevis.length === 0 ? (
        <Carte>
          <EtatVide icone={Receipt} titre="Aucun devis pour l’instant" action={<Bouton variante="marine" to="/client/devis">Signaler une panne</Bouton>}>
            Après le diagnostic, le technicien propose une solution et Hud Hud vous envoie le prix ici.
          </EtatVide>
        </Carte>
      ) : (
        <>
          {attente.length > 0 && (
            <Carte titre={`À décider (${attente.length})`}>
              <ul className={styles.grilleDevis}>{attente.map((x) => <LigneDevis key={x.code} d={x} />)}</ul>
              <p className={styles.noteDevis}>Un refus déclenche un rappel de l’équipe, sans frais.</p>
            </Carte>
          )}
          {autres.length > 0 && (
            <Carte titre={`Historique des devis (${autres.length})`}>
              <ul className={styles.grilleDevis}>{autres.map((x) => <LigneDevis key={x.code} d={x} />)}</ul>
            </Carte>
          )}
        </>
      )}
    </Page>
  )
}

function LigneDevis({ d }: { d: DemandeClient }) {
  const v = d.devis!
  const [nom, ton] = etatsDevis[v.etat]
  return (
    <li className={styles.carteDevis}>
      <p className={styles.haut}>
        <b className={styles.code}>{d.code}</b>
        <Badge ton={ton}>{nom}</Badge>
      </p>
      <p className={styles.objet}>{d.objet}</p>
      <p className={styles.prixDevis}>{v.montant !== undefined ? fcfa(v.montant) : 'Prix en préparation'}</p>
      <p>
        {v.etat === 'attente_client' && v.jusqu && `À accepter avant le ${jourMois(v.jusqu)}.`}
        {v.reponduLe && `Répondu le ${jourMois(v.reponduLe)}.`}
      </p>
      <Bouton variante={v.etat === 'attente_client' ? 'primaire' : 'contour'} taille={v.etat === 'attente_client' ? 'large' : 'moyen'} to={`/client/suivi/${d.code}`}>
        {v.etat === 'attente_client' ? 'Voir et décider' : 'Ouvrir'}
      </Bouton>
    </li>
  )
}

/* ---------- Mes installations ---------- */

export function InstallationsEspace() {
  const d = useDonnees()
  const reel = Boolean(d.session?.google) && compteOuvert()
  const parc = useLecture<Parc>('compte', 'mes_equipements', reel)
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const installations = d.demandes.filter((x) => x.type === 'installation')
  const dejaDemande = new Set(installations.filter((x) => x.groupe !== 'termine').map((x) => x.equipement))
  const appareils = (parc.donnees?.equipements ?? []).filter((e) => e.statut !== 'archive')
  const hudhud = appareils.filter((e) => e.origine === 'hudhud')
  const ailleurs = appareils.filter((e) => e.origine !== 'hudhud')

  const Choix = ({ liste, vide }: { liste: typeof appareils; vide: string }) =>
    liste.length ? (
      <ul className={styles.choix}>
        {liste.map((e) => (
          <li key={e.id}>
            <span className={styles.pic}>
              <MonitorSmartphone size={18} aria-hidden="true" />
            </span>
            <div>
              <b>{e.nom}</b>
              <span>
                {categories[e.categorie]}
                {e.marque ? ` · ${e.marque}` : ''}
                {e.modele ? ` ${e.modele}` : ''}
              </span>
            </div>
            {dejaDemande.has(e.nom) ? (
              <Badge ton="info">Déjà demandée</Badge>
            ) : (
              <Bouton variante="contour" to={`/client/parc/${e.id}?installer=1`} aria-label={`Faire installer ${e.nom}`}>
                Choisir
              </Bouton>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <p>{vide}</p>
    )

  return (
    <Page>
      <EnTetePage
        titre="Mes installations"
        actions={
          <Bouton variante="contour" taille="large" to="/client/boutique">
            Acheter avec la pose
          </Bouton>
        }
      >
        Un appareil acheté chez Hud Hud est posé sans vérification. Pour un appareil que vous avez déjà, Hud Hud vérifie d’abord qu’il peut être installé.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />

      <Carte titre={`Installations demandées (${installations.length})`}>
        {d.espace?.etat === 'chargement' ? (
          <Chargement>Chargement…</Chargement>
        ) : installations.length ? (
          <ListeDemandes demandes={installations} />
        ) : (
          <p>Aucune installation demandée pour l’instant. Choisissez l’appareil ci-dessous.</p>
        )}
      </Carte>

      {!reel ? (
        <Carte titre="Quel appareil faire installer ?">
          <EtatVide icone={MonitorCheck} titre="Connectez-vous avec Google" action={<Bouton variante="marine" to="/client/connexion">Se connecter</Bouton>}>
            Les installations partent de votre parc d’équipements, réservé aux comptes Google.
          </EtatVide>
        </Carte>
      ) : parc.erreur ? (
        <Carte titre="Quel appareil faire installer ?">
          <p role="alert">
            Votre parc n’a pas pu être chargé.{' '}
            <button type="button" className={styles.relire} onClick={() => void parc.relire()}>
              Réessayer
            </button>
          </p>
        </Carte>
      ) : !parc.donnees ? (
        <Chargement>Chargement de votre parc…</Chargement>
      ) : (
        <div className={styles.deux}>
          <Carte titre="Achetés chez Hud Hud">
            <Choix liste={hudhud} vide="Aucun achat Hud Hud dans votre parc. Un achat de la boutique y est proposé dès sa livraison." />
          </Carte>
          <Carte titre="Déjà à vous">
            <Choix liste={ailleurs} vide="Ajoutez d’abord l’appareil à votre parc : nom, marque ou modèle, et une photo." />
            <p>
              <Link to="/client/parc">
                <Plus size={14} aria-hidden="true" /> Ajouter un appareil à mon parc
              </Link>
            </p>
          </Carte>
        </div>
      )}
    </Page>
  )
}

/* ---------- Mes interventions ---------- */

const filtres = [
  { valeur: 'toutes', libelle: 'Toutes' },
  { valeur: 'attente', libelle: 'En attente' },
  { valeur: 'cours', libelle: 'En cours' },
  { valeur: 'termine', libelle: 'Terminées' },
] as const

export function InterventionsEspace() {
  const d = useDonnees()
  const [filtre, setFiltre] = useState<(typeof filtres)[number]['valeur']>('toutes')
  const [recherche, setRecherche] = useState('')
  const [page, setPage] = useState(1)
  if (!d.session) return <Navigate to="/client/connexion" replace />
  // Réparations, diagnostics et entretiens ; les installations ont leur rubrique.
  const liste = d.demandes.filter((x) => x.type !== 'installation')
  const texte = sansAccent(recherche.trim())
  const cherches = liste.filter((x) => !texte || sansAccent(`${x.code} ${x.objet}`).includes(texte))
  const visibles = cherches.filter((x) => filtre === 'toutes' || x.groupe === filtre)
  const options = filtres.map((f) => ({ ...f, nombre: cherches.filter((x) => f.valeur === 'toutes' || x.groupe === f.valeur).length }))
  const { pages, courante, elements } = decouper(visibles, page, 8)
  return (
    <Page>
      <EnTetePage
        titre="Mes interventions"
        actions={
          <>
            <Bouton taille="large" to="/client/devis">
              <Wrench size={16} aria-hidden="true" /> Signaler une panne
            </Bouton>
            <Bouton variante="contour" taille="large" to="/client/carnet">
              Carnet des interventions
            </Bouton>
          </>
        }
      >
        Réparations, diagnostics et entretiens. Chaque dossier garde son code de suivi.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Carte titre={`Mes dossiers (${liste.length})`}>
        <div className={styles.outils}>
          <Filtres
            label="Filtrer les dossiers"
            options={options}
            valeur={filtre}
            onChange={(v) => {
              setFiltre(v)
              setPage(1)
            }}
          />
          <Champ
            label="Rechercher un dossier"
            masquerLabel
            icone={Search}
            type="search"
            placeholder="Code, appareil…"
            value={recherche}
            onChange={(x) => {
              setRecherche(x.target.value)
              setPage(1)
            }}
          />
        </div>
        {d.espace?.etat === 'chargement' ? (
          <Chargement>Chargement de vos dossiers…</Chargement>
        ) : visibles.length === 0 ? (
          liste.length === 0 ? (
            <EtatVide icone={FileText} titre="Aucune intervention pour l’instant" action={<Bouton variante="marine" to="/client/devis">Signaler une panne</Bouton>}>
              Vos réparations et entretiens apparaîtront ici avec leur code de suivi.
            </EtatVide>
          ) : (
            <EtatVide icone={FileText} titre="Aucun dossier">
              Aucun dossier ne correspond à ce filtre ou à cette recherche.
            </EtatVide>
          )
        ) : (
          <>
            <TableauDossiers demandes={elements} />
            <div className={styles.piedTableau}>
              <p>
                {(courante - 1) * 8 + 1} à {(courante - 1) * 8 + elements.length} sur {visibles.length} dossier{visibles.length > 1 ? 's' : ''}
              </p>
              <Pagination page={courante} pages={pages} onChange={setPage} label="Pages des dossiers" />
            </div>
          </>
        )}
      </Carte>
    </Page>
  )
}

/** Maquette V2 : un tableau sur ordinateur (dossier, appareil, type, étape, date), des lignes empilées sur mobile. */
function TableauDossiers({ demandes }: { demandes: DemandeClient[] }) {
  return (
    <div className={styles.tableau}>
      <p className={styles.teteTableau} aria-hidden="true">
        <span>Dossier</span>
        <span>Appareil</span>
        <span>Type</span>
        <span>Étape</span>
        <span>Ouvert le</span>
      </p>
      <ul>
        {demandes.map((x) => (
          <li key={x.code}>
            <Link to={`/client/suivi/${x.code}`} className={styles.rangee}>
              <span className={styles.code}>{x.code}</span>
              <b>{x.objet}</b>
              <span>{typesDossier[x.type ?? 'intervention']}</span>
              <span>
                <Badge ton={x.ton}>{x.validation === 'attente' ? 'À confirmer' : x.devis?.etat === 'attente_client' ? 'Votre accord est attendu' : x.badge}</Badge>
              </span>
              <span>{x.creeLe ? dateCourte(x.creeLe) : '—'}</span>
              <ChevronRight size={18} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/* ---------- Mes garanties ---------- */

export function GarantiesEspace() {
  const d = useDonnees()
  const reel = Boolean(d.session?.google) && compteOuvert()
  const parc = useLecture<Parc>('compte', 'mes_equipements', reel)
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const interventions = d.espace?.etat === 'pret' ? d.espace.espace.interventions.filter((i) => i.garantie) : []
  const appareils = (parc.donnees?.equipements ?? []).filter((e) => e.garantie_fin)
  const chargement = d.espace?.etat === 'chargement' || (reel && !parc.donnees && !parc.erreur)
  return (
    <Page>
      <EnTetePage titre="Mes garanties">Garanties des appareils et des réparations. Un souci sous garantie ? Ouvrez le dossier et signalez-le.</EnTetePage>
      <ErreurChargement espace={d.espace} />
      {chargement ? (
        <Chargement>Chargement de vos garanties…</Chargement>
      ) : !interventions.length && !appareils.length ? (
        <Carte>
          <EtatVide icone={ShieldCheck} titre="Aucune garantie enregistrée" action={<Bouton variante="marine" to="/client/parc">Ouvrir mon parc</Bouton>}>
            La garantie d’un appareil s’ajoute sur son passeport ; celle d’une réparation arrive avec le reçu.
          </EtatVide>
        </Carte>
      ) : (
        <div className={styles.deux}>
          <Carte titre={`Réparations garanties (${interventions.length})`}>
            {interventions.length ? (
              <ul className={styles.liste}>
                {interventions.map((i) => (
                  <li key={i.code} className={styles.dossier}>
                    <div>
                      <p className={styles.haut}>
                        <b className={styles.code}>{i.code}</b>
                        <Badge ton={i.garantie!.active ? 'succes' : 'neutre'}>{i.garantie!.active ? 'Sous garantie' : 'Finie'}</Badge>
                      </p>
                      <p className={styles.objet}>
                        {i.appareil} · {i.service}
                      </p>
                      <p>
                        {i.garantie!.mois} mois · {i.garantie!.active ? 'jusqu’au' : 'finie le'} {jourMois(i.garantie!.jusquAu)}
                      </p>
                    </div>
                    <Bouton variante="contour" to={`/client/suivi/${i.code}`}>
                      {i.garantie!.active ? 'Signaler un problème' : 'Ouvrir'}
                    </Bouton>
                  </li>
                ))}
              </ul>
            ) : (
              <p>Aucune réparation sous garantie.</p>
            )}
          </Carte>
          <Carte titre={`Appareils (${appareils.length})`}>
            {appareils.length ? (
              <ul className={styles.docs}>
                {appareils.map((e) => (
                  <li key={e.id} className={styles.doc}>
                    <span className={styles.pic}>
                      <ShieldCheck size={16} aria-hidden="true" />
                    </span>
                    <div>
                      <Link to={`/client/parc/${e.id}`}>{e.nom}</Link>
                      <span>
                        {sousGarantie(e) ? 'Jusqu’au' : 'Finie le'} {jourMois(e.garantie_fin!)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{reel ? 'Aucune date de garantie sur vos passeports.' : 'Les garanties des appareils sont dans le parc, réservé aux comptes Google.'}</p>
            )}
          </Carte>
        </div>
      )}
    </Page>
  )
}

/* ---------- Mes abonnements ---------- */

export function AbonnementsEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const entretiens = d.demandes.filter((x) => x.type === 'entretien')
  return (
    <Page>
      <EnTetePage
        titre="Mes abonnements"
        actions={
          <>
            <Bouton taille="large" to="/client/abonnements">
              <CalendarCheck size={16} aria-hidden="true" /> Voir les formules
            </Bouton>
            <Bouton variante="contour" taille="large" to="/client/devis">
              Demander une visite
            </Bouton>
          </>
        }
      >
        Un contrat fait venir le technicien à date fixe. Une visite seule se demande comme une panne.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      {d.espace?.etat === 'chargement' ? (
        <Chargement>Chargement de vos abonnements…</Chargement>
      ) : (
        <>
          <Carte titre={`Contrats de maintenance (${d.abonnements.filter((b) => b.statut === 'actif').length} actif)`}>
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
              <EtatVide icone={CalendarCheck} titre="Aucun contrat" action={<Bouton variante="marine" to="/client/abonnements">Voir les formules</Bouton>}>
                Mensuel, trimestriel ou annuel : les visites sont planifiées pour vous.
              </EtatVide>
            )}
          </Carte>
          {entretiens.length > 0 && (
            <Carte titre={`Visites d’entretien (${entretiens.length})`}>
              <ListeDemandes demandes={entretiens} />
            </Carte>
          )}
        </>
      )}
    </Page>
  )
}

/* ---------- Mes documents ---------- */

const sortes = [
  { valeur: 'tous', libelle: 'Tous' },
  { valeur: 'facture', libelle: 'Factures et reçus' },
  { valeur: 'rapport', libelle: 'Rapports' },
  { valeur: 'garantie', libelle: 'Garanties' },
  { valeur: 'equipement', libelle: 'Appareils' },
] as const

const dansSorte = (x: DocumentListe, s: (typeof sortes)[number]['valeur']) =>
  s === 'tous' || x.sorte === s || (s === 'facture' && (x.sorte === 'recu' || x.sorte === 'contrat'))

export function DocumentsEspace() {
  const d = useDonnees()
  const [sorte, setSorte] = useState<(typeof sortes)[number]['valeur']>('tous')
  if (!d.session) return <Navigate to="/client/connexion" replace />
  const tous = derniersDocuments(d)
  const visibles = tous.filter((x) => dansSorte(x, sorte))
  const options = sortes.map((s) => ({ ...s, nombre: tous.filter((x) => dansSorte(x, s.valeur)).length }))
  return (
    <Page>
      <EnTetePage
        titre="Mes documents"
        actions={
          <Bouton variante="contour" taille="large" to="/client/factures">
            Toutes les factures
          </Bouton>
        }
      >
        Factures, reçus, rapports validés par Hud Hud, garanties et papiers de vos appareils.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <Filtres label="Filtrer les documents" options={options} valeur={sorte} onChange={setSorte} />
      <Carte titre={`Documents (${visibles.length})`}>
        {d.espace?.etat === 'chargement' ? (
          <Chargement>Chargement de vos documents…</Chargement>
        ) : visibles.length ? (
          <ul className={styles.docs}>
            {visibles.map((x) => (
              <LigneDocument key={x.cle} x={x} complet />
            ))}
          </ul>
        ) : (
          <EtatVide icone={FileText} titre={tous.length ? 'Aucun document de ce type' : 'Aucun document pour l’instant'}>
            {tous.length ? 'Choisissez un autre filtre.' : 'Une commande, une réparation payée ou un rapport validé ajoute ses papiers ici.'}
          </EtatVide>
        )}
      </Carte>
    </Page>
  )
}

/* ---------- Assistance ---------- */

/**
 * Maquette V2 : les fils à gauche (Hud Hud, puis chaque dossier qui a une conversation à trois),
 * le fil choisi à droite. Le fil « Hud Hud » reprend vos messages et les réponses de l'équipe.
 */
function FilsAssistance() {
  const d = useDonnees()
  const avecFil = d.demandes.filter((x) => x.fil === 'ouvert' || x.fil === 'ferme' || x.fil === 'propose')
  const [choix, setChoix] = useState('')
  if (!d.session) return null
  const dossier = avecFil.find((x) => x.code === choix)
  const bulles: Bulle[] = [...d.messages]
    .sort((a, b) => a.cree_le.localeCompare(b.cree_le))
    .flatMap((m) => [
      { cle: `m-${m.cree_le}`, moi: true, qui: 'Vous', code: m.dossier || null, quand: dateCourte(m.cree_le), texte: [m.objet, m.message].filter(Boolean).join(' · ') },
      ...(m.reponse ? [{ cle: `r-${m.cree_le}`, moi: false, qui: 'Équipe Hud Hud', quand: m.repondu_le ? dateCourte(m.repondu_le) : undefined, texte: m.reponse }] : []),
    ])
  return (
    <div className={styles.fils}>
      <Carte titre="Fils de discussion">
        <ul className={styles.listeFils}>
          <li>
            <button type="button" aria-pressed={!dossier} onClick={() => setChoix('')}>
              <b className={styles.code}>Général</b>
              <span>
                <b>Équipe Hud Hud</b>
                <small>{d.messages.length ? `${d.messages.length} message${d.messages.length > 1 ? 's' : ''}` : 'Une question, une réclamation'}</small>
              </span>
            </button>
          </li>
          {avecFil.map((x) => (
            <li key={x.code}>
              <button type="button" aria-pressed={dossier?.code === x.code} onClick={() => setChoix(x.code)}>
                <b className={styles.code}>{x.code}</b>
                <span>
                  <b>{x.objet}</b>
                  <small>{x.fil === 'propose' ? 'Conversation à trois proposée' : x.fil === 'ferme' ? 'Fil fermé, lecture seule' : 'Vous, le technicien et Hud Hud'}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {!avecFil.length && <p className={styles.noteDevis}>Quand Hud Hud ouvre une conversation avec votre technicien, elle apparaît ici.</p>}
      </Carte>
      <div className={styles.cote}>
        {dossier ? (
          <Conversation key={dossier.code} code={dossier.code} etat={dossier.fil!} apres={async () => rechargerEspace()} />
        ) : (
          <>
            <Carte titre="Équipe Hud Hud">
              <FilMessages bulles={bulles} vide={d.espace?.etat === 'chargement' ? 'Chargement…' : 'Aucun message pour l’instant. Écrivez ci-dessous : la réponse arrive ici.'} />
            </Carte>
            <Assistance nom={d.session.nom} contact={d.session.contact} titre="Nouveau message" />
          </>
        )}
      </div>
    </div>
  )
}

export function AssistanceEspace() {
  const d = useDonnees()
  if (!d.session) return <Navigate to="/client/connexion" replace />
  return (
    <Page>
      <EnTetePage
        titre="Assistance"
        actions={
          <>
            <BoutonExterne variante="contour" taille="large" href={lienWhatsapp('Bonjour Hud Hud, j’ai une question.')}>
              <MessageCircle size={16} aria-hidden="true" /> WhatsApp
            </BoutonExterne>
            <Bouton variante="contour" taille="large" to="/client/aide">
              <LifeBuoy size={16} aria-hidden="true" /> Questions fréquentes
            </Bouton>
          </>
        }
      >
        Vous parlez à l’équipe Hud Hud. Pour un dossier, indiquez son code : la réponse arrive ici.
      </EnTetePage>
      <ErreurChargement espace={d.espace} />
      <FilsAssistance />
    </Page>
  )
}
