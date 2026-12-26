import { Building2, CalendarClock, MessageCircle, Receipt, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Champ, EtatVide, Filtres, Liste, Zone, type Ton } from '../../components/ui'
import {
  agirVisite,
  deciderRenouvellement,
  encaisserFactureContrat,
  lienWhatsappVers,
  preparerContratsDemo,
  reglerContrat,
  useAdmin,
  type ActionVisite,
} from '../../donnees/administration'
import {
  echeanceContrat,
  factureEnRetard,
  formulesContrat,
  joursAvant,
  moisFr,
  montantEcheance,
  moyensContrat,
  periodeFr,
  prixDe,
  rythmes,
  statutsVisite,
  visitesDe,
  type Contrat,
  type FactureContrat,
  type MoyenContrat,
  type Rythme,
  type VisiteContrat,
} from '../../donnees/contrats'
import { dateFr, jourIso } from '../../donnees/dates'
import { dateLongue, fcfa } from '../../donnees/format'
import { serveurActif } from '../../serveur'
import { conflits, creneaux } from '../../donnees/planning'
import listes from '../commande/listes.module.css'
import { DocumentFactureContrat } from '../commande/Facture'
import { PageIntrouvable } from '../PageIntrouvable'
import { EnTeteAdmin, useEssai } from './commun'

type Filtre = 'actif' | 'demande' | 'resilie'
const statutsContrat: Record<Contrat['statut'], { nom: string; ton: Ton }> = {
  demande: { nom: 'Demande à traiter', ton: 'attente' },
  actif: { nom: 'Actif', ton: 'succes' },
  resilie: { nom: 'Résilié', ton: 'neutre' },
}

export const etatFacture = (f: FactureContrat): [string, Ton] =>
  f.paiement ? ['Payée', 'succes'] : factureEnRetard(f) ? ['En retard', 'erreur'] : ['À régler', 'attente']

/** Démonstration : les visites du mois et les factures arrivées à échéance, comme le serveur à chaque ouverture. */
function usePreparer() {
  useEffect(() => {
    if (!serveurActif) preparerContratsDemo()
  }, [])
}

/** Migration 0024 : contrats d'entretien des entreprises, leurs visites et leurs factures. */
export function Contrats() {
  usePreparer()
  const { contrats = [] } = useAdmin()
  const [params, setParams] = useSearchParams()
  const [filtreChoisi, setFiltre] = useState<Filtre>(() =>
    contrats.some((c) => c.statut === 'demande') && !contrats.some((c) => c.statut === 'actif') ? 'demande' : 'actif',
  )
  // Le contrat ouvert reste affiché même quand son statut change (activation, résiliation) : le filtre le suit.
  const ouvert = contrats.find((c) => c.id === params.get('contrat'))
  const filtre: Filtre = ouvert?.statut ?? filtreChoisi
  const compte = (s: Filtre) => contrats.filter((c) => c.statut === s).length
  const visibles = contrats.filter((c) => c.statut === filtre)
  const choisi = ouvert ?? visibles[0]
  const actifs = contrats.filter((c) => c.statut === 'actif')
  const factures = contrats.flatMap((c) => c.factures)
  const mois = `${jourIso().slice(0, 7)}-01`
  const aPlanifier = actifs.flatMap((c) => c.visites).filter((v) => v.mois === mois && v.statut === 'a_planifier').length

  return (
    <PageConsole>
      <EnTeteAdmin>Contrats entreprises</EnTeteAdmin>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat} data-ton="succes">
          Contrats actifs
          <b>{actifs.length}</b>
        </p>
        <p className={styles.stat}>
          Revenu mensuel
          <b>{fcfa(actifs.reduce((s, c) => s + prixDe(c), 0))}</b>
        </p>
        <p className={styles.stat} data-ton={factures.some((f) => factureEnRetard(f)) ? 'orange' : undefined}>
          Factures à encaisser
          <b>{fcfa(factures.filter((f) => !f.paiement).reduce((s, f) => s + f.montant, 0))}</b>
        </p>
        <p className={styles.stat} data-ton={aPlanifier ? 'orange' : 'succes'}>
          Visites à planifier ce mois
          <b>{aPlanifier}</b>
        </p>
      </div>
      <Carte>
        <p className={styles.discret}>
          Chaque mois, les visites prévues par la formule sont créées toutes seules, et une facture est émise à chaque échéance
          (mensuelle, trimestrielle, ou annuelle avec un mois offert). Fixez la date et le technicien de chaque visite : un rappel
          WhatsApp est prêt la veille dans le tableau de bord.
        </p>
        <Filtres
          label="Filtrer les contrats"
          options={[
            { valeur: 'actif', libelle: `Actifs (${compte('actif')})` },
            { valeur: 'demande', libelle: `Demandes (${compte('demande')})` },
            { valeur: 'resilie', libelle: `Résiliés (${compte('resilie')})` },
          ]}
          valeur={filtre}
          onChange={(f) => {
            setFiltre(f)
            setParams({}, { replace: true })
          }}
        />
      </Carte>
      {!choisi ? (
        <EtatVide icone={Building2} titre="Aucun contrat ici">
          Les demandes envoyées depuis la page « Abonnements » du site arrivent dans « Demandes ».
        </EtatVide>
      ) : (
        <div className={styles.partage}>
          <div className={styles.liste}>
            {visibles.map((c) => {
              const retard = c.factures.filter((f) => factureEnRetard(f)).length
              return (
                <button
                  key={c.id}
                  type="button"
                  className={styles.selection}
                  aria-pressed={c === choisi}
                  onClick={() => setParams({ contrat: c.id }, { replace: true })}
                >
                  <span className={styles.entre}>
                    <span className={styles.fort}>{c.entreprise}</span>
                    {retard > 0 ? <Badge ton="erreur">{retard} en retard</Badge> : <Badge ton={statutsContrat[c.statut].ton}>{statutsContrat[c.statut].nom}</Badge>}
                  </span>
                  <span>
                    {formulesContrat[c.formule]?.court ?? c.formule} · {fcfa(prixDe(c))}/mois · {c.nom}
                  </span>
                </button>
              )
            })}
          </div>
          <FicheContrat key={`${choisi.id} ${choisi.statut}`} c={choisi} onOuvrir={() => setParams({ contrat: choisi.id }, { replace: true })} />
        </div>
      )}
    </PageConsole>
  )
}

