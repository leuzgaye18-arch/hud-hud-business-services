import { Download, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, EtatVide, Liste } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { totalCommande, type CommandeConsole, type DossierConsole, type MoyenFrais } from '../../donnees/console'
import { formulesContrat, moyensContrat, periodeFr, type Contrat, type MoyenContrat } from '../../donnees/contrats'
import { coutPieces } from '../../donnees/stock'
import { netDe } from '../../donnees/promo'
import { dateLongue, fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { EnTeteAdmin } from './commun'
import { Impayes } from './Restitution'

type Type = 'reparation' | 'acompte' | 'diagnostic' | 'livraison' | 'boutique' | 'contrat'
const types: Record<Type, string> = {
  reparation: 'Réparations',
  acompte: 'Acomptes',
  diagnostic: 'Diagnostics (devis refusés)',
  livraison: 'Frais de livraison',
  boutique: 'Boutique',
  contrat: 'Contrats entreprises',
}
const typeSeul: Record<Type, string> = { reparation: 'Réparation', acompte: 'Acompte', diagnostic: 'Diagnostic', livraison: 'Livraison aller', boutique: 'Boutique', contrat: 'Contrat' }

export type Encaissement = {
  iso: string
  type: Type
  reference: string
  client: string
  moyen: MoyenContrat
  montant: number
  lien: string
  /** Réparation : part du technicien (migration 0023). */
  part?: number
  /** Réparation : coût d'achat des pièces posées (migration 0024). */
  pieces?: number
}

/** Les commandes de la boutique : Wave et Orange Money (simulés), ou réglées à la remise. */
const moyenCommande = (c: CommandeConsole): MoyenFrais => (c.paiement === 'Wave' ? 'wave' : c.paiement === 'Orange Money' ? 'orange_money' : 'especes')

/** Tout ce qui est noté comme encaissé : réparations, frais de livraison, commandes remises au client. */
export function encaissementsDe(dossiers: DossierConsole[], commandes: CommandeConsole[], contrats: Contrat[] = []): Encaissement[] {
  const liste: Encaissement[] = []
  for (const d of dossiers) {
    const lien = `/admin/dossiers?dossier=${d.code}`
    // Migration 0030 : l'acompte est encaissé à sa date ; le paiement final n'en compte que le reste.
    const acompte = d.acompte?.montant ?? 0
    if (d.acompte)
      liste.push({ iso: d.acompte.le, type: 'acompte', reference: d.code, client: d.client, moyen: d.acompte.moyen, montant: acompte, lien })
    if (d.paiement?.iso && d.tarif)
      liste.push({
        iso: d.paiement.iso,
        type: 'reparation',
        reference: d.recu ?? d.code,
        client: d.client,
        moyen: d.paiement.moyen,
        // Migration 0026 : ce que le client a réellement payé, remise et avoir déduits.
        montant: netDe(d) - acompte,
        lien,
        part: d.partPrestataire,
        pieces: coutPieces(d.pieces) || undefined,
      })
    // Migration 0032 : diagnostic réglé après un devis refusé (les frais offerts ne comptent pas).
    if (d.diagnostic && d.diagnostic.moyen !== 'offert')
      liste.push({ iso: d.diagnostic.le, type: 'diagnostic', reference: d.code, client: d.client, moyen: d.diagnostic.moyen, montant: d.diagnostic.montant, lien })
    if (d.fraisLivraison?.iso)
      liste.push({ iso: d.fraisLivraison.iso, type: 'livraison', reference: d.code, client: d.client, moyen: d.fraisLivraison.moyen, montant: 2500, lien })
  }
  for (const c of commandes)
    if (c.statut === 'livree')
      liste.push({
        iso: c.date,
        type: 'boutique',
        reference: c.facture,
        client: c.client,
        moyen: moyenCommande(c),
        montant: totalCommande(c),
        lien: `/admin/commandes/${c.numero}`,
      })
  for (const c of contrats)
    for (const f of c.factures)
      if (f.paiement)
        liste.push({
          iso: f.paiement.le,
          type: 'contrat',
          reference: f.numero,
          client: `${c.entreprise} · ${formulesContrat[c.formule]?.court ?? c.formule} · ${periodeFr(f)}`,
          moyen: f.paiement.moyen,
          montant: f.montant,
          lien: `/admin/contrats?contrat=${c.id}`,
        })
  return liste.sort((a, b) => b.iso.localeCompare(a.iso))
}

const moisDe = (iso: string) => iso.slice(0, 7)
const nomMois = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const somme = (l: Encaissement[]) => l.reduce((s, e) => s + e.montant, 0)
const parts = (l: Encaissement[]) => l.reduce((s, e) => s + (e.part ?? 0), 0)
const pieces = (l: Encaissement[]) => l.reduce((s, e) => s + (e.pieces ?? 0), 0)

/** Fichier CSV lisible directement par Excel (séparateur « ; », accents conservés). */
function exporter(liste: Encaissement[], mois: string) {
  const cellule = (v: string | number) => (typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`)
  const lignes = [
    ['Date', 'Type', 'Référence', 'Client', 'Moyen de paiement', 'Montant (FCFA)'],
    ...liste.map((e) => [dateLongue(e.iso), typeSeul[e.type], e.reference, e.client, moyensContrat[e.moyen], e.montant]),
    ['', '', '', '', 'Total', somme(liste)],
    ['', '', '', '', 'Part des prestataires', parts(liste)],
    ['', '', '', '', 'Pièces (prix d’achat)', pieces(liste)],
    ['', '', '', '', 'Reste pour Hud Hud', somme(liste) - parts(liste) - pieces(liste)],
  ]
  const csv = '\ufeff' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n')
  const lien = document.createElement('a')
  lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  lien.download = `encaissements-hud-hud-${mois === 'tous' ? 'tout' : mois}.csv`
  lien.click()
  URL.revokeObjectURL(lien.href)
}

/** Bilan des encaissements notés dans l'administration, mois par mois. */
export function Encaissements() {
  const { dossiers, commandes, contrats = [] } = useAdmin()
  const tout = encaissementsDe(dossiers, commandes, contrats)
  const courant = new Date().toISOString().slice(0, 7)
  const mois = [...new Set([courant, ...tout.map((e) => moisDe(e.iso))])].sort().reverse()
  const [choix, setChoix] = useState(courant)
  const liste = choix === 'tous' ? tout : tout.filter((e) => moisDe(e.iso) === choix)

  return (
    <PageConsole>
      <EnTeteAdmin>Encaissements</EnTeteAdmin>
      <Impayes />
      <Carte>
        <div className={styles.rangee}>
          <Liste label="Période" value={choix} onChange={(e) => setChoix(e.target.value)}>
            {mois.map((m) => (
              <option key={m} value={m}>
                {nomMois(m)}
              </option>
            ))}
            <option value="tous">Toutes les périodes</option>
          </Liste>
          <Bouton variante="marine" disabled={!liste.length} onClick={() => exporter(liste, choix)}>
            <Download size={16} aria-hidden="true" />
            Exporter pour Excel
          </Bouton>
        </div>
        <p className={styles.discret}>
          Montants notés comme encaissés par l’équipe : réparations (paiement noté dans le dossier), diagnostics des devis refusés, frais de livraison, factures
          des contrats entreprises et commandes de la boutique remises au client. Wave et Orange Money de la boutique sont encore
          simulés.
        </p>
      </Carte>
      <div className={styles.stats} data-n="5">
        <p className={styles.stat} data-ton="succes">
          Total encaissé
          <b>{fcfa(somme(liste))}</b>
        </p>
        {(Object.keys(moyensContrat) as MoyenContrat[]).map((m) => (
          <p key={m} className={styles.stat}>
            {moyensContrat[m]}
            <b>{fcfa(somme(liste.filter((e) => e.moyen === m)))}</b>
          </p>
        ))}
      </div>
      <div className={styles.stats} data-n="4">
        {(Object.keys(types) as Type[]).map((t) => (
          <p key={t} className={styles.stat}>
            {types[t]}
            <b>{fcfa(somme(liste.filter((e) => e.type === t)))}</b>
          </p>
        ))}
      </div>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat}>
          Part des prestataires
          <b>{fcfa(parts(liste))}</b>
        </p>
        <p className={styles.stat}>
          Pièces posées (achat)
          <b>{fcfa(pieces(liste))}</b>
        </p>
        <p className={styles.stat} data-ton="succes">
          Reste pour Hud Hud
          <b>{fcfa(somme(liste) - parts(liste) - pieces(liste))}</b>
        </p>
        <p className={styles.stat}>
          Versements aux prestataires
          <b>
            <Link to="/admin/paiements">Voir les paiements</Link>
          </b>
        </p>
      </div>
      <Carte className={styles.carteTable}>
        <h2 className={styles.fort}>Détail ({liste.length})</h2>
        {liste.length === 0 ? (
          <EtatVide icone={Wallet} titre="Aucun encaissement sur cette période">
            Notez les paiements dans la fiche de chaque dossier (Supervision dossiers).
          </EtatVide>
        ) : (
          <table className={listes.tableau}>
            <thead>
              <tr>
                {['Date', 'Type', 'Référence', 'Client', 'Moyen', 'Montant'].map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {liste.map((e) => (
                <tr key={`${e.type} ${e.reference} ${e.iso}`}>
                  <td data-nom="Date">{dateLongue(e.iso)}</td>
                  <td data-nom="Type">{typeSeul[e.type]}</td>
                  <td data-nom="Référence">
                    <Link to={e.lien} className={styles.code}>
                      {e.reference}
                    </Link>
                  </td>
                  <td data-nom="Client">{e.client}</td>
                  <td data-nom="Moyen">{moyensContrat[e.moyen]}</td>
                  <td data-nom="Montant">
                    <b>{fcfa(e.montant)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Carte>
    </PageConsole>
  )
}
