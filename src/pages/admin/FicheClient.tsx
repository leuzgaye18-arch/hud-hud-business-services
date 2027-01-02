import { Building2, FileText, MapPin, Printer, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Badge, Carte, Case, Champ, EtatVide, Liste } from '../../components/ui'
import { cocherClientMensuel, preparerFacturesDemo, reglerFactureMensuelle, useAdmin } from '../../donnees/administration'
import { nomMoisFacture, type FactureMensuelle } from '../../donnees/atelier'
import { moyensFrais, statutsCommande, statutsDossier, totalCommande, type MoyenFrais } from '../../donnees/console'
import { dateHeure, fcfa } from '../../donnees/format'
import { netDe } from '../../donnees/promo'
import { typesClient, type CompteClient, type Organisation } from '../../donnees/organisations'
import { statutsReprise } from '../../donnees/reprises'
import { serveurActif } from '../../serveur'
import listes from '../commande/listes.module.css'
import { DocumentFactureMensuelle } from '../commande/Facture'
import { PageIntrouvable } from '../PageIntrouvable'
import { EnTeteAdmin, useEssai } from './commun'

/** Lien vers la fiche d'un client, identifié par son numéro. */
export const lienFicheClient = (telephone: string) => `/admin/clients/${encodeURIComponent(telephone)}`

/**
 * Migration 0030 : fiche d'un client, tout ce que Hud Hud a fait pour lui (dossiers, appareils, commandes, reprises, réclamations).
 * Les montants payés et la facture mensuelle ne sont montrés qu'au gérant.
 */
