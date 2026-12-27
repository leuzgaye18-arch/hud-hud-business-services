import { netDe, type ReductionDossier } from './promo'
/** Pièces détachées de l'atelier et pièces posées sur les dossiers (migration 0024). */

export type Piece = {
  id: string
  nom: string
  categorie: string
  quantite: number
  prixAchat: number
  prixVente: number
  /** Alerte quand la quantité descend à ce niveau. */
  seuil: number
  /** Faux : retirée de la liste, gardée pour l'historique des dossiers. */
  actif: boolean
  /** Total déjà posé sur des dossiers. */
  utilisees: number
  /** Migration 0027 : fournisseur habituel. */
  fournisseur?: string
  /** Migration 0032 : pièce récupérée sur un appareil (entrée en stock avec un prix d'achat de 0). */
  occasion?: boolean
}

/** Pièce posée sur un dossier. Le prix d'achat est celui du jour de la pose (absent côté technicien). */
export type PieceDossier = { piece: string; nom: string; quantite: number; prixAchat?: number; par?: string }

/** Ce que le technicien voit du stock : ni les prix ni les pièces retirées. */
export type PieceAtelier = { id: string; nom: string; categorie: string; quantite: number }

export type ChoixPiece = { piece: string; quantite: number }

export const stockBas = (p: Pick<Piece, 'actif' | 'quantite' | 'seuil'>) => p.actif && p.quantite <= p.seuil

export const coutPieces = (pieces?: PieceDossier[]) => (pieces ?? []).reduce((s, x) => s + x.quantite * (x.prixAchat ?? 0), 0)

/** Marge réelle d'un dossier encaissé : prix payé, moins les pièces, moins la part du technicien. */
export function margeDossier(d: { paiement?: unknown; tarif?: number; pieces?: PieceDossier[]; partPrestataire?: number; reduction?: ReductionDossier; avoir?: number }) {
  if (!d.paiement || d.tarif === undefined) return undefined
  // Le client paie le prix moins sa remise ; la part du technicien reste calculée avant la remise.
  return netDe(d) - coutPieces(d.pieces) - (d.partPrestataire ?? 0)
}

/** Texte du journal, comme le serveur. */
export const textePieces = (pieces: PieceDossier[]) =>
  pieces.length
    ? `Pièces utilisées : ${[...pieces]
        .sort((a, b) => a.nom.localeCompare(b.nom))
        .map((p) => `${p.quantite} × ${p.nom}`)
        .join(', ')}.`
    : 'Plus aucune pièce notée sur ce dossier.'

export const messagesStock: Record<string, string> = {
  stock_insuffisant: 'Il n’y a pas assez de pièces en stock. Prévenez la coordination pour un réapprovisionnement.',
  piece_introuvable: 'Une des pièces n’est plus dans la liste. Rechargez la page et recommencez.',
  pieces_invalides: 'Vérifiez les quantités (nombres entiers de 1 à 100).',
  piece_existe: 'Une pièce porte déjà ce nom.',
  piece_invalide: 'Vérifiez le nom (2 caractères au moins) et les montants.',
  piece_utilisee: 'Cette pièce a déjà été posée sur des dossiers : retirez-la plutôt de la liste.',
  quantite_invalide: 'Indiquez une quantité différente de zéro.',
}

/**
 * Démonstration : même calcul que fixer_pieces (0024). Rend le nouveau stock et les pièces du dossier,
 * ou le code de l'erreur. texte est nul quand rien ne change.
 */
export function appliquerPieces(stock: Piece[], avant: PieceDossier[], voulu: ChoixPiece[], par: string) {
  const cible = new Map<string, number>()
  for (const c of voulu) {
    if (!Number.isInteger(c.quantite) || c.quantite < 0 || c.quantite > 100) return 'pieces_invalides'
    cible.set(c.piece, (cible.get(c.piece) ?? 0) + c.quantite)
  }
  const ancien = new Map(avant.map((p) => [p.piece, p]))
  let suite = stock
  let change = false
  for (const id of new Set([...cible.keys(), ...ancien.keys()])) {
    const n = cible.get(id) ?? 0
    const a = ancien.get(id)?.quantite ?? 0
    if (n === a) continue
    if (n > 100) return 'pieces_invalides'
    const p = suite.find((x) => x.id === id)
    if (!p || (a === 0 && !p.actif)) return 'piece_introuvable'
    if (p.quantite < n - a) return 'stock_insuffisant'
    suite = suite.map((x) => (x.id === id ? { ...x, quantite: x.quantite - (n - a), utilisees: x.utilisees + (n - a) } : x))
    change = true
  }
  const pieces: PieceDossier[] = []
  for (const [id, n] of cible) {
    if (!n) continue
    const p = suite.find((x) => x.id === id)!
    const a = ancien.get(id)
    pieces.push(a ? { ...a, quantite: n } : { piece: id, nom: p.nom, quantite: n, prixAchat: p.prixAchat, par })
  }
  return { stock: suite, pieces, texte: change ? textePieces(pieces) : null }
}

export const piecesMaquette: Piece[] = [
  { id: 'pc1', nom: 'Écran iPhone 11 (compatible)', categorie: 'Écrans', quantite: 4, prixAchat: 18000, prixVente: 30000, seuil: 2, actif: true, utilisees: 3 },
  { id: 'pc2', nom: 'Écran Samsung A15', categorie: 'Écrans', quantite: 1, prixAchat: 16000, prixVente: 27000, seuil: 2, actif: true, utilisees: 1 },
  { id: 'pc3', nom: 'Batterie ordinateur HP 41 Wh', categorie: 'Batteries', quantite: 3, prixAchat: 14000, prixVente: 25000, seuil: 1, actif: true, utilisees: 0 },
  { id: 'pc4', nom: 'Disque SSD 512 Go', categorie: 'Stockage', quantite: 6, prixAchat: 22000, prixVente: 35000, seuil: 2, actif: true, utilisees: 2 },
  { id: 'pc5', nom: 'Pâte thermique', categorie: 'Consommables', quantite: 0, prixAchat: 2500, prixVente: 5000, seuil: 3, actif: true, utilisees: 7 },
  { id: 'pc6', nom: 'Connecteur RJ45 (lot de 10)', categorie: 'Réseau', quantite: 12, prixAchat: 1500, prixVente: 3000, seuil: 4, actif: true, utilisees: 5 },
]
