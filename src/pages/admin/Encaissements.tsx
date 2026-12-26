import { Download, Wallet } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bouton } from '../../components/Bouton'
import { PageConsole } from '../../components/espaces'
import styles from '../../components/espaces.module.css'
import { Carte, EtatVide, Liste } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { moyensFrais, totalCommande, type CommandeConsole, type DossierConsole, type MoyenFrais } from '../../donnees/console'
import { dateLongue, fcfa } from '../../donnees/format'
import listes from '../commande/listes.module.css'
import { EnTeteAdmin } from './commun'

type Type = 'reparation' | 'livraison' | 'boutique'
const types: Record<Type, string> = { reparation: 'Réparations', livraison: 'Frais de livraison', boutique: 'Boutique' }
const typeSeul: Record<Type, string> = { reparation: 'Réparation', livraison: 'Livraison aller', boutique: 'Boutique' }

export type Encaissement = {
  iso: string
  type: Type
  reference: string
  client: string
  moyen: MoyenFrais
  montant: number
  lien: string
  /** Réparation : part du technicien (migration 0023). */
  part?: number
}

/** Les commandes de la boutique : Wave et Orange Money (simulés), ou réglées à la remise. */
const moyenCommande = (c: CommandeConsole): MoyenFrais => (c.paiement === 'Wave' ? 'wave' : c.paiement === 'Orange Money' ? 'orange_money' : 'especes')

/** Tout ce qui est noté comme encaissé : réparations, frais de livraison, commandes remises au client. */
export function encaissementsDe(dossiers: DossierConsole[], commandes: CommandeConsole[]): Encaissement[] {
  const liste: Encaissement[] = []
  for (const d of dossiers) {
    const lien = `/admin/dossiers?dossier=${d.code}`
    if (d.paiement?.iso && d.tarif)
      liste.push({
        iso: d.paiement.iso,
        type: 'reparation',
        reference: d.recu ?? d.code,
        client: d.client,
        moyen: d.paiement.moyen,
        montant: d.tarif,
        lien,
        part: d.partPrestataire,
      })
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
  return liste.sort((a, b) => b.iso.localeCompare(a.iso))
}

const moisDe = (iso: string) => iso.slice(0, 7)
const nomMois = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const somme = (l: Encaissement[]) => l.reduce((s, e) => s + e.montant, 0)
const parts = (l: Encaissement[]) => l.reduce((s, e) => s + (e.part ?? 0), 0)

/** Fichier CSV lisible directement par Excel (séparateur « ; », accents conservés). */
function exporter(liste: Encaissement[], mois: string) {
  const cellule = (v: string | number) => (typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`)
  const lignes = [
    ['Date', 'Type', 'Référence', 'Client', 'Moyen de paiement', 'Montant (FCFA)'],
    ...liste.map((e) => [dateLongue(e.iso), typeSeul[e.type], e.reference, e.client, moyensFrais[e.moyen], e.montant]),
    ['', '', '', '', 'Total', somme(liste)],
    ['', '', '', '', 'Part des prestataires', parts(liste)],
    ['', '', '', '', 'Reste pour Hud Hud', somme(liste) - parts(liste)],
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
  const { dossiers, commandes } = useAdmin()
  const tout = encaissementsDe(dossiers, commandes)
  const courant = new Date().toISOString().slice(0, 7)
  const mois = [...new Set([courant, ...tout.map((e) => moisDe(e.iso))])].sort().reverse()
  const [choix, setChoix] = useState(courant)
  const liste = choix === 'tous' ? tout : tout.filter((e) => moisDe(e.iso) === choix)

  return (
    <PageConsole>
      <EnTeteAdmin>Encaissements</EnTeteAdmin>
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
          Montants notés comme encaissés par l’équipe : réparations (paiement noté dans le dossier), frais de livraison et commandes
          de la boutique remises au client. Wave et Orange Money de la boutique sont encore simulés.
        </p>
      </Carte>
      <div className={styles.stats} data-n="4">
        <p className={styles.stat} data-ton="succes">
          Total encaissé
          <b>{fcfa(somme(liste))}</b>
        </p>
        {(Object.keys(moyensFrais) as MoyenFrais[]).map((m) => (
          <p key={m} className={styles.stat}>
            {moyensFrais[m]}
            <b>{fcfa(somme(liste.filter((e) => e.moyen === m)))}</b>
          </p>
        ))}
      </div>
      <div className={styles.stats} data-n="3">
        {(Object.keys(types) as Type[]).map((t) => (
          <p key={t} className={styles.stat}>
            {types[t]}
            <b>{fcfa(somme(liste.filter((e) => e.type === t)))}</b>
          </p>
        ))}
      </div>
      <div className={styles.stats} data-n="3">
        <p className={styles.stat}>
          Part des prestataires
          <b>{fcfa(parts(liste))}</b>
        </p>
        <p className={styles.stat} data-ton="succes">
          Reste pour Hud Hud
          <b>{fcfa(somme(liste) - parts(liste))}</b>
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
                  <td data-nom="Moyen">{moyensFrais[e.moyen]}</td>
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
