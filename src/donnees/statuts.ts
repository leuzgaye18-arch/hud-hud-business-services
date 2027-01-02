import type { Ton } from '../components/ui'
import type { StatutDossier } from './console'

/**
 * Les 9 états d'un dossier, tels que le serveur les garde (migration 0003), et ce que chaque rôle en voit.
 * C'est la seule table de traduction : l'espace client, la page de suivi, l'espace équipe et l'espace
 * technicien la lisent tous, pour qu'un même dossier porte le même nom partout.
 *
 * - equipe : le statut des écrans de l'équipe et du technicien (libellés dans `statutsDossier`, console.ts).
 * - client : le nom montré au client (espace client et page de suivi), avec le mot « technicien ».
 * - groupe : le filtre de l'espace client (en attente, en cours, terminées).
 * - etape : la dernière étape validée sur les 4 de la page de suivi.
 * - ton : la couleur du badge côté client.
 */
export const statutsServeur = {
  recue: { equipe: 'nouvelle', client: 'Demande reçue', groupe: 'attente', etape: 1, ton: 'info' },
  attente: { equipe: 'attente', client: 'Recherche d’un technicien', groupe: 'attente', etape: 1, ton: 'attente' },
  sollicite: { equipe: 'sollicite', client: 'Recherche d’un technicien', groupe: 'attente', etape: 1, ton: 'attente' },
  affectee: { equipe: 'acceptee', client: 'Technicien affecté', groupe: 'cours', etape: 2, ton: 'info' },
  diagnostic: { equipe: 'diagnostic', client: 'Diagnostic en cours', groupe: 'cours', etape: 2, ton: 'orange' },
  en_cours: { equipe: 'cours', client: 'Intervention en cours', groupe: 'cours', etape: 3, ton: 'orange' },
  suspendue: { equipe: 'suspendue', client: 'En pause', groupe: 'cours', etape: 2, ton: 'attente' },
  terminee: { equipe: 'terminee', client: 'Terminée', groupe: 'termine', etape: 4, ton: 'succes' },
  annulee: { equipe: 'annulee', client: 'Annulée', groupe: 'termine', etape: 1, ton: 'neutre' },
} as const satisfies Record<
  string,
  { equipe: StatutDossier; client: string; groupe: 'attente' | 'cours' | 'termine'; etape: 1 | 2 | 3 | 4; ton: Ton }
>

export type StatutServeur = keyof typeof statutsServeur
export type VueStatut = (typeof statutsServeur)[StatutServeur]

/** L'état lu sur le serveur ; un état inconnu compte comme une demande reçue. */
export const vueStatut = (statut: string): VueStatut =>
  statutsServeur[statut as StatutServeur] ?? statutsServeur.recue

/** Le statut des écrans de l'équipe et du technicien. */
export const statutEquipe = (statut: string): StatutDossier => vueStatut(statut).equipe

/** Dans l'autre sens : depuis un statut des écrans de l'équipe (mode démonstration compris). */
const depuisEquipe = Object.fromEntries(
  Object.entries(statutsServeur).map(([cle, vue]) => [vue.equipe, cle as StatutServeur]),
) as Record<StatutDossier, StatutServeur>

export const statutServeurDe = (statut: StatutDossier): StatutServeur => depuisEquipe[statut]

/** Ce que le client lit pour un dossier vu par l'équipe. */
export const vueClientDe = (statut: StatutDossier): VueStatut => statutsServeur[depuisEquipe[statut]]

/** Couleur du badge d'après le filtre, pour les dossiers de démonstration qui n'ont pas d'état du serveur. */
export const tonDuGroupe = { attente: 'attente', cours: 'orange', termine: 'succes' } as const satisfies Record<string, Ton>
