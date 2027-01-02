import { ArrowLeft, ChevronRight, Ban, Boxes, Gift, ListOrdered, Plus, Trash2, CalendarClock, CircleCheck, Eye, EyeOff, Inbox, PackageCheck, Phone, Receipt, RotateCcw, Search, ShieldCheck, Truck, UserCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { choixValides, EditeurPieces, piecesChangees } from '../../components/EditeurPieces'
import { BadgeDispo, BadgeDossier, PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Champ, Chronologie, EnTetePage, EtatVide, Filtres, Lignes, Liste, Modale, type Jalon } from '../../components/ui'
import { decouper, Pagination } from '../../components/hh'
import {
  changerGarantie,
  changerPiecesDossier,
  enregistrerLivraison,
  enregistrerPaiement,
  fixerRendezVous,
  majDossier,
  priseEnCharge,
  lireSignature,
  publierAvis,
  enregistrerLignesDevis,
  poserPoints,
  useAdmin,
  acompteDemande,
} from '../../donnees/administration'
import { totalLignes, typesLigne, type LigneDevis, type TypeLigne } from '../../donnees/dossiers'
import { dateFr, estDemain, finGarantie, garantieActive, jourIso, souhaitFr } from '../../donnees/dates'
import { aLAtelier, moyensFrais, remiseDe, statutsDossier, type DossierConsole, type MoyenFrais, type StatutDossier } from '../../donnees/console'
import { fcfa } from '../../donnees/format'
import { fraisDeplacement, FORFAIT_CLIM, lignesProposees, nettoyageClimSeul } from '../../donnees/deplacement'
import { coutPieces, margeDossier, type ChoixPiece } from '../../donnees/stock'
import { conflits, creneaux } from '../../donnees/planning'
import { enConge, periodeConge } from '../../donnees/conges'
import { netDe, reductionDe, reductionSur, valeurCode } from '../../donnees/promo'
import { PageIntrouvable } from '../PageIntrouvable'
import { serveurActif } from '../../serveur'
import { EnTeteAdmin, PhotoDemande, PhotosIntervention, useAction, useEssai } from './commun'
import { MessageWhatsapp } from './MessageWhatsapp'
import { AcompteAdmin, AttentePieceAdmin, DepotAdmin, NotesDossier } from './Atelier'
import { BonRestitution, ControleAdmin, OptionsDevisAdmin } from './Restitution'
import { DevisDossierAdmin } from './Devis'
import { ContactDirectAdmin } from './ContactDirect'
import { ControleRapport, PrecisionsAdmin } from './ControleDossier'
import { CompatibiliteAdmin, FilAdminDossier, ReserveAdmin } from './ParcoursAdmin'
import { CreneauxDossier, DifficultesDossier } from './MissionExterne'
import { vueClientDe } from '../../donnees/statuts'
import { HistoriqueDossier } from '../../components/HistoriqueDossier'
import { DiagnosticAdmin, RecupereesDossier } from './PiecesClients'
import { bonRestitutionRequis } from '../../donnees/restitution'
import { conseilPourDossier, modelesDossier } from '../../donnees/messagesWhatsapp'

const cles = Object.keys(statutsDossier) as StatutDossier[]
/** Figma « Pagination complète » : les longues listes passent par pages de 20. */
const PAR_PAGE = 20
/** Sur une vraie demande, l'équipe peut aussi intervenir elle-même : seul « sollicité » exige un prestataire. */
const sansPrestataire: StatutDossier[] = serveurActif ? cles.filter((c) => c !== 'sollicite') : ['nouvelle', 'attente', 'annulee']
const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const useNomDe = () => {
  const { prestataires } = useAdmin()
  return (id?: string) => prestataires.find((p) => p.id === id)
}

/** Figma : « Admin Supervision dossiers » (1325:171699) et ses dix filtres. */
export function Dossiers() {
  const { dossiers, role } = useAdmin()
  const prestataire = useNomDe()
  const [params] = useSearchParams()
  const [recherche, setRecherche] = useState('')
  const [filtre, setFiltre] = useState<'toutes' | StatutDossier>('toutes')
  const [page, setPage] = useState(1)
  const mots = sansAccent(recherche).split(/\s+/)
  const visibles = dossiers.filter(
    (d) =>
      (filtre === 'toutes' || d.statut === filtre) &&
      mots.every((m) => sansAccent(`${d.code} ${d.client} ${d.telephone} ${d.telephone.replace(/\s/g, '')} ${d.zone} ${d.service} ${d.appareil}`).includes(m)),
  )
  const ouvert = dossiers.find((d) => d.code === params.get('dossier'))
  const { pages, courante, elements } = decouper(visibles, page, PAR_PAGE)
  const gerant = role !== 'secretaire'

  // Maquette V2 « Mission » : un dossier ouvert prend toute la page, avec le retour à la liste.
  if (ouvert)
    return (
      <PageConsole>
        <EnTeteAdmin
          sousTitre={`${ouvert.appareil} · ${ouvert.service} · ${remiseDe(ouvert).replace('À l’atelier · ', 'à l’atelier, ')} · ${ouvert.zone}`}
          actions={
            <>
              <Bouton variante="contour" to="/admin/dossiers">
                <ArrowLeft size={16} aria-hidden="true" />
                Tous les dossiers
              </Bouton>
              <AnnulerDemande d={ouvert} />
            </>
          }
        >
          <span className={styles.groupe}>
            Mission {ouvert.code} <BadgeDossier statut={ouvert.statut} />
          </span>
        </EnTeteAdmin>
        <Fiche key={`${ouvert.code} ${ouvert.statut}`} d={ouvert} />
      </PageConsole>
    )

  return (
    <PageConsole>
      <EnTeteAdmin>Supervision dossiers</EnTeteAdmin>
      <div className={styles.outilsDossiers}>
        <Filtres
          label="Filtrer par statut"
          options={[
            { valeur: 'toutes' as const, libelle: 'Tous', nombre: dossiers.length },
            ...cles.map((c) => ({ valeur: c, libelle: statutsDossier[c].filtre, nombre: dossiers.filter((d) => d.statut === c).length })),
          ]}
          valeur={filtre}
          onChange={(f) => {
            setFiltre(f)
            setPage(1)
          }}
        />
        <Champ
          label="Rechercher un dossier"
          masquerLabel
          icone={Search}
          type="search"
          placeholder="Code, client, appareil…"
          value={recherche}
          onChange={(e) => {
            setRecherche(e.target.value)
            setPage(1)
          }}
        />
      </div>
      {!visibles.length ? (
        <EtatVide icone={Inbox} titre="Aucun dossier">
          Aucun dossier ne correspond à cette recherche.
        </EtatVide>
      ) : (
        <Carte titre={`Dossiers (${visibles.length})`}>
          <div className={styles.tableDossiers} data-montant={gerant || undefined} role="table" aria-label="Dossiers">
            <div className={styles.teteDossiers} role="row">
              {['Dossier', 'Client', 'Appareil', 'Technicien', 'Statut', ...(gerant ? ['Montant'] : [])].map((c) => (
                <span key={c} role="columnheader">
                  {c}
                </span>
              ))}
            </div>
            {elements.map((d, i) => {
              const p = prestataire(d.prestataire)
              return (
                <Link key={`${d.code}-${i}`} to={`/admin/dossiers?dossier=${d.code}`} className={styles.rangDossier} role="row">
                  <span role="cell" className={styles.code}>
                    {d.code}
                  </span>
                  <span role="cell" className={styles.fort}>
                    {d.client}
                    {d.retourDe && <small className={styles.orange}> · retour garantie</small>}
                  </span>
                  <span role="cell">
                    {d.appareil || d.service}
                    {fraisAEncaisser(d) && <small className={styles.orange}> · livraison à encaisser</small>}
                    {estDemain(d.rdvLe) && !['terminee', 'annulee'].includes(d.statut) && <small className={styles.vert}> · rendez-vous demain</small>}
                  </span>
                  <span role="cell">{p ? p.nom : d.ancienPrestataire ? `${d.ancienPrestataire} (supprimé)` : '—'}</span>
                  <span role="cell">
                    <BadgeDossier statut={d.statut} />
                  </span>
                  {gerant && (
                    <span role="cell" className={styles.fort}>
                      {d.tarif ? fcfa(d.tarif) : 'À fixer'}
                    </span>
                  )}
                  <ChevronRight size={16} aria-hidden="true" className={styles.chevron} />
                </Link>
              )
            })}
          </div>
          <div className={styles.entre}>
            <p className={styles.petit}>
              {(courante - 1) * PAR_PAGE + 1} à {Math.min(courante * PAR_PAGE, visibles.length)} sur {visibles.length} dossier{visibles.length > 1 && 's'}
            </p>
            <Pagination page={courante} pages={pages} onChange={setPage} label="Pages des dossiers" />
          </div>
        </Carte>
      )}
    </PageConsole>
  )
}

/** Demande en livraison dont les 2 500 FCFA ne sont pas encore notés comme encaissés. */
const fraisAEncaisser = (d: DossierConsole) => d.mode === 'livraison' && !d.fraisLivraison && d.statut !== 'annulee'

/** Migration 0021 : livreur choisi et encaissement des frais de la course aller. */
function SuiviLivraison({ d }: { d: DossierConsole }) {
  const agir = useAction()
  const [livreur, setLivreur] = useState(d.livreur ?? '')
  const [moyen, setMoyen] = useState<MoyenFrais | ''>(d.fraisLivraison?.moyen ?? '')
  const change = livreur.trim() !== (d.livreur ?? '') || moyen !== (d.fraisLivraison?.moyen ?? '')
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <Truck size={16} aria-hidden="true" />
        Livraison · 2 500 FCFA payés par le client, retour offert
      </p>
      <p className={d.fraisLivraison ? styles.vert : styles.orange} role="status">
        {d.fraisLivraison
          ? `Frais encaissés · ${moyensFrais[d.fraisLivraison.moyen]} · ${d.fraisLivraison.le}`
          : 'Frais de livraison à encaisser'}
        {d.livreur && ` · Livreur : ${d.livreur}`}
      </p>
      <div className={styles.champs}>
        <Champ
          label="Livreur"
          placeholder="Nom, téléphone"
          maxLength={80}
          value={livreur}
          onChange={(e) => setLivreur(e.target.value)}
        />
        <Liste label="Frais de livraison (2 500 FCFA)" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais | '')}>
          <option value="">Pas encore encaissés</option>
          {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
            <option key={m} value={m}>
              Encaissés · {moyensFrais[m]}
            </option>
          ))}
        </Liste>
      </div>
      <div className={styles.rangee}>
        <Bouton
          variante="marine"
          disabled={!change}
          onClick={() => void agir(() => enregistrerLivraison(d, livreur, moyen), 'Livraison enregistrée', 'Le suivi des frais est à jour.')}
        >
          Enregistrer la livraison
        </Bouton>
      </div>
    </div>
  )
}

