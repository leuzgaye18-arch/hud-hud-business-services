import { Download, Smartphone } from 'lucide-react'
import { useState } from 'react'
import { installer, useInstallation } from '../application'
import { Bouton } from './Bouton'
import { Modale } from './ui'

/** Absent de la maquette. N'apparaît que si l'appareil permet l'installation et qu'elle n'est pas déjà faite. */
export function InstallerApplication({ className }: { className?: string }) {
  const installation = useInstallation()
  const [aide, setAide] = useState(false)
  if (!installation) return null
  return (
    <>
      <button type="button" className={className} onClick={() => (installation === 'directe' ? void installer() : setAide(true))}>
        <Download size={16} aria-hidden="true" />
        Installer l’application
      </button>
      {aide && (
        <Modale
          icone={Smartphone}
          titre="Installer Hud Hud sur votre iPhone"
          onFermer={() => setAide(false)}
          actions={
            <Bouton taille="large" onClick={() => setAide(false)}>
              J’ai compris
            </Bouton>
          }
        >
          <ol>
            <li>Ouvrez cette page dans Safari.</li>
            <li>Touchez le bouton Partager : un carré avec une flèche vers le haut.</li>
            <li>Choisissez « Sur l’écran d’accueil », puis « Ajouter ».</li>
          </ol>
        </Modale>
      )}
    </>
  )
}