function FicheContrat({ c, onOuvrir }: { c: Contrat; onOuvrir: () => void }) {
  const essai = useEssai()
  const { prestataires } = useAdmin()
  const valides = prestataires.filter((p) => p.statut === 'valide')
  const [debut, setDebut] = useState(c.debut ?? jourIso())
  const [rythme, setRythme] = useState<Rythme>(c.rythme)
  const [prix, setPrix] = useState(String(prixDe(c)))
  const [visites, setVisites] = useState(String(visitesDe(c)))
  const [referent, setReferent] = useState(c.referent ?? '')
  const [adresse, setAdresse] = useState(c.adresse)
  const [note, setNote] = useState(c.note)
  const prixMensuel = Number(prix.replace(/\D/g, ''))
  const reglages = {
    debut: c.factures.length ? undefined : debut,
    rythme,
    prixMensuel,
    visitesMois: Math.min(8, Number(visites) || 0),
    referent: referent || null,
    adresse: adresse.trim(),
    note: note.trim(),
  }
  const nomReferent = valides.find((p) => p.id === c.referent)?.nom
  const statut = statutsContrat[c.statut]

  const regler = (r: Parameters<typeof reglerContrat>[1], titre: string, texte: string) => {
    onOuvrir()
    void essai(() => reglerContrat(c, r), titre, texte)
  }

  return (
    <div id="detail" className={styles.detail}>
      <Carte>
        <div className={styles.entre}>
          <div>
            <p className={styles.groupe}>
              <span className={styles.h3}>{c.entreprise}</span>
              <Badge ton={statut.ton}>{statut.nom}</Badge>
            </p>
            <p className={styles.petit}>
              {c.formule} · {c.nom} ({c.telephone}) · demande du {dateLongue(c.date)}
            </p>
            {c.statut === 'actif' && (
              <p className={styles.vert}>
                Depuis le {dateFr(c.debut!, false).toLowerCase()} · {fcfa(prixDe(c))}/mois · {rythmes[c.rythme].nom.toLowerCase()} (
                {rythmes[c.rythme].detail}) · {visitesDe(c)} visite{visitesDe(c) > 1 && 's'}/mois
                {nomReferent && ` · référent : ${nomReferent}`}
              </p>
            )}
          </div>
          <BoutonExterne
            variante="contour"
            taille="moyen"
            href={lienWhatsappVers(c.telephone, `Bonjour ${c.nom}, ici Hud Hud Business Services au sujet de votre contrat ${c.formule}.`)}
          >
            <MessageCircle size={14} aria-hidden="true" /> WhatsApp
          </BoutonExterne>
        </div>
        <div className={styles.section}>
          <p className={styles.etiquette}>Réglages du contrat</p>
          <div className={styles.champs}>
            <Champ
              label="Début du contrat"
              type="date"
              value={debut}
              disabled={c.factures.length > 0}
              onChange={(e) => setDebut(e.target.value)}
            />
            <Liste label="Paiement" value={rythme} onChange={(e) => setRythme(e.target.value as Rythme)}>
              {(Object.keys(rythmes) as Rythme[]).map((r) => (
                <option key={r} value={r}>
                  {rythmes[r].nom} · {rythmes[r].detail} · {fcfa(montantEcheance(prixMensuel || 0, r))}
                </option>
              ))}
            </Liste>
            <Champ label="Prix par mois (FCFA)" inputMode="numeric" value={prix} onChange={(e) => setPrix(e.target.value)} />
            <Liste label="Visites préventives par mois" value={visites} onChange={(e) => setVisites(e.target.value)}>
              {[0, 1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {n ? `${n} visite${n > 1 ? 's' : ''}` : 'Aucune (intervention à la demande)'}
                </option>
              ))}
            </Liste>
            <Liste label="Technicien référent" value={referent} onChange={(e) => setReferent(e.target.value)}>
              <option value="">À choisir pour chaque visite</option>
              {valides.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </Liste>
            <Champ label="Adresse du site" maxLength={200} value={adresse} onChange={(e) => setAdresse(e.target.value)} placeholder="Sacré-Cœur 3, villa 112" />
          </div>
          <Zone label="Note pour le technicien (facultatif)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Personne à demander, nombre de postes…" />
          {c.factures.length > 0 && <p className={styles.discret}>Une facture a déjà été émise : la date de début ne change plus.</p>}
          <div className={styles.rangee}>
            {c.statut === 'demande' ? (
              <Bouton
                variante="succes"
                disabled={!prixMensuel}
                onClick={() => regler({ ...reglages, statut: 'actif' }, 'Contrat activé', 'Les visites du mois et la première facture sont créées.')}
              >
                Activer le contrat
              </Bouton>
            ) : (
              <Bouton variante="marine" disabled={!prixMensuel} onClick={() => regler(reglages, 'Contrat enregistré', 'Les réglages sont à jour.')}>
                Enregistrer les réglages
              </Bouton>
            )}
            {c.statut === 'actif' && (
              <Bouton variante="contour" onClick={() => regler({ statut: 'resilie' }, 'Contrat résilié', 'Les visites à venir sont annulées. Les factures restent.')}>
                Résilier
              </Bouton>
            )}
            {c.statut === 'resilie' && (
              <Bouton variante="contour" onClick={() => regler({ statut: 'actif' }, 'Contrat réactivé', 'Les visites et les échéances reprennent.')}>
                Réactiver
              </Bouton>
            )}
          </div>
        </div>
      </Carte>
      {c.statut === 'actif' && c.debut && <RenouvellementContrat c={c} onOuvrir={onOuvrir} />}
      {c.statut !== 'demande' && <VisitesContrat c={c} />}
      {c.factures.length > 0 && <FacturesContrat c={c} />}
    </div>
  )
}

