import { Camera } from 'lucide-react'
import { useState } from 'react'
import styles from '../../components/espaces.module.css'
import { missionsReelles } from '../../donnees/espacePrestataire'

/** Photos gardées en mémoire le temps de la visite : rien n'est envoyé. */
const parMission = new Map<string, string[]>()

export function Photos({ code, lecture }: { code: string; lecture?: boolean }) {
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
      {!lecture && missionsReelles() && (
        <p className={styles.petit}>Ces photos restent sur cet appareil : elles ne sont pas encore envoyées à Hud Hud.</p>
      )}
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
