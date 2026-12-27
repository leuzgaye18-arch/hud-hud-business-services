/**
 * Photo de matériel mise sur fond blanc, directement dans le navigateur (gratuit, rien n'est envoyé ailleurs).
 * Même procédé que les photos de la boutique : le fond uni qui touche les bords est remplacé par du blanc,
 * le produit est recadré puis centré sur un carré blanc de 1000 px, avec une marge de 8 %.
 * Un fond déjà blanc est seulement recadré : un produit blanc n'est jamais effacé.
 */

const TAILLE = 1000
const MARGE = 0.08

export type ResultatFondBlanc = {
  fichier: File
  /** Le fond des bords n'était pas uni (photo en situation) : le recadrage peut être imparfait. */
  fondNonUni: boolean
}

export async function mettreSurFondBlanc(source: File): Promise<ResultatFondBlanc> {
  const image = await createImageBitmap(source)
  const w = image.width
  const h = image.height
  const toile = new OffscreenCanvas(w, h)
  const ctx = toile.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('canvas')
  ctx.drawImage(image, 0, 0)
  const donnees = ctx.getImageData(0, 0, w, h)
  const p = donnees.data

  // Couleur du fond : médiane des pixels du bord (un pixel transparent compte comme blanc).
  const bord: [number, number, number][] = []
  const lit = (i: number): [number, number, number] => (p[i + 3] < 30 ? [255, 255, 255] : [p[i], p[i + 1], p[i + 2]])
  for (let i = 0; i < w; i++) bord.push(lit(i * 4), lit(((h - 1) * w + i) * 4))
  for (let j = 0; j < h; j++) bord.push(lit(j * w * 4), lit((j * w + w - 1) * 4))
  const med = [0, 1, 2].map((k) => bord.map((b) => b[k]).sort((a, b) => a - b)[bord.length >> 1])
  const ecart = (r: number, g: number, b: number) => Math.abs(r - med[0]) + Math.abs(g - med[1]) + Math.abs(b - med[2])
  const uni = bord.filter((b) => ecart(b[0], b[1], b[2]) <= 36).length / bord.length
  const somme = med[0] + med[1] + med[2]
  const blanc = somme > 735
  const tolerance = blanc ? 14 : somme > 600 ? 36 : 30

  // Remplissage depuis les bords : ce qui ressemble au fond devient transparent.
  const fond = new Uint8Array(w * h)
  const pile: number[] = []
  const proche = (q: number) => p[q * 4 + 3] < 30 || ecart(p[q * 4], p[q * 4 + 1], p[q * 4 + 2]) <= tolerance
  const pousse = (q: number) => {
    if (!fond[q] && proche(q)) {
      fond[q] = 1
      pile.push(q)
    }
  }
  for (let i = 0; i < w; i++) (pousse(i), pousse((h - 1) * w + i))
  for (let j = 0; j < h; j++) (pousse(j * w), pousse(j * w + w - 1))
  while (pile.length) {
    const q = pile.pop()!
    const i = q % w
    const j = (q / w) | 0
    if (i > 0) pousse(q - 1)
    if (i < w - 1) pousse(q + 1)
    if (j > 0) pousse(q - w)
    if (j < h - 1) pousse(q + w)
  }
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let q = 0; q < w * h; q++) {
    if (fond[q]) {
      p[q * 4 + 3] = 0
      continue
    }
    const i = q % w
    const j = (q / w) | 0
    if (i < x0) x0 = i
    if (i > x1) x1 = i
    if (j < y0) y0 = j
    if (j > y1) y1 = j
  }
  // Bord adouci quand le fond n'était pas blanc : évite le liseré de l'ancien fond.
  if (!blanc)
    for (let q = 0; q < w * h; q++) {
      if (fond[q]) continue
      const i = q % w
      if ((i > 0 && fond[q - 1]) || (i < w - 1 && fond[q + 1]) || (q >= w && fond[q - w]) || (q < w * (h - 1) && fond[q + w]))
        p[q * 4 + 3] = Math.min(p[q * 4 + 3], 170)
    }
  ctx.putImageData(donnees, 0, 0)
  if (x1 < 0) throw new Error('image_vide')

  const largeur = x1 - x0 + 1
  const hauteur = y1 - y0 + 1
  const echelle = Math.min((TAILLE * (1 - 2 * MARGE)) / largeur, (TAILLE * (1 - 2 * MARGE)) / hauteur)
  const sortie = new OffscreenCanvas(TAILLE, TAILLE)
  const o = sortie.getContext('2d')
  if (!o) throw new Error('canvas')
  o.fillStyle = '#ffffff'
  o.fillRect(0, 0, TAILLE, TAILLE)
  o.imageSmoothingQuality = 'high'
  o.drawImage(toile, x0, y0, largeur, hauteur, (TAILLE - largeur * echelle) / 2, (TAILLE - hauteur * echelle) / 2, largeur * echelle, hauteur * echelle)
  const blob = await sortie.convertToBlob({ type: 'image/webp', quality: 0.86 })
  const nom = source.name.replace(/\.[^.]+$/, '') || 'photo'
  return { fichier: new File([blob], `${nom}.webp`, { type: 'image/webp' }), fondNonUni: uni < 0.85 }
}

/** Recherche d'images déjà remplie avec le nom du produit (grandes images, fond blanc), dans un nouvel onglet. */
export const lienRecherchePhoto = (nom: string) =>
  `https://www.google.com/search?tbm=isch&tbs=isz:l&q=${encodeURIComponent(`${nom.trim()} fond blanc`)}`
