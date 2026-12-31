import { ClipboardList, FilePlus2, FileText, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { decouper, Pagination } from '../../components/hh'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide, Filtres, Liste, Zone } from '../../components/ui'
import { deciderProposition, envoyerBrouillon, lienWhatsappVers, preparerBrouillon, useAdmin } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'

import { etatDevis, etatsDevis, statutsProposition, texteRelanceDevis, valableJusqu, type EtatDevis, type PropositionDevis } from '../../donnees/devis'
import { dateHeure, dateLongue, fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { EnTeteAdmin, useEssai } from './commun'
import { lienFicheClient } from './FicheClient'
import local from './Devis.module.css'

const ordre = Object.keys(etatsDevis) as EtatDevis[]
const PAR_PAGE = 20
type Periode = '30' | '90' | 'tout'
const periodes: Record<Periode, string> = { '30': '30 derniers jours', '90': '3 derniers mois', tout: 'Toute la période' }

/** Date de référence d'un devis : envoi, réponse, brouillon ou demande. */
const dateDevis = (d: DossierConsole) => d.reponseDevis?.le ?? d.devisBrouillon?.le ?? d.devisEnvoyeLe ?? d.creeLe ?? ''

/** Figma « Devis » (page 03) : établis par Hud Hud et transmis au client, en six états. Réservé au gérant. */
export function Devis() {
  const { dossiers, prestataires, propositionsDevis = [] } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [periode, setPeriode] = useState<Periode>('90')
  const [service, setService] = useState('')
  const [prestataire, setPrestataire] = useState('')
  const [page, setPage] = useState(1)
  const avecEtat = dossiers.flatMap((d) => {
    const etat = etatDevis(d, propositionsDevis)
    return etat ? [{ d, etat }] : []
  })
  const limite = periode === 'tout' ? 0 : Date.now() - Number(periode) * 24 * 3600e3
  const filtres = avecEtat.filter(
    ({ d }) =>
      (!limite || !dateDevis(d) || new Date(dateDevis(d)).getTime() >= limite) &&
      (!service || d.service === service) &&
      (!prestataire || d.prestataire === prestataire),
  )
  const compte = (e: EtatDevis) => filtres.filter((x) => x.etat === e).length
  const demande = params.get('etat') as EtatDevis | null
  const etat: EtatDevis = demande && ordre.includes(demande) ? demande : compte('attente_hudhud') ? 'attente_hudhud' : 'attente_client'
  const visibles = filtres.filter((x) => x.etat === etat).sort((a, b) => dateDevis(b.d).localeCompare(dateDevis(a.d)))
  const { pages, courante, elements } = decouper(visibles, page, PAR_PAGE)
  const services = [...new Set(avecEtat.map(({ d }) => d.service))].sort()

  return (
    <PageConsole>
      <EnTeteAdmin>Devis</EnTeteAdmin>
      <div className={`${styles.entre} ${local.tete}`}>
        <p className={styles.petit}>Établis par Hud Hud et transmis au client. Un devis envoyé reste valable 15 jours.</p>
        <Bouton variante="primaire" to="/admin/dossiers">
          <FilePlus2 size={16} aria-hidden="true" />
          Établir un devis
        </Bouton>
      </div>
      <Filtres
        label="États des devis"
        options={ordre.map((e) => ({ valeur: e, libelle: `${etatsDevis[e].pluriel} (${compte(e)})` }))}
        valeur={etat}
        onChange={(e) => {
          setPage(1)
          setParams({ etat: e }, { replace: true })
        }}
      />
      <div className={local.filtres}>
        <Liste label="Période" value={periode} onChange={(e) => setPeriode(e.target.value as Periode)}>
          {(Object.keys(periodes) as Periode[]).map((p) => (
            <option key={p} value={p}>
              {periodes[p]}
            </option>
          ))}
        </Liste>
        <Liste label="Service" value={service} onChange={(e) => setService(e.target.value)}>
          <option value="">Tous les services</option>
          {services.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Liste>
        <Liste label="Prestataire" value={prestataire} onChange={(e) => setPrestataire(e.target.value)}>
          <option value="">Tous les prestataires</option>
          {prestataires
            .filter((p) => p.statut === 'valide')
            .map((p) => (
              <option key={p.id} value={p.id}>
                {p.nom}
              </option>
            ))}
        </Liste>
      </div>
      {visibles.length ? (
        <Carte className={styles.carteTable}>
          <table className={listes.tableau}>
            <thead>
              <tr>
                <th>Devis</th>
                <th>Client</th>
                <th>Objet</th>
                <th>Montant</th>
                <th>Statut</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {elements.map(({ d, etat: e }) => (
                <LigneDevis key={d.code} d={d} etat={e} proposition={propositionsDevis.find((p) => p.code === d.code && p.statut === 'attente')} />
              ))}
            </tbody>
          </table>
          <Pagination page={courante} pages={pages} onChange={setPage} label="Pages des devis" />
        </Carte>
      ) : (
        <EtatVide icone={FileText} titre={`Aucun devis « ${etatsDevis[etat].nom.toLowerCase()} »`}>
          Changez d’onglet ou de période pour voir les autres devis.
        </EtatVide>
      )}
    </PageConsole>
  )
}

function LigneDevis({ d, etat, proposition }: { d: DossierConsole; etat: EtatDevis; proposition?: PropositionDevis }) {
  const montant = etat === 'brouillon' ? d.devisBrouillon?.montant : d.tarif
  const detail =
    etat === 'attente_client' && d.devisEnvoyeLe
      ? `Valable jusqu’au ${dateLongue(valableJusqu(d.devisEnvoyeLe))}`
      : etat === 'expire' && d.devisEnvoyeLe
        ? `Expiré le ${dateLongue(valableJusqu(d.devisEnvoyeLe))}`
        : etat === 'accepte' || etat === 'refuse'
          ? d.reponseDevis && `Réponse le ${dateLongue(d.reponseDevis.le)}`
          : etat === 'brouillon'
            ? 'Pas encore envoyé'
            : proposition && `Proposé par ${proposition.par}`
  return (
    <tr>
      <td data-nom="Devis">
        <Link to={`/admin/dossiers?dossier=${d.code}`}>
          <b>{d.code}</b>
        </Link>
      </td>
      <td data-nom="Client">{d.client}</td>
      <td data-nom="Objet">
        {d.service} · {d.appareil}
      </td>
      <td data-nom="Montant" className={local.montant}>{montant ? fcfa(montant) : 'À fixer'}</td>
      <td data-nom="Statut">
        <Badge ton={etatsDevis[etat].ton}>{etatsDevis[etat].nom}</Badge>
        {detail && <small className={local.detail}>{detail}</small>}
      </td>
      <td data-nom="Action">
        {etat === 'expire' ? (
          <span className={local.actions}>
            <BoutonExterne variante="succes" taille="petit" href={lienWhatsappVers(d.telephone, texteRelanceDevis(d))}>
              <MessageCircle size={14} aria-hidden="true" />
              Relancer
            </BoutonExterne>
            <Bouton variante="contour" taille="petit" to={`/admin/dossiers?dossier=${d.code}`}>
              Renvoyer un prix
            </Bouton>
          </span>
        ) : etat === 'attente_hudhud' && proposition ? (
          <Bouton variante="marine" taille="petit" to={`/admin/propositions?id=${proposition.id}`}>
            Examiner
          </Bouton>
        ) : (
          <Bouton variante="contour" taille="petit" to={`/admin/dossiers?dossier=${d.code}`}>
            {etat === 'brouillon' ? 'Envoyer' : 'Ouvrir'}
          </Bouton>
        )}
      </td>
    </tr>
  )
}

/** Figma « Proposition technique » (page 03) : le gérant fixe le prix, puis valide, demande une correction ou refuse. */
export function Propositions() {
  const { propositionsDevis = [] } = useAdmin()
  const [params] = useSearchParams()
  const aValider = propositionsDevis.filter((p) => p.statut === 'attente')
  const choisie = aValider.find((p) => p.id === params.get('id'))
  const liste = choisie ? [choisie, ...aValider.filter((p) => p !== choisie)] : aValider
  const decidees = propositionsDevis.filter((p) => p.statut !== 'attente').slice(0, 8)

  return (
    <PageConsole>
      <EnTeteAdmin>Propositions à valider</EnTeteAdmin>
      <p className={styles.petit}>
        Les techniciens décrivent le constat et le matériel, sans prix. Hud Hud fixe le prix et vérifie la proposition avant de l’envoyer au client.
      </p>
      {liste.length ? (
        liste.map((p) => <DecisionProposition key={`${p.id}-${p.le}`} p={p} />)
      ) : (
        <EtatVide icone={ClipboardList} titre="Aucune proposition à valider">
          Les propositions des techniciens arrivent ici depuis leur fiche de mission.
        </EtatVide>
      )}
      {decidees.length > 0 && (
        <Carte titre="Décidées récemment">
          <ul className={styles.relances}>
            {decidees.map((p) => (
              <li key={p.id}>
                <div>
                  <p className={styles.fort}>
                    <Link to={`/admin/dossiers?dossier=${p.code}`}>{p.code}</Link> · {p.appareil} · {p.par}
                  </p>
                  <p className={styles.discret}>{p.constat}</p>
                  {p.note && <p className={styles.discret}>Note : {p.note}</p>}
                </div>
                <Badge ton={p.statut === 'validee' ? 'succes' : p.statut === 'correction' ? 'attente' : 'neutre'}>{statutsProposition[p.statut]}</Badge>
              </li>
            ))}
          </ul>
        </Carte>
      )}
    </PageConsole>
  )
}

function DecisionProposition({ p }: { p: PropositionDevis }) {
  const { dossiers } = useAdmin()
  const essai = useEssai()
  const d = dossiers.find((x) => x.code === p.code)
  const depart = d?.devisBrouillon?.montant ?? d?.tarif
  const [prix, setPrix] = useState(depart ? String(depart) : '')
  const [note, setNote] = useState('')
  const [erreur, setErreur] = useState('')
  const montant = Number(prix.replace(/\D/g, '')) || 0

  function decider(decision: 'valider' | 'corriger' | 'refuser') {
    setErreur('')
    if (decision === 'valider' && !montant) return setErreur('Saisissez le prix à envoyer au client, en FCFA.')
    if (decision === 'corriger' && note.trim().length < 3) return setErreur('Écrivez au technicien ce qu’il doit corriger.')
    const textes = {
      valider: ['Devis envoyé', `Le client reçoit ${fcfa(montant)}, valable 15 jours.`],
      corriger: ['Correction demandée', 'Le technicien voit votre note sur sa mission.'],
      refuser: ['Proposition refusée', 'Le technicien voit la décision sur sa mission.'],
    }[decision]
    void essai(() => deciderProposition(p, decision, { note, montant }), textes[0], textes[1])
  }

  return (
    <div className={local.decision}>
      <Carte>
        <p className={styles.etiquette}>
          {p.code} · technicien {p.par}
        </p>
        <h2 className={styles.h3}>{p.appareil}</h2>
        <p className={local.liens}>
          <Link to={`/admin/dossiers?dossier=${p.code}`}>Fiche du dossier</Link>
          {d?.prestataire && <Link to={`/admin/prestataires?profil=${d.prestataire}`}>Prestataire</Link>}
          {d && <Link to={lienFicheClient(d.telephone)}>Fiche client</Link>}
        </p>
        <div className={styles.gris}>
          <p>Constat</p>
          <p>{p.constat}</p>
        </div>
        <div className={styles.gris}>
          <p>Matériel proposé</p>
          <p>{p.materiel || 'Aucun matériel indiqué.'}</p>
          <Link to="/admin/stock">Vérifier le stock →</Link>
        </div>
        <p className={styles.discret}>Envoyée le {dateHeure(p.le)}</p>
      </Carte>
      <Carte>
        <p className={styles.etiquette}>HH / Devis / Récapitulatif</p>
        <Badge ton="orange">En attente de Hud Hud</Badge>
        {d?.description && <p className={styles.petit}>Demande du client : {d.description}</p>}
        <Champ label="Prix envoyé au client (FCFA)" inputMode="numeric" placeholder="Ex : 35000" value={prix} onChange={(e) => setPrix(e.target.value)} />
        <Zone
          label="Note au technicien (obligatoire pour une correction)"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Ex : précisez la capacité du disque"
          erreur={erreur}
        />
        <p className={local.total}>
          Total <b>{montant ? fcfa(montant) : '—'}</b>
        </p>
        <p className={styles.discret}>Hud Hud vérifie la proposition avant de l’envoyer au client.</p>
        <div className={styles.rangee}>
          <Bouton variante="primaire" onClick={() => decider('valider')}>
            Valider et envoyer
          </Bouton>
          <Bouton variante="contour" onClick={() => decider('corriger')}>
            Demander une correction
          </Bouton>
        </div>
        <Bouton variante="contour" className={local.danger} onClick={() => decider('refuser')}>
          Refuser
        </Bouton>
      </Carte>
    </div>
  )
}

/** Fiche d'un dossier : état du devis, proposition à l'étude, brouillon puis envoi au client (gérant seul). */
export function DevisDossierAdmin({ d }: { d: DossierConsole }) {
  const { role, propositionsDevis = [] } = useAdmin()
  const essai = useEssai()
  const etat = etatDevis(d, propositionsDevis)
  const proposition = propositionsDevis.find((p) => p.code === d.code && p.statut === 'attente')
  const [prix, setPrix] = useState(d.devisBrouillon ? String(d.devisBrouillon.montant) : '')
  const [note, setNote] = useState(d.devisBrouillon?.note ?? '')
  const [erreur, setErreur] = useState('')
  const modifiable = d.statut !== 'terminee' && d.statut !== 'annulee' && !d.paiement
  const gerant = role !== 'secretaire'
  if (!etat && (!gerant || !modifiable)) return null

  function preparer() {
    const montant = Number(prix.replace(/\D/g, '')) || 0
    if (!montant) return setErreur('Saisissez le prix en FCFA.')
    setErreur('')
    void essai(() => preparerBrouillon(d, montant, note), 'Brouillon enregistré', 'Le client ne le voit pas tant que vous ne l’envoyez pas.')
  }

  return (
    <div className={styles.section}>
      <p className={`${styles.etiquette} ${styles.avecIcone}`}>
        <FileText size={16} aria-hidden="true" /> Devis
        {etat && <Badge ton={etatsDevis[etat].ton}>{etatsDevis[etat].nom}</Badge>}
      </p>
      {etat === 'attente_client' && d.devisEnvoyeLe && (
        <p className={styles.petit}>
          Envoyé le {dateLongue(d.devisEnvoyeLe)}, valable jusqu’au {dateLongue(valableJusqu(d.devisEnvoyeLe))}.
        </p>
      )}
      {etat === 'expire' && d.devisEnvoyeLe && (
        <p className={styles.orange} role="status">
          Sans réponse du client depuis le {dateLongue(valableJusqu(d.devisEnvoyeLe))} : il ne peut plus l’accepter. Relancez-le ou renvoyez un prix.
        </p>
      )}
      {etat === 'expire' && gerant && (
        <div className={styles.rangee}>
          <BoutonExterne variante="succes" taille="moyen" href={lienWhatsappVers(d.telephone, texteRelanceDevis(d))}>
            <MessageCircle size={14} aria-hidden="true" />
            Relancer sur WhatsApp
          </BoutonExterne>
        </div>
      )}
      {proposition && (
        <p className={styles.petit}>
          Proposition de {proposition.par} à l’étude.{' '}
          {gerant && <Link to={`/admin/propositions?id=${proposition.id}`}>Examiner la proposition →</Link>}
        </p>
      )}
      {gerant && modifiable && (
        <>
          <p className={styles.petit}>
            {d.devisBrouillon
              ? `Brouillon de ${fcfa(d.devisBrouillon.montant)} préparé${d.devisBrouillon.le ? ` le ${dateLongue(d.devisBrouillon.le)}` : ''} : le client ne le voit pas encore.`
              : 'Préparez le prix sans l’envoyer, puis envoyez-le quand il est prêt (valable 15 jours).'}
          </p>
          <div className={styles.champs}>
            <Champ label="Prix du brouillon (FCFA)" inputMode="numeric" placeholder="Ex : 35000" value={prix} erreur={erreur} onChange={(e) => setPrix(e.target.value)} />
            <Champ label="Note interne (facultatif)" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className={styles.rangee}>
            <Bouton variante="contour" onClick={preparer}>
              Enregistrer le brouillon
            </Bouton>
            {d.devisBrouillon && (
              <>
                <Bouton
                  variante="primaire"
                  onClick={() => void essai(() => envoyerBrouillon(d), 'Devis envoyé', `Le client reçoit ${fcfa(d.devisBrouillon!.montant)}, valable 15 jours.`)}
                >
                  Envoyer au client
                </Bouton>
                <Bouton variante="contour" onClick={() => void essai(() => preparerBrouillon(d, null), 'Brouillon effacé', 'Le prix envoyé avant reste inchangé.')}>
                  Effacer le brouillon
                </Bouton>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
