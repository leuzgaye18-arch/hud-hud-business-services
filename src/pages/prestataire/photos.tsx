import { Camera, WifiOff, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import styles from '../../components/espaces.module.css'
import { Encart } from '../../components/ui'
import { coupureReseau, missionsReelles } from '../../donnees/espacePrestataire'
import { envoyerPhotosEnAttente, garderPhoto, oublierPhoto, usePhotosEnAttente, type PhotoEnAttente } from '../../donnees/photosEnAttente'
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

  // Migration 0029 : photos gardées sans réseau, envoyées à l'ouverture et au retour du réseau.
  const enAttente = usePhotosEnAttente(code)
  const [renvoi, setRenvoi] = useState(false)
  const renvoyer = useCallback(async () => {
    setRenvoi(true)
    await envoyerPhotosEnAttente(code, coupureReseau).catch(() => 0)
    setRenvoi(false)
    await relire()
  }, [code, relire])

  useEffect(() => {
    void relire()
    void renvoyer()
    const auRetour = () => void renvoyer()
    window.addEventListener('online', auRetour)
    return () => window.removeEventListener('online', auRetour)
  }, [relire, renvoyer])

  async function ajouter(fichiers: FileList | null) {
    const images = [...(fichiers ?? [])].filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    setErreur('')
    setEnvoi(images.length)
    // Une à une : sur une connexion mobile, c'est plus sûr qu'en même temps.
    let horsReseau = false
    for (const image of images) {
      try {
        if (horsReseau) {
          if (!(await garderPhoto(code, image))) throw new Error('garde_impossible')
          continue
        }
        await envoyerPhotoMission(code, image)
      } catch (e) {
        if (coupureReseau(e) && (await garderPhoto(code, image))) {
          horsReseau = true
          continue
        }
        setErreur((e as Error)?.message === 'garde_impossible' ? 'Ce téléphone ne peut pas garder la photo. Réessayez avec du réseau.' : messageDe(e))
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
        {enAttente.map((p) => (
          <VignetteEnAttente key={p.id} p={p} />
        ))}
        {Array.from({ length: envoi }, (_, i) => (
          <span key={`envoi${i}`}>Envoi…</span>
        ))}
        {Array.from({ length: Math.max(0, 3 - liste.length - enAttente.length - envoi) }, (_, i) => (
          <span key={`vide${i}`}>{photos ? `Photo ${liste.length + enAttente.length + envoi + i + 1}` : '…'}</span>
        ))}
      </div>
      {enAttente.some((p) => !p.erreur) && (
        <Encart ton="attente" rond={false} role="status">
          <WifiOff size={16} aria-hidden="true" /> {enAttente.filter((p) => !p.erreur).length} photo(s) gardée(s) sur ce téléphone en attendant le
          réseau. Elles partent seules au retour du réseau, avant le rapport.{' '}
          <button type="button" className={styles.lienBouton} disabled={renvoi} onClick={() => void renvoyer()}>
            {renvoi ? 'Envoi…' : 'Réessayer'}
          </button>
        </Encart>
      )}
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

/** Photo gardée sur le téléphone : vignette « En attente de réseau », ou refusée (à retirer). */
function VignetteEnAttente({ p }: { p: PhotoEnAttente }) {
  const [lien, setLien] = useState('')
  useEffect(() => {
    const l = URL.createObjectURL(p.fichier)
    setLien(l)
    return () => URL.revokeObjectURL(l)
  }, [p.fichier])
  return (
    <span className={`${styles.photoEnvoyee} ${styles.photoAttente}`} title={p.erreur ?? 'En attente de réseau'}>
      {lien && <img src={lien} alt={p.erreur ? `Photo refusée : ${p.erreur}` : 'Photo en attente de réseau'} />}
      <small>{p.erreur ?? 'En attente de réseau'}</small>
      {p.erreur && (
        <button type="button" onClick={() => void oublierPhoto(p.id)} aria-label="Retirer la photo refusée">
          <X size={14} aria-hidden="true" />
        </button>
      )}
    </span>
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
