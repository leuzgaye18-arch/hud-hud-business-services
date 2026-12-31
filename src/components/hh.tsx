import { Ban, Check, ChevronLeft, ChevronRight, Circle, CircleAlert, Hourglass, LoaderCircle, Timer, X, type LucideIcon } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import styles from './hh.module.css'

/*
 * Composants de la refonte, page Figma « 01 — Design system », section « Phase 2 · Fondations et
 * nouveaux composants » et « Statuts métier et états particuliers ». Dessinés en clair dans la
 * maquette ; ici ils passent par les variables communes et suivent donc aussi le mode sombre.
 */

/* ---------- Pagination complète (1981:5590) ---------- */

/** Pages numérotées, cibles de 44 px. Au plus cinq numéros autour de la page courante. */
export function Pagination({ page, pages, onChange, label = 'Pagination' }: { page: number; pages: number; onChange: (page: number) => void; label?: string }) {
  if (pages <= 1) return null
  const debut = Math.max(1, Math.min(page - 2, pages - 4))
  const numeros = Array.from({ length: Math.min(5, pages) }, (_, i) => debut + i)
  return (
    <nav className={styles.pagination} aria-label={label}>
      <button type="button" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Page précédente">
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      {numeros.map((n) => (
        <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => onChange(n)} aria-label={`Page ${n}`}>
          {n}
        </button>
      ))}
      <button type="button" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Page suivante">
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  )
}

/** Découpe une liste pour la pagination ; la page est ramenée dans les bornes si la liste raccourcit. */
export function decouper<T>(liste: T[], page: number, parPage: number) {
  const pages = Math.max(1, Math.ceil(liste.length / parPage))
  const courante = Math.min(Math.max(1, page), pages)
  return { pages, courante, elements: liste.slice((courante - 1) * parPage, courante * parPage) }
}

/* ---------- Barre de filtres (1981:5544) ---------- */

/**
 * Recherche et filtres communs aux trois espaces. Sur ordinateur tout est sur une ligne ;
 * sur mobile, les filtres s'ouvrent dans un panneau sous le bouton « Filtres (n) ».
 */
