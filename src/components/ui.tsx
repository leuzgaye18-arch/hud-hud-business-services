import { Check, Eye, EyeOff, Star, X, type LucideIcon } from 'lucide-react'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { Link } from 'react-router-dom'
import styles from './ui.module.css'

/* ---------- Page ---------- */

export function Page({ serre = false, children }: { serre?: boolean; children: ReactNode }) {
  return <div className={`${styles.page} ${serre ? styles.serre : ''}`}>{children}</div>
}

type Fil = { libelle: string; vers?: string }

/** Figma : « Titre de page » 34/42 avec fil d'Ariane, ou 30/38 sans. */
export function EnTetePage({
  fil,
  titre,
  children,
  actions,
  sousTitreLarge,
}: {
  fil?: Fil[]
  titre: string
  children?: ReactNode
  actions?: ReactNode
  /** Le sous-titre prend toute la largeur au lieu de la colonne de lecture habituelle. */
  sousTitreLarge?: boolean
}) {
  return (
    <header className={styles.entete}>
      <div className={styles.enteteTexte}>
        {fil && (
          <nav aria-label="Fil d’Ariane" className={styles.fil}>
            {fil.map(({ libelle, vers }, i) => (
              <span key={libelle}>
                {i > 0 && ' › '}
                {vers ? <Link to={vers}>{libelle}</Link> : libelle}
              </span>
            ))}
          </nav>
        )}
        <h1 className={fil ? styles.grandTitre : styles.titre}>{titre}</h1>
        {children && <div className={`${styles.sousTitre} ${sousTitreLarge ? styles.sousTitreLarge : ''}`}>{children}</div>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  )
}

/* ---------- Surfaces ---------- */

export function Carte({
  titre,
  grandTitre,
  className = '',
  lien,
  children,
}: {
  titre?: ReactNode
  grandTitre?: boolean
  className?: string
  /** Maquette V2 : lien orange à droite du titre (« Voir tout », « Ouvrir »). */
  lien?: { vers: string; libelle: string; etiquette?: string }
  children: ReactNode
}) {
  const h2 = titre && <h2 className={grandTitre ? styles.titreCarteGrand : styles.titreCarte}>{titre}</h2>
  return (
    <section className={`${styles.carte} ${className}`}>
      {lien ? (
        <div className={styles.teteCarte}>
          {h2}
          <Link to={lien.vers} aria-label={lien.etiquette}>
            {lien.libelle}
          </Link>
        </div>
      ) : (
        h2
      )}
      {children}
    </section>
  )
}

export type Ton = 'succes' | 'attente' | 'orange' | 'neutre' | 'erreur' | 'info'

export function Badge({ ton, children }: { ton: Ton; children: ReactNode }) {
  return (
    <span className={`${styles.badge} ${styles[ton]}`} data-ton={ton}>
      {children}
    </span>
  )
}

/** Bandeau d'information arrondi. */
export function Encart({ ton = 'info', rond = true, role, children }: { ton?: Ton; rond?: boolean; role?: string; children: ReactNode }) {
  return (
    <p role={role} className={`${styles.encart} ${styles[ton]} ${rond ? styles.encartRond : ''}`}>
      {children}
    </p>
  )
}

export function PastilleIcone({ icone: Icone, ton = 'orange', taille = 36 }: { icone: LucideIcon; ton?: Ton; taille?: number }) {
  return (
    <span className={`${styles.pastille} ${styles[`pastille-${ton}`]}`} style={{ width: taille, height: taille }} aria-hidden="true">
      <Icone size={taille / 2} />
    </span>
  )
}

/** Liste « libellé … valeur ». */
export function Lignes({ lignes }: { lignes: { nom: ReactNode; valeur: ReactNode; code?: boolean; ton?: Ton }[] }) {
  return (
    <dl className={styles.lignes}>
      {lignes.map(({ nom, valeur, code, ton }, i) => (
        <div key={i}>
          <dt>{nom}</dt>
          <dd className={`${code ? styles.code : ''} ${ton === 'succes' ? styles.valeurSucces : ''}`}>{valeur}</dd>
        </div>
      ))}
    </dl>
  )
}

export function LigneTotal({ nom = 'Total TTC', children }: { nom?: string; children: ReactNode }) {
  return (
    <p className={styles.total}>
      <span>{nom}</span>
      <strong>{children}</strong>
    </p>
  )
}

/* ---------- Chronologie ---------- */

export type Jalon = { titre: string; texte?: string; date?: string; etat: 'fait' | 'cours' | 'attente' }

export function Chronologie({ jalons }: { jalons: Jalon[] }) {
  return (
    <ol className={styles.chronologie}>
      {jalons.map(({ titre, texte, date, etat }, i) => (
        <li key={i} className={etat === 'attente' ? undefined : styles[etat]}>
          <p className={styles.jalon}>
            {titre}
            <span className="visuellement-cache">
              {etat === 'fait' ? ' (fait)' : etat === 'cours' ? ' (en cours)' : ' (à venir)'}
            </span>
          </p>
          {texte && <p>{texte}</p>}
          {date && <p className={styles.date}>{date}</p>}
        </li>
      ))}
    </ol>
  )
}

/* ---------- Champs ---------- */

type Commun = { label: string; erreur?: string; icone?: LucideIcon; large?: boolean; masquerLabel?: boolean }

function Cadre({
  id,
  label,
  erreur,
  icone: Icone,
  large,
  masquerLabel,
  suffixe,
  children,
}: Commun & { id: string; suffixe?: ReactNode; children: ReactNode }) {
  return (
    <div className={`${styles.champ} ${large ? styles.champLarge : ''}`}>
      <label htmlFor={id} className={masquerLabel ? 'visuellement-cache' : undefined}>
        {label}
      </label>
      <div className={`${styles.saisie} ${erreur ? styles.invalide : ''}`}>
        {Icone && <Icone size={16} aria-hidden="true" />}
        {children}
        {suffixe}
      </div>
      {erreur && (
        <p id={`${id}-erreur`} role="alert" className={styles.messageErreur}>
          {erreur}
        </p>
      )}
    </div>
  )
}

const aide = (id: string, erreur?: string) => ({
  id,
  'aria-invalid': erreur ? true : undefined,
  'aria-describedby': erreur ? `${id}-erreur` : undefined,
})

export function Champ({ label, erreur, icone, large, masquerLabel, ...props }: Commun & InputHTMLAttributes<HTMLInputElement>) {
  const auto = useId()
  const id = props.id ?? auto
  const [visible, setVisible] = useState(false)
  const secret = props.type === 'password'
  return (
    <Cadre
      {...{ id, label, erreur, icone, large, masquerLabel }}
      suffixe={
        secret && (
          <button
            type="button"
            className={styles.oeil}
            onClick={() => setVisible(!visible)}
            aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          >
            {visible ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )
      }
    >
      <input {...props} {...aide(id, erreur)} type={secret && visible ? 'text' : props.type} />
    </Cadre>
  )
}

export function Liste({ label, erreur, icone, large, masquerLabel, children, ...props }: Commun & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId()
  const id = props.id ?? auto
  return (
    <Cadre {...{ id, label, erreur, icone, large, masquerLabel }}>
      <select {...props} {...aide(id, erreur)}>
        {children}
      </select>
    </Cadre>
  )
}

export function Zone({ label, erreur, icone, large, masquerLabel, ...props }: Commun & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const auto = useId()
  const id = props.id ?? auto
  return (
    <Cadre {...{ id, label, erreur, icone, large, masquerLabel }}>
      <textarea rows={2} {...props} {...aide(id, erreur)} />
    </Cadre>
  )
}

export function Case({ children, ...props }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={styles.case}>
      <input type="checkbox" {...props} />
      <span>{children}</span>
    </label>
  )
}

/**
 * Interrupteur (Figma V2 « Interrupteur », 2061:214769) : réglage appliqué tout de suite, sans bouton Enregistrer.
 * Rail de 40 × 24, pastille de 18, orange quand il est activé ; zone cliquable de 44 px de haut.
 */
export function Interrupteur({ children, ...props }: InputHTMLAttributes<HTMLInputElement> & { children: ReactNode }) {
  return (
    <label className={styles.interrupteur}>
      <input type="checkbox" role="switch" {...props} />
      <span>{children}</span>
    </label>
  )
}

/* ---------- Filtres et étapes ---------- */

export function Filtres<T extends string>({
  label,
  options,
  valeur,
  onChange,
}: {
  label: string
  /** nombre : compteur affiché après le libellé (maquette V2). */
  options: readonly (T | { valeur: T; libelle: string; nombre?: number })[]
  valeur: T
  onChange: (valeur: T) => void
}) {
  return (
    <div className={styles.filtres} role="group" aria-label={label}>
      {options.map((o) => {
        const v = typeof o === 'string' ? o : o.valeur
        return (
          <button key={v} type="button" aria-pressed={v === valeur} onClick={() => onChange(v)}>
            {typeof o === 'string' ? o : o.libelle}
            {typeof o !== 'string' && o.nombre !== undefined && <span className={styles.compte}>{o.nombre}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** Quatre étapes numérotées sur ordinateur, barres de progression sur mobile. */
export function EtapesCommande({ courante }: { courante: 1 | 2 | 3 | 4 | 5 }) {
  const etapes = ['Panier', 'Livraison', 'Paiement', 'Confirmation']
  const active = Math.min(courante, 4)
  return (
    <div className={styles.etapes}>
      <ol>
        {etapes.map((nom, i) => {
          const etat = i + 1 < courante ? styles.etapeFaite : i + 1 === courante ? styles.etapeActive : ''
          return (
            <li key={nom} className={etat} aria-current={i + 1 === courante ? 'step' : undefined}>
              <span>{i + 1 < courante ? <Check size={14} strokeWidth={3} /> : i + 1}</span>
              <b>{nom}</b>
            </li>
          )
        })}
      </ol>
      <p aria-hidden="true">
        Étape {active} sur 4 · {etapes[active - 1]}
      </p>
    </div>
  )
}

export function Etoiles({ note, taille = 16 }: { note: number; taille?: number }) {
  return (
    <span className={styles.etoiles} role="img" aria-label={`${note} sur 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} size={taille} className={n <= note ? styles.pleine : styles.vide} />
      ))}
    </span>
  )
}

/* ---------- Vide ---------- */

export function EtatVide({ icone: Icone, titre, children, action }: { icone: LucideIcon; titre: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={styles.etatVide}>
      <span aria-hidden="true">
        <Icone size={24} />
      </span>
      <p className={styles.etatTitre}>{titre}</p>
      <p>{children}</p>
      {action}
    </div>
  )
}

/* ---------- Modale ---------- */

/** S'appuie sur <dialog> : focus piégé, touche Échap et arrière-plan inerte par le navigateur. */
export function Modale({
  icone: Icone,
  titre,
  onFermer,
  children,
  actions,
  large,
}: {
  icone: LucideIcon
  titre: string
  onFermer: () => void
  children: ReactNode
  actions?: ReactNode
  /** Fiche complète (prestataire…) plutôt qu'une simple question. */
  large?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const boite = ref.current!
    boite.showModal()
    return () => boite.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`${styles.modale} ${large ? styles.modaleLarge : ''}`}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        onFermer()
      }}
      onClick={(e) => e.target === e.currentTarget && onFermer()}
    >
      <div className={styles.modaleContenu}>
        <div className={styles.modaleHaut}>
          <span className={styles.modaleIcone} aria-hidden="true">
            <Icone size={24} />
          </span>
          <button type="button" onClick={onFermer} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>
        <h2 id={id}>{titre}</h2>
        <div className={styles.modaleTexte}>{children}</div>
        {actions && <div className={styles.modaleActions}>{actions}</div>}
      </div>
    </dialog>
  )
}
