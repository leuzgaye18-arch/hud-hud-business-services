/** Dates en français pour les rendez-vous et les garanties (migration 0023), sans dépendre de la langue du navigateur. */

const deux = (n: number) => String(n).padStart(2, '0')
const joursFr = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const moisFr = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Jour local au format AAAA-MM-JJ, décalé de n jours. */
export function jourIso(decalage = 0, depuis = new Date()) {
  const d = new Date(depuis)
  d.setDate(d.getDate() + decalage)
  return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
}

/** « Mardi 29 décembre, 10 h 00 » (l'année seulement si ce n'est pas l'année en cours). */
export function dateFr(iso: string, heure = true) {
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00` : iso)
  const jour = `${joursFr[d.getDay()]} ${d.getDate() === 1 ? '1er' : d.getDate()} ${moisFr[d.getMonth()]}`
  const annee = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''
  const texte = `${jour}${annee}${heure ? `, ${deux(d.getHours())} h ${deux(d.getMinutes())}` : ''}`
  return texte[0].toUpperCase() + texte.slice(1)
}

export type Moment = 'matin' | 'apres_midi'
export const momentsSouhait: Record<Moment, string> = { matin: 'le matin', apres_midi: 'l’après-midi' }

/** « demain le matin », « aujourd'hui », « lundi 4 janvier l'après-midi ». */
export function souhaitFr(s: { jour: string; moment?: Moment }) {
  const ecart = Math.round((new Date(`${s.jour}T12:00:00`).getTime() - new Date(`${jourIso()}T12:00:00`).getTime()) / 864e5)
  const jour = ecart === 0 ? 'aujourd’hui' : ecart === 1 ? 'demain' : dateFr(s.jour, false).toLowerCase()
  return `${jour}${s.moment ? ` ${momentsSouhait[s.moment]}` : ''}`
}

/** Le rendez-vous tombe demain (rappel de la veille). */
export const estDemain = (iso?: string) => Boolean(iso && jourIso(0, new Date(iso)) === jourIso(1))

export type Garantie = { debut: string; mois: number }

/** Dernier jour couvert (AAAA-MM-JJ), ou rien sans garantie. Même calcul que le serveur. */
export function finGarantie(g?: Garantie) {
  if (!g || !g.mois) return undefined
  const [a, m, j] = g.debut.split('-').map(Number)
  const fin = new Date(a, m - 1 + g.mois, j)
  // 31 janvier + 1 mois : dernier jour de février.
  if (fin.getDate() !== j) fin.setDate(0)
  return jourIso(0, fin)
}

export const garantieActive = (g?: Garantie) => {
  const fin = finGarantie(g)
  return Boolean(fin && fin >= jourIso())
}
