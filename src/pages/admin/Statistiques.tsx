import { Download } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, Filtres } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { statutsDossier, type DossierConsole } from '../../donnees/console'
import { prixDe } from '../../donnees/contrats'
import { jourIso } from '../../donnees/dates'
import { fcfa } from '../../donnees/format'
import { coutPieces, margeDossier } from '../../donnees/stock'
import { netDe } from '../../donnees/promo'
import listes from '../commande/listes.module.css'
import { EnTeteAdmin } from './commun'
import { encaissementsDe, type Encaissement } from './Encaissements'
import { BilanMois } from './BilanMois'
import { ObjectifsTechniciens } from './ObjectifsTechniciens'
import { compteDansBenefice } from '../../donnees/depenses'

type Periode = 'mois' | 'trimestre' | 'annee'
const periodes = [
  { valeur: 'mois', libelle: 'Ce mois' },
  { valeur: 'trimestre', libelle: '3 derniers mois' },
  { valeur: 'annee', libelle: '12 derniers mois' },
] as const

const nomsTypes: Record<Encaissement['type'], string> = {
  reparation: 'Réparations',
  acompte: 'Acomptes',
  diagnostic: 'Diagnostics',
  livraison: 'Livraisons',
  boutique: 'Boutique',
  contrat: 'Contrats',
}

/** Premier jour (AAAA-MM-01) de la période choisie. */
function debutDe(p: Periode) {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - (p === 'mois' ? 0 : p === 'trimestre' ? 2 : 11))
  return jourIso(0, d)
}

/** Les douze derniers mois, du plus ancien au plus récent (AAAA-MM). */
const douzeMois = () =>
  Array.from({ length: 12 }, (_, i) => {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - 11 + i)
    return jourIso(0, d).slice(0, 7)
  })

const nomMois = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'short', year: '2-digit' })

const compter = (valeurs: string[]) => {
  const total = new Map<string, number>()
  for (const v of valeurs) total.set(v, (total.get(v) ?? 0) + 1)
  return [...total].sort((a, b) => b[1] - a[1])
}

const pourcent = (n: number, sur: number) => (sur ? `${Math.round((n / sur) * 100)} %` : '—')

/** Jours entre la demande et la fin de l'intervention (début de la garantie). */
function delaiJours(d: DossierConsole) {
  if (!d.creeLe || !d.garantie) return undefined
  return Math.max(0, Math.round((new Date(`${d.garantie.debut}T12:00:00`).getTime() - new Date(d.creeLe).getTime()) / 864e5))
}

function Barres({ lignes, format = String }: { lignes: [string, number][]; format?: (n: number) => string }) {
  const haut = Math.max(1, ...lignes.map(([, n]) => n))
  if (!lignes.length) return <p className={styles.discret}>Rien sur cette période.</p>
  return (
    <ul className={styles.lignesBarres}>
      {lignes.map(([nom, n]) => (
        <li key={nom}>
          <span title={nom}>{nom}</span>
          <span className={styles.barre} aria-hidden="true">
            <span style={{ width: `${(n / haut) * 100}%` }} />
          </span>
          <b>{format(n)}</b>
        </li>
      ))}
    </ul>
  )
}