export function FicheClient() {
  const { telephone: brut = '' } = useParams()
  const telephone = decodeURIComponent(brut)
  const { dossiers, commandes, reclamations, reprises = [], fidelite = {}, abonnements = [], clientsMensuels = [], facturesMensuelles = [], comptesClients = [], role } = useAdmin()
  const gerant = role !== 'secretaire'
  const siens = dossiers.filter((d) => d.telephone === telephone).sort((a, b) => (b.creeLe ?? '').localeCompare(a.creeLe ?? ''))
  const achats = commandes.filter((c) => c.telephone === telephone)
  const rachats = reprises.filter((r) => r.telephone === telephone)
  const plaintes = reclamations.filter((r) => r.telephone === telephone)
  const abonnement = abonnements.find((a) => a.telephone === telephone)
  const mensuel = clientsMensuels.find((c) => c.telephone === telephone)
  const factures = facturesMensuelles.filter((f) => f.telephone === telephone)
  // Migration 0038 : ce que le client a déclaré dans son espace (organisations, adresses).
  const declares = comptesClients.filter((c) => c.telephone === telephone)
  const organisations = declares.flatMap((c) => c.organisations)
  const nom = siens[0]?.client ?? achats[0]?.client ?? rachats[0]?.nom ?? abonnement?.nom ?? declares[0]?.nom ?? mensuel?.entreprise
  if (!nom) return <PageIntrouvable />

  const appareils = [...new Set(siens.map((d) => d.appareil))]
  const comptes = [...new Set(siens.map((d) => d.compteId).filter(Boolean))] as string[]
  const points = comptes.reduce((s, c) => s + (fidelite[c] ?? 0), 0)
  const paye = siens.filter((d) => d.paiement).reduce((s, d) => s + netDe(d), 0) + achats.filter((c) => c.statut === 'livree').reduce((s, c) => s + totalCommande(c), 0)
  const enCours = siens.filter((d) => d.statut !== 'terminee' && d.statut !== 'annulee').length

  return (
    <PageConsole>
      <EnTeteAdmin>Fiche client · {nom}</EnTeteAdmin>
      <Carte grandTitre titre={nom}>
        <p className={styles.fort}>
          {telephone}
          {(mensuel?.entreprise || organisations[0]?.nom || abonnement?.entreprise) && ` · ${mensuel?.entreprise || organisations[0]?.nom || abonnement?.entreprise}`}
        </p>
        <div className={styles.groupe}>
          <Badge ton="info">{siens.length} dossier(s)</Badge>
          {enCours > 0 && <Badge ton="orange">{enCours} en cours</Badge>}
          <Badge ton="neutre">{achats.length} commande(s)</Badge>
          {rachats.length > 0 && <Badge ton="neutre">{rachats.length} reprise(s)</Badge>}
          {comptes.length > 0 && <Badge ton="succes">{points} point(s) de fidélité</Badge>}
          {mensuel?.actif && <Badge ton="info">Facture mensuelle</Badge>}
        </div>
        {gerant && <p className={styles.petit}>Total payé (réparations et commandes livrées) : {fcfa(paye)}</p>}
        {appareils.length > 0 && <p className={styles.petit}>Appareils confiés : {appareils.join(', ')}</p>}
      </Carte>

      {declares.length > 0 && <CarteDeclaree comptes={declares} />}
      {gerant && (
        <ReglageMensuel
          telephone={telephone}
          nom={mensuel?.entreprise || organisations[0]?.nom || abonnement?.entreprise || ''}
          actif={Boolean(mensuel?.actif)}
          organisations={organisations}
        />
      )}
      {gerant && factures.length > 0 && (
        <Carte grandTitre titre={`Factures mensuelles (${factures.length})`}>
          {factures.map((f) => (
            <LigneFactureMensuelle key={f.id} f={f} />
          ))}
        </Carte>
      )}

      <Carte className={styles.carteTable}>
        <h2 className={`${styles.h3} ${styles.enteteTable}`}>Dossiers de réparation ({siens.length})</h2>
        {siens.length ? (
          <table className={listes.tableau}>
            <thead>
              <tr>
                <th>Dossier</th>
                <th>Appareil</th>
                <th>Statut</th>
                {gerant && <th>Montant</th>}
              </tr>
            </thead>
            <tbody>
              {siens.map((d) => (
                <tr key={d.code}>
                  <td data-nom="Dossier">
                    <Link to={`/admin/dossiers?dossier=${d.code}`}>
                      <b>{d.code}</b>
                    </Link>
                    {d.creeLe && <small className={styles.petit}> · {dateHeure(d.creeLe)}</small>}
                    {d.retourDe && <small className={styles.petit}> · retour sous garantie de {d.retourDe}</small>}
                  </td>
                  <td data-nom="Appareil">
                    {d.appareil} · {d.service}
                  </td>
                  <td data-nom="Statut">
                    <Badge ton={statutsDossier[d.statut].ton}>{statutsDossier[d.statut].nom}</Badge>
                  </td>
                  {gerant && (
                    <td data-nom="Montant">
                      {d.tarif ? fcfa(netDe(d)) : '—'}
                      {d.paiement ? ' · payé' : d.factureMensuelle ? ' · facture mensuelle' : ''}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EtatVide icone={Wrench} titre="Aucun dossier de réparation">Ce client n’a pas encore confié d’appareil.</EtatVide>
        )}
      </Carte>

      <div className={styles.duo}>
        <Carte grandTitre titre={`Commandes de matériel (${achats.length})`}>
          {achats.length ? (
            achats.map((c) => (
              <div key={c.numero} className={styles.entre}>
                <span>
                  <Link to={`/admin/commandes/${c.numero}`}>
                    <b>{c.numero}</b>
                  </Link>
                  <small className={styles.petit}> · {c.date}</small>
                </span>
                <span className={styles.groupe}>
                  {gerant && <span>{fcfa(totalCommande(c))}</span>}
                  <Badge ton={statutsCommande[c.statut].ton}>{statutsCommande[c.statut].nom}</Badge>
                </span>
              </div>
            ))
          ) : (
            <p className={styles.discret}>Aucune commande.</p>
          )}
        </Carte>
        <Carte grandTitre titre={`Reprises et réclamations (${rachats.length + plaintes.length})`}>
          {rachats.map((r) => (
            <div key={r.id} className={styles.entre}>
              <span>
                <b>{r.code}</b> · {r.modele}
              </span>
              <Badge ton={statutsReprise[r.statut].ton}>{statutsReprise[r.statut].nom}</Badge>
            </div>
          ))}
          {plaintes.map((p) => (
            <div key={p.id} className={styles.entre}>
              <span>
                <b>{p.titre}</b>
                {p.date && <small className={styles.petit}> · {dateHeure(p.date)}</small>}
              </span>
              <Badge ton={p.reponse ? 'succes' : 'attente'}>{p.reponse ? 'Répondue' : 'Ouverte'}</Badge>
            </div>
          ))}
          {!rachats.length && !plaintes.length && <p className={styles.discret}>Aucune reprise ni réclamation.</p>}
        </Carte>
      </div>
      {!serveurActif && <p className={styles.discret}>Démonstration : seuls les dossiers et commandes de démonstration apparaissent.</p>}
    </PageConsole>
  )
}

/** Gérant : coche l'entreprise pour regrouper ses réparations dans une facture à la fin du mois. */
function ReglageMensuel({ telephone, nom, actif, organisations }: { telephone: string; nom: string; actif: boolean; organisations: Organisation[] }) {
  const essai = useEssai()
  const [entreprise, setEntreprise] = useState(nom)
  const choisie = organisations.find((o) => o.nom.toLowerCase() === entreprise.trim().toLowerCase())
  const [coche, setCoche] = useState(actif)
  return (
    <Carte grandTitre titre="Facture mensuelle (entreprise)">
      <p className={styles.discret}>
        Les réparations terminées dans le mois ne sont pas encaissées une à une : elles sont regroupées dans une seule facture, préparée au début du mois
        suivant. Pas d’acompte demandé pour ces entreprises.
      </p>
      <Case checked={coche} onChange={(e) => setCoche(e.target.checked)}>
        Facturer cette entreprise une fois par mois
      </Case>
      {coche && organisations.length > 0 && (
        <Liste label="Organisation déclarée par le client" value={choisie?.id ?? ''} onChange={(e) => setEntreprise(organisations.find((o) => o.id === e.target.value)?.nom ?? entreprise)}>
          <option value="">Autre nom, saisi ci-dessous</option>
          {organisations.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nom}
            </option>
          ))}
        </Liste>
      )}
      {coche && !choisie && <Champ label="Nom de l’entreprise sur la facture" maxLength={120} value={entreprise} onChange={(e) => setEntreprise(e.target.value)} />}
      {coche && choisie && <p className={styles.petit}>Le nom suit celui que le client donne à son organisation, même s’il le change plus tard.</p>}
      <Bouton
        variante="marine"
        disabled={coche === actif && (entreprise.trim() === nom || !coche)}
        onClick={() =>
          void essai(
            () => cocherClientMensuel(telephone, entreprise, coche),
            coche ? 'Facture mensuelle activée' : 'Facture mensuelle arrêtée',
            coche ? 'Les prochaines réparations terminées iront sur la facture du mois.' : 'Les réparations seront de nouveau encaissées une à une.',
          )
        }
      >
        Enregistrer
      </Bouton>
    </Carte>
  )
}

/** Migration 0038 : organisations et adresses déclarées par le client dans son espace (lecture seule). */
function CarteDeclaree({ comptes }: { comptes: CompteClient[] }) {
  return (
    <Carte grandTitre titre="Organisation et adresses (déclarées par le client)">
      {comptes.map((c) => (
        <div key={c.telephone + c.nom} className={styles.groupe}>
          <Badge ton={c.type_client === 'entreprise' ? 'info' : 'neutre'}>{typesClient[c.type_client]}</Badge>
          {c.organisations.map((o) => (
            <span key={o.id} className={styles.fort}>
              <Building2 size={14} aria-hidden="true" /> {o.nom}
              {o.activite ? ` · ${o.activite}` : ''}
            </span>
          ))}
        </div>
      ))}
      <ul className={styles.listeCartes}>
        {comptes
          .flatMap((c) => c.adresses.map((a) => ({ a, org: c.organisations.find((o) => o.id === a.organisation)?.nom })))
          .map(({ a, org }) => (
            <li key={a.id} className={styles.petit}>
              <MapPin size={14} aria-hidden="true" /> <b>{a.libelle}</b> · {a.zone}
              {a.repere ? ` · ${a.repere}` : ''}
              {org ? ` · ${org}` : ''}
              {a.principale && ' · principale'}
            </li>
          ))}
      </ul>
    </Carte>
  )
}

/** Une facture mensuelle : imprimer, régler (chaque dossier reçoit son reçu) ou annuler le règlement. */
export function LigneFactureMensuelle({ f, client = false }: { f: FactureMensuelle; client?: boolean }) {
  const essai = useEssai()
  const [moyen, setMoyen] = useState<MoyenFrais | ''>(f.paiement?.moyen ?? '')
  return (
    <div className={styles.cadre}>
      <div className={styles.entre}>
        <span>
          <b>{f.numero}</b> · {client ? `${f.entreprise} · ` : ''}
          {nomMoisFacture(f.mois)} · {f.dossiers.length} dossier(s)
        </span>
        <Badge ton={f.paiement ? 'succes' : 'attente'}>{f.paiement ? `Réglée · ${moyensFrais[f.paiement.moyen]}` : 'À régler'}</Badge>
      </div>
      <p className={styles.fort}>{fcfa(f.montant)}</p>
      <p className={styles.petit}>{f.dossiers.join(', ')}</p>
      <div className={styles.rangee}>
        <Liste label={`Règlement de ${f.numero}`} masquerLabel value={moyen} onChange={(e) => setMoyen(e.target.value as MoyenFrais | '')}>
          <option value="">{f.paiement ? 'Annuler le règlement' : 'Pas encore réglée'}</option>
          {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
            <option key={m} value={m}>
              Réglée · {moyensFrais[m]}
            </option>
          ))}
        </Liste>
        <Bouton
          variante="marine"
          disabled={moyen === (f.paiement?.moyen ?? '')}
          onClick={() =>
            void essai(
              () => reglerFactureMensuelle(f, moyen),
              moyen ? 'Facture réglée' : 'Règlement annulé',
              moyen ? 'Chaque dossier de la facture a reçu son reçu.' : 'Les dossiers sont de nouveau à régler.',
            )
          }
        >
          Enregistrer
        </Bouton>
        <Bouton variante="contour" to={`/admin/factures-mensuelles/${f.numero}`}>
          <Printer size={14} aria-hidden="true" />
          Imprimer
        </Bouton>
      </div>
    </div>
  )
}

