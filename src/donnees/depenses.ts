/** Migration 0026 : dépenses notées par le gérant, pour le bénéfice réel. */

export type CategorieDepense = 'loyer' | 'transport' | 'carburant' | 'salaires' | 'achats' | 'factures' | 'autre'

export type Depense = {
  id: string
  le: string
  categorie: CategorieDepense
  libelle: string
  montant: number
  par: string
  /** Migration 0027 : dépense créée à la réception d'une commande fournisseur (non modifiable). */
  commandeFournisseur?: string
  /** Migration 0029 : rachat d'un appareil (reprise), non modifiable. */
  reprise?: string
}

/**
 * Les pièces achetées pour le stock comptent dans le bénéfice quand elles sont posées sur un dossier :
 * la dépense de leur achat n'est donc pas retirée une seconde fois.
 */
export const compteDansBenefice = (d: Depense) => !d.commandeFournisseur

export const categoriesDepense: Record<CategorieDepense, string> = {
  loyer: 'Loyer',
  transport: 'Transport',
  carburant: 'Carburant',
  salaires: 'Salaires',
  achats: 'Achats hors stock',
  factures: 'Électricité, eau, internet',
  autre: 'Autre',
}

export const messagesDepense: Record<string, string> = {
  depense_invalide: 'Vérifiez la date, la catégorie et le montant.',
  depense_introuvable: 'Cette dépense n’existe plus.',
  depense_liee: 'Cette dépense vient d’une commande fournisseur reçue : elle ne se modifie pas ici.',
}

const ilYa = (jours: number) => {
  const d = new Date()
  d.setDate(d.getDate() - jours)
  return d.toISOString().slice(0, 10)
}

export const depensesMaquette = (): Depense[] => [
  { id: 'dp1', le: ilYa(20), categorie: 'loyer', libelle: 'Loyer de l’atelier', montant: 150000, par: 'Administration Hud Hud' },
  { id: 'dp2', le: ilYa(9), categorie: 'carburant', libelle: 'Moto de livraison', montant: 18000, par: 'Administration Hud Hud' },
  { id: 'dp3', le: ilYa(3), categorie: 'factures', libelle: 'Senelec et internet', montant: 32000, par: 'Administration Hud Hud' },
  {
    id: 'dp4',
    le: '2026-11-20',
    categorie: 'achats',
    libelle: 'Pièces · Dakar Info Composants · BC-2026-0001',
    montant: 66000,
    par: 'Administration Hud Hud',
    commandeFournisseur: 'cf1',
  },
]