/** Migration 0028 : renouvellement annuel à la date anniversaire, décidé par l'équipe. */
function RenouvellementContrat({ c, onOuvrir }: { c: Contrat; onOuvrir: () => void }) {
  const essai = useEssai()
  const echeance = echeanceContrat(c)!
  const reste = joursAvant(echeance)
  const le = (iso: string) => dateFr(iso, false).toLowerCase()
  const decider = (renouvele: boolean) => {
    onOuvrir()
    void essai(
      () => deciderRenouvellement(c, renouvele),
      renouvele ? 'Contrat renouvelé' : 'Fin du contrat notée',
      renouvele ? 'Une année de plus après l’échéance.' : `Le contrat s’arrête le ${le(echeance)}. Résiliez-le ce jour-là.`,
    )
  }
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <RefreshCw size={16} aria-hidden="true" /> Renouvellement
      </h2>
      {c.finLe ? (
        <p className={styles.orange}>
          Le client ne renouvelle pas : le contrat se termine le {le(c.finLe)}. Pensez à le résilier ce jour-là.
        </p>
      ) : (
        <p className={reste <= 30 ? styles.orange : styles.discret}>
          {c.renouveleJusquAu ? `Renouvelé jusqu’au ${le(c.renouveleJusquAu)}.` : `Prochaine échéance annuelle : ${le(echeance)}`}
          {reste <= 30 && ` · dans ${Math.max(0, reste)} jour${reste > 1 ? 's' : ''} : demandez au client s’il continue.`}
        </p>
      )}
      <div className={styles.rangee}>
        {!c.finLe && (
          <Bouton variante="succes" onClick={() => decider(true)}>
            Renouvelé
          </Bouton>
        )}
        <Bouton variante="contour" onClick={() => decider(!!c.finLe)}>
          {c.finLe ? 'Finalement, il renouvelle' : 'Ne renouvelle pas'}
        </Bouton>
      </div>
    </Carte>
  )
}

