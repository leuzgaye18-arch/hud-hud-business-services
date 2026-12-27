import { FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import { Bouton } from '../../components/Bouton'
import styles from '../../components/espaces.module.css'
import { Carte, Liste } from '../../components/ui'
import { useAdmin } from '../../donnees/administration'
import { moyensCaisse } from '../../donnees/caisse'
import { moyensContrat } from '../../donnees/contrats'
import { jourIso } from '../../donnees/dates'
import { categoriesDepense, compteDansBenefice } from '../../donnees/depenses'
import { fcfa } from '../../donnees/format'
import { reductionDe } from '../../donnees/promo'
import { coutPieces } from '../../donnees/stock'
import { encaissementsDe, type Encaissement } from './Encaissements'

const nomsTypes: Record<Encaissement['type'], string> = {
  reparation: 'Réparations',
  acompte: 'Acomptes',
  diagnostic: 'Diagnostics',
  livraison: 'Livraisons',
  boutique: 'Boutique',
  contrat: 'Contrats',
}

/** Les douze derniers mois, du plus récent au plus ancien (AAAA-MM). */
const derniersMois = () =>
  Array.from({ length: 12 }, (_, i) => {
    const d = new Date()
    d.setDate(1)
    d.setMonth(d.getMonth() - i)
    return jourIso(0, d).slice(0, 7)
  })

const nomMois = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
const jour = (iso: string) => {
  const [a, m, j] = jourIso(0, new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)).split('-')
  return `${j}/${m}/${a}`
}

/**
 * Migration 0027 : bilan d'un mois pour le comptable (gérant), en fichier CSV lisible par Excel :
 * encaissements, remises, parts des techniciens, versements, dépenses, achats de pièces, totaux et bénéfice.
 */
