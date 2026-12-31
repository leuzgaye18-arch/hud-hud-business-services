const nombre = new Intl.NumberFormat('fr-FR')

/** 265000 -> « 265 000 » */
export const milliers = (n: number) => nombre.format(n).replace(/\s/g, ' ')
export const fcfa = (n: number) => `${milliers(n)} FCFA`

export const dateLongue = (iso: string) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

export const dateHeure = (iso: string) =>
  `${dateLongue(iso)} · ${new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`

/** Pour chercher sans tenir compte des accents ni des majuscules. */
export const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
