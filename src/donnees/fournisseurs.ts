import type { Piece } from './stock'

/** Migration 0027 : fournisseurs de pièces et bons de commande (gérant seulement). */
export type Fournisseur = { id: string; nom: string; whatsapp: string; note: string; actif: boolean }

export type StatutCommandeF = 'envoyee' | 'recue' | 'annulee'

export type LigneCommandeF = { piece: string; nom: string; quantite: number; quantiteRecue: number; prixAchat: number }

export type CommandeFournisseur = {
  id: string
  numero: string
  fournisseur: string
  statut: StatutCommandeF
  note: string
  par: string
  creeLe: string
  recueLe?: string
  total: number
  lignes: LigneCommandeF[]
}

export const statutsCommandeF: Record<StatutCommandeF, { nom: string; ton: 'attente' | 'succes' | 'neutre' }> = {
  envoyee: { nom: 'Envoyée', ton: 'attente' },
  recue: { nom: 'Reçue', ton: 'succes' },
  annulee: { nom: 'Annulée', ton: 'neutre' },
}

/** Quantité proposée pour une pièce sous son seuil : de quoi revenir au double du seuil (au moins 1). */
export const quantiteProposee = (p: Pick<Piece, 'quantite' | 'seuil'>) => Math.max(1, p.seuil * 2 - p.quantite)

/** Message WhatsApp du bon de commande, prêt à envoyer au fournisseur. */
export function messageCommande(f: Fournisseur, numero: string, lignes: { nom: string; quantite: number }[], note: string) {
  return [
    `Bonjour ${f.nom},`,
    `ici Hud Hud Business Services. Voici notre bon de commande *${numero}* :`,
    ...lignes.map((l) => `• ${l.quantite} × ${l.nom}`),
    ...(note.trim() ? ['', note.trim()] : []),
    '',
    'Merci de nous confirmer la disponibilité, le prix et le jour de livraison.',
  ].join('\n')
}

export const fournisseursMaquette: Fournisseur[] = [
  { id: 'f1', nom: 'Sandaga Pièces Mobiles', whatsapp: '+221770000101', note: 'Écrans et batteries de téléphones. Livre à l’atelier le lendemain.', actif: true },
  { id: 'f2', nom: 'Dakar Info Composants', whatsapp: '+221770000202', note: 'Disques, batteries d’ordinateurs, réseau.', actif: true },
]

/** Pièce → fournisseur habituel (démonstration). */
export const fournisseurDesPieces: Record<string, string> = { pc1: 'f1', pc2: 'f1', pc3: 'f2', pc4: 'f2', pc6: 'f2' }

export const commandesFournisseursMaquette = (): CommandeFournisseur[] => [
  {
    id: 'cf1',
    numero: 'BC-2026-0001',
    fournisseur: 'f2',
    statut: 'recue',
    note: '',
    par: 'Administration Hud Hud',
    creeLe: '2026-11-18T10:00:00',
    recueLe: '2026-11-20T15:30:00',
    total: 66000,
    lignes: [{ piece: 'pc4', nom: 'Disque SSD 512 Go', quantite: 3, quantiteRecue: 3, prixAchat: 22000 }],
  },
  {
    // Migration 0030 : bon attendu par le dossier HH-2026-0040 (attente de pièce).
    id: 'cf2',
    numero: 'BC-2026-0002',
    fournisseur: 'f2',
    statut: 'envoyee',
    note: 'Pour le chantier des Almadies (HH-2026-0040).',
    par: 'Administration Hud Hud',
    creeLe: new Date(Date.now() - 30 * 3600e3).toISOString(),
    total: 3000,
    lignes: [{ piece: 'pc6', nom: 'Connecteur RJ45 (lot de 10)', quantite: 2, quantiteRecue: 0, prixAchat: 1500 }],
  },
]
