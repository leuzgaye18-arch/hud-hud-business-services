// QR code d’un équipement, à part : la bibliothèque QR n’est chargée que par les passeports.
import { Download, Printer } from 'lucide-react'
import { QRCodeCanvas } from 'qrcode.react'
import { useRef } from 'react'
import { Bouton } from '../../components/Bouton'
import { lienPublic, type Equipement } from '../../donnees/equipements'
import styles from './Parc.module.css'

/** QR code de l’équipement : à télécharger ou à imprimer en étiquette. Il n’ouvre que la fiche publique. */
export function Etiquette({ e }: { e: Equipement }) {
  const boite = useRef<HTMLDivElement>(null)
  const lien = lienPublic(e.jeton)
  const image = () => boite.current!.querySelector('canvas')!.toDataURL('image/png')

  function telecharger() {
    const a = document.createElement('a')
    a.href = image()
    a.download = `etiquette-${e.jeton.slice(0, 8)}.png`
    a.click()
  }

  function imprimer() {
    const fenetre = window.open('', '_blank', 'width=420,height=520')
    if (!fenetre) return
    const d = fenetre.document
    d.title = 'Étiquette Hud Hud'
    d.body.style.cssText = 'margin:0;font:600 13px sans-serif;text-align:center;width:60mm'
    const img = d.createElement('img')
    img.style.width = '40mm'
    img.onload = () => fenetre.print()
    const texte = d.createElement('p')
    // textContent : le nom saisi par le client n’est jamais interprété comme du HTML.
    texte.textContent = [e.marque, e.modele].filter(Boolean).join(' ') || 'Équipement'
    const pied = d.createElement('p')
    pied.textContent = `Hud Hud · ${e.jeton.slice(0, 8).toUpperCase()}`
    d.body.append(img, texte, pied)
    img.src = image()
  }

  return (
    <div className={styles.qr}>
      <div ref={boite}>
        <QRCodeCanvas value={lien} size={480} marginSize={2} level="M" style={{ width: 160, height: 160 }} role="img" aria-label="QR code de l’équipement" />
      </div>
      <p className={styles.note}>
        Scanné, ce code montre seulement la catégorie, la marque, le modèle et l’état. Ni nom, ni adresse, ni prix, ni document.
      </p>
      <div className={styles.actions}>
        <Bouton variante="marine" onClick={telecharger}>
          <Download size={16} aria-hidden="true" /> Télécharger
        </Bouton>
        <Bouton variante="contour" onClick={imprimer}>
          <Printer size={16} aria-hidden="true" /> Imprimer l’étiquette
        </Bouton>
      </div>
    </div>
  )
}
