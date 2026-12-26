import { Eraser } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import styles from './PadSignature.module.css'

const LARGEUR = 600
const HAUTEUR = 220

/**
 * Migration 0027 : le client signe avec le doigt (ou la souris). Rend une image PNG (data URL), ou '' quand c'est vide.
 * Fond toujours blanc et trait foncé, pour que la signature reste lisible en mode sombre comme à l'impression.
 */
export function PadSignature({ onChange, desactive = false }: { onChange: (image: string) => void; desactive?: boolean }) {
  const toile = useRef<HTMLCanvasElement>(null)
  const trace = useRef<{ x: number; y: number } | null>(null)
  const [vide, setVide] = useState(true)

  const contexte = () => toile.current?.getContext('2d') ?? null

  function effacer() {
    const c = contexte()
    if (!c) return
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, LARGEUR, HAUTEUR)
    setVide(true)
    onChange('')
  }

  useEffect(() => {
    const c = contexte()
    if (!c) return
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, LARGEUR, HAUTEUR)
  }, [])

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * LARGEUR, y: ((e.clientY - r.top) / r.height) * HAUTEUR }
  }

  function commencer(e: React.PointerEvent<HTMLCanvasElement>) {
    if (desactive) return
    e.currentTarget.setPointerCapture(e.pointerId)
    trace.current = point(e)
    const c = contexte()
    if (!c) return
    // Un simple appui laisse aussi un point.
    c.fillStyle = '#0b2545'
    c.beginPath()
    c.arc(trace.current.x, trace.current.y, 1.8, 0, Math.PI * 2)
    c.fill()
  }

  function dessiner(e: React.PointerEvent<HTMLCanvasElement>) {
    const avant = trace.current
    const c = contexte()
    if (!avant || !c) return
    const p = point(e)
    c.strokeStyle = '#0b2545'
    c.lineWidth = 3.5
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    c.moveTo(avant.x, avant.y)
    c.lineTo(p.x, p.y)
    c.stroke()
    trace.current = p
  }

  function finir() {
    if (!trace.current) return
    trace.current = null
    setVide(false)
    onChange(toile.current?.toDataURL('image/png') ?? '')
  }

  return (
    <div className={styles.pad}>
      <canvas
        ref={toile}
        width={LARGEUR}
        height={HAUTEUR}
        className={styles.toile}
        aria-label="Cadre de signature : le client signe ici avec le doigt"
        role="img"
        onPointerDown={commencer}
        onPointerMove={dessiner}
        onPointerUp={finir}
        onPointerCancel={finir}
        data-desactive={desactive || undefined}
      />
      <div className={styles.pied}>
        <span>{vide ? 'Le client signe dans le cadre ci-dessus.' : 'Signature enregistrée.'}</span>
        <button type="button" onClick={effacer} disabled={vide || desactive}>
          <Eraser size={14} aria-hidden="true" /> Effacer
        </button>
      </div>
    </div>
  )
}
