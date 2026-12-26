import { BellRing } from 'lucide-react'
import { Bouton, BoutonExterne } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { useNotifier } from '../../components/Notifications'
import { Carte } from '../../components/ui'
import { useEffect, useState } from 'react'
import { aRacheter, lienWhatsappVers, lireMateriels, noterRelanceDossier, useAdmin, type MaterielAdmin } from '../../donnees/administration'
import type { DossierConsole } from '../../donnees/console'
import { echeanceContrat, factureEnRetard, joursAvant, periodeFr, type Contrat } from '../../donnees/contrats'
import { jourIso, souhaitFr } from '../../donnees/dates'
import { stockBas, type Piece } from '../../donnees/stock'
import { fcfa } from '../../donnees/format'
import { modeleDossier } from '../../donnees/messagesWhatsapp'
import { serveurActif } from '../../serveur'

const DEUX_JOURS = 2 * 86_400_000

/** Dernière activité du dossier : celle du journal (vraie demande) ou la dernière ligne d'historique (démonstration). */
function derniereActivite(d: DossierConsole) {
  if (d.activiteLe) return Date.parse(d.activiteLe)
  const m = d.historique.at(-1)?.date.match(/^(\d\d)\/(\d\d)\/(\d{4}) (\d\d):(\d\d)/)
  return m ? new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]).getTime() : Date.now()
}

type Relance = { d: DossierConsole; raison: string; modele?: string }

/** Ce qu'il faut relancer ou encaisser aujourd'hui, dossier par dossier. */
export function relancesDuJour(dossiers: DossierConsole[], maintenant = Date.now()): Relance[] {
  const liste: Relance[] = []
  for (const d of dossiers) {
    if (d.statut === 'annulee') continue
    const surPlace = !d.mode || d.mode === 'sur_place'
    // Les rendez-vous de demain sont dans la carte « À prévenir pour demain » (migration 0027).
    if (surPlace && d.statut === 'acceptee' && !d.enRoute && !d.rdvLe)
      liste.push({ d, raison: `Rendez-vous à rappeler · ${d.creneau}`, modele: 'rappelRdv' })
    if (d.souhait && !d.rdvLe && d.mode !== 'depot' && ['nouvelle', 'attente', 'sollicite', 'acceptee'].includes(d.statut))
      liste.push({ d, raison: `Rendez-vous à fixer · souhait du client : ${souhaitFr(d.souhait)}` })
    // Migration 0028 : devis refusé en ligne, rappel demandé ou contre-proposition à faire.
    if (d.reponseDevis?.reponse === 'refusee' && !['terminee', 'annulee'].includes(d.statut))
      liste.push({
        d,
        raison: `Devis refusé en ligne${d.reponseDevis.rappel ? ' · rappel demandé' : ''}${d.reponseDevis.motif ? ` : « ${d.reponseDevis.motif} »` : ''} · proposez un autre prix ou annulez`,
      })
    else if (d.statut === 'diagnostic' && d.tarif && !d.reponseDevis && maintenant - derniereActivite(d) > DEUX_JOURS)
      liste.push({ d, raison: `Prix communiqué (${fcfa(d.tarif)}) sans suite depuis plus de 2 jours`, modele: 'relancePrix' })
    if (d.statut === 'terminee' && (d.mode === 'depot' || d.mode === 'livraison') && !d.restitue)
      liste.push({ d, raison: d.mode === 'depot' ? 'Appareil prêt, pas encore récupéré à l’atelier' : 'Appareil prêt, à rapporter par le livreur', modele: 'pret' })
    if (d.mode === 'livraison' && d.priseEnCharge && !d.fraisLivraison)
      liste.push({ d, raison: 'Frais de livraison (2 500 FCFA) à encaisser' })
    if (d.statut === 'terminee' && d.tarif && !d.paiement) liste.push({ d, raison: `Réparation à encaisser · ${fcfa(d.tarif)}` })
  }
  return liste
}

type AutreRelance = { cle: string; titre: string; raison: string; vers: string; ouvrir: string; telephone?: string; message?: { titre: string; texte: string } }

