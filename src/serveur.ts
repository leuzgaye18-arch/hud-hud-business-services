import type { Demande } from './pages/devis/Devis'

const url = import.meta.env.VITE_SUPABASE_URL
const cle = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** Faux tant que .env.local n'est pas rempli : le devis part alors par WhatsApp. */
export const serveurActif = Boolean(url && cle)

export class ErreurEnvoi extends Error {}

const messages: Record<string, string> = {
  trop_de_demandes: 'Vous avez déjà envoyé 5 demandes aujourd’hui avec ce numéro.',
}

/** Enregistre la demande avec sa photo et rend le code de suivi. */
export async function envoyerDemande({ appareil, zone, numero, detail, photo }: Demande) {
  const image = await reduire(photo!)
  // Chargé seulement à l'envoi, pour ne pas alourdir l'ouverture du site.
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(url, cle)

  const nom = `${crypto.randomUUID()}.jpg`
  const depot = await supabase.storage
    .from('photos-demandes')
    .upload(nom, image, { contentType: 'image/jpeg' })
  if (depot.error) throw depot.error

  const { data, error } = await supabase.rpc('creer_demande', {
    p_appareil: appareil!.id,
    p_zone: zone,
    p_telephone: numero,
    p_detail: detail,
    p_photo: nom,
  })
  if (error) throw messages[error.message] ? new ErreurEnvoi(messages[error.message]) : error
  return data as string
}

/** JPEG de 1600 px au plus : envoi rapide, et la position GPS de la photo est effacée. */
async function reduire(photo: File) {
  const image = await createImageBitmap(photo).catch(() => {
    throw new ErreurEnvoi('Cette photo ne peut pas être lue. Choisissez une image JPG ou PNG.')
  })
  const echelle = Math.min(1, 1600 / Math.max(image.width, image.height))
  const toile = document.createElement('canvas')
  toile.width = Math.round(image.width * echelle)
  toile.height = Math.round(image.height * echelle)
  const dessin = toile.getContext('2d')!
  dessin.fillStyle = '#ffffff'
  dessin.fillRect(0, 0, toile.width, toile.height)
  dessin.drawImage(image, 0, 0, toile.width, toile.height)
  return new Promise<Blob>((ok, echec) =>
    toile.toBlob((b) => (b ? ok(b) : echec(new Error('Conversion impossible'))), 'image/jpeg', 0.82),
  )
}