/** Champ date et heure du navigateur (heure locale) à partir d'une date ISO. */
const versChamp = (iso: string) => {
  const d = new Date(iso)
  return `${jourIso(0, d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Migration 0023 : rendez-vous fixé par l'équipe, prérempli avec le moment souhaité par le client. */
function RendezVous({ d }: { d: DossierConsole }) {
  const agir = useAction()
  const propose = d.rdvLe
    ? versChamp(d.rdvLe)
    : d.souhait && d.souhait.jour >= jourIso()
      ? `${d.souhait.jour}T${d.souhait.moment === 'apres_midi' ? '15:00' : '09:30'}`
      : ''
  const [valeur, setValeur] = useState(propose)
  const livraison = d.mode === 'livraison'
  const { dossiers, contrats, prestataires, conges = [] } = useAdmin()
  const congeLe = valeur ? enConge(conges, d.prestataire, valeur.slice(0, 10)) : undefined
  // Migration 0026 : on prévient si le technicien a déjà un passage à moins de 2 heures, sans bloquer.
  const proches = valeur ? conflits(creneaux(dossiers, contrats), d.prestataire, new Date(valeur).toISOString(), `rdv-${d.code}`) : []
  const technicien = prestataires.find((p) => p.id === d.prestataire)?.nom
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <CalendarClock size={16} aria-hidden="true" />
        {livraison ? 'Passage du livreur' : 'Rendez-vous'}
      </p>
      <p className={d.rdvLe ? styles.vert : styles.orange} role="status">
        {d.rdvLe ? `Fixé : ${dateFr(d.rdvLe)} · le client le voit dans son suivi` : 'Pas encore fixé'}
        {d.souhait && ` · souhait du client : ${souhaitFr(d.souhait)}`}
      </p>
      <div className={styles.champs}>
        <Champ label="Date et heure" type="datetime-local" min={`${jourIso()}T00:00`} value={valeur} onChange={(e) => setValeur(e.target.value)} />
      </div>
      {proches.length > 0 && (
        <p className={styles.orange} role="alert">
          Attention : {technicien} a déjà {proches.map((c) => `« ${c.titre} » à ${dateFr(c.le)}`).join(' et ')}, à moins de 2 heures. Vous
          pouvez confirmer quand même.
        </p>
      )}
      {congeLe && (
        <p className={styles.orange} role="alert">
          Attention : {technicien} est en congé {periodeConge(congeLe)}. Choisissez une autre date ou un autre technicien.
        </p>
      )}
      <div className={styles.rangee}>
        <Bouton
          variante="marine"
          disabled={!valeur || (d.rdvLe !== undefined && valeur === versChamp(d.rdvLe))}
          onClick={() => void agir(() => fixerRendezVous(d, valeur), 'Rendez-vous enregistré', `Le client voit : ${dateFr(valeur)}.`)}
        >
          {proches.length > 0 ? 'Confirmer quand même' : d.rdvLe ? 'Changer le rendez-vous' : 'Fixer le rendez-vous'}
        </Bouton>
        {d.rdvLe && (
          <Bouton variante="contour" onClick={() => void agir(() => fixerRendezVous(d, ''), 'Rendez-vous retiré', 'Le client est invité à attendre un nouvel appel.')}>
            Retirer
          </Bouton>
        )}
      </div>
    </div>
  )
}

const dureesGarantie = [0, 1, 3, 6, 12, 24]

/** Migration 0023 : garantie démarrée à la fin de l'intervention ; l'équipe peut changer sa durée. */
function GarantieAdmin({ d }: { d: DossierConsole }) {
  const agir = useAction()
  const { dossiers } = useAdmin()
  const g = d.garantie!
  const [mois, setMois] = useState(g.mois)
  const fin = finGarantie(g)
  const retours = dossiers.filter((x) => x.retourDe === d.code)
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <ShieldCheck size={16} aria-hidden="true" />
        Garantie
      </p>
      <p className={garantieActive(g) ? styles.vert : styles.discret} role="status">
        {!fin
          ? 'Intervention sans garantie.'
          : `${garantieActive(g) ? 'Garantie jusqu’au' : 'Garantie terminée le'} ${dateFr(fin, false).toLowerCase()} (${g.mois} mois, depuis le ${dateFr(g.debut, false).toLowerCase()})`}
      </p>
      {retours.length > 0 && (
        <p className={styles.orange}>
          Retour{retours.length > 1 && 's'} sous garantie : {retours.map((r) => r.code).join(', ')}
        </p>
      )}
      <div className={styles.champs}>
        <Liste label="Durée de la garantie" value={mois} onChange={(e) => setMois(Number(e.target.value))}>
          {[...new Set([...dureesGarantie, g.mois])].sort((a, b) => a - b).map((m) => (
            <option key={m} value={m}>
              {m ? `${m} mois` : 'Sans garantie'}
            </option>
          ))}
        </Liste>
      </div>
      <div className={styles.rangee}>
        <Bouton variante="marine" disabled={mois === g.mois} onClick={() => void agir(() => changerGarantie(d, mois), 'Garantie modifiée', 'Le client voit la nouvelle date dans son suivi.')}>
          Enregistrer la garantie
        </Bouton>
        {retours.map((r) => (
          <Bouton key={r.code} variante="contour" to={`/admin/dossiers?dossier=${r.code}`}>
            Ouvrir {r.code}
          </Bouton>
        ))}
      </div>
    </div>
  )
}

/** Migration 0024 : pièces du stock posées sur le dossier (notées par le technicien, corrigées ici). */
function PiecesAdmin({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { pieces = [] } = useAdmin()
  const [choix, setChoix] = useState<ChoixPiece[]>(() => (d.pieces ?? []).map((p) => ({ piece: p.piece, quantite: p.quantite })))
  const catalogue = pieces.filter((p) => p.actif).map(({ id, nom, categorie, quantite }) => ({ id, nom, categorie, quantite }))
  const poses = d.pieces ?? []
  const change = piecesChangees(choix, poses)
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <Boxes size={16} aria-hidden="true" />
        Pièces du stock
      </p>
      <p className={styles.discret} role="status">
        {poses.length
          ? `${poses.map((p) => `${p.quantite} × ${p.nom}`).join(', ')} · coût d’achat ${fcfa(coutPieces(poses))}`
          : 'Aucune pièce du stock notée sur ce dossier.'}
      </p>
      <EditeurPieces catalogue={catalogue} avant={poses} valeur={choix} onChange={setChoix} />
      {change && (
        <div className={styles.rangee}>
          <Bouton
            variante="marine"
            disabled={!choixValides(choix)}
            onClick={() => void essai(() => changerPiecesDossier(d, choix), 'Pièces enregistrées', 'Le stock de l’atelier est mis à jour.')}
          >
            Enregistrer les pièces
          </Bouton>
          <Bouton variante="contour" onClick={() => setChoix(poses.map((p) => ({ piece: p.piece, quantite: p.quantite })))}>
            Annuler
          </Bouton>
        </div>
      )}
    </div>
  )
}

/** Migration 0022 : paiement de la réparation ; le premier encaissement crée le reçu du client. */
function SuiviPaiement({ d }: { d: DossierConsole }) {
  const agir = useAction()
  const [moyen, setMoyen] = useState<MoyenFrais | ''>(d.paiement?.moyen ?? '')
  // Migration 0026 : une secrétaire voit seulement si c'est payé ; l'argent est réservé au gérant.
  const gerant = useAdmin().role !== 'secretaire'
  const reduction = reductionDe(d)
  const net = netDe(d)
  // Migration 0030 : l'acompte déjà reçu est déduit de ce qui reste à encaisser.
  const acompte = d.acompte?.montant ?? 0
  const reste = net - acompte
  const facture = useAdmin().facturesMensuelles?.find((f) => f.id === d.factureMensuelle)
  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <Receipt size={16} aria-hidden="true" />
        Paiement de l’intervention et reçu client
      </p>
      {!d.tarif ? (
        <p className={styles.orange}>Envoyez d’abord le prix au client (« Envoyer ce prix au client ») pour encaisser et créer le reçu.</p>
      ) : d.factureMensuelle ? (
        <p className={d.paiement ? styles.vert : styles.orange} role="status">
          {d.paiement
            ? `Réglé avec la facture mensuelle${facture ? ` ${facture.numero}` : ''} · ${moyensFrais[d.paiement.moyen]} · Reçu ${d.recu}`
            : `${fcfa(net)} sur la facture mensuelle${facture ? ` ${facture.numero}` : ''} de l’entreprise (réglée en une fois dans Clients & factures).`}
        </p>
      ) : !gerant ? (
        <p className={d.paiement ? styles.vert : styles.orange} role="status">
          {d.paiement ? `Payé · ${moyensFrais[d.paiement.moyen]} · Reçu ${d.recu}` : `${fcfa(reste)} à encaisser${acompte ? ' (acompte déduit)' : ''} (le gérant enregistre le paiement)`}
        </p>
      ) : (
        <>
          {reduction > 0 && (
            <p className={styles.discret}>
              Prix {fcfa(d.tarif)}
              {d.reduction &&
                ` · ${d.reduction.parrainage ? 'parrainage' : 'code'} ${d.reduction.code} (${valeurCode(d.reduction)}) : − ${fcfa(reductionSur(d.tarif, d.reduction))}`}
              {d.avoir ? ` · avoir de parrainage : − ${fcfa(Math.min(d.avoir, d.tarif - reductionSur(d.tarif, d.reduction)))}` : ''}
              {d.fidelite ? ` · points de fidélité : − ${fcfa(d.fidelite)}` : ''} · le client paie{' '}
              {fcfa(net)}. La part du technicien est calculée sur {fcfa(d.tarif)}.
            </p>
          )}
          <p className={d.paiement ? styles.vert : styles.orange} role="status">
            {d.paiement
              ? `Encaissé · ${fcfa(net)} · ${moyensFrais[d.paiement.moyen]} · ${d.paiement.le} · Reçu ${d.recu}${
                  d.partPrestataire !== undefined ? ` · Part du technicien : ${fcfa(d.partPrestataire)}` : ''
                }${d.pieces?.length ? ` · Pièces : ${fcfa(coutPieces(d.pieces))}` : ''} · Marge Hud Hud : ${fcfa(margeDossier(d) ?? 0)}`
              : acompte
                ? `${fcfa(reste)} à encaisser (${fcfa(net)} moins l’acompte de ${fcfa(acompte)} déjà reçu)`
                : `${fcfa(net)} à encaisser`}
          </p>
          {!d.paiement && d.compteId && <PointsFidelite key={`${d.code}-${d.fidelite ?? 0}`} d={d} />}
          <div className={styles.champs}>
            <Liste label="Paiement de la réparation" value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais | '')}>
              <option value="">Pas encore encaissé</option>
              {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
                <option key={m} value={m}>
                  Encaissé · {moyensFrais[m]}
                </option>
              ))}
            </Liste>
          </div>
          <div className={styles.rangee}>
            <Bouton
              variante="marine"
              disabled={moyen === (d.paiement?.moyen ?? '')}
              onClick={() => void agir(() => enregistrerPaiement(d, moyen), 'Paiement enregistré', moyen ? 'Le reçu est disponible pour le client.' : 'Encaissement annulé.')}
            >
              Enregistrer le paiement
            </Bouton>
            {d.paiement && (
              <Bouton variante="contour" to={`/client/recu/${d.code}`}>
                Voir le reçu
              </Bouton>
            )}
          </div>
        </>
      )}
    </div>
  )
}

/** Maquette V2 « Mission » : les cinq grandes étapes, déduites du dossier. */
function jalonsMission(d: DossierConsole, technicien?: string): Jalon[] {
  const apres = (...statuts: StatutDossier[]) => statuts.includes(d.statut)
  const annule = d.statut === 'annulee'
  const diagnostique = apres('cours', 'terminee') || Boolean(d.tarif)
  const accord = apres('cours', 'terminee') || d.reponseDevis?.reponse === 'acceptee'
  const envoye = Boolean(d.tarif || d.devisEnvoyeLe)
  const quand = (iso?: string) => (iso ? dateFr(iso.slice(0, 10)) : undefined)
  return [
    { titre: 'Demande reçue', texte: remiseDe(d), date: quand(d.creeLe), etat: 'fait' },
    {
      titre: technicien ? `Diagnostic · ${technicien}` : 'Diagnostic',
      texte: diagnostique ? 'Proposition du technicien reçue, sans prix.' : technicien ? 'En cours chez le technicien.' : 'Technicien à affecter.',
      etat: diagnostique ? 'fait' : !annule && apres('acceptee', 'diagnostic') ? 'cours' : 'attente',
    },
    {
      titre: 'Prix fixé par le gérant',
      texte: d.tarif ? `${fcfa(d.tarif)}, valable 15 jours.` : 'Seul le gérant fixe et valide le prix.',
      date: quand(d.devisEnvoyeLe),
      etat: envoye ? 'fait' : !annule && diagnostique ? 'cours' : 'attente',
    },
    {
      titre: 'Accord du client',
      texte:
        d.reponseDevis?.reponse === 'refusee'
          ? 'Devis refusé : rappel du client, sans frais.'
          : accord
            ? 'Devis accepté.'
            : envoye
              ? 'Réponse attendue sous 15 jours, rappel la veille.'
              : undefined,
      etat: accord ? 'fait' : !annule && envoye ? 'cours' : 'attente',
    },
    {
      titre: 'Réparation et contrôle',
      texte: d.statut === 'terminee' ? 'Mission terminée.' : 'Contrôle du technicien obligatoire avant restitution.',
      etat: d.statut === 'terminee' ? 'fait' : d.statut === 'cours' ? 'cours' : 'attente',
    },
  ]
}

function Fiche({ d }: { d: DossierConsole }) {
  const agir = useAction()
  const p = useNomDe()(d.prestataire)
  const [statut, setStatut] = useState(d.statut)
  const [prix, setPrix] = useState(d.tarif ? String(d.tarif) : '')
  const [erreur, setErreur] = useState('')
  // Migration 0037 : seul le gérant fixe et envoie les prix.
  const gerant = useAdmin().role !== 'secretaire'
  const enregistrer = (changement: Partial<DossierConsole>, texte: string) => {
    void agir(() => majDossier(d.code, changement, texte), 'Action enregistrée', texte)
  }

  function fixerPrix() {
    const montant = Number(prix.replace(/\D/g, ''))
    if (!montant || montant > 100_000_000) return setErreur('Saisissez un montant en FCFA.')
    enregistrer({ tarif: montant }, `Tarif confirmé : ${fcfa(montant)}.`)
  }

  return (
    <div id="detail" className={styles.principal} data-mission="">
      <div className={styles.colonne}>
        <Carte>
          <h2 className={styles.fort}>Avancement de la mission</h2>
          <Chronologie jalons={jalonsMission(d, p?.nom)} />
            {d.retourDe && (
              <div className={`${styles.cadre} ${styles.cadreOrange}`}>
                <p className={`${styles.fort} ${styles.avecIcone}`}>
                  <RotateCcw size={16} aria-hidden="true" /> Garantie · retour sans frais
                </p>
                <p className={styles.petit}>Le client signale un problème après l’intervention {d.retourDe}, encore sous garantie.</p>
                <div className={styles.rangee}>
                  <Bouton variante="contour" to={`/admin/dossiers?dossier=${d.retourDe}`}>
                    Voir l’intervention d’origine
                  </Bouton>
                </div>
              </div>
            )}
            {aLAtelier(d) && !d.priseEnCharge && !['cours', 'terminee', 'annulee'].includes(d.statut) && (
              <div className={`${styles.cadre} ${styles.cadreOrange}`}>
                <p className={`${styles.fort} ${styles.avecIcone}`}>
                  <PackageCheck size={16} aria-hidden="true" /> Étape suivante
                </p>
                <p className={styles.petit}>
                  {d.mode === 'livraison'
                    ? 'Organisez la course du livreur (2 500 FCFA payés par le client), puis confirmez la récupération.'
                    : 'Le client apporte l’appareil à l’atelier. Confirmez quand il est déposé.'}
                </p>
                <Bouton
                  variante="succes"
                  onClick={() =>
                    void agir(
                      () => priseEnCharge(d),
                      'Étape enregistrée',
                      'Le client et le prestataire voient que l’appareil est à l’atelier.',
                    )
                  }
                >
                  {d.mode === 'livraison' ? 'Marquer : appareil récupéré par le livreur' : 'Marquer : appareil déposé à l’atelier'}
                </Bouton>
              </div>
            )}
        </Carte>
        <Carte>
          <h2 className={styles.fort}>Atelier, devis et restitution</h2>
            <DepotAdmin key={`depot-${d.code}`} d={d} />
            <AcompteAdmin key={`acompte-${d.code}-${d.acompte?.moyen ?? ''}`} d={d} />
            <AttentePieceAdmin key={`attente-${d.code}-${d.attentePiece?.depuis ?? ''}`} d={d} />
            {d.mode !== 'depot' && d.statut !== 'terminee' && d.statut !== 'annulee' && <RendezVous d={d} />}
            {d.mode === 'livraison' && <SuiviLivraison d={d} />}
            <DiagnosticAdmin key={`diagnostic-${d.code}-${d.diagnostic?.moyen ?? ''}`} d={d} />
            {d.statut === 'terminee' && !d.retourDe && <SuiviPaiement d={d} />}
            {d.garantie && <GarantieAdmin d={d} />}
            {(d.statut !== 'annulee' || Boolean(d.pieces?.length)) && d.statut !== 'nouvelle' && <PiecesAdmin d={d} />}
            <RecupereesDossier key={`recuperees-${d.code}`} d={d} />
              <div className={styles.gris}>
                <p>Description & Devis</p>
                <p>{d.description}</p>
                {d.photo && !d.retourDe && <PhotoDemande nom={d.photo} />}
                <p className={styles.orange}>
                  {d.retourDe ? 'Sans frais : intervention sous garantie' : d.tarif ? `Tarif confirmé : ${fcfa(d.tarif)}` : `Estimé : ${d.estimation}`}
                </p>
                {d.tarif && !d.retourDe && <ReponseDevisAdmin d={d} />}
              </div>
            {!d.retourDe && <DevisDossierAdmin key={`devis-${d.code}-${d.devisBrouillon?.montant ?? ''}-${d.devisEnvoyeLe ?? ''}`} d={d} />}
            {gerant && !d.retourDe && <OptionsDevisAdmin key={`options-${d.code}-${d.tarif}-${d.devisOptions?.length ?? 0}`} d={d} />}
            {gerant && !d.retourDe && !d.devisOptions?.length && (d.lignes?.length || (d.statut !== 'terminee' && d.statut !== 'annulee' && !d.paiement)) && <DevisDetaille key={`${d.code}-${d.tarif}`} d={d} />}
            <ControleAdmin d={d} />
            <BonRestitution key={`restitution-${d.code}`} d={d} />
            <div className={styles.section}>
              <p className={`${styles.etiquette} ${styles.avecIcone}`}>
                <ShieldCheck size={16} aria-hidden="true" />
                Contrôles Administration (Statut, Visibilité Client, Restitution)
              </p>
              <div className={styles.champs}>
                <Liste label="Statut de l’intervention" value={statut} onChange={(e) => setStatut(e.target.value as StatutDossier)}>
                  {cles.map((c) => (
                    <option key={c} value={c} disabled={!p && !sansPrestataire.includes(c)}>
                      {statutsDossier[c].nom}
                    </option>
                  ))}
                </Liste>
                {gerant && (
                <Champ
                  label="Tarif confirmé (FCFA)"
                  inputMode="numeric"
                  placeholder="Ex : 25000"
                  value={prix}
                  erreur={erreur}
                  onChange={(e) => {
                    setPrix(e.target.value)
                    setErreur('')
                  }}
                />
                )}
              </div>
              <div className={styles.rangee}>
                <Bouton
                  variante="marine"
                  disabled={statut === d.statut}
                  onClick={() =>
                    enregistrer(
                      statut === 'attente' || statut === 'nouvelle' ? { statut, prestataire: undefined } : { statut },
                      `Statut changé : ${statutsDossier[statut].nom}.`,
                    )
                  }
                >
                  Appliquer le statut
                </Bouton>
                {gerant && (
                  <Bouton variante="marine" onClick={fixerPrix}>
                    Envoyer ce prix au client
                  </Bouton>
                )}
              </div>
              <div className={styles.rangee}>
                <Bouton
                  variante="contour"
                  onClick={() =>
                    enregistrer(
                      { publicationBloquee: !d.publicationBloquee },
                      d.publicationBloquee ? 'Dossier de nouveau visible par le client.' : 'Publication bloquée pour le client.',
                    )
                  }
                >
                  {d.publicationBloquee ? <Eye size={14} aria-hidden="true" /> : <EyeOff size={14} aria-hidden="true" />}
                  {d.publicationBloquee ? 'Rétablir la publication' : 'Bloquer publication client'}
                </Bouton>
                {!serveurActif && (
                  <Bouton
                    variante="contour"
                    onClick={() =>
                      enregistrer(
                        { telephoneAutorise: !d.telephoneAutorise },
                        d.telephoneAutorise ? 'Téléphone du client masqué au prestataire.' : 'Téléphone du client visible par le prestataire.',
                      )
                    }
                  >
                    <Phone size={14} aria-hidden="true" />
                    {d.telephoneAutorise ? 'Masquer tél. au prestataire' : 'Autoriser tél. au prestataire'}
                  </Bouton>
                )}
                {/* Migration 0031 : appareil déposé ou livré, rendu avec le bon de restitution (plus haut). */}
                {!bonRestitutionRequis(d) && (
                <Bouton
                  variante="succes"
                  disabled={d.statut !== 'terminee' || d.restitue}
                  onClick={() => enregistrer({ restitue: true }, 'Restitution finale au client validée.')}
                >
                  <CircleCheck size={14} aria-hidden="true" />
                  {d.restitue
                    ? 'Restitution validée'
                    : d.mode === 'livraison'
                      ? 'Valider : appareil livré au client'
                      : d.mode === 'depot'
                        ? 'Valider : appareil récupéré par le client'
                        : 'Valider restitution finale au client'}
                </Bouton>
                )}
              </div>
            </div>
        </Carte>
        <Carte>
            <NotesDossier d={d} />
            {/* Migration 0040 : le même historique que celui du technicien et du client, avec qui voit chaque ligne. */}
            <HistoriqueDossier
              code={d.code}
              qui="equipe"
              cle={`${d.historique.length}-${d.statut}-${d.tarif ?? ''}-${d.prestataire ?? ''}`}
              secours={d.historique}
              titre="Historique commun du dossier"
            />
        </Carte>
      </div>
      <div className={styles.colonne}>
        <Carte>
          <h2 className={styles.fort}>Client</h2>
          <Lignes
            lignes={[
              { nom: 'Nom', valeur: d.client },
              { nom: 'Téléphone', valeur: d.telephone },
              { nom: 'Commune', valeur: d.zone },
              ...(d.adresse ? [{ nom: 'Adresse', valeur: d.adresse }] : []),
              { nom: 'Remise', valeur: remiseDe(d).replace('À l’atelier · ', '') },
            ]}
          />
          <p className={styles.petit}>Le client voit : « {vueClientDe(d.statut).client} »</p>
          {aLAtelier(d) && <p className={styles.petit}>{d.priseEnCharge ? `Arrivé à l’atelier à ${d.priseEnCharge}` : 'Pas encore arrivé à l’atelier'}</p>}
          {d.commande && (
            <p className={styles.petit}>
              Installation de la commande <Link to={`/admin/commandes/${d.commande}`}>{d.commande}</Link> : tarif d’installation à fixer.
            </p>
          )}
          {serveurActif && d.statut !== 'terminee' && d.statut !== 'annulee' && <ContactDirectAdmin d={d} />}
        </Carte>
        <Carte>
          <h2 className={styles.fort}>Prestataire</h2>
              {p ? (
                <Lignes
                  lignes={[
                    { nom: 'Technicien', valeur: p.nom },
                    { nom: 'Spécialité', valeur: p.specialite },
                    { nom: 'Disponibilité', valeur: <BadgeDispo dispo={p.dispo} /> },
                  ]}
                />
              ) : (
              <div className={styles.colonne}>
                {d.ancienPrestataire ? (
                  <p>{d.ancienPrestataire} · prestataire supprimé depuis</p>
                ) : (
                  <p>{serveurActif ? 'Aucun prestataire affecté.' : 'En attente de sélection par le Super Administrateur.'}</p>
                )}
              </div>
              )}
            <div className={styles.rangee}>
              {d.statut !== 'terminee' && d.statut !== 'annulee' && (
                <Bouton to={`/admin/affectations?dossier=${d.code}`}>
                  <UserCheck size={14} aria-hidden="true" />
                  {p ? 'Réaffecter la mission' : 'Affecter un prestataire'}
                </Bouton>
              )}
              <Bouton to={`/admin/missions/${d.code}`} variante="contour">
                Voir le détail
              </Bouton>
            </div>
        </Carte>
        <Carte>
          <h2 className={styles.fort}>Rapport d’intervention</h2>
          {!serveurActif && <p className={styles.petit}>Le rapport est contrôlé par le gérant avant d’être montré au client. Le contrôle ne bloque pas la mission.</p>}
            {serveurActif && <PrecisionsAdmin key={`precisions-${d.code}`} d={d} />}
            {serveurActif && d.prestataire && <DifficultesDossier key={`difficultes-${d.code}`} d={d} />}
            {serveurActif && d.prestataire && <CreneauxDossier key={`creneaux-${d.code}`} d={d} />}
            {serveurActif && d.rapportEnvoye && <ControleRapport key={`rapport-${d.code}`} d={d} />}
            {serveurActif && <CompatibiliteAdmin key={`compat-${d.code}`} d={d} />}
            {serveurActif && <ReserveAdmin key={`reserve-${d.code}`} d={d} />}
            {serveurActif && <FilAdminDossier key={`fil-${d.code}`} d={d} />}
        </Carte>
      </div>
    </div>
  )
}

/** Absent de la maquette, demandé par le client : le statut « Annulée » de la liste, en un bouton confirmé. */
function AnnulerDemande({ d, taille }: { d: DossierConsole; taille?: 'large' }) {
  const agir = useAction()
  const [ouvert, setOuvert] = useState(false)
  const [motif, setMotif] = useState('')
  if (d.statut === 'terminee' || d.statut === 'annulee') return null

  function confirmer() {
    setOuvert(false)
    const raison = motif.trim()
    void agir(
      () => majDossier(d.code, { statut: 'annulee' }, `Demande annulée.${raison && ` Motif : ${raison}`}`),
      'Demande annulée',
      `Le dossier ${d.code} est annulé.`,
    )
  }

  return (
    <>
      <Bouton variante="contour" taille={taille} onClick={() => setOuvert(true)}>
        <Ban size={14} aria-hidden="true" />
        Annuler la demande
      </Bouton>
      {ouvert && (
        <Modale
          icone={Ban}
          titre="Annuler cette demande ?"
          onFermer={() => setOuvert(false)}
          actions={
            <>
              <Bouton variante="contour" onClick={() => setOuvert(false)}>
                Garder la demande
              </Bouton>
              <Bouton variante="marine" onClick={confirmer}>
                Oui, annuler
              </Bouton>
            </>
          }
        >
          <p>
            Le dossier {d.code} passera en « Annulée », et le client le verra dans son suivi. Aucun message ne lui est envoyé.
          </p>
          <Champ
            label="Motif (optionnel, visible par l’équipe seulement)"
            maxLength={300}
            value={motif}
            onChange={(e) => setMotif(e.target.value)}
          />
        </Modale>
      )}
    </>
  )
}

/** Figma : « Admin Détail mission » (1325:190679). */
/** Avis du client : publication sur la page d'accueil, seulement avec son accord (migration 0022). */
export function AvisClient({ d, titre = 'Avis du client' }: { d: DossierConsole; titre?: string }) {
  const agir = useAction()
  const a = d.avis!
  return (
    <Carte titre={titre}>
      <div className={styles.section}>
        <p>
          <b>{a.note}/5</b> {a.commentaire || <span className={styles.discret}>Sans commentaire.</span>}
        </p>
        <p className={styles.discret}>
          {a.prenom ? `Prénom affiché : ${a.prenom}` : 'Aucun prénom donné'} ·{' '}
          {a.accord ? 'Le client accepte la publication' : 'Le client n’a pas donné son accord pour la publication'}
        </p>
        <p className={a.publie ? styles.vert : undefined} role="status">
          {a.publie ? 'Publié sur la page d’accueil.' : 'Non publié.'}
        </p>
        {(a.accord || a.publie) && a.commentaire && (
          <div className={styles.rangee}>
            <Bouton
              variante={a.publie ? 'contour' : 'marine'}
              onClick={() =>
                void agir(
                  () => publierAvis(d, !a.publie),
                  a.publie ? 'Avis retiré' : 'Avis publié',
                  a.publie ? 'Il n’apparaît plus sur le site.' : 'Il apparaît sur la page d’accueil.',
                )
              }
            >
              {a.publie ? 'Retirer du site' : 'Publier sur le site'}
            </Bouton>
          </div>
        )}
      </div>
    </Carte>
  )
}

export function DetailMissionAdmin() {
  const { code = '' } = useParams()
  const { dossiers, clientsMensuels = [] } = useAdmin()
  const naviguer = useNavigate()
  const trouver = useNomDe()
  const d = dossiers.find((x) => x.code === code)
  if (!d) return <PageIntrouvable />

  const p = trouver(d.prestataire)
  const finie = d.statut === 'terminee' || d.statut === 'annulee'
  const jalons: Jalon[] = [
    ...d.historique.map((h): Jalon => ({ titre: h.texte, texte: h.acteur, date: h.date, etat: 'fait' })),
    ...(finie
      ? []
      : ([
          { titre: statutsDossier[d.statut].nom, texte: p ? `Suivi par ${p.nom}` : d.ancienPrestataire ? `Suivi par ${d.ancienPrestataire} (prestataire supprimé)` : 'Aucun prestataire affecté', etat: 'cours' },
          { titre: 'Rapport d’intervention', texte: 'Attendu à la fin de la mission', etat: 'attente' },
        ] satisfies Jalon[])),
  ]

  return (
    <PageConsole>
      <EnTetePage fil={[{ libelle: 'Supervision dossiers', vers: '/admin/dossiers' }, { libelle: d.code }]} titre={`Mission ${d.code}`}>
        <p>
          {[d.appareil, d.adresse].filter(Boolean).join(', ')} · {d.zone}
        </p>
        <BadgeDossier statut={d.statut} />
        <p>Le client voit : « {vueClientDe(d.statut).client} »</p>
        {d.retourDe && (
          <Bouton variante="contour" to={`/admin/missions/${d.retourDe}`}>
            <RotateCcw size={14} aria-hidden="true" /> Garantie · intervention d’origine {d.retourDe}
          </Bouton>
        )}
      </EnTetePage>
      <div className={styles.principal}>
        <div className={styles.colonne}>
          <Carte titre="Avancement de la mission">
            <Chronologie jalons={jalons} />
          </Carte>
          {d.photo && !d.retourDe && (
            <Carte titre="Photo et description du client">
              <p>{d.description}</p>
              <PhotoDemande nom={d.photo} />
            </Carte>
          )}
          {serveurActif && d.prestataire && (
            <Carte titre="Photos de l’intervention">
              <PhotosIntervention code={d.code} />
            </Carte>
          )}
          {d.avis && <AvisClient d={d} />}
          {d.signature && <SignatureClient d={d} />}
          {d.rapportEnvoye && d.rapport && (
            <Carte titre="Rapport d’intervention">
              <p>{d.rapport.travaux}</p>
              <Lignes
                lignes={[
                  ...(d.rapport.intervention_le ? [{ nom: 'Date d’intervention', valeur: dateFr(d.rapport.intervention_le) }] : []),
                  ...(d.rapport.equipements ? [{ nom: 'Équipements concernés', valeur: d.rapport.equipements }] : []),
                  { nom: 'Matériel', valeur: d.rapport.materiel || 'Aucun' },
                  { nom: 'Durée', valeur: d.rapport.duree },
                  { nom: 'Recommandations', valeur: d.rapport.observations || 'Aucune' },
                  // Migration 0046 : internes, jamais montrées au client.
                  { nom: 'Difficultés rencontrées (interne)', valeur: d.rapport.difficultes || 'Aucune' },
                  {
                    nom: 'Réparation complémentaire',
                    valeur: d.rapport.complementaire ? d.rapport.complementaire_texte || 'Conseillée' : 'Non',
                  },
                  ...(d.rapport.complement ? [{ nom: 'Complément', valeur: d.rapport.complement }] : []),
                  { nom: 'Validé par le client sur place', valeur: d.rapport.valide ? 'Oui' : 'Non' },
                ]}
              />
            </Carte>
          )}
          {serveurActif && <CompatibiliteAdmin d={d} />}
          {serveurActif && d.rapportEnvoye && <ControleRapport d={d} />}
          {serveurActif && <ReserveAdmin d={d} />}
          {serveurActif && <FilAdminDossier d={d} />}
          {serveurActif && d.prestataire && <DifficultesDossier d={d} />}
          {serveurActif && d.prestataire && <CreneauxDossier d={d} />}
        </div>
        <div className={styles.colonne}>
          <Carte titre="Client">
            <Lignes
              lignes={[
                { nom: 'Nom', valeur: d.client },
                { nom: 'Téléphone', valeur: d.telephone },
                { nom: 'Adresse', valeur: [d.adresse, d.zone].filter(Boolean).join(', ') },
                { nom: 'Créneau', valeur: d.rdvLe ? dateFr(d.rdvLe) : d.creneau },
                ...(d.souhait ? [{ nom: 'Souhait au devis', valeur: souhaitFr(d.souhait) }] : []),
                ...(d.garantie
                  ? [{ nom: 'Garantie', valeur: finGarantie(d.garantie) ? `Jusqu’au ${dateFr(finGarantie(d.garantie)!, false).toLowerCase()}` : 'Sans garantie' }]
                  : []),
              ]}
            />
          </Carte>
          <Carte titre="Prestataire">
            {p ? (
              <Lignes
                lignes={[
                  { nom: 'Nom', valeur: p.nom },
                  { nom: 'Spécialité', valeur: p.specialite },
                  { nom: 'Missions terminées', valeur: p.terminees },
                ]}
              />
            ) : (
              <p>Aucun prestataire affecté.</p>
            )}
          </Carte>
          <MessageWhatsapp telephone={d.telephone} modeles={modelesDossier({ ...d, acompteDu: acompteDemande(d, clientsMensuels) })} conseille={conseilPourDossier(d)} />
          <Carte>
            <div className={styles.actions}>
              {!finie && (
                <Bouton to={`/admin/affectations?dossier=${d.code}`} variante="contour" taille="large">
                  {p ? 'Réaffecter la mission' : 'Affecter la mission'}
                </Bouton>
              )}
              <AnnulerDemande d={d} taille="large" />
              <Bouton variante="contour" taille="large" onClick={() => naviguer(`/admin/dossiers?dossier=${d.code}`)}>
                Retour aux dossiers
              </Bouton>
            </div>
          </Carte>
        </div>
      </div>
    </PageConsole>
  )
}

/** Migration 0027 : signature du client à la clôture, ou raison écrite par le technicien. */
function SignatureClient({ d }: { d: DossierConsole }) {
  const s = d.signature!
  const [image, setImage] = useState<string | null | undefined>(s.image ?? (s.le && serveurActif ? undefined : null))
  useEffect(() => {
    if (image !== undefined) return
    let actif = true
    void lireSignature(d.code).then((i) => actif && setImage(i))
    return () => {
      actif = false
    }
  }, [d.code, image])
  return (
    <Carte titre="Signature du client">
      {s.le ? (
        <>
          <p className={styles.vert}>
            Signé{s.nom ? ` par ${s.nom}` : ''} le {dateFr(s.le)}
          </p>
          {image === undefined ? (
            <p className={styles.discret}>Chargement de la signature…</p>
          ) : image ? (
            <img src={image} alt={`Signature du client pour ${d.code}`} className={styles.signature} />
          ) : (
            <p className={styles.discret}>Image indisponible.</p>
          )}
        </>
      ) : (
        <p className={styles.orange} role="status">
          Non signé · raison donnée par le technicien : {s.refus}
        </p>
      )}
    </Carte>
  )
}

/** Migration 0028 : réponse du client au devis, donnée en ligne depuis son suivi. */
function ReponseDevisAdmin({ d }: { d: DossierConsole }) {
  const r = d.reponseDevis
  if (!r) return <p className={styles.discret}>Devis en attente de la réponse du client (bouton sur son suivi).</p>
  return r.reponse === 'acceptee' ? (
    <p className={styles.vert}>Devis accepté en ligne le {dateFr(r.le)}.</p>
  ) : (
    <p className={styles.orange} role="status">
      Devis refusé en ligne le {dateFr(r.le)}
      {r.rappel ? ' · le client demande à être rappelé' : ''}
      {r.motif ? ` · « ${r.motif} »` : ''}. Un nouveau prix envoie un nouveau devis.
    </p>
  )
}

/** Migration 0029 : prix découpé en lignes ; le client le voit dans son suivi, au devis et sur le reçu. */
function DevisDetaille({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const modifiable = d.statut !== 'terminee' && d.statut !== 'annulee' && !d.paiement
  // Migration 0034 : premier devis d'une intervention sur place, déplacement (ou forfait clim) déjà proposé.
  const [lignes, setLignes] = useState<(LigneDevis & { texte: string })[]>(() =>
    (d.lignes?.length || d.tarif !== undefined ? (d.lignes ?? []) : lignesProposees(d)).map((l) => ({ ...l, texte: l.montant ? String(l.montant) : '' })),
  )
  const fraisZone = fraisDeplacement(d.zone)
  const propres = lignes.map(({ texte, ...l }) => ({ ...l, montant: Number(texte.replace(/\D/g, '')) || 0 }))
  const total = totalLignes(propres)
  const change = (i: number, c: Partial<LigneDevis & { texte: string }>) => setLignes(lignes.map((l, j) => (j === i ? { ...l, ...c } : l)))
  const ajouter = (type: TypeLigne) =>
    lignes.length < 15 && setLignes([...lignes, { type, libelle: type === 'piece' ? '' : typesLigne[type], montant: 0, texte: type === 'deplacement' && fraisZone ? String(fraisZone) : '' }])
  const enregistrer = () =>
    void essai(
      () => enregistrerLignesDevis(d, propres),
      propres.length ? 'Devis détaillé enregistré' : 'Détail retiré',
      propres.length ? `Prix du dossier : ${fcfa(total)}. Le client voit le détail dans son suivi.` : 'Le prix reste le même.',
    )

  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <ListOrdered size={16} aria-hidden="true" />
        Devis détaillé
      </p>
      {!modifiable ? (
        <ul className={styles.texteLignes}>
          {(d.lignes ?? []).map((l, i) => (
            <li key={i}>
              {typesLigne[l.type]} · {l.libelle} : <b>{fcfa(l.montant)}</b>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <p className={styles.discret}>
            Découpez le prix (main-d’œuvre, pièces, déplacement). Le prix du dossier devient le total ; le client voit chaque ligne, jamais le
            prix d’achat des pièces.
          </p>
          {nettoyageClimSeul(d) ? (
            <p className={styles.discret}>Nettoyage de clim : {fcfa(FORFAIT_CLIM)} par climatiseur, déplacement compris. Recharge de gaz en plus.</p>
          ) : (
            (d.mode ?? 'sur_place') === 'sur_place' && (
              <p className={styles.discret}>
                Déplacement {fraisZone ? `${d.zone} : ${fcfa(fraisZone)}` : 'hors des zones listées : montant à fixer'}, toujours dû (ajouté au
                diagnostic si le client refuse).
              </p>
            )
          )}
          {lignes.map((l, i) => (
            <div key={i} className={styles.ligneDevis}>
              <Liste label={`Ligne ${i + 1} : type`} masquerLabel value={l.type} onChange={(e) => change(i, { type: e.target.value as TypeLigne })}>
                {(Object.keys(typesLigne) as TypeLigne[]).map((t) => (
                  <option key={t} value={t}>
                    {typesLigne[t]}
                  </option>
                ))}
              </Liste>
              <Champ label={`Ligne ${i + 1} : libellé`} masquerLabel maxLength={80} value={l.libelle} placeholder="Écran iPhone 11" onChange={(e) => change(i, { libelle: e.target.value })} />
              <Champ label={`Ligne ${i + 1} : montant`} masquerLabel inputMode="numeric" value={l.texte} placeholder="FCFA" onChange={(e) => change(i, { texte: e.target.value.replace(/\D/g, '') })} />
              <Bouton variante="contour" taille="petit" aria-label={`Retirer la ligne ${i + 1}`} onClick={() => setLignes(lignes.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden="true" />
              </Bouton>
            </div>
          ))}
          <div className={styles.rangee}>
            <Bouton variante="contour" taille="petit" onClick={() => ajouter('main_oeuvre')}>
              <Plus size={14} aria-hidden="true" /> Main-d’œuvre
            </Bouton>
            <Bouton variante="contour" taille="petit" onClick={() => ajouter('piece')}>
              <Plus size={14} aria-hidden="true" /> Pièce
            </Bouton>
            <Bouton variante="contour" taille="petit" onClick={() => ajouter('deplacement')}>
              <Plus size={14} aria-hidden="true" /> Déplacement
            </Bouton>
          </div>
          {lignes.length > 0 && <p className={styles.fort}>Total : {fcfa(total)}</p>}
          <div className={styles.rangee}>
            <Bouton variante="marine" disabled={!lignes.length && !d.lignes?.length} onClick={enregistrer}>
              {lignes.length ? 'Enregistrer le devis détaillé' : 'Retirer le détail'}
            </Bouton>
          </div>
        </>
      )}
    </div>
  )
}

/** Migration 0029 : le gérant déduit des points de fidélité (1 point = 1 FCFA) avant d'encaisser. */
function PointsFidelite({ d }: { d: DossierConsole }) {
  const essai = useEssai()
  const { fidelite } = useAdmin()
  const dispo = (fidelite?.[d.compteId!] ?? 0) + (d.fidelite ?? 0)
  const max = Math.min(dispo, (d.tarif ?? 0) - reductionDe({ ...d, fidelite: 0 }))
  const [texte, setTexte] = useState(d.fidelite ? String(d.fidelite) : '')
  if (!dispo && !d.fidelite) return <p className={styles.discret}>Points de fidélité du client : 0.</p>
  const points = Number(texte.replace(/\D/g, '')) || 0
  return (
    <div className={styles.cadre}>
      <p className={`${styles.fort} ${styles.avecIcone}`}>
        <Gift size={16} aria-hidden="true" /> Points de fidélité : {dispo.toLocaleString('fr-FR')} disponibles
        {d.fidelite ? ` (dont ${d.fidelite} déjà déduits ici)` : ''}
      </p>
      <div className={styles.champs}>
        <Champ label="Points à déduire du prix" inputMode="numeric" value={texte} placeholder={`${max} au plus`} onChange={(e) => setTexte(e.target.value.replace(/\D/g, ''))} />
      </div>
      <div className={styles.rangee}>
        <Bouton variante="contour" disabled={points > max || points === (d.fidelite ?? 0)} onClick={() => void essai(() => poserPoints(d, points), points ? 'Points déduits' : 'Points retirés', points ? `Remise de ${fcfa(points)} sur ce dossier.` : 'Le prix revient sans remise de fidélité.')}>
          {points ? `Déduire ${fcfa(points)}` : 'Retirer les points'}
        </Bouton>
        {max > 0 && (
          <Bouton variante="contour" taille="petit" onClick={() => setTexte(String(max))}>
            Tout utiliser ({max})
          </Bouton>
        )}
      </div>
    </div>
  )
}
