/**
 * Horaires d'ouverture de Hud Hud, réglés depuis l'administration (page Contenu, migration 0018).
 * Ils sont rangés dans le contenu du site sous la clé « horaires », en texte JSON :
 * { jours: 7 × { ouvert, debut, fin } du lundi au dimanche, note }.
 * Heure de Dakar (UTC, sans heure d'été).
 */

export type Jour = { ouvert: boolean; debut: string; fin: string }
export type Horaires = { jours: Jour[]; note: string }

export const NOMS_JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche']

export const horairesOrigine: Horaires = {
  jours: NOMS_JOURS.map((_, i) => ({ ouvert: i < 6, debut: '09:00', fin: '22:00' })),
  note: 'Demandes en ligne reçues 7 j/7, traitées dès l’ouverture.',
}

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/

/** Texte publié → horaires. Un texte illisible ne casse jamais le site : on garde les horaires d'origine. */
export function lireHoraires(texte: string | undefined): Horaires {
  try {
    const h = JSON.parse(texte ?? '') as Partial<Horaires>
    if (!Array.isArray(h.jours) || h.jours.length !== 7) return horairesOrigine
    const jours = h.jours.map((j) => ({
      ouvert: Boolean(j?.ouvert),
      debut: HEURE.test(j?.debut) ? j.debut : '09:00',
      fin: HEURE.test(j?.fin) ? j.fin : '18:00',
    }))
    return { jours, note: typeof h.note === 'string' ? h.note.slice(0, 160) : '' }
  } catch {
    return horairesOrigine
  }
}

export const ecrireHoraires = (h: Horaires) => JSON.stringify({ jours: h.jours, note: h.note.trim() })

/** Erreur à afficher dans l'administration, ou ''. */
export function verifierHoraires(h: Horaires) {
  if (!h.jours.some((j) => j.ouvert)) return 'Ouvrez au moins un jour dans la semaine.'
  const i = h.jours.findIndex((j) => j.ouvert && !(HEURE.test(j.debut) && HEURE.test(j.fin) && j.fin > j.debut))
  if (i >= 0) return `${NOMS_JOURS[i]} : l’heure de fermeture doit suivre l’heure d’ouverture.`
  if (h.note.trim().length > 160) return 'La note doit faire 160 caractères au plus.'
  return ''
}

/** « 09:00 » → « 9 h », « 13:30 » → « 13 h 30 ». */
export const heure = (h: string) => {
  const [hh, mm] = h.split(':')
  return `${Number(hh)} h${mm === '00' ? '' : ` ${mm}`}`
}

/** Jours consécutifs identiques regroupés : « Lundi – samedi · 9 h – 22 h », « Dimanche : fermé ». */
export function resumeHoraires(h: Horaires) {
  const lignes: string[] = []
  let i = 0
  while (i < 7) {
    const j = h.jours[i]
    let k = i
    while (
      k + 1 < 7 &&
      h.jours[k + 1].ouvert === j.ouvert &&
      (!j.ouvert || (h.jours[k + 1].debut === j.debut && h.jours[k + 1].fin === j.fin))
    )
      k++
    const jours = k === i ? NOMS_JOURS[i] : `${NOMS_JOURS[i]} – ${NOMS_JOURS[k].toLowerCase()}`
    lignes.push(j.ouvert ? `${jours} · ${heure(j.debut)} – ${heure(j.fin)}` : `${jours} : fermé`)
    i = k + 1
  }
  return lignes
}

/** Jours d'ouverture en une phrase : « du lundi au samedi, de 9 h à 22 h ». */
export function phraseHoraires(h: Horaires) {
  const ouverts = h.jours.map((j, i) => ({ ...j, i })).filter((j) => j.ouvert)
  const memes = ouverts.every((j) => j.debut === ouverts[0].debut && j.fin === ouverts[0].fin)
  const suite = ouverts.every((j, n) => n === 0 || j.i === ouverts[n - 1].i + 1)
  if (!ouverts.length || !memes || !suite) return resumeHoraires(h).join(' ; ')
  const premier = NOMS_JOURS[ouverts[0].i].toLowerCase()
  const dernier = NOMS_JOURS[ouverts[ouverts.length - 1].i].toLowerCase()
  const jours = ouverts.length === 7 ? 'tous les jours' : ouverts.length === 1 ? `le ${premier}` : `du ${premier} au ${dernier}`
  return `${jours}, de ${heure(ouverts[0].debut)} à ${heure(ouverts[0].fin)}`
}

/** Jour (0 = lundi) et heure « HH:MM » à Dakar. */
function maintenantDakar(date: Date) {
  const parties = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Dakar',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date)
  const v = (t: string) => parties.find((p) => p.type === t)?.value ?? ''
  const jour = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(v('weekday'))
  return { jour, heure: `${v('hour').replace('24', '00')}:${v('minute')}` }
}

/** « Ouvert · jusqu'à 22 h » ou « Fermé · ouvre lundi à 9 h ». */
export function etatOuverture(h: Horaires, date = new Date()) {
  const { jour, heure: maintenant } = maintenantDakar(date)
  const aujourdhui = h.jours[jour]
  if (aujourdhui?.ouvert && maintenant >= aujourdhui.debut && maintenant < aujourdhui.fin)
    return { ouvert: true, texte: `Ouvert · jusqu’à ${heure(aujourdhui.fin)}` }
  if (aujourdhui?.ouvert && maintenant < aujourdhui.debut)
    return { ouvert: false, texte: `Fermé · ouvre à ${heure(aujourdhui.debut)}` }
  for (let n = 1; n <= 7; n++) {
    const j = h.jours[(jour + n) % 7]
    if (!j.ouvert) continue
    const quand = n === 1 ? 'demain' : NOMS_JOURS[(jour + n) % 7].toLowerCase()
    return { ouvert: false, texte: `Fermé · ouvre ${quand} à ${heure(j.debut)}` }
  }
  return { ouvert: false, texte: 'Fermé' }
}