/** Fichier CSV des dossiers de la période, lisible par Excel. */
function exporter(dossiers: DossierConsole[], nomPrestataire: (id?: string) => string, debut: string) {
  const cellule = (v: string | number) => (typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`)
  const lignes = [
    ['Dossier', 'Reçu le', 'Service', 'Appareil', 'Quartier', 'Statut', 'Technicien', 'Prix payé', 'Pièces (achat)', 'Part du technicien', 'Marge Hud Hud', 'Délai (jours)'],
    ...dossiers.map((d) => [
      d.code,
      d.creeLe ? jourIso(0, new Date(d.creeLe)) : '',
      d.service,
      d.appareil,
      d.zone,
      statutsDossier[d.statut].nom,
      nomPrestataire(d.prestataire),
      d.paiement ? netDe(d) : '',
      coutPieces(d.pieces),
      d.partPrestataire ?? '',
      margeDossier(d) ?? '',
      delaiJours(d) ?? '',
    ]),
  ]
  const csv = '\ufeff' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n')
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  lien.download = `statistiques-hud-hud-depuis-${debut}.csv`
  lien.click()
  URL.revokeObjectURL(lien.href)
}

/** Migration 0024 : chiffres clés de l'activité, calculés à partir des données de l'administration. */
export function Statistiques() {
  const { dossiers, commandes, prestataires, contrats = [], depenses = [] } = useAdmin()
  const [periode, setPeriode] = useState<Periode>('mois')
  const debut = debutDe(periode)
  const dans = (iso?: string) => !iso || iso.slice(0, 10) >= debut
  const nomPrestataire = (id?: string) => prestataires.find((p) => p.id === id)?.nom ?? ''

  const encaissements = encaissementsDe(dossiers, commandes, contrats)
  const encaisses = encaissements.filter((e) => dans(e.iso))
  const ca = encaisses.reduce((s, e) => s + e.montant, 0)
  const recus = dossiers.filter((d) => dans(d.creeLe) && !d.retourDe)
  const payes = dossiers.filter((d) => d.paiement && dans(d.paiement.iso))
  const marge = payes.reduce((s, d) => s + (margeDossier(d) ?? 0), 0)
  // Migration 0026 : bénéfice réel = encaissé − parts des techniciens − pièces posées − dépenses notées.
  // Migration 0027 : sans les achats de pièces aux fournisseurs, déjà comptés quand les pièces sont posées.
  const parts = payes.reduce((s, d) => s + (d.partPrestataire ?? 0), 0)
  const piecesPosees = payes.reduce((s, d) => s + coutPieces(d.pieces), 0)
  const depensesPeriode = depenses.filter((x) => dans(x.le) && compteDansBenefice(x)).reduce((s, x) => s + x.montant, 0)
  const benefice = ca - parts - piecesPosees - depensesPeriode
  const decides = recus.filter((d) => !['nouvelle', 'attente'].includes(d.statut))
  const acceptes = decides.filter((d) => d.statut !== 'annulee')
  const delais = dossiers.filter((d) => d.garantie && dans(d.garantie.debut)).map(delaiJours).filter((n): n is number => n !== undefined)
  const delai = delais.length ? delais.reduce((s, n) => s + n, 0) / delais.length : undefined
  const retours = dossiers.filter((d) => d.retourDe && dans(d.creeLe)).length
  const termines = dossiers.filter((d) => d.statut === 'terminee' && dans(d.garantie?.debut ?? d.creeLe) && !d.retourDe)

  const mois = douzeMois()
  const parMois: [string, number][] = mois.map((m) => [nomMois(m), encaissements.filter((e) => e.iso.startsWith(m)).reduce((s, e) => s + e.montant, 0)])
  const parType = (Object.keys(nomsTypes) as Encaissement['type'][]).map(
    (t): [string, number] => [nomsTypes[t], encaisses.filter((e) => e.type === t).reduce((s, e) => s + e.montant, 0)],
  )

  const techniciens = prestataires
    .map((p) => {
      const siens = termines.filter((d) => d.prestataire === p.id)
      const notes = siens.filter((d) => d.avis).map((d) => d.avis!.note)
      // Migration 0032 : retours sous garantie ouverts sur la période, rattachés au technicien de l'intervention d'origine.
      const retoursSiens = dossiers.filter((r) => r.retourDe && dans(r.creeLe) && dossiers.find((o) => o.code === r.retourDe)?.prestataire === p.id)
      return {
        p,
        retours: retoursSiens.length,
        codesRetours: retoursSiens.map((r) => r.retourDe!),
        missions: siens.length,
        chiffre: siens.reduce((s, d) => s + (d.paiement ? netDe(d) : 0), 0),
        note: notes.length ? notes.reduce((s, n) => s + n, 0) / notes.length : undefined,
      }
    })
    .filter((t) => t.missions || t.retours)
    .sort((a, b) => b.missions - a.missions || b.chiffre - a.chiffre)

  const ventes = commandes.filter((c) => c.statut !== 'annulee' && dans(c.date))
  const produits = new Map<string, number>()
  for (const c of ventes)
    for (const [nom] of c.lignes) {
      const m = nom.match(/^(\d+) × (.+)$/)
      if (m) produits.set(m[2], (produits.get(m[2]) ?? 0) + Number(m[1]))
    }
  const actifs = contrats.filter((c) => c.statut === 'actif')

  return (
    <PageConsole>
      <EnTeteAdmin>Statistiques</EnTeteAdmin>
      <Carte>
        <div className={styles.entre}>
          <Filtres label="Période" options={periodes} valeur={periode} onChange={setPeriode} />
          <Bouton variante="marine" disabled={!recus.length} onClick={() => exporter(recus, nomPrestataire, debut)}>
            <Download size={16} aria-hidden="true" /> Exporter les dossiers (Excel)
          </Bouton>
        </div>
        <p className={styles.discret}>
          Calculé à partir des dossiers, paiements, commandes, contrats et dépenses notés dans l’administration. La marge = prix payé
          − pièces (prix d’achat) − part du technicien. Le bénéfice réel retire aussi les dépenses ; les articles de la boutique y
          comptent à leur prix de vente (leur prix d’achat n’est pas noté).
        </p>
      </Carte>
      <BilanMois />
      <ObjectifsTechniciens />
      <div className={styles.stats} data-n="4">
        <p className={styles.stat} data-ton="succes">
          Chiffre d’affaires encaissé
          <b>{fcfa(ca)}</b>
        </p>
        <p className={styles.stat}>
          Marge sur les réparations
          <b>{fcfa(marge)}</b>
        </p>
        <p className={styles.stat}>
          Demandes reçues
          <b>{recus.length}</b>
        </p>
        <p className={styles.stat}>
          Devis acceptés
          <b>
            {pourcent(acceptes.length, decides.length)}
            {decides.length > 0 && <small className={styles.discret}> ({acceptes.length} sur {decides.length})</small>}
          </b>
        </p>
      </div>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat}>
          Délai moyen de réparation
          <b>{delai === undefined ? '—' : delai < 1 ? 'Le jour même' : `${delai.toFixed(1).replace('.', ',')} jour${delai >= 2 ? 's' : ''}`}</b>
        </p>
        <p className={styles.stat}>
          Interventions terminées
          <b>{termines.length}</b>
        </p>
        <p className={styles.stat} data-ton={retours ? 'orange' : 'succes'}>
          Retours sous garantie
          <b>
            {retours} {termines.length > 0 && <small className={styles.discret}>({pourcent(retours, termines.length)})</small>}
          </b>
        </p>
        <p className={styles.stat}>
          Contrats actifs
          <b>
            {actifs.length} · {fcfa(actifs.reduce((s, c) => s + prixDe(c), 0))}/mois
          </b>
        </p>
      </div>
      <Carte>
        <h2 className={styles.fort}>Bénéfice réel de la période</h2>
        <ul className={styles.relances}>
          {(
            [
              ['Encaissé (réparations, livraisons, boutique, contrats)', ca],
              ['Parts des techniciens', -parts],
              ['Pièces posées (prix d’achat)', -piecesPosees],
              ['Dépenses notées', -depensesPeriode],
            ] as const
          ).map(([nom, n]) => (
            <li key={nom}>
              <span>{nom}</span>
              <b>{n < 0 ? `− ${fcfa(-n)}` : fcfa(Math.abs(n))}</b>
            </li>
          ))}
          <li>
            <span className={styles.fort}>Bénéfice réel</span>
            <b className={benefice < 0 ? styles.orange : styles.vert}>{benefice < 0 ? `− ${fcfa(-benefice)}` : fcfa(benefice)}</b>
          </li>
        </ul>
      </Carte>
      <Carte>
        <h2 className={styles.fort}>Chiffre d’affaires encaissé · 12 derniers mois</h2>
        <Barres lignes={parMois} format={fcfa} />
      </Carte>
      <div className={styles.principal}>
        <div className={styles.colonne}>
          <Carte>
            <h2 className={styles.fort}>Encaissé par activité</h2>
            <Barres lignes={parType.filter(([, n]) => n)} format={fcfa} />
          </Carte>
          <Carte>
            <h2 className={styles.fort}>Services les plus demandés</h2>
            <Barres lignes={compter(recus.map((d) => d.service)).slice(0, 8)} />
          </Carte>
          <Carte>
            <h2 className={styles.fort}>Boutique · {ventes.length} commande{ventes.length > 1 && 's'}</h2>
            <Barres lignes={[...produits].sort((a, b) => b[1] - a[1]).slice(0, 6)} format={(n) => `${n} vendu${n > 1 ? 's' : ''}`} />
          </Carte>
        </div>
        <div className={styles.colonne}>
          <Carte>
            <h2 className={styles.fort}>Quartiers des clients</h2>
            <Barres lignes={compter(recus.map((d) => d.zone)).slice(0, 10)} />
          </Carte>
          <Carte className={styles.carteTable}>
            <h2 className={styles.fort}>Classement des techniciens</h2>
            {techniciens.length === 0 ? (
              <p className={styles.discret}>Aucune intervention terminée ni aucun retour sous garantie sur cette période.</p>
            ) : (
              <table className={listes.tableau}>
                <thead>
                  <tr>
                    {['Technicien', 'Terminées', 'Encaissé', 'Note', 'Retours garantie'].map((t) => (
                      <th key={t}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {techniciens.map((t) => (
                    <tr key={t.p.id}>
                      <td data-nom="Technicien">{t.p.nom}</td>
                      <td data-nom="Terminées">{t.missions}</td>
                      <td data-nom="Encaissé">{fcfa(t.chiffre)}</td>
                      <td data-nom="Note">{t.note === undefined ? '—' : `${t.note.toFixed(1).replace('.', ',')} / 5`}</td>
                      <td data-nom="Retours garantie" className={t.retours ? styles.orange : undefined} title={t.codesRetours.length ? `Interventions revenues : ${t.codesRetours.join(', ')}` : undefined}>
                        {t.retours}
                        {t.missions > 0 && <small className={styles.discret}> ({pourcent(t.retours, t.missions)})</small>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Carte>
        </div>
      </div>
    </PageConsole>
  )
}
