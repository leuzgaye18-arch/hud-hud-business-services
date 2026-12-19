import { Wrench } from 'lucide-react'

/** Écran de chargement. Les styles sont dans index.html, qui l'affiche aussi avant le démarrage de React. */
export function Chargement() {
  return (
    <div className="chargement" role="status">
      <div className="chargement-logo" />
      <Wrench size={40} color="#f4792a" aria-hidden="true" />
      <div className="chargement-piste" />
      <p>Chargement en cours…</p>
      <small>La tech, en toute confiance.</small>
    </div>
  )
}