function VisitesContrat({ c }: { c: Contrat }) {
  const mois = [...new Set(c.visites.map((v) => v.mois))].sort((a, b) => b.localeCompare(a)).slice(0, 4)
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <CalendarClock size={16} aria-hidden="true" /> Visites d’entretien
      </h2>
      {mois.length === 0 && <p className={styles.discret}>Aucune visite prévue.</p>}
      {mois.map((m) => (
        <div key={m}>
          <h3 className={styles.etiquette}>{moisFr(m).replace(/^\w/, (x) => x.toUpperCase())}</h3>
          <ul className={styles.relances}>
            {c.visites
              .filter((v) => v.mois === m)
              .sort((a, b) => a.rang - b.rang)
              .map((v) => (
                <LigneVisite key={`${v.id} ${v.statut} ${v.prevueLe}`} c={c} v={v} />
              ))}
          </ul>
        </div>
      ))}
    </Carte>
  )
}

const versChamp = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${jourIso(0, d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

function LigneVisite({ c, v }: { c: Contrat; v: VisiteContrat }) {
  const essai = useEssai()
  const { prestataires, dossiers, contrats } = useAdmin()
  const valides = prestataires.filter((p) => p.statut === 'valide')
  const [mode, setMode] = useState<'' | 'planifier' | 'faite'>('')
  const [le, setLe] = useState(versChamp(v.prevueLe))
  const [presta, setPresta] = useState(v.prestataire ?? c.referent ?? '')
  // Migration 0026 : autre passage du même technicien à moins de 2 heures (on prévient, on ne bloque pas).
  const proches = mode === 'planifier' && le ? conflits(creneaux(dossiers, contrats), presta || undefined, new Date(le).toISOString(), `visite-${v.id}`) : []
  const [cr, setCr] = useState('')
  const ouverte = v.statut === 'a_planifier' || v.statut === 'planifiee'
  const statut = statutsVisite[v.statut]
  const nom = prestataires.find((p) => p.id === v.prestataire)?.nom
  const lancer = (action: ActionVisite, valeurs: Parameters<typeof agirVisite>[3], titre: string, texte: string) =>
    void essai(() => agirVisite(c, v, action, valeurs), titre, texte).then((ok) => ok && setMode(''))

  return (
    <li>
      <div>
        <p className={styles.groupe}>
          <b className={styles.fort}>Visite {v.rang}</b>
          <Badge ton={statut.ton}>{statut.nom}</Badge>
        </p>
        <p className={styles.discret}>
          {v.prevueLe ? dateFr(v.prevueLe) : 'Date à fixer'}
          {nom ? ` · ${nom}` : ' · technicien à choisir'}
        </p>
        {v.statut === 'faite' && (
          <p className={styles.petit}>
            {v.compteRendu}
            {v.faitePar && ` (${v.faitePar})`}
          </p>
        )}
        {mode === 'planifier' && (
          <div className={styles.champs}>
            <Champ label="Date et heure" type="datetime-local" value={le} onChange={(e) => setLe(e.target.value)} />
            <Liste label="Technicien" value={presta} onChange={(e) => setPresta(e.target.value)}>
              <option value="">À choisir</option>
              {valides.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nom}
                </option>
              ))}
            </Liste>
            {proches.length > 0 && (
              <p className={styles.orange} role="alert">
                Attention : {prestataires.find((p) => p.id === presta)?.nom} a déjà {proches.map((x) => `« ${x.titre} » à ${dateFr(x.le)}`).join(' et ')}, à
                moins de 2 heures. Vous pouvez enregistrer quand même.
              </p>
            )}
            <div className={styles.rangee}>
              <Bouton
                variante="marine"
                disabled={!le}
                onClick={() => lancer('planifier', { le, prestataire: presta }, 'Visite planifiée', `${c.entreprise} : ${dateFr(le)}.`)}
              >
                {proches.length > 0 ? 'Enregistrer quand même' : 'Enregistrer la visite'}
              </Bouton>
              <Bouton variante="contour" onClick={() => setMode('')}>
                Annuler
              </Bouton>
            </div>
          </div>
        )}
        {mode === 'faite' && (
          <div className={styles.champs}>
            <Zone label="Compte rendu (visible par l’entreprise)" maxLength={2000} value={cr} onChange={(e) => setCr(e.target.value)} />
            <div className={styles.rangee}>
              <Bouton
                variante="succes"
                disabled={cr.trim().length < 5}
                onClick={() => lancer('faite', { compteRendu: cr }, 'Visite notée faite', 'Le compte rendu est visible par l’entreprise.')}
              >
                Enregistrer : visite faite
              </Bouton>
              <Bouton variante="contour" onClick={() => setMode('')}>
                Annuler
              </Bouton>
            </div>
          </div>
        )}
      </div>
      {!mode && (
        <div className={styles.groupe}>
          {ouverte && (
            <>
              <Bouton variante="marine" onClick={() => setMode('planifier')}>
                {v.prevueLe ? 'Changer' : 'Planifier'}
              </Bouton>
              <Bouton variante="contour" onClick={() => setMode('faite')}>
                Faite
              </Bouton>
              <Bouton variante="contour" onClick={() => lancer('annuler', {}, 'Visite annulée', 'Elle n’apparaît plus chez le technicien.')}>
                Annuler la visite
              </Bouton>
            </>
          )}
          {v.statut === 'annulee' && c.statut === 'actif' && (
            <Bouton variante="contour" onClick={() => lancer('retablir', {}, 'Visite rétablie', 'Elle est de nouveau à faire.')}>
              Rétablir
            </Bouton>
          )}
        </div>
      )}
    </li>
  )
}