/** Migration 0024 : factures de contrat en retard, visites à planifier, pièces à racheter. */
export function autresRelances(contrats: Contrat[], pieces: Piece[], materiels: MaterielAdmin[] = []): AutreRelance[] {
  const liste: AutreRelance[] = []
  const mois = `${jourIso().slice(0, 7)}-01`
  for (const c of contrats) {
    const vers = `/admin/contrats?contrat=${c.id}`
    if (c.statut === 'actif') {
      const aFixer = c.visites.filter((v) => v.mois === mois && v.statut === 'a_planifier').length
      if (aFixer)
        liste.push({ cle: `planifier ${c.id}`, titre: c.entreprise, raison: `${aFixer} visite${aFixer > 1 ? 's' : ''} d’entretien à planifier ce mois-ci`, vers, ouvrir: 'Planifier' })
      // Migration 0028 : renouvellement annuel à proposer 30 jours avant l'échéance.
      const echeance = !c.finLe ? echeanceContrat(c) : undefined
      const reste = echeance ? joursAvant(echeance) : Infinity
      if (echeance && reste <= 30) {
        const le = echeance.split('-').reverse().join('/')
        liste.push({
          cle: `renouveler ${c.id}`,
          titre: c.entreprise,
          raison: `Contrat à renouveler le ${le} (${reste <= 0 ? 'aujourd’hui' : `dans ${reste} jour${reste > 1 ? 's' : ''}`}) · notez la réponse sur la fiche`,
          vers,
          ouvrir: 'Ouvrir le contrat',
          telephone: c.telephone,
          message: {
            titre: 'Proposer le renouvellement',
            texte: `Bonjour ${c.nom}, c’est Hud Hud Business Services. Votre contrat d’entretien arrive à son terme le ${le}. Souhaitez-vous le renouveler pour une année de plus, aux mêmes conditions ? Répondez simplement à ce message. Merci de votre confiance !`,
          },
        })
      }
    }
    for (const f of c.factures)
      if (factureEnRetard(f))
        liste.push({
          cle: `facture ${f.id}`,
          titre: c.entreprise,
          raison: `Facture ${f.numero} en retard · ${fcfa(f.montant)} · ${periodeFr(f)}`,
          vers,
          ouvrir: 'Ouvrir le contrat',
          telephone: c.telephone,
          message: {
            titre: 'Relance facture',
            texte: `Bonjour ${c.nom}, c’est Hud Hud Business Services. La facture ${f.numero} de votre contrat d’entretien (${periodeFr(f)}, ${fcfa(f.montant)}) n’est pas encore réglée. Vous pouvez payer par Wave, Orange Money, espèces ou virement. Merci !`,
          },
        })
  }
  const basses = pieces.filter(stockBas)
  if (basses.length)
    liste.push({
      cle: 'stock',
      titre: 'Stock de pièces',
      raison: `À racheter : ${basses.map((p) => `${p.nom} (${p.quantite})`).join(', ')}`,
      vers: '/admin/stock?filtre=basses',
      ouvrir: 'Voir le stock',
    })
  // Migration 0029 : matériels de la boutique descendus au seuil d'alerte.
  const boutique = materiels.filter(aRacheter)
  if (boutique.length)
    liste.push({
      cle: 'boutique',
      titre: 'Boutique',
      raison: `À racheter : ${boutique.map((m) => `${m.nomCourt || m.nom} (${m.stock === 0 ? 'épuisé' : m.stock})`).join(', ')}`,
      vers: '/admin/materiels',
      ouvrir: 'Voir la boutique',
    })
  return liste
}

export function RelancesDuJour() {
  const { dossiers, contrats = [], pieces = [] } = useAdmin()
  const notifier = useNotifier()
  const dossiersARelancer = relancesDuJour(dossiers)
  const [materiels, setMateriels] = useState<MaterielAdmin[]>([])
  useEffect(() => {
    if (!serveurActif) return
    let actif = true
    lireMateriels().then(
      (m) => actif && setMateriels(m),
      () => {},
    )
    return () => {
      actif = false
    }
  }, [])
  const autres = autresRelances(contrats, pieces, materiels)
  const liste = [...dossiersARelancer, ...autres]
  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <BellRing size={18} aria-hidden="true" />À relancer aujourd’hui ({liste.length})
      </h2>
      {liste.length === 0 ? (
        <p className={styles.discret}>Rien à relancer : tous les dossiers sont à jour.</p>
      ) : (
        <ul className={styles.relances}>
          {autres.map((r) => (
            <li key={r.cle}>
              <div>
                <p className={styles.fort}>{r.titre}</p>
                <p className={styles.discret}>{r.raison}</p>
              </div>
              <div className={styles.rangee}>
                {r.message &&
                  r.telephone &&
                  (serveurActif ? (
                    <BoutonExterne href={lienWhatsappVers(r.telephone, r.message.texte)}>{r.message.titre}</BoutonExterne>
                  ) : (
                    <Bouton variante="succes" onClick={() => notifier('Démonstration', `Numéro fictif ${r.telephone} : « ${r.message!.titre} » n’est pas envoyé.`, 'info')}>
                      {r.message.titre}
                    </Bouton>
                  ))}
                <Bouton variante="contour" to={r.vers}>
                  {r.ouvrir}
                </Bouton>
              </div>
            </li>
          ))}
          {dossiersARelancer.map(({ d, raison, modele }) => {
            const message = modele ? modeleDossier(d, modele) : undefined
            const noter = () => void noterRelanceDossier(d, message!.titre).catch(() => {})
            return (
              <li key={`${d.code} ${raison}`}>
                <div>
                  <p className={styles.fort}>
                    {d.code} · {d.client}
                  </p>
                  <p className={styles.discret}>{raison}</p>
                </div>
                <div className={styles.rangee}>
                  {message &&
                    (serveurActif ? (
                      <BoutonExterne href={lienWhatsappVers(d.telephone, message.texte)} onClick={noter}>
                        {message.titre}
                      </BoutonExterne>
                    ) : (
                      <Bouton
                        variante="succes"
                        onClick={() => {
                          noter()
                          notifier('Démonstration', `Numéro fictif ${d.telephone} : « ${message.titre} » n’est pas envoyé.`, 'info')
                        }}
                      >
                        {message.titre}
                      </Bouton>
                    ))}
                  <Bouton variante="contour" to={`/admin/dossiers?dossier=${d.code}`}>
                    Ouvrir le dossier
                  </Bouton>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </Carte>
  )
}
