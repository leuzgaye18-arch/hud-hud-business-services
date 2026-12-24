import { Camera, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { missionsReelles } from '../../donnees/espacePrestataire'
import { envoyerPhotoMission, ErreurEnvoi, lirePhotosMission, retirerPhotoMission, type PhotoIntervention } from '../../serveur'

const erreurs: Record<string, string> = {
  mission_fermee: 'Cette mission est close : ses photos ne peuvent plus changer.',
  mission_introuvable: 'Cette mission ne vous est plus confiée.',
  trop_de_photos: '12 photos au plus par mission. Retirez-en une pour en ajouter une autre.',
  photo_introuvable: 'La photo n’a pas été reçue. Réessayez.',
  acces_refuse: 'Votre accès à l’espace prestataire n’est plus ouvert.',
}

const messageDe = (e: unknown) =>
  e instanceof ErreurEnvoi
    ? e.message
    : (erreurs[(e as { message?: string })?.message ?? ''] ?? 'Envoi impossible pour le moment. Vérifiez votre connexion et réessayez.')

/** Démonstration : photos gardées en mémoire le temps de la visite, rien n'est envoyé. */
const parMission = new Map<string, string[]>()

export function Photos({ code, lecture }: { code: string; lecture?: boolean }) {
  return missionsReelles() ? <PhotosEnvoyees code={code} lecture={lecture} /> : <PhotosDemo code={code} lecture={lecture} />
}

/** Vraies missions : les photos partent chez Hud Hud. Seule l'équipe les voit, jamais le client. */
function PhotosEnvoyees({ code, lecture }: { code: string; lecture?: boolean }) {
  const [photos, setPhotos] = useState<PhotoIntervention[] | null>(null)
  const [envoi, setEnvoi] = useState(0)
  const [erreur, setErreur] = useState('')

  const relire = useCallback(
    () =>
      lirePhotosMission(code).then(
        (p) => setPhotos(p),
        () => setPhotos((p) => p ?? []),
      ),
    [code],
  )

  useEffect(() => {
    void relire()
  }, [relire])

  async function ajouter(fichiers: FileList | null) {
    const images = [...(fichiers ?? [])].filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    setErreur('')
    setEnvoi(images.length)
    // Une à une : sur une connexion mobile, c'est plus sûr qu'en même temps.
    for (const image of images) {
      try {
        await envoyerPhotoMission(code, image)
      } catch (e) {
        setErreur(messageDe(e))
        break
      } finally {
        setEnvoi((n) => Math.max(0, n - 1))
      }
    }
    setEnvoi(0)
    await relire()
  }

  async function retirer(chemin: string) {
    setErreur('')
    try {
      await retirerPhotoMission(chemin)
    } catch (e) {
      setErreur(messageDe(e))
    }
    await relire()
  }

  const liste = photos ?? []
  return (
    <>
      <div className={styles.photos}>
        {liste.map((p, i) =>
          p.lien ? (
            <span key={p.chemin} className={styles.photoEnvoyee}>
              <a href={p.lien} target="_blank" rel="noreferrer">
                <img src={p.lien} alt={`Photo ${i + 1} de l’intervention`} />
              </a>
              {!lecture && (
                <button type="button" onClick={() => void retirer(p.chemin)} aria-label={`Retirer la photo ${i + 1}`}>
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </span>
          ) : (
            <span key={p.chemin}>Photo {i + 1}</span>
          ),
        )}
        {Array.from({ length: envoi }, (_, i) => (
          <span key={`envoi${i}`}>Envoi…</span>
        ))}
        {Array.from({ length: Math.max(0, 3 - liste.length - envoi) }, (_, i) => (
          <span key={`vide${i}`}>{photos ? `Photo ${liste.length + envoi + i + 1}` : '…'}</span>
        ))}
      </div>
      {erreur && (
        <Encart ton="erreur" rond={false} role="alert">
          {erreur}
        </Encart>
      )}
      {!lecture && (
        <>
          <p className={styles.petit}>Vos photos sont envoyées à l’équipe Hud Hud. Le client ne les voit pas.</p>
          <label className={styles.fichier} aria-disabled={envoi > 0}>
            <Camera size={16} aria-hidden="true" />
            {envoi > 0 ? 'Envoi en cours…' : 'Ajouter une photo'}
            <input
              type="file"
              accept="image/*"
              multiple
              disabled={envoi > 0}
              className="visuellement-cache"
              onChange={(e) => {
                void ajouter(e.target.files)
                e.target.value = ''
              }}
            />
          </label>
        </>
      )}
    </>
  )
}

function PhotosDemo({ code, lecture }: { code: string; lecture?: boolean }) {
  const [photos, setPhotos] = useState(() => parMission.get(code) ?? [])

  function ajouter(fichiers: FileList | null) {
    const images = [...(fichiers ?? [])].filter((f) => f.type.startsWith('image/')).map((f) => URL.createObjectURL(f))
    const suite = [...photos, ...images]
    parMission.set(code, suite)
    setPhotos(suite)
  }

  return (
    <>
      <div className={styles.photos}>
        {photos.map((src, i) => (
          <img key={src} src={src} alt={`Photo ${i + 1} de l’intervention`} />
        ))}
        {Array.from({ length: Math.max(0, 3 - photos.length) }, (_, i) => (
          <span key={i}>Photo {photos.length + i + 1}</span>
        ))}
      </div>
      {!lecture && (
        <label className={styles.fichier}>
          <Camera size={16} aria-hidden="true" />
          Ajouter une photo
          <input type="file" accept="image/*" multiple className="visuellement-cache" onChange={(e) => ajouter(e.target.files)} />
        </label>
      )}
    </>
  )
}