function FacturesContrat({ c }: { c: Contrat }) {
  return (
    <Carte className={styles.carteTable}>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <Receipt size={16} aria-hidden="true" /> Factures du contrat ({c.factures.length})
      </h2>
      <table className={listes.tableau}>
        <thead>
          <tr>
            {['Facture', 'Période', 'Montant', 'Paiement', ''].map((t, i) => (
              <th key={i}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.factures.map((f) => (
            <LigneFacture key={`${f.id} ${f.paiement?.moyen}`} c={c} f={f} />
          ))}
        </tbody>
      </table>
    </Carte>
  )
}

function LigneFacture({ c, f }: { c: Contrat; f: FactureContrat }) {
  const essai = useEssai()
  const [moyen, setMoyen] = useState<MoyenContrat | ''>(f.paiement?.moyen ?? '')
  const [etat, ton] = etatFacture(f)
  // Migration 0026 : l'encaissement des factures est réservé au gérant.
  const gerant = useAdmin().role !== 'secretaire'
  return (
    <tr>
      <td data-nom="Facture">
        <span className={styles.code}>{f.numero}</span>
      </td>
      <td data-nom="Période">{periodeFr(f)}</td>
      <td data-nom="Montant">
        <b>{fcfa(f.montant)}</b>
      </td>
      <td data-nom="Paiement">
        <div className={styles.champs}>
          <Badge ton={ton}>
            {etat}
            {f.paiement && ` · ${moyensContrat[f.paiement.moyen]}`}
          </Badge>
          {gerant && (
          <Liste label={`Paiement de ${f.numero}`} masquerLabel value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenContrat | '')}>
            <option value="">Pas encore réglée</option>
            {(Object.keys(moyensContrat) as MoyenContrat[]).map((m) => (
              <option key={m} value={m}>
                Réglée · {moyensContrat[m]}
              </option>
            ))}
          </Liste>
          )}
          {gerant && moyen !== (f.paiement?.moyen ?? '') && (
            <Bouton
              variante="marine"
              onClick={() =>
                void essai(() => encaisserFactureContrat(c, f, moyen), 'Paiement enregistré', moyen ? `${f.numero} est réglée.` : 'Encaissement annulé.')
              }
            >
              Valider le paiement
            </Bouton>
          )}
        </div>
      </td>
      <td>
        <Bouton variante="contour" to={`/admin/contrats/facture/${f.numero}`}>
          Voir
        </Bouton>
      </td>
    </tr>
  )
}

/** Facture d'un contrat, ouverte depuis l'administration (à imprimer ou envoyer à l'entreprise). */
export function FactureContratAdmin() {
  const { numero = '' } = useParams()
  const { contrats = [] } = useAdmin()
  const c = contrats.find((x) => x.factures.some((f) => f.numero === numero))
  const f = c?.factures.find((x) => x.numero === numero)
  if (!c || !f) return <PageIntrouvable />
  return <DocumentFactureContrat c={c} f={f} fil={[{ libelle: 'Contrats', vers: `/admin/contrats?contrat=${c.id}` }]} />
}