/** Carte de la page Clients (gérant) : factures mensuelles des entreprises. La démonstration les prépare à l'ouverture. */
export function FacturesMensuelles() {
  const { facturesMensuelles = [], clientsMensuels = [], role } = useAdmin()
  useEffect(() => {
    if (!serveurActif) preparerFacturesDemo()
  }, [])
  if (role === 'secretaire') return null
  const aRegler = facturesMensuelles.filter((f) => !f.paiement)
  const actifs = clientsMensuels.filter((c) => c.actif)
  return (
    <Carte grandTitre titre={`Factures mensuelles des entreprises (${aRegler.length} à régler)`}>
      <p className={`${styles.discret} ${styles.avecIcone}`}>
        <FileText size={14} aria-hidden="true" />
        {actifs.length
          ? `Entreprises facturées au mois : ${actifs.map((c) => c.entreprise).join(', ')}. Cochez-en d’autres depuis leur fiche client.`
          : 'Aucune entreprise facturée au mois. Cochez-la depuis sa fiche client (cliquez sur son nom dans le tableau).'}
      </p>
      {facturesMensuelles.length ? (
        [...facturesMensuelles]
          .sort((a, b) => Number(Boolean(a.paiement)) - Number(Boolean(b.paiement)) || b.mois.localeCompare(a.mois))
          .slice(0, 12)
          .map((f) => <LigneFactureMensuelle key={f.id} f={f} client />)
      ) : (
        <p className={styles.petit}>Aucune facture pour l’instant : elles sont préparées au début de chaque mois pour le mois écoulé.</p>
      )}
    </Carte>
  )
}

/** Page imprimable d'une facture mensuelle (gérant). */
export function FactureMensuelleAdmin() {
  const { numero = '' } = useParams()
  const { facturesMensuelles = [], dossiers } = useAdmin()
  const f = facturesMensuelles.find((x) => x.numero === numero)
  if (!f) return <PageIntrouvable />
  const lignes = f.dossiers.map((code) => {
    const d = dossiers.find((x) => x.code === code)
    return { code, objet: d ? `${d.appareil} · ${d.service}` : 'Réparation', montant: d ? netDe(d) : 0, fin: d?.statutLe }
  })
  return <DocumentFactureMensuelle f={f} lignes={lignes} fil={[{ libelle: 'Clients & factures', vers: '/admin/clients' }]} />
}