export function BilanMois() {
  const { dossiers, commandes, contrats = [], depenses = [], versements, prestataires, commandesFournisseurs = [], fournisseurs = [], caisses = [] } = useAdmin()
  const mois = derniersMois()
  const [choisi, setChoisi] = useState(mois[0])
  const dans = (iso?: string) => Boolean(iso && jourIso(0, new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)).startsWith(choisi))

  const encaisses = encaissementsDe(dossiers, commandes, contrats).filter((e) => dans(e.iso)).reverse()
  const total = encaisses.reduce((s, e) => s + e.montant, 0)
  const payes = dossiers.filter((d) => d.paiement && dans(d.paiement.iso))
  const parts = payes.reduce((s, d) => s + (d.partPrestataire ?? 0), 0)
  const piecesPosees = payes.reduce((s, d) => s + coutPieces(d.pieces), 0)
  const remisesReparations = payes.reduce((s, d) => s + reductionDe(d), 0)
  const remisesBoutique = commandes
    .filter((c) => c.statut === 'livree' && dans(c.date))
    .reduce((s, c) => s + c.lignes.filter(([, n]) => n < 0).reduce((t, [, n]) => t - n, 0), 0)
  const depensesMois = depenses.filter((d) => dans(d.le))
  const depensesComptees = depensesMois.filter(compteDansBenefice).reduce((s, d) => s + d.montant, 0)
  const versementsMois = versements.filter((v) => dans(v.le))
  const achats = commandesFournisseurs.filter((c) => c.statut === 'recue' && dans(c.recueLe))
  // Migration 0028 : clôtures de caisse du mois.
  const caissesMois = caisses.filter((c) => c.jour.startsWith(choisi)).sort((a, b) => a.jour.localeCompare(b.jour))
  const benefice = total - parts - piecesPosees - depensesComptees
  const nomTech = (id: string) => prestataires.find((p) => p.id === id)?.nom ?? 'Technicien retiré'

  function telecharger() {
    const cellule = (v: string | number) => (typeof v === 'number' ? String(v) : `"${v.replace(/"/g, '""')}"`)
    const lignes: (string | number)[][] = [
      ['Bilan du mois', nomMois(choisi)],
      ['Hud Hud Business Services', `Établi le ${jour(new Date().toISOString())}`],
      ['Montants en FCFA. Paiements Wave et Orange Money : simulés pour le moment.'],
      [],
      ['RÉSUMÉ'],
      ...(Object.keys(nomsTypes) as Encaissement['type'][]).map((t) => [`Encaissé · ${nomsTypes[t]}`, encaisses.filter((e) => e.type === t).reduce((s, e) => s + e.montant, 0)]),
      ['Total encaissé', total],
      ['Remises accordées (codes, parrainage, avoirs ; déjà déduites)', remisesReparations + remisesBoutique],
      ['Parts des techniciens (réparations payées)', -parts],
      ['Pièces posées (prix d’achat)', -piecesPosees],
      ['Dépenses (hors achats de stock)', -depensesComptees],
      ['Bénéfice du mois', benefice],
      ['Versés aux techniciens ce mois', versementsMois.reduce((s, v) => s + v.montant, 0)],
      ['Achats de pièces reçus ce mois', achats.reduce((s, c) => s + c.total, 0)],
      ['Écart de caisse cumulé (journées clôturées)', caissesMois.reduce((s, c) => s + c.ecart, 0)],
      [],
      ['ENCAISSEMENTS'],
      ['Date', 'Type', 'Référence', 'Client', 'Moyen', 'Montant', 'Part du technicien', 'Pièces (achat)'],
      ...encaisses.map((e) => [jour(e.iso), nomsTypes[e.type], e.reference, e.client, moyensContrat[e.moyen] ?? e.moyen, e.montant, e.part ?? '', e.pieces ?? '']),
      [],
      ['VERSEMENTS AUX TECHNICIENS'],
      ['Date', 'Technicien', 'Moyen', 'Note', 'Montant'],
      ...versementsMois.map((v) => [jour(v.le), nomTech(v.prestataire), moyensContrat[v.moyen], v.note, v.montant]),
      [],
      ['DÉPENSES'],
      ['Date', 'Catégorie', 'Libellé', 'Montant', 'Dans le bénéfice'],
      ...depensesMois.map((d) => [
        jour(d.le),
        d.commandeFournisseur ? 'Achat de pièces (stock)' : categoriesDepense[d.categorie],
        d.libelle,
        d.montant,
        compteDansBenefice(d) ? 'Oui' : 'Non (compté à la pose des pièces)',
      ]),
      [],
      ['ACHATS DE PIÈCES AUX FOURNISSEURS'],
      ['Reçu le', 'Bon', 'Fournisseur', 'Pièces', 'Montant'],
      ...achats.map((c) => [
        jour(c.recueLe!),
        c.numero,
        fournisseurs.find((f) => f.id === c.fournisseur)?.nom ?? '',
        c.lignes.filter((l) => l.quantiteRecue).map((l) => `${l.quantiteRecue} × ${l.nom} à ${l.prixAchat}`).join(' ; '),
        c.total,
      ]),
      [],
      ['CLÔTURES DE CAISSE'],
      ['Jour', ...moyensCaisse.flatMap((k) => [`${moyensContrat[k]} attendu`, `${moyensContrat[k]} compté`]), 'Écart', 'Note', 'Clôturé par'],
      ...caissesMois.map((c) => [jour(c.jour), ...moyensCaisse.flatMap((k) => [c.attendu[k], c.compte[k]]), c.ecart, c.note, c.par]),
    ]
    const csv = '\ufeff' + lignes.map((l) => l.map(cellule).join(';')).join('\r\n')
    const lien = document.createElement('a')
    lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    lien.download = `bilan-hud-hud-${choisi}.csv`
    lien.click()
    URL.revokeObjectURL(lien.href)
  }

  return (
    <Carte>
      <h2 className={`${styles.fort} ${styles.avecIcone}`}>
        <FileSpreadsheet size={18} aria-hidden="true" />
        Bilan du mois pour le comptable
      </h2>
      <p className={styles.discret}>
        Un fichier Excel avec les encaissements, les remises, les parts des techniciens, les versements, les dépenses, les achats de
        pièces, les clôtures de caisse, les totaux et le bénéfice du mois choisi.
      </p>
      <div className={styles.entre}>
        <Liste label="Mois" value={choisi} onChange={(e) => setChoisi(e.target.value)}>
          {mois.map((m) => (
            <option key={m} value={m}>
              {nomMois(m)}
            </option>
          ))}
        </Liste>
        <p className={styles.discret}>
          Encaissé : <b>{fcfa(total)}</b> · bénéfice : <b>{benefice < 0 ? '−' : ''}{fcfa(Math.abs(benefice))}</b>
        </p>
        <Bouton variante="marine" onClick={telecharger}>
          <FileSpreadsheet size={16} aria-hidden="true" /> Télécharger le bilan (Excel)
        </Bouton>
      </div>
    </Carte>
  )
}