export function BarreFiltres({
  recherche,
  children,
  actifs = 0,
  onReinitialiser,
}: {
  recherche: ReactNode
  children?: ReactNode
  /** Nombre de filtres choisis, affiché sur le bouton mobile. */
  actifs?: number
  onReinitialiser?: () => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const id = useId()
  return (
    <div className={styles.barreFiltres}>
      <div className={styles.recherche}>{recherche}</div>
      {children && (
        <button type="button" className={styles.boutonFiltres} aria-expanded={ouvert} aria-controls={id} onClick={() => setOuvert(!ouvert)}>
          Filtres{actifs > 0 && ` (${actifs})`}
        </button>
      )}
      {(children || onReinitialiser) && (
        <div id={id} className={styles.filtresListe} data-ouvert={ouvert || undefined}>
          {children}
          {onReinitialiser && (
            <button type="button" className={styles.reinitialiser} onClick={onReinitialiser} disabled={!actifs}>
              Réinitialiser
            </button>
          )}
        </div>
      )}
    </div>
  )
}

/* ---------- Graphiques (1981:5753) ---------- */

type Donnees = [string, number][]

/** Une seule couleur, valeurs toujours écrites au-dessus des barres. */
export function GraphiqueBarres({ donnees, format = String, hauteur = 144 }: { donnees: Donnees; format?: (n: number) => string; hauteur?: number }) {
  const haut = Math.max(1, ...donnees.map(([, n]) => n))
  return (
    <ul className={styles.barres} style={{ minHeight: hauteur + 48 }}>
      {donnees.map(([nom, n]) => (
        <li key={nom}>
          <b>{format(n)}</b>
          <i style={{ height: Math.max(n ? 4 : 0, Math.round((n / haut) * hauteur)) }} aria-hidden="true" />
          <span>{nom}</span>
        </li>
      ))}
    </ul>
  )
}

/** Répartition : libellé et valeur sur une ligne, jauge de 8 px dessous. */
export function Repartition({ donnees, format = String, sur }: { donnees: Donnees; format?: (n: number) => string; sur?: number }) {
  const total = sur ?? Math.max(1, ...donnees.map(([, n]) => n))
  return (
    <ul className={styles.repartition}>
      {donnees.map(([nom, n]) => (
        <li key={nom}>
          <p>
            <span title={nom}>{nom}</span>
            <b>{format(n)}</b>
          </p>
          <span className={styles.jauge} aria-hidden="true">
            <i style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

/** Carte de graphique : titre en H4 et contenu. */
export function CarteGraphique({ titre, children }: { titre: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.carteGraphique}>
      <h2>{titre}</h2>
      {children}
    </section>
  )
}

/* ---------- Statuts métier (1966:50041) ---------- */

export type ObjetMetier = 'Demande' | 'Mission' | 'Devis' | 'Paiement' | 'Intervention'
type TonStatut = 'neutre' | 'info' | 'attente' | 'succes' | 'erreur'

/** Statuts distincts par objet ; le ton suit la maquette. */
export const statutsMetier = {
  Demande: { Créée: 'neutre', 'En analyse': 'info', 'En attente du client': 'attente', Traitée: 'succes', Annulée: 'erreur' },
  Mission: { Proposée: 'attente', Acceptée: 'info', Refusée: 'erreur', Réaffectée: 'neutre', Annulée: 'erreur' },
  Devis: { Brouillon: 'neutre', Envoyé: 'info', Accepté: 'succes', Refusé: 'erreur', Expiré: 'attente' },
  Paiement: { 'En attente': 'attente', Confirmé: 'succes', Échoué: 'erreur', Remboursé: 'neutre' },
  Intervention: { Planifiée: 'info', 'En cours': 'attente', 'En attente de pièce': 'attente', Terminée: 'succes', Annulée: 'erreur' },
} as const satisfies Record<ObjetMetier, Record<string, TonStatut>>

/** Le nom de l'objet est toujours affiché : « Devis · Accepté ». */
export function StatutMetier<O extends ObjetMetier>({ objet, statut }: { objet: O; statut: keyof (typeof statutsMetier)[O] & string }) {
  const ton = (statutsMetier[objet] as Record<string, TonStatut>)[statut]
  return (
    <span className={styles.statut} data-ton={ton}>
      <span>{objet} ·</span> <b>{statut}</b>
    </span>
  )
}

/* ---------- États d'écran (1966:50130) ---------- */

export type EtatEcranNom =
  | 'chargement'
  | 'vide'
  | 'erreur'
  | 'succes'
  | 'refuse'
  | 'expiree'
  | 'attente'
  | 'annulee'
  | 'terminee'

const etats: Record<EtatEcranNom, { icone: LucideIcon; titre: string; texte: string }> = {
  chargement: { icone: LoaderCircle, titre: 'Chargement en cours', texte: 'Vos informations arrivent.' },
  vide: { icone: Circle, titre: 'Aucune donnée pour le moment', texte: 'Les éléments apparaîtront ici.' },
  erreur: { icone: CircleAlert, titre: 'Une erreur est survenue', texte: 'Vérifiez votre connexion puis réessayez.' },
  succes: { icone: Check, titre: 'C’est enregistré', texte: 'Vous pouvez suivre la suite dans votre espace.' },
  refuse: { icone: Ban, titre: 'Accès refusé', texte: 'Ce dossier ne vous est pas attribué.' },
  expiree: { icone: Timer, titre: 'Session expirée', texte: 'Reconnectez-vous pour continuer.' },
  attente: { icone: Hourglass, titre: 'Demande en attente', texte: 'Hud Hud analyse votre demande.' },
  annulee: { icone: X, titre: 'Mission annulée', texte: 'Hud Hud a annulé cette mission. Aucune action attendue.' },
  terminee: { icone: Check, titre: 'Intervention terminée', texte: 'Le rapport est disponible après validation par Hud Hud.' },
}

/** Carte d'état : symbole terracotta, titre, phrase et action facultative (bouton primaire). */
export function EtatEcran({ etat, titre, children, action }: { etat: EtatEcranNom; titre?: string; children?: ReactNode; action?: ReactNode }) {
  const { icone: Icone, titre: titreDefaut, texte } = etats[etat]
  return (
    <div className={styles.etat} role={etat === 'chargement' ? 'status' : etat === 'erreur' ? 'alert' : undefined}>
      <Icone size={22} className={etat === 'chargement' ? styles.tourne : undefined} aria-hidden="true" />
      <p className={styles.etatTitre}>{titre ?? titreDefaut}</p>
      <p>{children ?? texte}</p>
      {action}
    </div>
  )
}
